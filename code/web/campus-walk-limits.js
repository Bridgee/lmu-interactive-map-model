import { maloneServiceExclusion } from './malone-service-frontage.js?v=chapel-service-planting';
import { sheaFrame } from './campus-shea-terrace.js';
import { campusRoadScope } from './campus-road-scope.js';

function inRing(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) inside = !inside;
  }
  return inside;
}

function area(ring, holes = [], topsAt = null) {
  const east = Math.max(...ring.map(([x]) => x)), west = Math.min(...ring.map(([x]) => x));
  const south = Math.max(...ring.map(([,z]) => z)), north = Math.min(...ring.map(([,z]) => z));
  return (x,z,y) => x >= west && x <= east && z >= north && z <= south
    && (!topsAt || y <= topsAt(x,z)) && inRing(x,z,ring) && !holes.some(hole => inRing(x,z,hole));
}

const noPedestrianAccess = new Set(['no','private','customers','permit','residents','destination']);
const footways = new Set(['footway','path','pedestrian','steps','cycleway']);

export function alignOutdoorWalkStops(data, layout) {
  for (const {way:id,node,towards_node:previous,metres} of layout?.end_clearances ?? []) {
    const way=data.highways.find(entry=>entry.id===id);
    const from=way?.osm_node_ids.indexOf(node), toward=way?.osm_node_ids.indexOf(previous);
    if (!(from>=0&&toward>=0&&Math.abs(from-toward)===1)) continue;
    const [x,z]=way.centerline_xz_m[from], [u,v]=way.centerline_xz_m[toward];
    const length=Math.hypot(u-x,v-z);
    if (length<metres+.20) continue;
    const fraction=metres/length;
    way.centerline_xz_m[from]=[x+(u-x)*fraction,z+(v-z)*fraction];
  }
  for (const {way_id,points} of layout?.planter_edge_detours ?? []) {
    const way = data.highways.find(({id})=>id===way_id);
    if (!way) continue;
    for (const {between_nodes:[before,after],node,xz_m} of points) {
      const index = way.osm_node_ids.indexOf(before);
      if (index<0 || way.osm_node_ids[index+1]!==after) continue;
      way.osm_node_ids.splice(index+1,0,node);
      way.centerline_xz_m.splice(index+1,0,xz_m);
    }
  }
}

export function campusWalkLimits(data, sites, terrain, onStairCut = null) {
  const campus = campusRoadScope(data.campus_boundary);
  const blocked = [];
  const atGround = (x,z) => terrain.heightAt(x,z)+.65;
  const add = (ring, holes, top = atGround) => {
    if (ring?.length >= 3) blocked.push(area(ring,holes,top));
  };
  for (const surface of data.land_surfaces ?? []) {
    if (surface.surface === 'water') add(surface.footprint_xz_m,surface.inner_rings_xz_m);
  }
  const malone=sites?.central?.buildings?.['way/420829714'];
  add(malone?.lair_patio?.footprint_xz_m);
  add(sites?.childrens_center?.enclosure_xz_m);
  const drollinger = sites?.athletics?.fields?.drollinger;
  const drollingerSurface = data.land_surfaces?.find(({ id }) => id === drollinger?.id);
  if (drollingerSurface && drollinger?.garage) {
    const maximumGarageHeight = () => drollinger.deck_elevation_m - terrain.referenceElevation - .70;
    add(drollingerSurface.footprint_xz_m, [], maximumGarageHeight);
    const connector = drollinger.garage.field_access;
    if (connector) {
      // The elevated landing projects past the field polygon, but the ground
      // below the last part of the deck is inside the garage abutment.
      const [[lowX,lowZ],[x,z]] = connector.centerline_xz_m;
      const length = Math.hypot(x-lowX,z-lowZ);
      const dx = (x-lowX)/length, dz = (z-lowZ)/length;
      const half = connector.width_m/2+.13;
      const corner=(along,side)=>[x+dx*along+dz*side*half,z+dz*along-dx*side*half];
      add([corner(-1.58,-1),corner(.32,-1),corner(.32,1),corner(-1.58,1)], [], maximumGarageHeight);
    }
  }
  const fountain = sites?.lincoln_entry?.fountain;
  if (fountain) {
    const [x,z] = fountain.center_xz_m;
    const radius = fountain.radius_m - (fountain.stone_coping_m ?? .24);
    add(Array.from({length:48},(_,i) => [x+radius*Math.cos(i*Math.PI/24),z+radius*Math.sin(i*Math.PI/24)]));
  }
  const shea = sites?.shea_terrace;
  const university = data.buildings?.find(({id})=>id===shea?.building_id);
  if (shea && university) {
    const frame = sheaFrame(university.footprint_xz_m);
    for (const water of shea.pools) {
      const level = water.coping_elevation_m - terrain.referenceElevation;
      add(water.ring_uv_m.map(([u,v])=>frame.point(u,v)),[],()=>level+.25);
    }
  }
  // Use explicit pedestrian access tags. Private vehicular service tags alone do
  // not establish the extent of a pedestrian restriction on adjacent ground.
  for (const way of data.highways ?? []) {
    if (!noPedestrianAccess.has(way.foot)
      && !(footways.has(way.highway) && !way.foot && noPedestrianAccess.has(way.access))) continue;
    const line = way.centerline_xz_m;
    const half = (Number.parseFloat(way.width) || 1.55)/2;
    for (let i = 1; i < line.length; i++) {
      const [x,z] = line[i-1], [u,v] = line[i];
      const length = Math.hypot(u-x,v-z);
      if (length < .001) continue;
      const a = (v-z)*half/length, b = (x-u)*half/length;
      add([[x+a,z+b],[u+a,v+b],[u-a,v-b],[x-a,z-b]]);
    }
  }
  return (x,z,y) => {
    if (!campus.includes([x,z]) || maloneServiceExclusion(malone,x,z) || blocked.some(excludes=>excludes(x,z,y))) return false;
    // The hidden DEM under a stair cannot veto a supported tread. The
    // controller still requires a real mesh in the cut and tests obstacles.
    if (onStairCut?.(x,z)) return true;
    const surface = terrain.heightAt(x,z);
    if (Math.abs(y-surface)>.28) return true;
    // Natural cliff faces can be continuous in a DEM while having no walkable
    // ground. Use the local grade without excluding elevated, modeled treads.
    const dx = terrain.heightAt(x+.55,z)-terrain.heightAt(x-.55,z);
    const dz = terrain.heightAt(x,z+.55)-terrain.heightAt(x,z-.55);
    return Math.hypot(dx,dz) <= .94;
  };
}
