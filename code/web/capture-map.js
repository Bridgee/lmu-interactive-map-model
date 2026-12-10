import * as THREE from 'three';
import { fieldCaptureDownload, stationCoordinates } from './capture-export.js';

const colors = { reference: '#12566f', field: '#8a4319' };
const statusText = { available: 'Online reference', needs_capture: 'Needs field capture', captured: 'Captured' };
const bearings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const labelOffsets = [-15, 15, -34, 34, -53, 53, -72, 72]
  .flatMap((dy) => [0, -22, 22, -44, 44, -66, 66, -88, 88].map((dx) => [dx, dy]))
  .sort(([ax, ay], [bx, by]) => Math.hypot(ax, ay) - Math.hypot(bx, by));

function headingLabel(heading, kind) {
  if (kind === 'oblique') return '3D imagery · adjustable viewpoint';
  if (kind === 'fixed') return 'Fixed campus camera · bearing unmeasured';
  if (kind === 'panorama') return 'LMU rotatable panorama · model bearing estimated';
  if (kind === 'photo') return 'Campus photographs · approximate viewing angle';
  if (kind === 'report') return 'Official facilities report';
  if (kind === 'overhead') return 'Orthophoto · top view';
  if (kind === 'plan') return 'Official floor plan';
  if (heading === null) return 'Rotatable panorama · heading unavailable';
  return `${heading}° ${bearings[Math.round(heading / 45) % bearings.length]}`;
}

