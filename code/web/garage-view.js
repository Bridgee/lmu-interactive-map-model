import * as THREE from './vendor/three/three.module.min.js';
import { createGarageLevels } from './garage-levels.js';

const el = (id) => document.getElementById(id);
const sourceNames = {
  FTE: 'LMU parking report 2025', TRAFFIC2009: 'Traffic report 2009', EIR: 'Master plan EIR', CARPOOL: 'LMU carpool map 2017', DPT: 'LMU parking manual', DC: 'Way to the Distribution Center',
  PARK: 'LMU parking', NEWS2019: 'LMU Newsroom', CBA: 'LMU campus directions', SGH: 'SGH, structural engineers', LIB: 'Hannon Library directions', MOTO: 'LMU motorcycle parking',
};
// The notes name their sources by short codes. The panel shows them as links instead
const codes = `(?:${[...Object.keys(sourceNames), 'MODEL'].join('|')})`;
const plain = (note) => note.replace(new RegExp(` ?\\(${codes}(?:, ${codes})*\\)`, 'g'), '').replace(new RegExp(`\\(${codes}: `, 'g'), '(').replace(/[^.]$/, '$&.');
const floorName = (name) => name.replace(' parking floor', '');

// Panel and camera of the garage view. The data file is fetched when somebody opens a garage for the first time
export function bindGarageView({ scene, camera, controls, map, renderSoon, load, targets, overhead }) {
  let levels, data, before = null, floor = null, moving = 0;
  const choices = [['university-hall', 'University Hall'], ['lot-l', 'Drollinger'], ['lot-d', 'Life Sciences'], ['del-rey-underground', 'Del Rey']];
  el('garage-open').hidden = false;
  el('garage-choices').replaceChildren(...choices.map(([id, name]) => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = name; button.dataset.garage = id;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => (levels?.garage?.id === id ? close() : open(id)));
    return button;
  }));

  el('garage-select').replaceChildren(...choices.map(([id, name]) => new Option(name + ' garage', id)));
  el('garage-select').addEventListener('change', (event) => open(event.target.value));

  // Highest surface under the outline, so that the floors clear the building and what stands on it
  function topOf(ring) {
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z);
    let top = -Infinity;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      ray.set(new THREE.Vector3(THREE.MathUtils.lerp(Math.min(...xs), Math.max(...xs), i / 8), 500, THREE.MathUtils.lerp(Math.min(...zs), Math.max(...zs), j / 8)), down);
      const [hit] = ray.intersectObjects(targets(), false);
      if (hit) top = Math.max(top, hit.point.y);
    }
    return Number.isFinite(top) ? top : 45;
  }

  function look(animate = true) {
    const { x, y, z, corners } = levels.frame(), target = new THREE.Vector3(x, y, z);
    const direction = (floor ? new THREE.Vector3(.12, 1, .28) : new THREE.Vector3(.55, .62, .75)).normalize();
    const across = new THREE.Vector3(0, 1, 0).cross(direction).normalize(), up = new THREE.Vector3().crossVectors(direction, across);
    // What the panel and the buttons leave free: beside the panel on wide or low maps, above it on narrow ones (same limits as in styles.css)
    const w = map.clientWidth, h = map.clientHeight, panel = el('garage-panel'), low = h <= 460;
    const room = w > 760 || low ? { left: panel.offsetLeft + panel.offsetWidth + (low ? 10 : 24), right: w - (low ? 58 : 75), top: low ? 60 : 75, bottom: h - (low ? 12 : 40) } : { left: 14, right: w - 14, top: 105, bottom: h - panel.offsetHeight - 20 };
    const u = corners.map((p) => p.clone().sub(target).dot(across)), v = corners.map((p) => p.clone().sub(target).dot(up)), ends = (list) => [Math.min(...list), Math.max(...list)];
    const [u0, u1] = ends(u), [v0, v1] = ends(v), metres = Math.max((u1 - u0) / (room.right - room.left), (v1 - v0) / (room.bottom - room.top)) * 1.04;
    const zoom = (camera.right - camera.left) / (w * metres);
    target.addScaledVector(across, (u0 + u1) / 2 - ((room.left + room.right) / 2 - w / 2) * metres).addScaledVector(up, (v0 + v1) / 2 + ((room.top + room.bottom) / 2 - h / 2) * metres);
    const position = target.clone().addScaledVector(direction, camera.position.distanceTo(controls.target));
    cancelAnimationFrame(moving);
    const from = { p: camera.position.clone(), t: controls.target.clone(), z: camera.zoom }, start = performance.now();
    const still = !animate || matchMedia('(prefers-reduced-motion: reduce)').matches;
    (function step(now) {
      const k = still ? 1 : Math.min(1, (now - start) / 550), e = 1 - (1 - k) ** 3;
      camera.position.lerpVectors(from.p, position, e); controls.target.lerpVectors(from.t, target, e); camera.zoom = THREE.MathUtils.lerp(from.z, zoom, e);
      camera.updateProjectionMatrix(); controls.update(); renderSoon();
      if (k < 1) moving = requestAnimationFrame(step);
    })(start);
  }

  function describe() {
    const { garage } = levels, shown = floor && garage.floors.find(({ id }) => id === floor), of = shown ? [shown] : garage.floors, sum = (key) => of.reduce((n, f) => n + f[key], 0), missing = sum('marked') - sum('drawn');
    el('garage-info').textContent = `${sum('official').toLocaleString('en-US')} spaces: ${sum('marked').toLocaleString('en-US')} marked`
      + (sum('valet') ? `, ${sum('valet')} added by valets and not drawn` : '') + '.' + (missing ? ` ${missing} marked spaces do not fit this layout.` : '') + ' Select a space for its details.';
    el('garage-spread-row').hidden = Boolean(floor) || garage.floors.length < 2;
    for (const button of el('garage-floors').children) button.setAttribute('aria-pressed', String((button.dataset.floor || null) === floor));
  }

  function choose(id) { floor = id; levels.showFloor(id); describe(); look(); }

  async function open(id) {
    try {
      overhead();
      if (el('map-layers').contains(document.activeElement) && !el('map-layers').hidden) el('close-map-layers').click();
      data ??= await load();
      levels ??= createGarageLevels({ scene, data, topOf });
    } catch (error) {
      console.warn(error);
      el('garage-open-label').textContent = 'The garage data did not load. Try again.';
      return;
    }
    before ??= { p: camera.position.clone(), t: controls.target.clone(), z: camera.zoom };
    floor = null;
    if (!levels.open(id)) return;
    levels.setSpread(el('garage-spread').valueAsNumber / 100);
    const { garage } = levels;
    el('garage-select').value = id;
    const names = garage.floors.length > 1 ? [[null, 'All floors'], ...garage.floors.map((f) => [f.id, floorName(f.name)])] : [];
    el('garage-floors').hidden = !names.length;
    el('garage-floors').replaceChildren(...names.map(([key, name]) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = name; button.dataset.floor = key ?? '';
      button.addEventListener('click', () => choose(key));
      return button;
    }));
    el('garage-basis').textContent = 'No floor plan is published. The number of spaces and where cars go in come from LMU documents and the map. Rows, aisles, ramps, and the exact place of lifts and stairs are assumed. '
      + `Outline: ${plain(garage.outline_note)} Spaces: ${plain(garage.count_note)}`;
    const notes = [garage.outline_note, garage.count_note, ...garage.floors.map((f) => f.entrance?.why ?? '')].join(' ');
    const sources = Object.entries(data.sources).filter(([code]) => sourceNames[code] && new RegExp(`\\b${code}\\b`).test(notes));
    el('garage-sources').replaceChildren('Sources: ', ...sources.flatMap(([code, url], i) => {
      const link = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener', textContent: sourceNames[code] ?? code });
      return i ? [', ', link] : [link];
    }));
    el('garage-panel').hidden = false;
    map.dataset.garage = 'true';
    for (const button of el('garage-choices').children) button.setAttribute('aria-pressed', String(button.dataset.garage === id));
    describe(); look();
  }

  function close() {
    if (!levels?.active) return;
    cancelAnimationFrame(moving);
    levels.close(); el('garage-panel').hidden = true; delete map.dataset.garage; floor = null;
    for (const button of el('garage-choices').children) button.setAttribute('aria-pressed', 'false');
    if (before) { camera.position.copy(before.p); controls.target.copy(before.t); camera.zoom = before.z; camera.updateProjectionMatrix(); controls.update(); before = null; }
    renderSoon();
  }

  el('garage-close').addEventListener('click', close);
  el('garage-spread').addEventListener('input', (event) => { levels.setSpread(event.target.valueAsNumber / 100); look(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && levels?.active) close(); });
  return {
    open, close,
    get levels() { return levels; },
    // true when the garage view is open: the map behind it does not take the click
    pick(raycaster) {
      if (!levels?.active) return false;
      const space = levels.pick(raycaster);
      if (space) el('garage-info').textContent = `${floorName(space.floor)}, space ${space.number}${space.section ? `, section ${space.section}` : ''}. About ${Math.round(space.drive)} m from the ${space.here ? 'way in' : 'way in, one floor or more above'}, ${Math.round(space.walk)} m to the nearest lift or stairs. Its place is assumed.`;
      else describe();
      renderSoon();
      return true;
    },
  };
}
