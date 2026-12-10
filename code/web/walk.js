import * as THREE from './vendor/three/three.module.min.js';

export const EYE_HEIGHT = 1.6;
export const WALK_SPEED = 1.28;
const STOP_SHORT_METRES = 2.65;
export const WALK_FOV = 63;
const REVIEW_FOV = 50;
const SHOT_DEFINITIONS = [
  { id: 'F1', label: 'Doolan platform', compassDegrees: 197, pitch: -0.07,
    fieldCue: 'Look south along the platform. Include the railing, the walkway, and the next turn.' },
  { id: 'F2', label: 'Southeast turn', compassDegrees: 326, pitch: -0.11,
    fieldCue: 'Look back toward the stairs. Include the platform edge and the path leading out of the turn.' },
  { id: 'F3', label: 'Parking aisle', compassDegrees: 90, pitch: -0.07,
    fieldCue: 'Face East Hall from a safe walkway edge. Record any offset from the mapped point.' },
  { id: 'F4', label: 'East Hall approach', compassDegrees: 130, pitch: -0.09,
    fieldCue: 'Frame the door area and the ground in front. Note the actual camera position and door used.' },
];

// The observed Street View station is 33.9691679 N, 118.4142456 W.
// The archived WGS84 tangent-plane projection gives this approximate model station.
const STREET_VIEW_ORIGIN = [-118.41445, 33.96955];
const STREET_VIEW_XZ = [18.89, 42.383];
const STREET_VIEW_PANO = 'QXHsF3oiNN7N50Hjzn6J6g';
// Convert the 90° horizontal reference framing to a vertical FOV for the 4:3 model view.
const STREET_VIEW_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(3 / 4));
const STREET_SHOTS = [
  { id: 'DH-E1', featureId: 'way/420829697', label: 'Doolan east facade', compassDegrees: 270,
    fieldCue: 'Compare the platform, railing, window rows, and exterior stair.' },
  { id: 'EH-W1', featureId: 'way/420829708', label: 'East Hall west facade', compassDegrees: 90,
    fieldCue: 'Compare the low canopy, light metal panels, opening group, and parking sign.' },
];

export function buildWalkRoute(checkpoints, origin, referenceStations = [], terrain) {
  if (checkpoints.local_origin_wgs84?.join(',') !== origin.join(',')) {
    throw new Error('Walk checkpoints use a different local origin');
  }
  const pointsById = new Map(checkpoints.features.map((item) => [item.id, item.properties.xz_m]));
  const points = ['F1', 'F2', 'F3', 'F4'].map((id) => {
    const point = pointsById.get(id);
    if (point?.length !== 2 || !point.every(Number.isFinite)) throw new Error(`Invalid walk checkpoint ${id}`);
    return new THREE.Vector3(point[0], EYE_HEIGHT, point[1]);
  });

  const arrival = points.pop();
  const lastTurn = points.at(-1);
  const finalSegment = lastTurn.distanceTo(arrival);
  if (finalSegment <= STOP_SHORT_METRES) throw new Error('The approach is too short to stop clear of the facade');
  points.push(lastTurn.clone().lerp(arrival, 1 - STOP_SHORT_METRES / finalSegment));

  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const length = points[i].distanceTo(points[i - 1]);
    if (length < 0.01) throw new Error('Walk checkpoints overlap');
    distances.push(distances.at(-1) + length);
  }
  const length = distances.at(-1);
  const duration = length / WALK_SPEED;

  function at(distance, out) {
    const clamped = THREE.MathUtils.clamp(distance, 0, length);
    const i = distances.findIndex((end, index) => index > 0 && clamped <= end);
    const fraction = (clamped - distances[i - 1]) / (distances[i] - distances[i - 1]);
    out.lerpVectors(points[i - 1], points[i], fraction);
    if (terrain) out.y = terrain.heightAt(out.x, out.z) + EYE_HEIGHT;
    return out;
  }

  const shots = SHOT_DEFINITIONS.map((shot, index) => ({ ...shot, distance: distances[index] }));
  if (origin[0] === STREET_VIEW_ORIGIN[0] && origin[1] === STREET_VIEW_ORIGIN[1]) {
    for (const shot of STREET_SHOTS) {
      shots.push({
        ...shot,
        distance: distances[2],
        xz: STREET_VIEW_XZ,
        pitch: 0,
        fov: STREET_VIEW_FOV,
        eyeHeight: EYE_HEIGHT + (terrain?.heightAt(...STREET_VIEW_XZ) ?? 0),
        sourceImageryDate: 'May 2024',
        sourceUrl: `https://www.google.com/maps/@?api=1&map_action=pano&pano=${STREET_VIEW_PANO}&heading=${shot.compassDegrees}&pitch=0&fov=90`,
      });
    }
  }
  shots.push(...buildReferenceShots(referenceStations, 'doolan-east', (_, x, z) => terrain?.heightAt(x, z) ?? 0));
  function stageAt(metres) {
    if (metres >= length) return 'East Hall · approach';
    if (metres < distances[1] - 1) return 'Doolan Hall · east side';
    if (metres < distances[2]) return 'Doolan Hall · southeast turn';
    return 'East Hall · west side';
  }
  function headingBias(metres) {
    const startLook = -0.29 * (1 - Math.min(1, metres / 7));
    const endLook = -0.70 * Math.max(0, 1 - (length - metres) / 4.5);
    return startLook + endLook;
  }
  return { points, distances, shots, length, duration, at, stageAt, headingBias };
}