export function makeCaptureMap({ registry, startingFilter, bounds, layer, overlay, panel, toggle, picker, locate, onCompare, onSelect }) {
  const [west, north, east, south] = bounds;
  const stations = registry.stations.filter(({ xz_m: [x, z] }) => x >= west && x <= east && z >= north && z <= south);
  if (!stations.length) return null;
  fieldCaptureDownload(registry, panel.querySelector('#capture-download'));

  const byId = new Map(stations.map((station) => [station.id, station]));
  const runs = (registry.street_view_runs ?? []).map((run) => ({
    label: run.label,
    stations: run.station_ids.map((id) => byId.get(id)),
  }));
  const pass = panel.querySelector('#street-pass');
  const passTitle = panel.querySelector('#street-pass-title');
  const previous = panel.querySelector('#street-pass-prev');
  const next = panel.querySelector('#street-pass-next');
  const filter = panel.querySelector('#capture-filter');
  const context = overlay.getContext('2d');
  const point = new THREE.Vector3();
  const documentElements = Object.fromEntries(
    ['status', 'name', 'basis', 'notes', 'views'].map((suffix) => [suffix, panel.querySelector(`#capture-${suffix}`)]),
  );
  const markers = new Map();
  let active = false;
  let current;
  let activeRun;

  for (const station of stations) {
    const { id, label, kind } = station;
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.className = 'capture-pin';
    pin.dataset.kind = kind;
    pin.textContent = id;
    pin.title = label;
    pin.setAttribute('aria-label', `${id} · ${label}`);
    pin.addEventListener('click', () => select(id));
    layer.append(pin);
    markers.set(id, pin);
  }

  const pending = stations.filter(({ status }) => status === 'needs_capture').length;
  const online = stations.filter(({ kind }) => kind === 'reference').length;
  panel.querySelector('#capture-counts').textContent = `${online} references · ${pending} to capture`;

  const pendingOption = filter.querySelector('option[value="pending"]');
  pendingOption.textContent = `Needs field capture (${pending})`;
  pendingOption.disabled = pending === 0;
  filter.querySelector('option[value="reference"]').disabled = online === 0;
  filter.querySelector('option[value="field"]').disabled = !stations.some(({ kind }) => kind === 'field');
  const initial = Array.from(filter.options).find((option) => option.value === startingFilter && !option.disabled);
  filter.value = initial?.value ?? 'all';

  function matchesFilter(station) {
    if (filter.value === 'pending') return station.status === 'needs_capture';
    return filter.value === 'all' || filter.value === station.kind;
  }

  function fillPicker() {
    const reference = document.createElement('optgroup');
    reference.label = 'Online references';
    const field = document.createElement('optgroup');
    field.label = 'Field capture';
    for (const station of stations.filter(matchesFilter)) {
      const group = station.kind === 'reference' ? reference : field;
      group.append(new Option(`${station.id} · ${station.label}`, station.id));
    }
    picker.replaceChildren(...[reference, field].filter((group) => group.children.length));
  }

  function renderPass(station, preferredRun) {
    const run = preferredRun?.stations.includes(station) ? preferredRun : runs.find((item) => item.stations.includes(station));
    activeRun = run;
    pass.hidden = !run;
    if (!run) return;
    const index = run.stations.indexOf(station);
    const neighbor = (button, offset) => {
      const target = run.stations[index + offset];
      button.dataset.station = target?.id ?? '';
      button.disabled = !target;
    };
    passTitle.textContent = `${run.label} · ${index + 1} / ${run.stations.length}`;
    neighbor(previous, -1);
    neighbor(next, 1);
  }

  function select(id, announce = true, preferredRun) {
    const station = byId.get(id);
    if (!station || !matchesFilter(station)) return;
    if (current) markers.get(current.id).setAttribute('aria-pressed', 'false');
    current = station;
    markers.get(id).setAttribute('aria-pressed', 'true');
    picker.value = id;
    const { status, name, basis, notes, views } = documentElements;
    status.textContent = [statusText[station.status], station.priority, station.source_imagery_date].filter(Boolean).join(' · ');
    status.dataset.kind = station.kind;
    name.textContent = station.label;
    const lonlat = stationCoordinates(station, registry.origin_wgs84);
    const coordinates = lonlat
      ? ` · ${lonlat[1].toFixed(6)}, ${lonlat[0].toFixed(6)}`
      : '';
    basis.textContent = station.position_basis + coordinates;
    notes.textContent = station.detail;
    views.replaceChildren(...station.views.map((view) => {
      const item = document.createElement('li');
      const heading = document.createElement('strong');
      heading.textContent = headingLabel(view.heading_degrees, view.view_kind);
      const description = document.createElement('p');
      description.textContent = view.detail;
      item.append(heading, description);
      const canCompare = onCompare && view.model_camera;
      if (view.url || canCompare) {
        const actions = document.createElement('div');
        actions.className = 'capture-view-actions';
        if (view.url) {
          const link = document.createElement('a');
          link.href = view.url;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = `${view.link_label} ↗`;
          actions.append(link);
        }
        if (canCompare) {
          const compare = document.createElement('button');
          compare.type = 'button';
          compare.textContent = 'Compare in 3D';
          compare.setAttribute('aria-label', `Compare in 3D · ${view.model_camera.id}`);
          compare.addEventListener('click', () => onCompare(view.model_camera.id, view.model_camera.walk_id));
          actions.append(compare);
        }
        item.append(actions);
      }
      return item;
    }));
    renderPass(station, preferredRun);
    if (announce) onSelect(station);
  }

  for (const button of [previous, next]) {
    button.addEventListener('click', () => select(button.dataset.station, true, activeRun));
  }
  filter.addEventListener('change', () => {
    fillPicker();
    select(matchesFilter(current) ? current.id : picker.value);
  });
  fillPicker();
  picker.addEventListener('change', () => select(picker.value));
  locate.addEventListener('click', () => onSelect(current, true));
  for (const marker of markers.values()) marker.setAttribute('aria-pressed', 'false');
  select(picker.value, false);

  function project(x, z, camera, width, height) {
    point.set(x, 0, z).project(camera);
    return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
  }

  function drawArrow(x, y, angle, color, selected) {
    const length = selected ? 38 : 24;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.strokeStyle = color;
    context.lineWidth = selected ? 2.3 : 1.35;
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(length, 0);
    context.moveTo(length - 5, -3.5);
    context.lineTo(length, 0);
    context.lineTo(length - 5, 3.5);
    context.stroke();
    context.restore();
  }

  function drawRuns(camera, width, height) {
    context.save();
    context.setLineDash([4, 4]);
    for (const run of runs) {
      const selected = run.stations.includes(current);
      context.strokeStyle = selected ? colors.reference : '#688fa0';
      context.lineWidth = selected ? 2.0 : 1.25;
      context.beginPath();
      let drawing = false;
      for (const station of run.stations) {
        if (!station) {
          drawing = false;
          continue;
        }
        const point = project(...station.xz_m, camera, width, height);
        if (drawing) context.lineTo(...point);
        else context.moveTo(...point);
        drawing = true;
      }
      context.stroke();
    }
    context.restore();
  }

  return {
    get active() { return active; },
    get selected() { return current; },
    get filter() { return filter.value; },
    select,
    setActive(enabled) {
      active = enabled;
      layer.hidden = panel.hidden = !enabled;
      toggle.setAttribute('aria-pressed', String(enabled));
    },
    update(camera, width, height) {
      if (!active) return;
      const dpr = Math.min(window.devicePixelRatio, 2);
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (overlay.width !== pixelWidth || overlay.height !== pixelHeight) {
        overlay.width = pixelWidth;
        overlay.height = pixelHeight;
      }
      if (context) {
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, width, height);
      }

      if (context && ['all', 'reference'].includes(filter.value)) drawRuns(camera, width, height);
      const mapRect = layer.getBoundingClientRect();
      const occupied = [toggle, ...layer.parentElement.querySelectorAll('.map-tools, .map-actions, .minimap-dock, .environment-controls, .map-footer')]
        .map((control) => control.getBoundingClientRect())
        .filter((rect) => rect.width > 0)
        .map(({ left, right, top, bottom }) => ({
          left: left - mapRect.left, right: right - mapRect.left, top: top - mapRect.top, bottom: bottom - mapRect.top,
        }));
      const ordered = [current, ...stations.filter((station) => station !== current)
        .sort((a, b) => Number(b.kind === 'field') - Number(a.kind === 'field'))];
      for (const station of ordered) {
        const [worldX, worldZ] = station.xz_m;
        const [x, y] = project(worldX, worldZ, camera, width, height);
        const pin = markers.get(station.id);
        pin.hidden = !matchesFilter(station) || x < 9 || x > width - 9 || y < 9 || y > height - 26;
        if (pin.hidden) continue;
        const halfWidth = pin.offsetWidth / 2 + 2;
        const halfHeight = pin.offsetHeight / 2 + 2;
        const offset = labelOffsets.find(([dx, dy]) => {
          const left = x + dx - halfWidth;
          const top = y + dy - halfHeight;
          const right = x + dx + halfWidth;
          const bottom = y + dy + halfHeight;
          return left >= 2 && right <= width - 2 && top >= 2 && bottom <= height - 3
            && occupied.every((box) => left >= box.right || right <= box.left || top >= box.bottom || bottom <= box.top);
        });
        if (!offset && station !== current) {
          pin.hidden = true;
          if (context) {
            context.fillStyle = colors[station.kind];
            context.beginPath();
            context.arc(x, y, 1.7, 0, Math.PI * 2);
            context.fill();
          }
          continue;
        }
        const [dx, dy] = offset ?? labelOffsets[0];
        const labelX = x + dx;
        const labelY = y + dy;
        occupied.push({ left: labelX - halfWidth, right: labelX + halfWidth, top: labelY - halfHeight, bottom: labelY + halfHeight });
        pin.style.left = `${labelX}px`;
        pin.style.top = `${labelY}px`;
        if (!context) continue;

        const color = colors[station.kind];
        context.strokeStyle = color;
        context.fillStyle = color;
        context.lineWidth = 0.9;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(labelX, labelY);
        context.stroke();
        context.beginPath();
        context.arc(x, y, station === current ? 2.6 : 1.8, 0, Math.PI * 2);
        context.fill();
        for (const { heading_degrees: heading } of station.views) {
          if (heading === null) continue;
          const radians = THREE.MathUtils.degToRad(heading);
          const [eastX, southY] = project(worldX + Math.sin(radians), worldZ - Math.cos(radians), camera, width, height);
          drawArrow(x, y, Math.atan2(southY - y, eastX - x), color, station === current);
        }
      }
    },
  };
}
