import { campusRoadScope } from './campus-road-scope.js';

const restricted = new Set(['no', 'private', 'customers', 'permit', 'residents', 'destination']);
const forwardOnly = new Set(['yes', '1', 'true']);
export const direction = (oneway) => oneway === '-1' ? -1 : forwardOnly.has(oneway) ? 1 : 0;

function hasSegment(segments, left, right) {
  return segments?.some(([a, b]) => (a === left && b === right) || (a === right && b === left)) ?? false;
}

export function isOutdoorSegment(way, left, right) {
  return !hasSegment(way.indoor_segments, left, right);
}

export function hasModeledStairs(way, left, right) {
  return hasSegment(way.modeled_stair_segments, left, right);
}

// The OSM land-use polygon can extend behind a residential fence. Test
// actual barriers after clipping, leaving the gaps at the two campus entries.
function barrierCrossing(lines) {
  const walls=[];
  for(const line of lines??[]) for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1], [u,v]=line[i];
    walls.push({x,z,dx:u-x,dz:v-z,lo:Math.min(x,u),hi:Math.max(x,u),top:Math.min(z,v),bottom:Math.max(z,v)});
  }
  return ([x,z],[u,v])=>{
    const lo=Math.min(x,u),hi=Math.max(x,u),top=Math.min(z,v),bottom=Math.max(z,v);
    for(const b of walls) {
      if(hi<b.lo||lo>b.hi||top>b.bottom||bottom<b.top) continue;
      const dx=u-x,dz=v-z,det=dx*b.dz-dz*b.dx;
      if(Math.abs(det)<1e-9) continue;
      const t=((b.x-x)*b.dz-(b.z-z)*b.dx)/det;
      const s=((b.x-x)*dz-(b.z-z)*dx)/det;
      if(t>=0 && t<=1 && s>=0 && s<=1) return true;
    }
    return false;
  };
}

// Visitor routes leave out the entries that need LMU access. The road is there all the same: allDrives keeps
// those pieces, for the map layers and the lane network.
export function campusNetwork(data, mode, { avoidSteps = false, allDrives = false } = {}) {
  const driving = mode === 'drive';
  const points = new Map();
  const edges = new Map();
  const controlsByNode = new Map((data.traffic_controls ?? [])
    .map((item) => [Number(item.id.split('/')[1]), item]));
  const blockedArcs = new Set(driving && !allDrives ? (data.visitor_excluded_segments ?? [])
    .map(({ way, from, to }) => `${way}:${from}:${to}`) : []);
  const arc = (way, from, to) => `${way}:${from}:${to}`;
  const scope = campusRoadScope(data.campus_boundary);
  const crossesBarrier = barrierCrossing(data.perimeterBarriers);
  const [west, north, east, south] = data.view_bbox_xz_m;
  const within = ([x, z]) => x >= west && x <= east && z >= north && z <= south;
  for (const way of data.highways) {
    const keep = (_, i) => !(driving && way.walk_only_nodes?.includes(way.osm_node_ids[i]));
    const line = way.centerline_xz_m.filter(keep), ids = way.osm_node_ids.filter(keep);
    if (driving ? !way.vehicle_candidate || restricted.has(way.vehicle_access ?? way.access)
      : (!way.pedestrian_candidate && !way.shared_parking_access) || restricted.has(way.foot ?? way.access)) continue;
    if (!driving && way.excluded_from_walk_routing) continue;
    const stairway = way.highway === 'steps';
    if (!driving && avoidSteps && stairway) continue;
    const permitted = direction(driving ? way.oneway : way.oneway_foot);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const [left, right] = [ids[i - 1], ids[i]];
      if (left === right) continue;
      if (!driving && !isOutdoorSegment(way, left, right)) continue;
      const steps = stairway || (!driving && hasModeledStairs(way, left, right));
      if (!driving && avoidSteps && steps) continue;
      for (const [index, [from, to]] of scope.segments(a, b).entries()) {
        const metres = Math.hypot(to[0] - from[0], to[1] - from[1]);
        if (metres < 0.001 || !within(from) || !within(to) || crossesBarrier(from,to)) continue;
        const cut = `campus-edge/${way.id}/${i}/${index}`;
        const start = from === a ? left : `${cut}/from`;
        const end = to === b ? right : `${cut}/to`;
        for (const [id, point] of [[start, from], [end, to]]) {
          // A reused node would silently teleport across unrelated walkways.
          const known = points.get(id);
          if (known && Math.hypot(known[0] - point[0], known[1] - point[1]) > 0.03) {
            throw new Error(`Conflicting coordinates for ${mode} node ${id} on ${way.id}: ${known} / ${point}`);
          }
          points.set(id, point);
          if (!edges.has(id)) edges.set(id, []);
        }
        const crossing = way.footway === 'crossing';
        // Prefer dedicated paths while keeping shared aisles available at parking destinations.
        const cost = !driving && way.shared_parking_access ? metres * 1.5 : metres;
        const segment = { way: way.id, metres, cost, steps, crossing, road: way.name };
        if (permitted >= 0 && !blockedArcs.has(arc(way.id, left, right))) {
          edges.get(start).push({ node: end, ...segment, direction: 'forward' });
        }
        if (permitted <= 0 && !blockedArcs.has(arc(way.id, right, left))) {
          edges.get(end).push({ node: start, ...segment, direction: 'backward' });
        }
      }
    }
  }
  return { points, edges, controlsByNode, driving, restrictions: driving ? data.turn_restrictions ?? [] : [] };
}

