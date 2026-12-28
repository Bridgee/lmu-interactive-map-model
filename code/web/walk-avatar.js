import * as THREE from './vendor/three/three.module.min.js';
import { EYE_HEIGHT } from './walk.js?v=mascot-orbit';

const secondsUntilLook = 6_000;
const repeatLookAfter = 14_000;
const previewPoses = new Set(['Stand', 'Archive pose', 'Look around', 'Walk', 'Run']);
const orbitAngles = { front: 0, side: Math.PI / 2, back: Math.PI };
const clamp = THREE.MathUtils.clamp;

function soleAnchors(root) {
  const feet = new Map();
  const vertex = new THREE.Vector3();
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
    const soles = new Map(mesh.skeleton.bones.flatMap((bone, index) =>
      /Foot_[LR]$/i.test(bone.name) ? [[index, bone]] : []));
    for (let i = 0; i < position.count && soles.size; i++) {
      for (let j = 0; j < 4; j++) {
        const bone = soles.get(skinIndex.getComponent(i, j));
        if (!bone || skinWeight.getComponent(i, j) < .55) continue;
        if (!feet.has(bone)) feet.set(bone, []);
        feet.get(bone).push(mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld).clone());
        break;
      }
    }
  });
  const anchors = [];
  for (const [bone, points] of feet) {
    const low = points.reduce((minimum, point) => Math.min(minimum, point.y), Infinity);
    const sole = points.filter((point) => point.y <= low + .035);
    // Capture the front and back of each sole to account for slopes and treads.
    for (const sign of [-1, 1]) {
      const point = sole.reduce((edge, point) => sign * point.z > sign * edge.z ? point : edge);
      anchors.push({ bone, local: bone.worldToLocal(point.clone()) });
    }
  }
  return anchors;
}

