import * as THREE from './vendor/three/three.module.min.js';
import { regentsFanProfile } from './campus-central.js?v=b8a';
import { mappedStairProfile } from './campus-stairs.js?v=garden-steps';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { campusNetwork, directedEdgeId, direction, hasModeledStairs, isOutdoorSegment } from './campus-routing.js?v=b7a';
import { tintRing } from './campus-fields.js?v=b8a';
import { campusRoadScope } from './campus-road-scope.js';
import { clipSegment } from './model.js?v=b9a';
import { groundKind, groundMaterial, mappedGroundKind, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';
import { LAYER_CLEARANCE, corridorLayerId, keepAboveGround, trafficLayerId } from './campus-map-layers.js?v=b7a';
import { drawLanes, laneMiddle } from './campus-lanes.js?v=b7a';
import { buildElevatedWalks } from './campus-bridge.js?v=b8a';

const signTypes = {
  stop: { shape: 8, color: 0x9b3039, text: 'STOP', caption: 'Stop' },
  crossing: { shape: 4, color: 0x236470, text: 'X', caption: 'Crossing' },
  traffic_signals: { shape: 4, color: 0x63447d, text: '●', caption: 'Traffic signals' },
  give_way: { shape: 3, color: 0xb33b3f, text: 'YIELD', caption: 'Yield' },
  roundabout: { shape: 24, color: 0x395c64, text: '↺', caption: 'Roundabout' },
  gate: { shape: 4, color: 0x70501f, text: '▬', caption: 'Gate' },
  lift_gate: { shape: 4, color: 0x70501f, text: '▬', caption: 'Lift gate' },
  bollard: { shape: 4, color: 0x70501f, text: '•', caption: 'Bollard' },
  do_not_enter: { shape: 24, color: 0xa32b38, text: '▬', caption: 'Do Not Enter' },
  stop_line: { shape: 4, color: 0x55504b, text: '—', caption: 'Stop line' },
  priority_review: { shape: 24, color: 0x89521d, text: '?', caption: 'Traffic priority review' },
  all_way_stop: { shape: 24, color: 0x9b3039, text: 'ALL', caption: 'All-way stop' },
  side_stop: { shape: 24, color: 0x2f5d46, text: '1st', caption: 'Side road stops' },
  roundabout_rule: { shape: 24, color: 0x395c64, text: '↺', caption: 'Ring goes first' },
  right_hand: { shape: 24, color: 0x8a6a1f, text: '→', caption: 'No sign: first to arrive, then the right' },
  turn_order: { shape: 24, color: 0x8a6a1f, text: '↰', caption: 'No sign: turning traffic waits' },
  goes_round: { shape: 24, color: 0x5b4a7a, text: '↻', caption: 'Road end: room to go round' },
  turns_round: { shape: 24, color: 0x5b4a7a, text: '⇄', caption: 'Road end: turn forward and back' },
  backs_out: { shape: 24, color: 0x5b4a7a, text: '⇤', caption: 'Road end: back out' },
  shuttle_stop: { shape: 24, color: 0x96142d, text: 'BUS', caption: 'Shuttle stop' },
  traffic_sign: { shape: 4, color: 0x584f48, text: '!', caption: 'Mapped road sign' },
};

function stripMesh(positions, color, name, finish) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  if (finish?.map) setGroundUV(geometry);
  const mesh = new THREE.Mesh(geometry, finish ?? new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 1 }));
  mesh.receiveShadow = true;
  mesh.name = name;
  return mesh;
}

export function wayWidth(way, walking) {
  if (/^\d+(\.\d+)?(?:\s*m)?$/.test(way.width ?? '')) return THREE.MathUtils.clamp(parseFloat(way.width), 1, 23);
  if (walking) return way.highway === 'steps' ? 1.8 : way.footway === 'crossing' ? 2.9 : 1.75;
  if (way.service === 'parking_aisle' || way.service === 'driveway') return 3.3;
  const lanes = Number(way.lanes);
  if (lanes > 0) return THREE.MathUtils.clamp(lanes * 3.15, 3.3, 19);
  return way.highway === 'service' ? 4.0 : 6.2;
}