export function directedEdgeId(mode, way, from, to) {
  return `${mode}/${way}/${from}>${to}`;
}

export function blocksThroughTraffic(network, node) {
  const control = network.controlsByNode?.get(node);
  return control && restricted.has((network.driving ? control.vehicle_access : control.foot) ?? control.access);
}

export function permittedVehicleTurn(restrictions, current, next) {
  return next.node !== current.prior && permittedTurn(restrictions, current, next);
}

export function permittedTurn(restrictions, current, next) {
  if (!current.way) return true;
  return !restrictions.some((rule) => {
    const matches = rule.via_node !== null
      ? current.node === rule.via_node && current.way === rule.from
      : current.way === rule.via_way && current.approach === rule.from && next.way !== rule.via_way;
    if (!matches) return false;
    if (rule.kind.startsWith('only_')) return next.way !== rule.to;
    if (rule.kind === 'no_u_turn' && rule.from === rule.to) return next.node === current.prior;
    return next.way === rule.to && rule.kind.startsWith('no_');
  });
}

// Only directional tags relative to a mapped way can be compared with a route
// edge. Cardinal sign bearings and unsurveyed priorities stay as map evidence.
function routeControls(network, steps) {
  if (!network.driving) return [];
  const found = new Map();
  for (const { node, direction } of steps) {
    const item = network.controlsByNode?.get(node);
    if (!item || !['stop', 'give_way', 'traffic_signals', 'gate', 'lift_gate'].includes(item.control)) continue;
    if (!item.direction || item.direction === 'both' || item.direction === direction) found.set(item.id, item);
  }
  return [...found.values()];
}

export function findCampusRoute(network, from, to, { allowTransition } = {}) {
  if (from === to || !network.edges.has(from) || !network.points.has(to)) return null;
  const startingPoint = { node: from, total: 0 };
  const key = (step) => network.driving ? [step.node, step.way, step.prior, step.approach].join('/') : step.node;
  const distance = new Map([[key(startingPoint), 0]]);
  const pending = [startingPoint];
  while (pending.length) {
    let best = 0;
    for (let i = 1; i < pending.length; i++) {
      if (pending[i].total < pending[best].total) best = i;
    }
    const [current] = pending.splice(best, 1);
    if (distance.get(key(current)) !== current.total) continue;
    if (current.node === to) {
      const steps = [];
      for (let entry = current; entry.parent; entry = entry.parent) steps.push(entry);
      steps.reverse();
      return {
        points: [network.points.get(from), ...steps.map(({ node }) => network.points.get(node))],
        edges: steps.map(({ node, prior, way, metres, steps: stairs, crossing, road, direction }) =>
          ({ node, from: prior, way, metres, stairs, crossing, road, direction })),
        controls: routeControls(network, steps),
        metres: steps.reduce((total, step) => total + step.metres, 0),
      };
    }
    if (current.parent && blocksThroughTraffic(network, current.node)) continue;
    for (const edge of network.edges.get(current.node) ?? []) {
      if (network.driving && !permittedVehicleTurn(network.restrictions, current, edge)) continue;
      if (allowTransition && current.parent && !allowTransition(current, edge)) continue;
      const cost = current.total + (edge.cost ?? edge.metres);
      const step = { ...edge, parent: current, prior: current.node,
        approach: edge.way === current.way ? current.approach : current.way, total: cost };
      const id = key(step);
      if (cost < (distance.get(id) ?? Infinity)) {
        distance.set(id, cost);
        pending.push(step);
      }
    }
  }
  return null;
}