export function sampleMappedWalk(mappedRoute, heightAt, stopShort = 0) {
  const { edges, points } = mappedRoute;
  const distances = [0];
  for (const { metres } of edges) distances.push(distances.at(-1) + metres);
  const length = distances.at(-1) - stopShort;
  function at(distance, out) {
    const metres = THREE.MathUtils.clamp(distance, 0, length);
    const segment = distances.findIndex((end, index) => index > 0 && metres <= end) - 1;
    const fraction = (metres - distances[segment]) / edges[segment].metres;
    const [a, b] = points.slice(segment, segment + 2);
    const x = THREE.MathUtils.lerp(a[0], b[0], fraction);
    const z = THREE.MathUtils.lerp(a[1], b[1], fraction);
    return out.set(x, heightAt(edges[segment].way, x, z) + EYE_HEIGHT, z);
  }
  return { distances, length, at };
}

export function buildReferenceShots(stations, walkId, surfaceHeight) {
  const sourceLabels = { fixed: 'LionCam', panorama: 'LMU 360°', photo: 'building photographs', plan: 'campus plans' };
  const shots = [];
  for (const station of stations) {
    for (const view of station.views) {
      const camera = view.model_camera;
      if (!camera || (camera.walk_id ?? 'doolan-east') !== walkId) continue;
      const xz = camera.xz_m ?? station.xz_m;
      const horizontalFov = THREE.MathUtils.degToRad(camera.horizontal_fov_degrees);
      shots.push({
        id: camera.id,
        featureId: camera.feature_id,
        stationId: station.id,
        label: camera.label ?? view.link_label.replace(/^Open /, ''),
        compassDegrees: camera.heading_degrees ?? view.heading_degrees,
        pitch: THREE.MathUtils.degToRad(camera.pitch_degrees),
        fov: THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontalFov / 2) * 3 / 4)),
        eyeHeight: camera.eye_height_m + surfaceHeight(camera.surface_way, ...xz),
        sourceImageryDate: station.source_imagery_date,
        fieldCue: view.detail,
        sourceUrl: view.url,
        sourceKind: sourceLabels[view.view_kind] ?? 'Street View',
        xz,
        distance: 0,
      });
    }
  }
  return shots;
}

export function walkGuide(route, terrain) {
  const guide = new THREE.Group();
  const points = terrain
    ? Array.from({ length: Math.ceil(route.length) + 1 }, (_, i) => {
      const p = route.at(Math.min(i, route.length), new THREE.Vector3());
      p.y = terrain.heightAt(p.x, p.z) + 0.25;
      return p;
    })
    : route.points.map(({ x, z }) => new THREE.Vector3(x, 0.12, z));
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineDashedMaterial({ color: 0x075a65, dashSize: 0.72, gapSize: 0.41 }),
  );
  line.computeLineDistances();
  guide.add(line);
  const dotGeometry = new THREE.CircleGeometry(0.48, 18).rotateX(-Math.PI / 2);
  const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x075a65 });
  for (const point of [points[0], points.at(-1)]) {
    const dot = new THREE.Mesh(dotGeometry, dotMaterial);
    dot.position.copy(point);
    guide.add(dot);
  }
  return guide;
}

export function bindWalkPace(input, output) {
  const saved = Number(new URLSearchParams(location.search).get('pace'));
  input.value = String(Number.isFinite(saved) && saved >= 1 && saved <= 20 ? saved : 1);
  function update() {
    const label = `${input.value}×`;
    output.value = label;
    input.setAttribute('aria-valuetext', `${label} walking speed`);
  }
  input.addEventListener('input', update);
  update();
}

