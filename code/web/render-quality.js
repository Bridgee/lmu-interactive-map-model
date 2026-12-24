// One choice of picture quality for the whole map. It changes only what is drawn: walking, collisions, picking and counts stay as they are.
//   ratio     pixels drawn for each point of the screen, at most
//   finer     draws more pixels than the screen has and averages them
//   shadow    side of the shadow map, 0 for none
//   smallest  objects that would appear smaller than this many pixels (radius) are left out
//   crown     triangles in a tree or shrub crown: 0 coarse, 1 middle, 2 as modelled
//   trees     share of the surveyed trees drawn, largest first
import * as THREE from './vendor/three/three.module.min.js';

export const qualityLevels = {
  low: { ratio: 1, shadow: 0, smallest: 3, crown: 0, trees: .6 },
  medium: { ratio: 1.5, shadow: 1024, smallest: 1.5, crown: 1, trees: 1 },
  high: { ratio: 2, shadow: 2048, smallest: .7, crown: 2, trees: 1 },
  ultra: { ratio: 3, finer: 1.5, shadow: 4096, smallest: .35, crown: 2, trees: 1 },
};
const STORE = 'lmu-map-quality';

// Phones and small computers start lower. A choice made by hand is kept.
function startingQuality(asked) {
  let kept = null;
  try { kept = localStorage.getItem(STORE); } catch { /* no storage, the default holds */ }
  for (const name of [asked, kept]) if (Object.hasOwn(qualityLevels, name ?? '')) return name;
  const { deviceMemory = 8, hardwareConcurrency = 8 } = navigator, touch = matchMedia('(pointer: coarse)').matches;
  if (deviceMemory <= 2 || hardwareConcurrency <= 2) return 'low';
  return touch || deviceMemory <= 4 || hardwareConcurrency <= 4 ? 'medium' : 'high';
}
function keepQuality(name) {
  try { localStorage.setItem(STORE, name); } catch { /* lasts for this visit */ }
}

const DRAWN = 0, LEFT_OUT = 1;   // Three.js layers. Raycasters look at both, so nothing is missed for being small
// The switch in the page header, a row of four where there is room and a menu where there is not, and a menu in full screen, always in step
export function bindQuality(asked, apply) {
  const inputs = [...document.querySelectorAll('[data-quality]')];
  const show = (name) => {
    for (const input of inputs) {
      if (input.type === 'radio') input.checked = input.value === name;
      else input.value = name;
      input.disabled = false;
    }
  };
  for (const input of inputs) input.addEventListener('change', () => {
    show(input.value);
    keepQuality(input.value);
    apply(input.value);
  });
  const name = startingQuality(asked);
  show(name);
  return name;
}

export function makeQuality({ scene, renderer, daylight }) {
  const crowns = [], shares = [];
  let level = qualityLevels.high, small = [], known = 0, last = '';
  scene.traverse((object) => {
    if (object.userData.crownShapes) crowns.push(object);
    if (object.userData.largestFirst) shares.push([object, object.userData.largestFirst]);
  });

  // Still objects (userData.moves marks the others) with their place in the world, looked up once and again when something is added
  function collect() {
    const center = new THREE.Vector3();
    small = [];
    const still = (object, use) => {
      if (object.userData.moves) return;
      use(object);
      for (const child of object.children) still(child, use);
    };
    still(scene, (object) => {
      if (!object.isMesh || object.isSkinnedMesh || object.layers.mask !== 1 << DRAWN && object.layers.mask !== 1 << LEFT_OUT) return;
      const { geometry } = object;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      let size = geometry.boundingSphere.radius, reach = 0;
      if (object.isInstancedMesh) {
        if (!object.count) return;
        if (!object.boundingSphere) object.computeBoundingSphere();
        // The largest instance decides for all of them
        const m = object.instanceMatrix.array; let most = 0;
        for (let i = 0; i < object.count * 16; i += 16) most = Math.max(most, Math.hypot(m[i], m[i + 1], m[i + 2]), Math.hypot(m[i + 4], m[i + 5], m[i + 6]), Math.hypot(m[i + 8], m[i + 9], m[i + 10]));
        size *= most; reach = object.boundingSphere.radius; center.copy(object.boundingSphere.center);
      } else center.copy(geometry.boundingSphere.center);
      const scale = object.matrixWorld.getMaxScaleOnAxis();
      size *= scale;
      if (size > 12 || !Number.isFinite(size)) { object.layers.set(DRAWN); return; }
      center.applyMatrix4(object.matrixWorld);
      small.push({ object, x: center.x, y: center.y, z: center.z, size, reach: reach * scale });
    });
  }

  return {
    get level() { return level; },
    set(name) {
      level = qualityLevels[name];
      renderer.setPixelRatio(Math.min(window.devicePixelRatio * (level.finer ?? 1), level.ratio));
      daylight.setShadows(level.shadow);
      for (const mesh of crowns) mesh.geometry = mesh.userData.crownShapes[level.crown];
      for (const [mesh, counts] of shares) mesh.count = counts(level.trees);
      last = '';
    },
    // Leave out what would be too small to see from here
    frame(camera, height) {
      if (scene.children.length !== known) { known = scene.children.length; scene.updateMatrixWorld(); collect(); last = ''; }
      const { x, y, z } = camera.getWorldPosition(new THREE.Vector3()), flat = camera.isOrthographicCamera;
      const perMetre = flat ? height * camera.zoom / (camera.top - camera.bottom) : height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.zoom;
      const key = flat ? perMetre.toFixed(4) : [x, y, z].map((v) => Math.round(v / 2)).join() + perMetre.toFixed(1);
      if (key === last) return;
      last = key;
      for (const item of small) {
        const far = flat ? 1 : Math.max(.1, Math.hypot(item.x - x, item.y - y, item.z - z) - item.reach);
        item.object.layers.set(item.size * perMetre / far < level.smallest ? LEFT_OUT : DRAWN);
      }
    },
  };
}