export function makeWalkAvatar({ scene, eye, figures, cameraClearance, terrain, supportHeight, onState }) {
  const camera = eye.clone();
  const group = new THREE.Group();
  group.name = 'Walking mascot';
  group.userData.moves = true;
  group.visible = false;
  scene.add(group);
  const heading = new THREE.Vector3();
  const look = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const sole = new THREE.Vector3();
  const standingEye = new THREE.Vector3();
  let lastFrame = 0;
  let requested;
  let activeModel;
  let activeAction;
  let loadVersion = 0;
  let pending = false;
  let gait = null;
  let blendUntil = 0;
  let idleAt;
  let lookUntil = 0;
  let orbit;
  let bearing = 0;

  function resetIdle() {
    idleAt = undefined;
    lookUntil = 0;
  }

  function setOrbit(enabled) {
    if (enabled && !orbit) {
      eye.getWorldDirection(heading);
      orbit = { yaw: .65, pitch: .24, radius: 4.15, pose: 'Stand', bearing: Math.atan2(heading.x, heading.z) };
    }
    else if (!enabled) orbit = null;
    resetIdle();
  }

  function rotateOrbit(yaw, pitch) {
    if (!orbit) return;
    orbit.yaw += yaw;
    orbit.pitch = clamp(orbit.pitch + pitch, -.18, 1.13);
  }

  function zoomOrbit(delta) {
    if (orbit) orbit.radius = clamp(orbit.radius * Math.exp(delta), 2.1, 7.2);
  }

  function selectOrbitAngle(side) {
    if (orbit && Object.hasOwn(orbitAngles, side)) orbit.yaw = orbitAngles[side];
  }

  function selectOrbitPose(pose) {
    if (orbit && previewPoses.has(pose)) orbit.pose = pose;
  }

  function release(model) {
    model.mixer.stopAllAction();
    model.mixer.uncacheRoot(model.root);
    model.root.removeFromParent();
    const resources = new Set();
    model.root.traverse((item) => {
      if (!item.isMesh) return;
      if (item.isSkinnedMesh) resources.add(item.skeleton);
      resources.add(item.geometry);
      for (const material of [item.material].flat()) {
        resources.add(material);
        for (const texture of Object.values(material)) if (texture?.isTexture) resources.add(texture);
      }
    });
    for (const entry of resources) entry.dispose();
  }

  async function select(id) {
    if (requested === id && (pending || activeModel?.id === id || !id)) return;
    requested = id;
    const version = ++loadVersion;
    if (!id) return;
    const record = figures.find((figure) => figure.id === id);
    if (!record) return;
    pending = true;
    onState('Loading mascot…');
    try {
      const { GLTFLoader } = await import('./vendor/three/GLTFLoader.js');
      const { scene: root, animations } = await new GLTFLoader().loadAsync(
        new URL('../../' + record.asset + '?v=' + record.sha256.slice(0, 12), import.meta.url).href,
      );
      const mixer = new THREE.AnimationMixer(root);
      if (version !== loadVersion) {
        release({ root, mixer });
        return;
      }
      const clips = new Map(animations.map((clip) => [clip.name, clip]));
      const rest = clips.get('Stand') ?? clips.get('Archive pose');
      if (rest) {
        mixer.clipAction(rest).play();
        mixer.update(0);
      }
      root.traverse((item) => {
        if (item.isSkinnedMesh) item.skeleton.update();
      });
      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(root, true);
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 1.95 / bounds.getSize(new THREE.Vector3()).y;
      if (!Number.isFinite(scale) || scale <= 0) {
        release({ root, mixer });
        throw new Error('Mascot model has no usable height');
      }
      root.scale.multiplyScalar(scale);
      root.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z).multiplyScalar(scale));
      root.updateMatrixWorld(true);
      const anchors = soleAnchors(root);
      if (activeModel) release(activeModel);
      group.add(root);
      gait = null;
      blendUntil = 0;
      resetIdle();
      activeModel = { id, root, mixer, clips, anchors };
      activeAction = rest ? mixer.clipAction(rest) : null;
      pending = false;
      onState('');
    } catch (error) {
      if (version !== loadVersion) return;
      pending = false;
      console.warn('Could not load walking mascot', record.id, error);
      onState('Mascot unavailable. Select it again to retry.');
    }
  }

  function animate(now, speed, pace) {
    const { clips, mixer } = activeModel;
    const locomotion = mascotGait(speed, pace);
    let { name, rate } = locomotion;
    if (orbit) {
      name = orbit.pose;
      rate = 1;
    } else if (name !== 'Stand') resetIdle();
    else if (now < lookUntil) name = 'Look around';
    else {
      idleAt ??= now + secondsUntilLook;
      if (now >= idleAt && clips.has('Look around')) {
        name = 'Look around';
        lookUntil = now + clips.get(name).duration * 1000;
        idleAt = lookUntil + repeatLookAfter;
      }
    }
    gait = name;
    const clip = clips.get(name) ?? clips.get('Archive pose');
    if (clip && activeAction?.getClip() !== clip) {
      activeAction?.fadeOut(.15);
      activeAction = mixer.clipAction(clip).reset().fadeIn(.15).play();
      if (name === 'Look around' && !orbit) {
        activeAction.setLoop(THREE.LoopOnce, 1);
        activeAction.clampWhenFinished = true;
      } else {
        activeAction.setLoop(THREE.LoopRepeat, Infinity);
        activeAction.clampWhenFinished = false;
      }
      blendUntil = now + 230;
    }
    const dt = clamp((now - lastFrame) / 1000, 0, .10);
    lastFrame = now;
    activeAction?.setEffectiveTimeScale(rate);
    mixer.update(dt);
  }

  function frame(enabled, now, speed, pace) {
    group.visible = false;
    if (!enabled || !activeModel) {
      gait = null;
      blendUntil = 0;
      resetIdle();
      return eye;
    }
    eye.getWorldDirection(heading);
    const pitch = heading.y;
    bearing = Math.atan2(heading.x, heading.z);
    heading.y = 0;
    heading.normalize();
    const nominalFloor = eye.position.y - EYE_HEIGHT;
    const floor = supportHeight?.(eye.position.x, eye.position.z, nominalFloor) ?? nominalFloor;
    group.position.set(eye.position.x, floor, eye.position.z);
    group.rotation.y = orbit?.bearing ?? bearing;
    animate(now, speed, pace);
    if (supportHeight) {
      group.updateMatrixWorld(true);
      let correction = .012;
      for (const { bone, local } of activeModel.anchors) {
        bone.localToWorld(sole.copy(local));
        const underSole = supportHeight(sole.x, sole.z, floor);
        if (underSole !== null && underSole !== undefined) correction = Math.max(correction, underSole + .012 - sole.y);
      }
      group.position.y += Math.min(.31, correction);
    }
    standingEye.copy(group.position).addScaledVector(up, EYE_HEIGHT);

    if (orbit) {
      look.copy(standingEye).addScaledVector(up, -.42);
      const angle = orbit.bearing + orbit.yaw;
      const horizontal = orbit.radius * Math.cos(orbit.pitch);
      desired.set(look.x + Math.sin(angle) * horizontal, look.y + orbit.radius * Math.sin(orbit.pitch),
        look.z + Math.cos(angle) * horizontal);
    } else {
      look.copy(standingEye).addScaledVector(up, .44);
      desired.copy(look).addScaledVector(heading, -4.3).addScaledVector(up, 1);
    }
    desired.y = Math.max(desired.y, (terrain?.heightAt(desired.x, desired.z) ?? -Infinity) + .42);
    const span = desired.distanceTo(look);
    const room = cameraClearance?.(look, desired) ?? span;
    if (room < (orbit ? .95 : 1.65)) {
      gait = null;
      blendUntil = 0;
      resetIdle();
      return eye;
    }

    group.visible = true;
    camera.copy(eye);
    camera.position.copy(look).lerp(desired, Math.min(1, (room - .22) / span));
    if (!orbit) {
      look.copy(standingEye).addScaledVector(heading, .95);
      look.y += 3.3 * pitch - .48;
    }
    camera.lookAt(look);
    return camera;
  }

  function nextFrameDelay(now) {
    if (!group.visible) return undefined;
    if (now < blendUntil || gait === 'Look around' || (orbit && ['Walk', 'Run'].includes(orbit.pose))) return 32;
    if (!orbit && idleAt !== undefined && activeModel.clips.has('Look around')) return Math.max(0, idleAt - now);
    return undefined;
  }

  return { select, frame, nextFrameDelay, setOrbit, rotateOrbit, zoomOrbit, selectOrbitAngle, selectOrbitPose,
    get ready() { return Boolean(activeModel && activeModel.id === requested) && !pending; },
    get gait() { return gait; },
    // The figure on screen. It stays the old one until a new one has loaded.
    get figure() { return activeModel?.id ?? null; },
  };
}

export function mascotGait(speed, pace = 1) {
  if (speed < .12) return { name: 'Stand', rate: 1 };
  const running = pace > 8;
  const rate = clamp(speed / (running ? 3.2 : 1.5), .65, 3.1);
  return { name: running ? 'Run' : 'Walk', rate };
}