export function createWalkPlayer({
  route, camera, slider, pace, paceValue, button, reset, distance, stage, canvas, shotSelect, onShotChange, isActive, render, chooseHeading,
}) {
  const behind = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const direction = new THREE.Vector3();
  let seconds = 0;
  let yaw = 0;
  let pitch = 0;
  let frame = 0;
  let lastTime;
  let drag;
  let activeShot;
  let cameraLocked = false;
  bindWalkPace(pace, paceValue);
  const referenceOptions = document.createElement('optgroup');
  referenceOptions.label = 'Online reference cameras';
  for (const shot of route.shots) {
    const option = document.createElement('option');
    option.value = shot.id;
    option.textContent = shot.label;
    (shot.sourceUrl ? referenceOptions : shotSelect).append(option);
  }
  if (referenceOptions.children.length) shotSelect.append(referenceOptions);

  slider.max = String(route.duration);
  slider.step = 'any';

  function endpointHeading(metres, heading) {
    const fromEdge = Math.min(metres, route.length - metres);
    if (!chooseHeading || fromEdge > 4) return heading;
    const preferred = chooseHeading(camera.position.toArray(), heading);
    const difference = preferred - heading;
    return heading + Math.atan2(Math.sin(difference), Math.cos(difference)) * (1 - fromEdge / 4);
  }

  function placeCamera() {
    const metres = seconds / route.duration * route.length;
    if (activeShot?.xz) camera.position.set(activeShot.xz[0], activeShot.eyeHeight ?? EYE_HEIGHT, activeShot.xz[1]);
    else route.at(metres, camera.position);
    let heading;
    if (activeShot) {
      heading = Math.PI - THREE.MathUtils.degToRad(activeShot.compassDegrees);
    } else {
      route.at(metres - 1.05, behind);
      route.at(metres + 2.15, ahead);
      direction.subVectors(ahead, behind);
      heading = endpointHeading(metres, Math.atan2(direction.x, direction.z) + (route.headingBias?.(metres) ?? 0)) + yaw;
    }
    const vertical = activeShot ? activeShot.pitch : pitch - 0.032;
    camera.lookAt(
      camera.position.x + Math.sin(heading),
      camera.position.y + Math.tan(vertical),
      camera.position.z + Math.cos(heading),
    );
    slider.value = String(seconds);
    const progress = `${Math.round(metres)} of ${Math.round(route.length)} metres`;
    slider.setAttribute('aria-valuetext', activeShot?.sourceUrl ? `Reference camera. Walk playback position ${progress}` : progress);
    distance.textContent = `${Math.round(metres)} / ${Math.round(route.length)} m`;
    const label = activeShot ? activeShot.label : route.stageAt(metres);
    if (stage.textContent !== label) stage.textContent = label;
    render();
  }

  function updateButton() {
    button.textContent = frame ? 'Pause' : seconds >= route.duration ? 'Replay' : 'Play';
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = undefined;
    updateButton();
  }

  function tick(now) {
    if (lastTime !== undefined) seconds = Math.min(route.duration, seconds + Math.min((now - lastTime) / 1000, 0.10) * pace.valueAsNumber);
    lastTime = now;
    placeCamera();
    if (seconds >= route.duration) pause();
    else frame = requestAnimationFrame(tick);
  }

  function setShot(id) {
    const nextShot = route.shots.find((shot) => shot.id === id);
    if (nextShot === activeShot) return;
    activeShot = nextShot;
    shotSelect.value = nextShot?.id ?? '';
    camera.fov = nextShot ? (nextShot.fov ?? REVIEW_FOV) : WALK_FOV;
    camera.updateProjectionMatrix();
    onShotChange(nextShot);
  }

  function goToShot(id) {
    const shot = route.shots.find((item) => item.id === id);
    pause();
    if (shot) seconds = shot.distance / route.length * route.duration;
    setShot(id);
    yaw = 0;
    pitch = 0;
    placeCamera();
    updateButton();
  }

  function restart() {
    pause();
    setShot('');
    seconds = 0;
    yaw = 0;
    pitch = 0;
    placeCamera();
    updateButton();
  }

  function play() {
    if (frame) return;
    setShot('');
    if (seconds >= route.duration) restart();
    frame = requestAnimationFrame(tick);
    updateButton();
  }

  function toggle() {
    if (frame) pause();
    else play();
  }

  function dragEnd(event) {
    if (drag?.id === event.pointerId) drag = undefined;
  }

  button.addEventListener('click', toggle);
  reset.addEventListener('click', restart);
  shotSelect.addEventListener('change', () => goToShot(shotSelect.value));
  slider.addEventListener('input', () => {
    pause();
    setShot('');
    seconds = Number(slider.value);
    placeCamera();
    updateButton();
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (!isActive() || cameraLocked || activeShot || !event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!isActive() || cameraLocked || activeShot || drag?.id !== event.pointerId) return;
    yaw += (event.clientX - drag.x) * 0.004;
    pitch = THREE.MathUtils.clamp(pitch + (event.clientY - drag.y) * 0.0035, -0.67, 0.55);
    drag.x = event.clientX;
    drag.y = event.clientY;
    placeCamera();
  });
  canvas.addEventListener('pointerup', dragEnd);
  canvas.addEventListener('pointercancel', dragEnd);
  canvas.addEventListener('lostpointercapture', dragEnd);
  canvas.addEventListener('keydown', (event) => {
    if (!isActive() || cameraLocked) return;
    if (event.code === 'Space') toggle();
    else if (event.key === 'Home') restart();
    else if (activeShot) return;
    else if (event.key === 'ArrowLeft') yaw += 0.10;
    else if (event.key === 'ArrowRight') yaw -= 0.10;
    else return;
    placeCamera();
    event.preventDefault();
  });

  function leave() {
    pause();
    setShot('');
  }

  return { goToShot, leave, pause, play, placeCamera, restart,
    setCameraLock(locked) {
      cameraLocked = locked;
      if (locked) {
        pause();
        drag = undefined;
      }
      button.disabled = reset.disabled = slider.disabled = shotSelect.disabled = locked;
    },
    get speed() { return frame ? WALK_SPEED * pace.valueAsNumber : 0; },
  };
}
