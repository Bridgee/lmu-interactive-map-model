import { bindWalkPace, EYE_HEIGHT, WALK_FOV } from './walk.js?v=mascot-orbit';
import { findCampusRoute } from './campus-routing.js?v=b7a';

export const EXPLORE_EYE_HEIGHT = EYE_HEIGHT;
export const EXPLORE_SPEED = 1.55;
export const effectiveWalkPace = (pace, shift) => Math.min(20, pace * (shift ? 2 : 1));
const waypointTolerance = .001;
const transitionTolerance = .85;
const joinReach = 18;
const edgeMessage = 'Path blocked. Try the open ground beside it.';

const clamp = (value, from, to) => Math.min(Math.max(value, from), to);

// Direction and speed are camera-relative. Clamp radially so a diagonal
// cannot exceed Quick walk. The neutral centre tolerates a resting thumb.
export function joystickInput(dx, dy, radius) {
  const distance = Math.hypot(dx, dy);
  const travel = Math.min(distance / radius, 1);
  const speed = Math.max(0, (travel - .14) / .86);
  const unitX = distance ? dx / distance : 0;
  const unitY = distance ? dy / distance : 0;
  return {
    side: unitX * speed, ahead: -unitY * speed,
    x: unitX * travel * radius, y: unitY * travel * radius,
  };
}

function bindJoystick(pad, enabled, schedule) {
  const base = pad.querySelector('.walk-joystick');
  let contact;
  const input = {side: 0, ahead: 0, reset};
  function move(e) {
    if (contact?.id !== e.pointerId) return;
    const v = joystickInput(e.clientX - contact.x, e.clientY - contact.y, contact.radius);
    input.side = v.side;
    input.ahead = v.ahead;
    base.style.setProperty('--dx', v.x+'px');
    base.style.setProperty('--dy', v.y+'px');
    if (v.side || v.ahead) schedule();
  }
  function reset() {
    if (!contact) return;
    const {id} = contact;
    contact = undefined;
    input.side = input.ahead = 0;
    base.removeAttribute('data-held');
    base.style.removeProperty('--dx');
    base.style.removeProperty('--dy');
    if (base.hasPointerCapture(id)) base.releasePointerCapture(id);
  }
  base.addEventListener('pointerdown', e => {
    if (!enabled() || contact || e.button !== 0) return;
    e.preventDefault();
    const box = base.getBoundingClientRect();
    base.setPointerCapture(e.pointerId);
    contact = {id: e.pointerId, x: box.left + box.width/2, y: box.top + box.height/2,
               radius: box.width * .30};
    base.setAttribute('data-held', '');
    move(e);
  });
  base.addEventListener('contextmenu', e => e.preventDefault());
  base.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    base.addEventListener(type, e => { if (contact?.id === e.pointerId) reset(); });
  }
  window.addEventListener('resize', reset);
  // An options panel can hide the pad without a pointerup.
  new ResizeObserver(() => { if (!base.clientWidth) reset(); }).observe(base);
  return input;
}

