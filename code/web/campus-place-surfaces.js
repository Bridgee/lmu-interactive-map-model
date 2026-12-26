import * as THREE from './vendor/three/three.module.min.js';
import { tintRing } from './campus-fields.js?v=b6a';
import { drapedStrip } from './campus-terrain.js?v=b6a';
import { keepAboveGround } from './campus-map-layers.js?v=b6a';

const fill = new THREE.MeshBasicMaterial({
  color: 0xa34c6a, opacity: .17, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const edge = new THREE.MeshBasicMaterial({
  color: 0x7f2f52, opacity: .96, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
keepAboveGround(new THREE.Group().add(new THREE.Mesh(undefined, [fill, edge])));
const levelGround = { heightAt: () => 0, referenceElevation: 0 };

function ringArea(ring) {
  let area = 0;
  for (let i=1;i<ring.length;i++) {
    const [a,b]=ring[i-1], [c,d]=ring[i];
    area += a*d-c*b;
  }
  return Math.abs(area)/2;
}

function border(meshes, profile) {
  const positions=[];
  for (const { ring, surface, lift } of meshes) {
    for (let i=1;i<ring.length;i++) {
      drapedStrip(positions,ring[i-1],ring[i],.25,surface,lift+.07);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const outline=new THREE.Mesh(geometry,profile);
  outline.name='Selected area boundary';
  outline.renderOrder=5;
  return outline;
}

export function buildOutdoorPlaceSurfaces(places, terrain = levelGround, walkHeight) {
  const highlight=new THREE.Group();
  highlight.name='Selected outdoor place';
  const records=new Map();
  const pickMeshes=[];
  for (const place of places) {
    if (!place.footprints?.length) continue;
    const area=place.footprints.reduce((total,[ring])=>total+ringArea(ring),0);
    const meshes=[];
    for (const [index, [ring, ...holes]] of place.footprints.entries()) {
      if (ring.length<4 || ringArea(ring)<.025) continue;
      const way = place.footprintWays?.[index];
      const elevation = place.footprintElevations?.[index] ?? place.surfaceElevation;
      let surface = terrain;
      if (walkHeight && way) surface = { heightAt: (x, z) => walkHeight(way, x, z) };
      else if (Number.isFinite(elevation)) {
        surface = { heightAt: () => elevation - terrain.referenceElevation };
      }
      const lift=place.surfaceLift ?? .31;
      const mesh=tintRing(ring,holes,surface,lift,fill,place.name);
      mesh.userData={id:place.id,area};
      mesh.renderOrder=4;
      meshes.push({ mesh, ring, surface, lift }, ...holes.map((hole) => ({ ring: hole, surface, lift })));
      pickMeshes.push(mesh);
    }
    if (meshes.length) records.set(place.id,meshes);
  }
  let outline;
  return {
    highlight,
    hit(raycaster,distanceLimit=Infinity) {
      const hits=raycaster.intersectObjects(pickMeshes,false).filter(({distance})=>distance<distanceLimit+.02);
      if (!hits.length) return undefined;
      const near=hits[0].distance + .28;
      return hits.reduce((selected,hit)=>hit.distance<=near && hit.object.userData.area<selected.object.userData.area
        ? hit : selected,hits[0]).object.userData.id;
    },
    select(id) {
      highlight.clear();
      if (outline) outline.geometry.dispose();
      outline=undefined;
      const meshes=records.get(id);
      if (meshes) {
        highlight.add(...meshes.flatMap(({ mesh }) => mesh ? [mesh] : []));
        outline=border(meshes,edge);
        highlight.add(outline);
      }
    },
  };
}