function slabStrip(positions, a, b, detail, terrain, offset, liftAt = () => .20) {
  const metres = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (metres < 0.01) return;
  const { length_m: slab, joint_m: joint } = detail.slabs;
  const step = slab + joint;
  const point = (distance) => a.map((value, axis) => THREE.MathUtils.lerp(value, b[axis], distance / metres));
  for (let begin = -(offset % step); begin < metres; begin += step) {
    const left = Math.max(0, begin);
    const right = Math.min(metres, begin + slab);
    if (right > left) drapedStrip(positions, point(left), point(right), detail.width_m, terrain,
      (t) => liftAt(THREE.MathUtils.lerp(left, right, t) / metres));
  }
}

function arrow(positions, a, b, terrain, length, lift = .36) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const distance = Math.hypot(dx, dz);
  if (distance < length * 1.4) return;
  const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const px = dx * length / distance;
  const pz = dz * length / distance;
  const points = [[x + px / 2, z + pz / 2],
    [x - px / 2 + pz * 0.27, z - pz / 2 - px * 0.27],
    [x - px / 2 - pz * 0.27, z - pz / 2 + px * 0.27]];
  if (terrain.drapeTriangle?.(positions, ...points.map(([xx, zz]) => [xx, lift, zz]))) return;
  for (const [xx, zz] of points) positions.push(xx, terrain.heightAt(xx, zz) + lift, zz);
}