// Destination walks share the outdoor, direction-aware route graph and its elevation profiles.
export function makePathWalker(network, heightAt) {
  const segments = new Map();
  for (const [from, edges] of network.edges) {
    segments.set(from, edges.map((edge) => {
      const a = network.points.get(from);
      const b = network.points.get(edge.node);
      return {
        ...edge, from, a,
        dx: (b[0] - a[0]) / edge.metres,
        dz: (b[1] - a[1]) / edge.metres,
      };
    }));
  }
  let segment;
  let distance = 0;
  let itinerary = [];

  function position(edge = segment, at = distance) {
    const x = edge.a[0] + edge.dx * at;
    const z = edge.a[1] + edge.dz * at;
    return [x, heightAt(edge.way, x, z) + EXPLORE_EYE_HEIGHT, z];
  }

  function nearest(x, y, z, canJoin, accept = () => true) {
    itinerary = [];
    segment = undefined;
    const candidates = [];
    for (const edges of segments.values()) {
      for (const edge of edges) {
        const offset = clamp((x - edge.a[0]) * edge.dx + (z - edge.a[1]) * edge.dz, 0, edge.metres);
        const [u, v, w] = position(edge, offset);
        const difference = (u - x) ** 2 + (v - y) ** 2 + (w - z) ** 2;
        if (!canJoin || difference <= joinReach ** 2) candidates.push({ edge, offset, difference, point:[u,v,w] });
      }
    }
    candidates.sort((a,b)=>a.difference-b.difference);
    for (const candidate of candidates) {
      if (canJoin && !canJoin(candidate.point)) continue;
      segment = candidate.edge;
      distance = candidate.offset;
      if (segment.metres - distance < waypointTolerance) {
        const arrived = segment;
        const previousY = position()[1];
        const reachable = (segments.get(arrived.node) ?? [])
          .filter((edge) => Math.abs(position(edge, 0)[1] - previousY) < transitionTolerance);
        const onward = reachable.find((edge) => edge.node !== arrived.from) ?? reachable[0];
        if (onward && (!canJoin || canJoin(position(onward, 0)))) {
          segment = onward;
          distance = 0;
        }
      }
      if (accept()) return position();
    }
    segment = undefined;
    return null;
  }

  function reverse(edge) {
    return segments.get(edge.node)?.find((candidate) => candidate.node === edge.from && candidate.way === edge.way);
  }

  function connected(previous, next, at = previous.metres) {
    return Math.abs(position(previous, at)[1] - position(next, 0)[1]) < transitionTolerance;
  }

  function step(x, z, metres) {
    if (!segment) return null;
    while (metres > waypointTolerance) {
      let direction = segment.dx * x + segment.dz * z;
      const atStart = distance < waypointTolerance;
      if (atStart || segment.metres - distance < waypointTolerance) {
        const node = atStart ? segment.from : segment.node;
        const options = (segments.get(node) ?? []).filter((edge) => connected(segment, edge, distance));
        const best = options.reduce((selected, edge) => {
          const alignment = edge.dx * x + edge.dz * z;
          return alignment > selected.score ? { edge, score: alignment } : selected;
        }, { score: .22 });
        if (!best.edge) break;
        segment = best.edge;
        distance = 0;
        direction = best.score;
      }
      if (Math.abs(direction) <= .22 || (direction < 0 && !reverse(segment))) break;
      const remaining = direction > 0 ? segment.metres - distance : distance;
      const used = Math.min(metres, remaining / Math.abs(direction));
      if (used < waypointTolerance) break;
      distance = clamp(distance + used * direction, 0, segment.metres);
      metres -= used;
    }
    return position();
  }

  function routeTo(destination) {
    if (!segment) return null;
    const candidates = [{ edge: segment, offset: distance }];
    const back = reverse(segment);
    if (back) candidates.push({ edge: back, offset: segment.metres - distance });
    if (!back && distance < waypointTolerance) candidates.push({ edge: null, offset: 0 });
    let best;
    for (const { edge, offset } of candidates) {
      const start = edge?.node ?? segment.from;
      const path = start === destination ? { edges: [] } : findCampusRoute(network, start, destination);
      if (!path) continue;
      let from = start;
      let last = edge;
      const remaining = edge ? edge.metres - offset : 0;
      const legs = remaining > waypointTolerance ? [{ edge, offset }] : [];
      let cost = edge ? remaining * (edge.cost ?? edge.metres) / edge.metres : 0;
      let valid = true;
      for (const move of path.edges) {
        const next = segments.get(from).find(({ way, node }) => move.way === way && move.node === node);
        if (!next || (last ? !connected(last, next) : !connected(segment, next, distance))) {
          valid = false;
          break;
        }
        legs.push({ edge: next, offset: 0 });
        cost += next.cost ?? next.metres;
        last = next;
        from = move.node;
      }
      if (valid && (!best || cost < best.cost)) best = { legs, cost };
    }
    if (!best) return null;
    itinerary = best.legs;
    const current = position();
    return { arrived: !itinerary.length, points: [[current[0], current[2]], ...itinerary.map(({ edge }) => network.points.get(edge.node))] };
  }

  function advanceRoute(metres, canFollow) {
    let point=position();
    while (itinerary.length && metres > waypointTolerance) {
      const leg = itinerary[0];
      // Inspect the swept path during destination walks as well as manual movement.
      const advance = Math.min(metres, leg.edge.metres - leg.offset, canFollow ? .22 : Infinity);
      const next = position(leg.edge,leg.offset+advance);
      if (canFollow && !canFollow(point,next)) return {point,blocked:true};
      segment = leg.edge;
      leg.offset += advance;
      distance = leg.offset;
      metres -= advance;
      point = next;
      if (segment.metres - distance < waypointTolerance) itinerary.shift();
    }
    return { point, arrived: !itinerary.length };
  }

  return {
    nearest, step, routeTo, advanceRoute,
    clearRoute() { itinerary = []; },
    get segment() { return segment; },
    get heading() { return segment ? Math.atan2(segment.dx, segment.dz) : Math.PI; },
  };
}

