import * as THREE from './vendor/three/three.module.min.js';
import { buildMappedStairs, mappedStairProfile, walkCornerTriangle } from './campus-stairs.js?v=walk-junctions';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { buildGardenGrasses } from './interfaith-garden.js?v=b7a';

const concrete = groundMaterial('concrete',0xbeb7a5);
const wall = new THREE.MeshStandardMaterial({ color:0xb8ae97, roughness:.93, side:THREE.DoubleSide });
const hedge = groundMaterial('grass',0x627743);
const cube = new THREE.BoxGeometry();

function segment(a,b,width,first,last) {
  const dx = b[0]-a[0], dz = b[1]-a[1];
  const length = Math.hypot(dx,dz);
  const forward = [dx/length,dz/length];
  const cross = [forward[1],-forward[0]];
  return {
    a, b, width, length, forward, cross,
    point(along,across) { return a.map((value,i) => value+along*forward[i]+across*cross[i]); },
    sample(x,z) {
      const u = x-a[0], v = z-a[1];
      const along = u*forward[0]+v*forward[1];
      const across = u*cross[0]+v*cross[1];
      return { along, across, height:THREE.MathUtils.lerp(first,last,THREE.MathUtils.clamp(along/length,0,1)) };
    },
  };
}

export function universityFlagpoleTerrace(layout, reference) {
  if (!layout) return null;
  const profiles = new Map();
  const lanes = [];
  const flights = [];
  for (const way of layout.ways) {
    const { points_xz_m:points, elevations_m:heights, width_m:width, model_treads:treads } = way;
    const strip = points.slice(1).map((b,i) => segment(points[i],b,width,heights[i]-reference,heights[i+1]-reference));
    const definition = { centerline_xz_m:points, step_count:treads };
    const stairBase = { heightAt:(x,z) => (Math.hypot(x-points[0][0],z-points[0][1]) < .02
      ? heights[0] : heights.at(-1))-reference-.25 };
    const stairs = treads ? mappedStairProfile(definition,stairBase) : null;
    function heightAt(x,z) {
      let closest = Infinity, height = 0;
      for (const span of strip) {
        const sample = span.sample(x,z);
        const longitudinal = Math.max(-sample.along,sample.along-span.length,0);
        const distance = Math.hypot(sample.across,longitudinal);
        if (distance < closest) {
          closest = distance;
          height = sample.height;
        }
      }
      return height;
    }
    profiles.set(way.way_id,{ width, heightAt:stairs?.heightAt ?? heightAt, stairs:Boolean(stairs), elevatedWalk:true });
    if (stairs) flights.push({ layout:way, definition, stairBase, span:strip[0] });
    lanes.push(...strip);
  }
  return {
    profiles, flights, lanes, grasses:layout.grasses_xzr_m,
    recess(x,z) {
      return lanes.some((span) => {
        const { along,across } = span.sample(x,z);
        return along > .017 && along < span.length-.017 && Math.abs(across)<span.width*.48;
      });
    },
    grade(x,z,y) {
      if (x < -764 || x > -720 || z < 162 || z > 187) return y;
      let nearest = Infinity, follow = y;
      for (const span of lanes) {
        const { along, across, height } = span.sample(x,z);
        const distance = Math.hypot(Math.max(-along,along-span.length,0),across);
        if (distance >= nearest) continue;
        nearest = distance;
        follow = THREE.MathUtils.lerp(y,height-.19,1-THREE.MathUtils.smoothstep(distance,.75,2.75));
      }
      return follow;
    },
  };
}

export function addUniversityFlagpoleEndpoint(data, layout) {
  if (!layout) return;
  for (const { way_id:id, node_ids:nodes, points_xz_m:points, width_m:width } of layout.ways) {
    if (!nodes || data.highways.some((way) => way.id === id)) continue;
    if (!data.highways.some((way) => way.pedestrian_candidate && way.osm_node_ids.includes(nodes[0]))) continue;
    data.highways.push({ id, highway:'footway', pedestrian_candidate:true, vehicle_candidate:false,
      surface:'concrete', width:String(width), centerline_xz_m:points, osm_node_ids:nodes });
  }
  if (data.highways.some(({ osm_node_ids:nodes }) => nodes.includes(layout.endpoint.node))
      && !data.route_endpoints.walk.some(({id}) => id === layout.endpoint.id)) data.route_endpoints.walk.push(layout.endpoint);
}