function trafficSymbol(type) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 80;
  const ctx = canvas.getContext('2d');
  const yieldSign = type === signTypes.give_way;
  ctx.beginPath();
  for (let i = 0; i < type.shape; i++) {
    const angle = (yieldSign ? Math.PI / 2 : -Math.PI / 2) + (i / type.shape) * Math.PI * 2
      + (type.shape === 8 ? Math.PI / 8 : 0);
    const point = [40 + Math.cos(angle) * 35, 40 + Math.sin(angle) * 35];
    if (i === 0) ctx.moveTo(...point);
    else ctx.lineTo(...point);
  }
  ctx.closePath();
  ctx.fillStyle = `#${type.color.toString(16).padStart(6, '0')}`;
  ctx.fill();
  ctx.strokeStyle = '#fffdf6';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.font = `750 ${yieldSign ? 12 : type.text.length > 1 ? 20 : 34}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'white';
  ctx.fillText(type.text, 40, yieldSign ? 34 : 41);
  return canvas;
}

export function renderSignKeys(root) {
  for (const slot of root.querySelectorAll('[data-sign]')) {
    const canvas = trafficSymbol(signTypes[slot.dataset.sign]);
    canvas.setAttribute('aria-hidden', 'true');
    slot.replaceChildren(canvas);
  }
}


export function makeControls(records, terrain, layerId = trafficLayerId) {
  const group = new THREE.Group();
  group.name = 'Mapped and modeled traffic controls';
  group.userData.mapLayerId = layerId;
  const textures = new Map();
  const marker = new THREE.PlaneGeometry(8.2, 8.2).rotateX(-Math.PI / 2);
  for (const item of records) {
    const type = signTypes[item.control];
    if (!type) continue;
    if (!textures.has(type)) {
      const canvas = trafficSymbol(type);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      textures.set(type, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    }
    const pin = new THREE.Mesh(marker, textures.get(type));
    pin.name = `${type.caption} · ${item.id}`;
    pin.userData = { ...item, featureId: item.id, mapLayerId: layerId };
    const [x, z] = item.xz_m;
    pin.position.set(x, terrain.heightAt(x, z) + 0.63, z);
    if (item.control === 'stop_line' || item.rule || item.calls) pin.scale.setScalar(.6);
    const yaw = item.modelSigns?.[0]?.heading_degrees ?? item.signal_approach?.yaw_deg;
    if (Number.isFinite(yaw)) {
      // Point the tab toward approaching traffic. Keep lettering north-up.
      const shape = new THREE.BufferGeometry();
      shape.setAttribute('position', new THREE.Float32BufferAttribute(
        [-1.26,0,3.4, 1.26,0,3.4, 0,0,5.72], 3));
      const tab = new THREE.Mesh(shape,new THREE.MeshBasicMaterial({
        color:type.color, side:THREE.DoubleSide, toneMapped:false, depthWrite:false, transparent:true,
      }));
      tab.rotation.y = THREE.MathUtils.degToRad(yaw);
      tab.renderOrder = 4;
      pin.add(tab);
      pin.scale.setScalar(.65);
    }
    pin.renderOrder = 5;
    group.add(pin);
  }
  return keepAboveGround(group, LAYER_CLEARANCE.sign);
}

function pavementEdge(positions,a,b,width,terrain,liftAt) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const length=Math.hypot(dx,dz);
  if (length<.01) return;
  const pieces=Math.ceil(length/1.25);
  for (const side of [-1,1]) {
    const point=(t,lift)=>{
      const x=a[0]+dx*t+dz/length*width*.5*side;
      const z=a[1]+dz*t-dx/length*width*.5*side;
      return [x,terrain.heightAt(x,z)+lift,z];
    };
    for (let i=1;i<=pieces;i++) {
      const u=(i-1)/pieces, v=i/pieces;
      const A=point(u,liftAt(u)), B=point(v,liftAt(v));
      const C=point(u,.031), D=point(v,.031);
      positions.push(...A,...C,...B,...B,...C,...D);
    }
  }
}

// Fill the outside wedge between two rectangular strips at an OSM vertex.
function pavementBend(positions, edge, a, b, c, width, terrain, lift) {
  const first = [b[0] - a[0], b[1] - a[1]];
  const next = [c[0] - b[0], c[1] - b[1]];
  const angle = first[0] * next[1] - first[1] * next[0];
  if (Math.abs(angle) < 1e-5) return;
  const half = -Math.sign(angle) * width / 2;
  const edgePoint = ([dx, dz]) => {
    const side = half / Math.hypot(dx, dz);
    return [b[0] - dz * side, b[1] + dx * side];
  };
  const before = edgePoint(first), after = edgePoint(next);
  const at = ([x, z], height) => [x, terrain.heightAt(x, z) + height, z];
  const start = at(before, lift), finish = at(after, lift);
  const [clockwiseStart, clockwiseEnd] = angle > 0 ? [after, before] : [before, after];
  if (!terrain.drapeTriangle?.(positions, [b[0], lift, b[1]],
    [clockwiseStart[0], lift, clockwiseStart[1]], [clockwiseEnd[0], lift, clockwiseEnd[1]])) {
    positions.push(...at(b, lift), ...at(clockwiseStart, lift), ...at(clockwiseEnd, lift));
  }
  if (!edge) return;
  const lowStart = at(before, .031), lowFinish = at(after, .031);
  edge.push(...start, ...lowStart, ...finish, ...finish, ...lowStart, ...lowFinish);
}

function drawCorridors(network, mode, ways, surfaceFor, terrain, lanes) {
  const positions = [];
  const arrows = [];
  const arrowBacks = [];
  const arrowRanges = [];
  const segments = new Map();
  const width = mode === 'walk' ? .45 : .58;
  const lift = mode === 'walk' ? .347 : .275;
  for (const [from, edges] of network.edges) {
    for (const { way, node, metres } of edges) {
      const key = directedEdgeId(mode, way, from, node);
      const reverse = directedEdgeId(mode, way, node, from);
      const segment = segments.get(reverse);
      // The two directions pass an island on either side: one line each
      const apart = mode === 'drive' && lanes?.divided?.[key];
      if (segment && !apart) {
        segment.ids.push(key);
        continue;
      }
      const [a, b] = [network.points.get(from), network.points.get(node)];
      const surface = surfaceFor(way);
      const start = positions.length / 3;
      const groundLift = surface === terrain ? lift : mode === 'walk' ? .095 : .075;
      const line = apart || [a, b];
      for (let i = 1; i < line.length; i++) drapedStrip(positions, line[i - 1], line[i], width, surface, surface === terrain ? groundLift : () => groundLift, .001, true);
      segments.set(key, { a, b, surface, metres, way, lift: groundLift, start, count: positions.length / 3 - start, ids: [key] });
    }
  }
  const laneLines = lanes && drawLanes(lanes, surfaceFor, terrain, arrow);
  if (mode === 'drive') {
    const oneWay = new Map();
    for (const segment of segments.values()) {
      if (segment.ids.length !== 1 || !direction(ways.get(segment.way).oneway)) continue;
      if (!oneWay.has(segment.way)) oneWay.set(segment.way, []);
      oneWay.get(segment.way).push(segment);
    }
    function addDirection({ a, b, way, surface, metres, lift, ids }) {
      const start = arrows.length / 3;
      const backStart = arrowBacks.length / 3;
      const length = Math.min(3.15, metres * .69);
      const height = lift + .14;
      for (const [from, to] of laneLines?.byRoad.get(ids[0])?.map((line) => laneMiddle(line)) ?? [[a, b]]) {
        arrow(arrowBacks, from, to, surface, length, height);
        arrow(arrows, from, to, surface, length * .72, height + .018);
      }
      arrowRanges.push({ way, id: ids[0], a, b, start, count: arrows.length / 3 - start,
        backStart, backCount: arrowBacks.length / 3 - backStart, lift: height });
    }
    for (const edges of oneWay.values()) {
      let interval = 0;
      let longest = edges[0];
      let placed = false;
      for (const edge of edges) {
        interval += edge.metres;
        if (edge.metres > longest.metres) longest = edge;
        if (interval < 13 || edge.metres < 1.2) continue;
        addDirection(edge);
        placed = true;
        interval = 0;
      }
      if (!placed) addDirection(longest);
    }
  }
  const layer = stripMesh(positions, null, `Mapped ${mode} corridors`, new THREE.MeshBasicMaterial({
    color: mode === 'walk' ? 0x237976 : 0x694777, side: THREE.DoubleSide, toneMapped: false,
  }));
  layer.userData.mapLayerId = corridorLayerId(mode);
  layer.userData.featureRanges = [...segments.values()].map(({ start, count, ids, lift }) => ({ start, count, ids, lift }));
  keepAboveGround(layer);
  keepAboveGround(laneLines?.layer);
  return { layer, lanes: laneLines?.layer ?? null, arrows, arrowBacks, arrowRanges };
}

export function buildCampusMobility(data, terrain, walkways = {}, leaveyApproach, mappedStairs = [], regentsFan, pavementProfiles = new Map(), observedSigns = [], junctions) {
  const surfaces = new Map();
  const sidewalkEdges = [];
  const crossingReturns = [];
  const pavementSegments = new Map();
  const crossingEnds=new Set(data.highways.filter(way=>way.footway==='crossing').flatMap(way=>[way.osm_node_ids[0],way.osm_node_ids.at(-1)]));
  const scope = data.view_bbox_xz_m;
  const inCampus = campusRoadScope(data.campus_boundary);
  // No surface beyond the drawn ground
  const campus = { ...inCampus, segments: (a, b) => inCampus.segments(a, b).filter(([p, q]) => !terrain.within || terrain.within((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) };
  const paving = new Map();
  const verge = new Map();
  const positionsFor = (palette, color) => {
    if (!palette.has(color)) palette.set(color, []);
    return palette.get(color);
  };
  const { group: elevated, decks } = buildElevatedWalks(data.highways, data.elevated_ways ?? {}, terrain, leaveyApproach);
  const landings = new Map();
  const stairs = new Map(mappedStairs.flatMap(({ way_id: id, model_treads: fallback, profile }) => {
    const way = data.highways.find(({ id: wayId }) => wayId === id);
    const mapped = profile ?? (way && mappedStairProfile(way, terrain, fallback));
    return mapped ? [[id, mapped]] : [];
  }));
  const fan = regentsFan && regentsFanProfile(regentsFan, terrain);
  for (const id of regentsFan?.way_ids ?? []) stairs.set(id, fan);
  const surfaceFor = (way) => decks.get(way) ?? landings.get(way) ?? stairs.get(way) ?? pavementProfiles.get(way) ?? terrain;
  const walkHeight = (way, x, z) => surfaceFor(way).heightAt(x, z);
  for (const way of data.highways) {
    if (way.excluded_from_walk_routing && way.authored_pavement) continue;
    const walking = way.pedestrian_candidate;
    const pavementProfile = pavementProfiles.get(way.id);
    if (pavementProfile?.stairs || pavementProfile?.authoredSurface || decks.has(way.id) || regentsFan?.way_ids.includes(way.id) || (!walking && !way.vehicle_candidate)
      || (way.highway === 'steps' && stairs.has(way.id))) continue;
    const line = way.centerline_xz_m;
    const detail = walking ? walkways[way.id] : null;
    const landing = leaveyApproach?.wayId === way.id
      ? {
        heightAt: (x, z) => leaveyApproach.pavementAt(x, z, terrain.heightAt(x, z)),
        // Split at exactly the same terrain faces as the underlying DEM.
        // Sample the transition on the cut vertices, including inside a wide strip.
        drapeTriangle(out, ...face) {
          const start = out.length;
          if (!terrain.drapeTriangle?.(out, ...face)) return false;
          for (let i=start;i<out.length;i+=3)
            out[i+1]=leaveyApproach.pavementAt(out[i],out[i+2],out[i+1]);
          return true;
        },
      } : null;
    if (landing) landings.set(way.id, landing);
    const detailStart = detail?.first_node ? way.osm_node_ids.indexOf(detail.first_node) + 1 : 1;
    const detailEnd = detail?.last_node ? way.osm_node_ids.indexOf(detail.last_node) : line.length - 1;
    let distance = 0;
    let previousPavement;
    for (let i = 1; i < line.length; i++) {
      const offset = distance;
      const previous = previousPavement;
      previousPavement = null;
      distance += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      const left = way.osm_node_ids[i - 1], right = way.osm_node_ids[i];
      if (walking && data.pavement_hidden?.[way.id]?.includes(`${left}/${right}`)) continue;
      if (walking && (!isOutdoorSegment(way, left, right) || hasModeledStairs(way, left, right))) continue;
      const clipped = clipSegment(line[i - 1], line[i], scope);
      if (!clipped) continue;
      for (const [piece, [a, b]] of campus.segments(clipped.slice(0, 2), clipped.slice(2)).entries()) {
        if (pavementProfile || (walking && way.authored_pavement)) continue;
        if (detail && i >= detailStart && i <= detailEnd) {
          const kind = detail.finish ?? 'concrete';
          const materialKey = `${kind}:${detail.color}${landing ? ':landing' : ''}`;
          const positions = positionsFor(paving, materialKey);
          const start = positions.length / 3;
          const sources = detail.source_ids ?? way.reference_alignment ?? way.reference_ids ?? [];
          const record = { kind: 'pavement_segment', way_id: way.id, nodes: [left, right],
            points: [a, b], source_surface: way.surface ?? null, basis: 'site_detail', source_refs: sources, start };
          if (detail.slabs) {
            drapedStrip(positionsFor(verge, detail.slabs.verge_color), a, b, detail.width_m + 0.11, terrain, 0.115);
            const clippedMetres = Math.hypot(a[0] - line[i - 1][0], a[1] - line[i - 1][1]);
            const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const ramps = detail.slabs.ramp_at_crossing;
            const liftAt = (t) => .13 + .07 * Math.min(
              ramps && crossingEnds.has(left) ? THREE.MathUtils.smoothstep(t * span, 0, 1.5) : 1,
              ramps && crossingEnds.has(right) ? THREE.MathUtils.smoothstep((1 - t) * span, 0, 1.5) : 1);
            slabStrip(positions, a, b, detail, terrain, offset + clippedMetres, liftAt);
            if (i > detailStart && a[0] === line[i-1][0] && a[1] === line[i-1][1]) {      // the outer corner of a bend
              pavementBend(positionsFor(verge, detail.slabs.verge_color), null, line[i-2], a, b, detail.width_m + 0.11, terrain, 0.115);
              pavementBend(positions, null, line[i-2], a, b, detail.width_m, terrain, liftAt(0));
            }
            if (ramps) pavementEdge(sidewalkEdges, a, b, detail.width_m, terrain, liftAt);
          } else if (landing) {
            const line = leaveyApproach.pavedLine(a, b, left, right);
            for (const [p, q, width] of leaveyApproach.pavedPieces(line, detail.width_m, left, right)) drapedStrip(positions, p, q, width, landing, 0);
            // A 4 cm backing under the Leavey bend closes the crack between
            // independently clipped strips. Use the same grade and width.
            if (left === 9882092153) {
              const dx = line[1][0]-a[0], dz = line[1][1]-a[1];
              const scale = .02 / Math.hypot(dx,dz);
              const along = t => [a[0]+t*dx*scale, a[1]+t*dz*scale];
              if (Number.isFinite(scale)) drapedStrip(positions,along(-1),along(1),detail.width_m,landing,0);
            }
            for (let j = 1; j + 1 < line.length; j++) {
              pavementBend(positions, null, line[j - 1], line[j], line[j + 1], detail.width_m, landing, 0);
            }
            if (i > 1 && a === line[0]) {
              pavementBend(positions, null, way.centerline_xz_m[i - 2], a, line[1], detail.width_m, landing, 0);
            }
          } else {
            const rise = detail.paving_lift_m ?? .19;
            drapedStrip(positions, a, b, detail.width_m, terrain, rise);
            if (i > detailStart && a[0] === line[i-1][0] && a[1] === line[i-1][1])
              pavementBend(positions,null,line[i-2],a,b,detail.width_m,terrain,rise);
          }
          const id = `pavement/${way.id}/${left}>${right}/${piece}`;
          const count = positions.length / 3 - start;
          if (count) {
            if (!pavementSegments.has(materialKey)) pavementSegments.set(materialKey, []);
            pavementSegments.get(materialKey).push({ ...record, id, count });
          }
          if (detail.inlays) {
            const { interval_m: interval, width_m: width, color } = detail.inlays;
            const metres = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const start = offset + Math.hypot(a[0] - line[i - 1][0], a[1] - line[i - 1][1]);
            const point = (distance) => a.map((value, axis) => THREE.MathUtils.lerp(value, b[axis], distance / metres));
            for (let at = (interval - start % interval) % interval; at + width < metres; at += interval) {
              drapedStrip(positionsFor(paving, `pavers:${color}`), point(at), point(at + width),
                detail.width_m - 0.04, terrain, 0.212);
            }
          }
        } else {
          const nominal = wayWidth(way, walking);
          const sections = !walking && junctions?.widths_m?.[way.id];
          // A strip below a measured carriageway outline stays inside it.
          const caps = !walking && junctions?.outline_caps_m?.[way.id];
          const between = (record, p, fallback) => THREE.MathUtils.lerp(record[left] ?? fallback, record[right] ?? fallback,
            Math.min(1, Math.hypot(p[0]-line[i-1][0], p[1]-line[i-1][1]) / Math.max(.001,distance-offset)));
          const widthAt = p => Math.min(sections ? between(sections, p, nominal) : nominal, caps ? between(caps, p, 99) : 99);
          const width = widthAt(a), endWidth = widthAt(b);
          // A crossing is a walking alignment, not a second road extending to
          // both sidewalk centres. Only its approaches beyond the roadway show.
          const crossing = walking && way.footway === 'crossing';
          // Different road finishes can intersect at equal grade (e.g. concrete
          // service mouths on asphalt). Give the main wearing course priority.
          const kind = groundKind(way,walking);
          const lift = crossing ? .098 : walking ? .162 : kind === 'asphalt' ? .115 : .111;
          const sidewalk = walking && way.footway==='sidewalk';
          const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
          const at = t=>.119+.049*Math.min(
            crossingEnds.has(left)?THREE.MathUtils.smoothstep(t*length,0,1.3):1,
            crossingEnds.has(right)?THREE.MathUtils.smoothstep((1-t)*length,0,1.3):1);
          const surface = positionsFor(surfaces, kind);
          const start = surface.length / 3;
          if (sidewalk) {
            drapedStrip(surface,a,b,width,terrain,at);
            pavementEdge(sidewalkEdges,a,b,width,terrain,at);
          } else {
            drapedStrip(surface,a,b,width,terrain,lift,.01,true,endWidth);
            if (crossing) drapedStrip(crossingReturns,a,b,width,terrain,.106);
          }
          if (previous?.index === i - 1 && previous.end[0] === a[0] && previous.end[1] === a[1]) {
            pavementBend(surface, sidewalk ? sidewalkEdges : null, previous.start, a, b, width, terrain,
              sidewalk ? at(0) : lift);
            if (crossing) pavementBend(crossingReturns,null,previous.start,a,b,width,terrain,.106);
          }
          if (!pavementSegments.has(kind)) pavementSegments.set(kind, []);
          pavementSegments.get(kind).push({
            id: `pavement/${way.id}/${left}>${right}/${piece}`, kind: 'pavement_segment',
            way_id: way.id, nodes: [left, right], points: [a, b], source_surface: way.surface ?? null,
            basis: mappedGroundKind(way.surface) ? 'mapped_surface' : 'render_estimate',
            source_refs: way.reference_alignment ?? way.reference_ids ?? [], start, count: surface.length / 3 - start,
          });
          previousPavement = { index: i, start: a, end: b };
        }
      }
    }
  }
  const group = new THREE.Group();
  const finishSurfaces = new THREE.Group();
  finishSurfaces.name = 'Campus pavement and outdoor path surfaces';
  for (const [kind, positions] of surfaces) {
    const mesh = stripMesh(positions, null, kind, groundMaterial(kind));
    mesh.userData.pavementSegments = pavementSegments.get(kind);
    mesh.userData.walkFinish = true;
    finishSurfaces.add(mesh);
  }
  if (crossingReturns.length) {
    const returns = stripMesh(crossingReturns,null,'Curb returns at mapped crossings',groundMaterial('concrete'));
    returns.userData.walkFinish = true;
    finishSurfaces.add(returns);
  }
  for (const join of junctions?.aprons ?? []) {
    const apron = tintRing(join.ring_xz_m, [], terrain, .118, groundMaterial('asphalt'), 'Junction · contiguous asphalt apron');
    apron.userData.wayIds = join.ways;
    apron.userData.gradeSupport = apron.userData.walkFinish = true;
    finishSurfaces.add(apron);
  }
  for (const { id, label, finish, color, lift_m: lift, ring_xz_m: ring, holes_xz_m: holes } of data.ground_patches ?? []) {
    const patch = tintRing(ring, holes ?? [], terrain, lift, groundMaterial(finish, color), label);
    patch.userData.featureId = 'ground-patch/' + id;
    patch.userData.gradeSupport = patch.userData.walkFinish = true;
    finishSurfaces.add(patch);
  }
  if (sidewalkEdges.length) finishSurfaces.add(stripMesh(sidewalkEdges,null,'Raised sidewalk edges',groundMaterial('concrete',0xb2aa9b)));
  const detailedPaths = new THREE.Group();
  for (const [color,positions] of verge) {
    const backing=stripMesh(positions,color,'Grass joints and walkway edge',groundMaterial('soil',color));
    // Open joints between slabs rest on the rendered base course.
    backing.userData.walkFinish=backing.userData.gradeSupport=true;
    detailedPaths.add(backing);
  }
  for (const [key, positions] of paving) {
    const [kind, color, landing] = key.split(':');
    const mesh = stripMesh(positions, color, landing ? 'LeVecke · graded Leavey approach paving' : 'Paving on verified mapped walks',
      groundMaterial(kind, color));
    mesh.userData.pavementSegments = pavementSegments.get(key);
    if (landing) mesh.userData.walkSurface = true;
    else mesh.userData.walkFinish = true;
    detailedPaths.add(mesh);
  }
  const ways = new Map(data.highways.map((way) => [way.id, way]));
  const { layer: paths } = drawCorridors(campusNetwork(data, 'walk'), 'walk', ways, surfaceFor, terrain);
  const { layer: roads, lanes, arrows: flow, arrowBacks, arrowRanges } = drawCorridors(campusNetwork(data, 'drive', { allDrives: true }), 'drive', ways, surfaceFor, terrain, data.lanes);
  const arrows = new THREE.Group();
  arrows.name = 'Mapped one-way directions';
  const arrowInk = new THREE.MeshBasicMaterial({ color: 0xfff7de, side: THREE.DoubleSide, toneMapped: false });
  const arrowBorder = new THREE.MeshBasicMaterial({ color: 0x4b2c58, side: THREE.DoubleSide, toneMapped: false });
  const arrowOutline = stripMesh(arrowBacks, null, 'One-way marker outline', arrowBorder);
  const arrowFaces = stripMesh(flow, null, 'One-way marker fill', arrowInk);
  arrowFaces.userData.featureRanges = arrowRanges.map(({ way, id, a, b, start, count }) => ({ way, id, a, b, start, count }));
  arrows.add(arrowOutline, arrowFaces);
  keepAboveGround(arrows);
  const controls = data.traffic_controls.flatMap(control => {
    const signs = observedSigns.filter(r => r.osm_control_id === control.id);
    if (!signs.length) return [{...control,modelSigns:[]}];
    // Keep the graph control at its node. Locate each visible board at its
    // own post, even when several approaches share an all-way stop.
    return signs.map(record => ({ ...control, id:record.id, name:record.label, control_id:control.id,
      xz_m:record.xz_m, modelSigns:[record] }));
  });
  for (const record of observedSigns.filter(({ osm_control_id }) => !osm_control_id)) {
    controls.push({ ...record, name: record.label, control: record.text === 'DO NOT ENTER' ? 'do_not_enter' : record.text === 'STOP' ? 'stop' : 'traffic_sign', sign: record.text, modelSigns: [record] });
  }
  for (const record of data.roundabouts ?? []) {
    if (record.xz_m) controls.push({ ...record, control: 'roundabout', modelSigns: [] });
  }
  const traffic = makeControls(controls.filter(({ xz_m }) => campus.includes(xz_m)), terrain);
  // The campus outline is an administrative limit, shown dashed on the minimap.
  group.add(finishSurfaces,detailedPaths,elevated, roads, paths, arrows, traffic);
  if (lanes) group.add(lanes);
  const highlight = new THREE.Group();
  group.add(highlight);

  // Points of a route, with the driven line where the directions pass an island on either side
  function drivenLine(route, mode) {
    const points = [route.points[0]], along = [];
    for (let i = 1; i < route.points.length; i++) {
      const { way, from, node } = route.edges[i - 1];
      const line = mode === 'drive' ? data.lanes?.divided?.[directedEdgeId('drive', way, from, node)] : null;
      for (const point of line ?? [route.points[i]]) {
        if (Math.hypot(point[0] - points.at(-1)[0], point[1] - points.at(-1)[1]) < .05) continue;
        points.push(point);
        along.push(way);
      }
    }
    return { points, ways: along };
  }

  function showRoute(route, mode) {
    for (const item of [...highlight.children]) {
      highlight.remove(item);
      item.geometry.dispose();
      item.material.dispose();
    }
    if (!route) return;
    const positions = [];
    const chevrons = [];
    const { points, ways: routeWays } = drivenLine(route, mode);
    const surfaces = routeWays.map(surfaceFor);
    for (let i = 1; i < points.length; i++) {
      const surface = surfaces[i - 1];
      const groundStrokeLift = mode === 'drive' ? 0.395 : 0.46;
      const aboveGround = surface === terrain ? groundStrokeLift : 0.12;
      drapedStrip(positions, points[i - 1], points[i], Math.min(surface.width ?? 1.20, 1.20), surface, aboveGround, .01, true);
      arrow(chevrons, points[i - 1], points[i], { heightAt: (x, z) => surface.heightAt(x, z) + aboveGround - 0.23 }, 8.5);
    }
    const stroke = mode === 'drive' ? 0xa55224 : 0x09686a;
    highlight.add(stripMesh(positions, stroke, 'Route preview'), stripMesh(chevrons, 0xffffff, 'Direction of selected route'));
    for (const [point, color, surface] of [[points[0], 0xffffff, surfaces[0]], [points.at(-1), stroke, surfaces.at(-1)]]) {
      const end = new THREE.Mesh(new THREE.CircleGeometry(surface.width ? 1.05 : 4.0, 20).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color }));
      end.position.set(point[0], surface.heightAt(...point) + (surface.width ? 0.14 : 0.8), point[1]);
      highlight.add(end);
    }
    keepAboveGround(highlight);
  }
  function routePositions(route) {
    return route.points.map((point, index) => {
      const surface = surfaceFor(route.edges[Math.min(index, route.edges.length - 1)].way);
      return { point, height: surface.heightAt(...point) };
    });
  }
  // Keep the GIS elevation profile intact while placing its thin display
  // strokes just above the actual nearby paved finish on each floor.
  function alignCorridors(support) {
    for (const [mesh, ranges, gap] of [
      [paths, paths.userData.featureRanges, .078], [roads, roads.userData.featureRanges, .052],
      ...(lanes ? [[lanes, lanes.userData.featureRanges, .082]] : []),
      [arrowOutline, arrowRanges.map(({ backStart, backCount, lift }) => ({ start: backStart, count: backCount, lift })), .147],
      [arrowFaces, arrowRanges.map(({ start, count, lift }) => ({ start, count, lift: lift + .018 })), .165],
    ]) {
      const position = mesh.geometry.attributes.position;
      for (const { start, count, lift } of ranges) {
        for (let i = start; i < start + count; i++) {
          const height = position.getY(i);
          const finish = support(position.getX(i), position.getZ(i), height - lift);
          if (finish !== null) position.setY(i, Math.max(height, finish + gap));
        }
      }
      position.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    }
  }
  return { group, paths, alignCorridors, finishSurfaces, detailedPaths, roads, lanes, arrows, traffic, routeOverlay: highlight, showRoute, routePositions, walkHeight };
}