export function bindCampusExplore({ canvas, panel, movementPad, label, camera, network, endpoints, heightAt, freeWalk, render, onExit, chooseHeading }) {
  const walker = makePathWalker(network, heightAt);
  const handledKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
  const held = new Set();
  const padPointers = new Map();
  const stick = bindJoystick(movementPad, () => active && !cameraLocked, schedule);
  const moving = () => held.size > 0 || padPointers.size > 0 || !!(stick.ahead || stick.side);
  let active = false;
  let cameraLocked = false;
  let yaw = Math.PI;
  let pitch = -0.035;
  let frame;
  let previous;
  let drag;
  let destination;
  let navigationLine = null;
  let motionSpeed = 0;
  let startingPose;
  const choose = panel.querySelector('#explore-destination');
  const go = panel.querySelector('#explore-go');
  const pace = panel.querySelector('#explore-pace');
  const paceValue = panel.querySelector('#explore-pace-value');
  bindWalkPace(pace, paceValue);
  const status = panel.querySelector('#explore-status');
  const control = panel.querySelector('#movement-control');
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (coarse || navigator.maxTouchPoints > 0) {
    const key = 'lmu.freeWalk.movement';
    let choice;
    try { choice = localStorage.getItem(key); } catch { /* Storage is optional. */ }
    control.value = ['joystick', 'arrows'].includes(choice) ? choice : coarse ? 'joystick' : 'arrows';
    control.closest('label').hidden = false;
    function updateControl() {
      const joystick = control.value === 'joystick';
      movementPad.toggleAttribute('data-joystick', joystick);
      panel.querySelector('#explore-help').textContent = joystick
        ? 'Push farther to walk faster · Drag the map to look'
        : 'Hold arrows to move or turn · Drag the map to look';
    }
    control.addEventListener('change', () => {
      resetKeys();
      updateControl();
      try { localStorage.setItem(key, control.value); } catch { /* Keep the session choice. */ }
    });
    updateControl();
  }
  for (const endpoint of [...endpoints].sort((a, b) => a.label.localeCompare(b.label))) {
    choose.add(new Option(endpoint.label, endpoint.id));
  }

  function cancelRoute(message = '') {
    walker.clearRoute();
    destination = undefined;
    navigationLine = null;
    motionSpeed = 0;
    status.textContent = message;
    go.textContent = 'Walk there';
    go.disabled = !choose.value;
    label.textContent = 'Free exploration';
    if (active) render();
  }

  function schedule() {
    if (frame !== undefined) return;
    previous = undefined;
    frame = requestAnimationFrame(tick);
  }

  function walkTo(id) {
    const endpoint = endpoints.find((record) => record.id === id);
    if (!active || cameraLocked || !endpoint) return;
    choose.value = id;
    cancelRoute();
    const origin = camera.position.toArray();
    let result;
    const join = walker.nearest(...origin, (point) => freeWalk.canJoin(origin, point), () => {
      result = walker.routeTo(endpoint.end_node ?? endpoint.node);
      return Boolean(result);
    });
    const start = join && freeWalk.routePosition(join);
    if (!start) {
      cancelRoute('No reachable mapped route from here.');
      return;
    }
    if (result.arrived) {
      yaw = chooseHeading?.(start, yaw) ?? yaw;
      apply(start);
      status.textContent = 'Arrived at ' + endpoint.label;
      return;
    }
    yaw = chooseHeading?.(start, walker.heading) ?? walker.heading;
    destination = endpoint;
    navigationLine = result.points;
    status.textContent = 'Walking to ' + endpoint.label;
    go.textContent = 'Stop route';
    apply(start);
    schedule();
  }

  choose.addEventListener('change', () => {
    if (destination) cancelRoute('Route stopped.');
    go.disabled = !choose.value;
  });
  go.addEventListener('click', () => {
    if (destination) cancelRoute('Route stopped.');
    else walkTo(choose.value);
    canvas.focus({ preventScroll: true });
  });

  panel.querySelector('#explore-return').addEventListener('click', () => {
    if (!active || cameraLocked || !startingPose) return;
    cancelRoute('Returned to the start of this walk.');
    resetKeys();
    ({ yaw, pitch } = startingPose);
    apply(startingPose.point);
    canvas.focus({ preventScroll: true });
  });

  function apply(point) {
    camera.position.set(...point);
    camera.lookAt(point[0] + Math.sin(yaw), point[1] + Math.tan(pitch), point[2] + Math.cos(yaw));
    const edge = destination ? walker.segment : null;
    const street = destination
      ? edge?.road || (edge?.steps ? 'Mapped steps' : 'Mapped campus path')
      : 'Free exploration';
    if (label.textContent !== street) label.textContent = street;
    render();
  }

  const currentPace = () => effectiveWalkPace(pace.valueAsNumber, held.has('ShiftLeft') || held.has('ShiftRight'));
  function showPace() {
    const label = currentPace() + '×';
    if (paceValue.value !== label) paceValue.value = label;
  }
  pace.addEventListener('input', showPace);

  function advance(dt) {
    const activeKey = (...codes) => codes.some(code => held.has(code) || [...padPointers.values()].includes(code));
    const turn = Number(activeKey('ArrowLeft')) - Number(activeKey('ArrowRight'));
    yaw += turn * 1.45 * dt;
    const ahead = Number(activeKey('KeyW', 'ArrowUp')) - Number(activeKey('KeyS', 'ArrowDown')) + stick.ahead;
    const side = Number(activeKey('KeyD')) - Number(activeKey('KeyA')) + stick.side;
    const magnitude = Math.hypot(ahead, side);
    const rate = currentPace();
    const speed = EXPLORE_SPEED * rate;
    motionSpeed = 0;
    if (destination && !magnitude && !turn) {
      const { x, z } = camera.position;
      const { point, arrived, blocked } = walker.advanceRoute(dt * speed, freeWalk.canFollow);
      const supported = freeWalk.routePosition(point);
      if (!supported) {
        cancelRoute('This route reaches a blocked area.');
        return;
      }
      const difference = walker.heading - yaw;
      yaw += Math.atan2(Math.sin(difference), Math.cos(difference)) * (1 - Math.exp(-dt * 8 * Math.sqrt(rate)));
      pitch *= Math.exp(-dt * 4);
      if (blocked) cancelRoute('This route reaches a blocked area.');
      else if (arrived) {
        yaw = chooseHeading?.(supported, yaw) ?? yaw;
        cancelRoute('Arrived at ' + destination.label);
      }
      if (destination) motionSpeed = Math.hypot(supported[0] - x, supported[2] - z) / dt;
      apply(supported);
      return;
    }
    if (destination && (magnitude || turn)) cancelRoute('Route stopped.');
    if (!magnitude) {
      if (turn) apply(camera.position.toArray());
      return;
    }
    const x = (Math.sin(yaw) * ahead - Math.cos(yaw) * side) / magnitude;
    const z = (Math.cos(yaw) * ahead + Math.sin(yaw) * side) / magnitude;
    const position=camera.position.toArray();
    const stride = dt * speed * Math.min(1, magnitude);
    const next = freeWalk.move(position, x, z, stride);
    const distance=Math.hypot(next[0]-position[0],next[2]-position[2]);
    motionSpeed = distance / dt;
    const message = distance < Math.min(.005, stride * .25) ? edgeMessage : '';
    if (status.textContent !== message) status.textContent = message;
    apply(next);
  }

  function tick(now) {
    frame = undefined;
    if (!active || cameraLocked) return;
    if (!moving() && !destination) {
      render();
      return;
    }
    advance(previous === undefined ? 0.016 : Math.min(0.06, (now - previous) / 1000));
    previous = now;
    if (moving() || destination) frame = requestAnimationFrame(tick);
  }

  function press(code) {
    held.add(code);
    showPace();
    schedule();
  }

  function resetKeys() {
    held.clear();
    padPointers.clear();
    stick.reset();
    for (const button of movementPad.querySelectorAll('[data-held]')) button.removeAttribute('data-held');
    showPace();
    if (!destination) {
      cancelAnimationFrame(frame);
      frame = previous = undefined;
      if (active) render();
    }
    drag = undefined;
  }

  canvas.addEventListener('keydown', (event) => {
    if (!active || cameraLocked) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      if (destination) cancelRoute('Route stopped.');
      else onExit();
    } else if (handledKeys.has(event.code)) {
      event.preventDefault();
      press(event.code);
    }
  });
  window.addEventListener('keyup', ({ code }) => {
    if (held.delete(code)) showPace();
  });
  window.addEventListener('blur', () => {
    if (destination) cancelRoute('Route stopped.');
    resetKeys();
  });
  canvas.addEventListener('blur', resetKeys);
  canvas.addEventListener('pointerdown', (event) => {
    // The primary touch may already be holding the movement pad. The first
    // pointer on the canvas owns look until that particular pointer leaves.
    if (!active || cameraLocked || drag || event.button !== 0) return;
    if (event.pointerType === 'touch') event.preventDefault();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!active || cameraLocked || drag?.id !== event.pointerId) return;
    if (event.clientX === drag.x && event.clientY === drag.y) return;
    if (destination) cancelRoute('Route stopped.');
    yaw += (event.clientX - drag.x) * 0.004;
    pitch = clamp(pitch + (event.clientY - drag.y) * 0.0035, -0.64, 0.58);
    drag.x = event.clientX;
    drag.y = event.clientY;
    apply(camera.position.toArray());
  });
  const releaseEvents = ['pointerup','pointercancel','lostpointercapture'];
  for (const type of releaseEvents) canvas.addEventListener(type, event => {
    if (event.pointerId === drag?.id) drag = undefined;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetKeys();
  });

  for (const button of movementPad.querySelectorAll('[data-explore-key]')) {
    const code = button.dataset.exploreKey;
    button.addEventListener('pointerdown', (event) => {
      if (!active || cameraLocked || event.button !== 0) return;
      // Keep focus on the walk canvas so its blur handler does not release this direction.
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      padPointers.set(event.pointerId, code);
      // Native :active can end before a captured touch is released.
      button.setAttribute('data-held', '');
      schedule();
    });
    for (const type of releaseEvents) button.addEventListener(type, event => {
      padPointers.delete(event.pointerId);
      if (![...padPointers.values()].includes(code)) button.removeAttribute('data-held');
    });
    button.addEventListener('click', ({ detail }) => {
      if (detail || !active || cameraLocked || held.has(code)) return;
      held.add(code);
      advance(0.31);
      held.delete(code);
    });
  }

  return {
    get active() { return active; },
    setCameraLock(locked) {
      cameraLocked = locked;
      if (locked && destination) cancelRoute('Route stopped for the mascot camera.');
      resetKeys();
      choose.disabled = locked;
      go.disabled = locked || !choose.value;
      panel.querySelector('#explore-return').disabled = locked;
      for (const button of movementPad.querySelectorAll('[data-explore-key]')) button.disabled = locked;
    },
    get navigationLine() { return navigationLine; },
    get speed() { return frame === undefined ? 0 : motionSpeed; },
    get pace() { return currentPace(); },
    chooseDestination(id) {
      if (!active || destination) return;
      choose.value = endpoints.some((endpoint) => endpoint.id === id) ? id : '';
      go.disabled = !choose.value;
    },
    start(position, heading) {
      const point = freeWalk.start(position);
      if (!point) return false;
      active = true;
      pitch = -.035;
      yaw = chooseHeading?.(point, heading) ?? heading;
      startingPose = { point, yaw, pitch };
      camera.fov = WALK_FOV;
      camera.updateProjectionMatrix();
      panel.hidden = false;
      apply(point);
      return true;
    },
    stop() {
      cancelRoute();
      resetKeys();
      active = false;
      panel.hidden = true;
    },
  };
}