export function maskUniversityFlagpoleGround(material, terrace) {
  if (!terrace) return;
  const vec = ([x,z]) => `vec2(${x.toFixed(5)},${z.toFixed(5)})`;
  const cuts = terrace.lanes.map(({a,forward,cross,width,length}) => `{
      vec2 offset = flagpoleGround - ${vec(a)};
      float along = dot(offset,${vec(forward)});
      float across = dot(offset,${vec(cross)});
      if (along > .017 && along < ${(length-.017).toFixed(5)} && abs(across) < ${(width*.48).toFixed(5)}) discard;
    }`).join('\n');
  const prepare = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader,renderer) => {
    prepare(shader,renderer);
    shader.vertexShader = 'varying vec2 flagpoleGround;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nflagpoleGround = position.xz;');
    shader.fragmentShader = 'varying vec2 flagpoleGround;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n'+cuts);
  };
  material.customProgramCacheKey = () => key()+cuts;
}

function surface(group,positions,name,finish) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  setGroundUV(geometry);
  const mesh = new THREE.Mesh(geometry,finish);
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function cheek(group, span, terrain, finish, offset, from, to, cap) {
  const vertices = [];
  const height = (point,distance) => span.sample(...point).height+cap(distance);
  const point = (u,v) => {
    const [x,z] = span.point(u,offset+v);
    return [x,z];
  };
  for (const side of [-1,1]) {
    const a = point(from,side*.09), b = point(to,side*.09);
    const [x,z] = a,[w,v] = b;
    const low = [x,terrain.heightAt(...a)-.22,z], far = [w,terrain.heightAt(...b)-.22,v];
    const near = [x,height(a,from),z], top = [w,height(b,to),v];
    vertices.push(...low,...far,...near,...near,...far,...top);
  }
  const corners = [[from,-.09],[to,-.09],[to,.09],[from,.09]].map(([along,across]) => {
    const [x,z] = point(along,across);
    return [x,height([x,z],along),z];
  });
  vertices.push(...corners[0],...corners[2],...corners[1],...corners[0],...corners[3],...corners[2]);
  surface(group,vertices,finish === hedge ? 'University Hall · planted stair edge' : 'University Hall · flagpole stair cheek',finish).userData.walkBlocker = true;
}

export function buildUniversityFlagpoleStairs(terrace, terrain) {
  const group = new THREE.Group();
  group.name = 'University Hall · flagpole garden steps and terraces';
  if (!terrace) return group;
  const stairLanes = new Set();
  for (const [index,flight] of terrace.flights.entries()) {
    const { layout, definition, stairBase, span } = flight;
    stairLanes.add(span);
    group.add(buildMappedStairs(definition,stairBase, {
      // Keep the return walk clear for its full half-width at the turn.
      // Edge-mounted posts and end setbacks are estimates, not surveyed.
      label:`University Hall · flagpole garden stair ${index+1}`,width_m:layout.width_m,handrails:true,
      postInset:.015,landingDepth:layout.width_m/2+.14,
    }));
    for (const side of [-1,1]) cheek(group,span,terrain,wall,side*(span.width/2+.08),0,span.length,() => .09);
    if (index === 0) {
      // The walk from LMU Drive turns around this side of the first tread.
      cheek(group,span,terrain,hedge,-span.width/2-.29,1.65,span.length-.28,() => .69);
      const [x,z] = span.point(.16,-span.width/2-.25);
      const marker = new THREE.Mesh(cube,wall);
      marker.name = 'University Hall · concrete stair end post';
      marker.scale.set(.21,.51,.25);
      marker.position.set(x,terrain.heightAt(x,z)+.29,z);
      group.add(marker);
    }
  }
  for (const lane of terrace.lanes) {
    if (stairLanes.has(lane)) continue;
    const positions = [];
    drapedStrip(positions,lane.point(-.17,0),lane.point(lane.length+.17,0),lane.width,{
      heightAt:(x,z) => lane.sample(x,z).height,
    },0);
    surface(group,positions,'University Hall · paved flagpole garden landing',concrete).userData.walkSurface = true;
  }
  for (const [index, lane] of terrace.lanes.entries()) {
    for (const other of terrace.lanes.slice(index + 1)) {
      const center = [lane.a, lane.b].find((p) => [other.a, other.b].some((q) => p[0] === q[0] && p[1] === q[1]));
      if (!center) continue;
      const before = center === lane.a ? lane.b : lane.a;
      const after = other.a[0] === center[0] && other.a[1] === center[1] ? other.b : other.a;
      const join = walkCornerTriangle(before, center, after, lane.width / 2, other.width / 2);
      if (!join.length) continue;
      const { height } = lane.sample(...center);
      const vertices = join.flatMap(([x, z]) => [x, height, z]);
      surface(group, vertices, 'University Hall · flagpole garden landing corner', concrete).userData.walkSurface = true;
    }
  }
  if (terrace.grasses) group.add(buildGardenGrasses({ grasses_xzr_m:terrace.grasses },terrain,
    'University Hall · garden slope bunchgrasses'));
  return group;
}
