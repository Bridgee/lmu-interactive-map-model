import { campusRoadScope } from './campus-road-scope.js';
import * as THREE from './vendor/three/three.module.min.js';
import { buildCampusInfill } from './campus-infill.js?v=canisius-terrace';
import { buildPereiraShell } from './campus-pereira-passage.js?v=pereira-entries';
import { buildWestHousingBuilding } from './campus-west-housing.js?v=mccarthy-entry';
import { buildXavierHall } from './campus-bluff-site.js?v=xavier-rear';
import { buildAcademicBuilding } from './campus-academic-core.js?v=leavey-south-court';
import { isOutdoorSegment } from './campus-routing.js?v=westchester-access';
import { buildSouthHousingBuilding } from './campus-south-housing.js?v=westchester-access';
import { buildEastBuilding } from './campus-east-quad.js?v=palm-facades';
import { buildNorthBuilding } from './campus-north-quad.js?v=whelan-entry';
import { buildCentralBuilding } from './campus-central-buildings.js?v=grade-review';
import { buildAthleticBuilding } from './campus-athletics.js?v=gersten-service';
import { buildChapelParts, chapelBaseHeight } from './campus-chapel.js?v=chapel-portico';
import { chapelShellFootprint } from './chapel-south-frontage.js?v=chapel-portico';
import { buildLawtonStage, lawtonStageDeckFootprint, lawtonStageRoofGeometry } from './campus-lawton.js?v=lawton-sculpture';
import { buildHannonFacade, hannonLowerFootprint, hannonRoofProfile, hannonUpperFootprint } from './campus-hannon.js?v=hannon-entry';
import { buildLeaveyFacade, buildResidenceShell } from './campus-leavey.js?v=rains-crossing-surfaces';
import { buildUniversityHallParts } from './campus-university-hall.js?v=b3g';
import { lifeSciencesGeometry, lifeSciencesGreenRoof } from './life-sciences.js?v=b5m';

const EDGE_THRESHOLD_DEGREES = 24;
const TARGET_APPEARANCE = {
  // DH-E1: light concrete. EH-W1: light metal cladding. Both colors are approximate.
  'way/420829697': { color: 0x9b5369, baseColor: 0xe5e6e1 },
  'way/420829708': { color: 0xa37545, baseColor: 0xe6e7df },
};

export function buildModel(data, terrain = null, sites = null, residenceRoofs = null) {
  let [west, north, east, south] = data.view_bbox_xz_m;
  if (data.land_surfaces) {
    for (const { footprint_xz_m: footprint } of data.buildings) {
      for (const [x, z] of footprint) {
        west = Math.min(west, x);
        north = Math.min(north, z);
        east = Math.max(east, x);
        south = Math.max(south, z);
      }
    }
  }
  const width = east - west;
  const depth = south - north;
  const center = new THREE.Vector3((west + east) / 2, 0, (north + south) / 2);
  const group = new THREE.Group();
  if (terrain) group.add(terrain.group);
  const stage = new THREE.Mesh(
    new THREE.BoxGeometry(width, 1.8, depth),
    new THREE.MeshStandardMaterial({ color: 0xe2ded1, roughness: 1 }),
  );
  stage.position.set(center.x, -0.9, center.z);
  stage.receiveShadow = true;
  if (!terrain) group.add(stage);

  const roadScope = campusRoadScope(data.campus_boundary);
  const roads = makeRoadLayer(data.highways.filter((way) => !way.pedestrian_candidate), data.view_bbox_xz_m, roadScope, {
    color: 0xaaa49b,
    width: 1.55,
    elevation: 0.026,
  });
  const paths = makeRoadLayer(data.highways.filter((way) => way.pedestrian_candidate), data.view_bbox_xz_m, roadScope, {
    color: 0x376d5d,
    width: 1.16,
    elevation: 0.042,
  });
  group.add(roads, paths);

  const buildings = new Map();
  const meshes = [];
  const pickingMeshes = [];
  for (const feature of data.buildings) {
    if (terrain && feature.id === sites?.central?.coffee_cart?.feature_id) continue;
    const building = makeBuilding(feature, Boolean(data.land_surfaces), terrain,
      data.elevated_ways?.['way/354907429']?.deck_elevations_m[0], sites, residenceRoofs?.buildings[feature.id]);
    buildings.set(feature.id, building);
    meshes.push(building.mesh);
    pickingMeshes.push(building.mesh);
    building.mesh.traverse((part)=>{
      if (!part.userData.buildingPickable) return;
      part.userData.featureId = feature.id;
      pickingMeshes.push(part);
    });
    group.add(building.mesh);
  }

  const bounds = new THREE.Box3(
    new THREE.Vector3(west, terrain?.minY ?? -1.8, north),
    new THREE.Vector3(east, Math.max(terrain?.maxY ?? 0, ...[...buildings.values()].map(({ topY }) => topY)), south),
  );
  return { group, bounds, center, buildings, meshes, pickingMeshes, roads, paths };
}

function footprintPath(path, ring) {
  path.moveTo(ring[0][0], -ring[0][1]);
  for (const [x, z] of ring.slice(1, -1)) path.lineTo(x, -z);
  path.closePath();
  return path;
}

function extrudeFootprint(outer, holes, height) {
  const shape = footprintPath(new THREE.Shape(), outer);
  shape.holes = holes.map((ring) => footprintPath(new THREE.Path(), ring));
  return new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

function makeBuilding(feature, detailed, terrain, bridgeExitElevation, sites, roofSurvey) {
  const leavey = sites?.leavey?.buildings?.[feature.id];
  const hannon = sites?.hannon?.feature_id === feature.id ? sites.hannon : null;
  const stage = terrain && sites?.lawton?.stage?.feature_id === feature.id ? sites.lawton.stage : null;
  const athletics = Object.entries(sites?.athletics?.buildings ?? {}).find(([, record]) => record.id === feature.id);
  const ground = terrain ? feature.footprint_xz_m.map(([x, z]) => terrain.heightAt(x, z)).sort((a, b) => a - b) : [0];
  const review = terrain ? feature.height_review : null;
  const chapel = terrain && feature.id === 'way/420830503';
  const chapelSurvey = chapel && sites?.streetscape?.chapel_survey;
  const university = terrain && feature.id === 'way/364867684';
  const base = ground[Math.floor(ground.length / 2)];
  const foundation = base - ground[0];
  const centralLayout = terrain && sites?.central?.buildings?.[feature.id];
  const northLayout = terrain && sites?.north_quad?.buildings?.[feature.id];
  const eastLayout = terrain && centralLayout?.kind !== 'engineering-hall' && sites?.east_quad?.buildings?.[feature.id];
  const southLayout = terrain && sites?.south_housing?.buildings?.[feature.id];
  const westLayout = terrain && sites?.west_housing?.buildings?.[feature.id];
  const xavier = terrain && sites?.bluff?.xavier?.id === feature.id ? sites.bluff.xavier : null;
  const reviewedAcademic = terrain && sites?.academic_core?.buildings?.[feature.id];
  const theatre = feature.id === 'way/420830972' && sites?.native_meadows?.twin_oaks.entry;
  const academic = theatre && reviewedAcademic ? { ...reviewedAcademic, theatre } : reviewedAcademic;
  const infill = terrain && sites?.infill?.buildings?.[feature.id];
  const detailedBuilding = infill ? buildCampusInfill(feature, infill, terrain, base, foundation, extrudeFootprint)
    : academic ? buildAcademicBuilding(feature, academic, terrain, base, foundation, extrudeFootprint)
    : xavier ? buildXavierHall(feature, xavier, terrain, base, foundation, extrudeFootprint)
    : westLayout ? buildWestHousingBuilding(feature, westLayout, terrain, base, foundation, extrudeFootprint, sites.west_housing.mccarthy_court)
    : southLayout ? buildSouthHousingBuilding(feature, southLayout, terrain, base, foundation, extrudeFootprint)
    : eastLayout ? buildEastBuilding(feature, eastLayout, terrain, base, foundation, extrudeFootprint)
    : centralLayout ? buildCentralBuilding(feature, centralLayout, terrain, base, foundation, extrudeFootprint)
    : northLayout ? buildNorthBuilding(feature, northLayout, terrain, base, foundation, extrudeFootprint) : null;
  const patternedRoof = roofSurvey && terrain
    ? buildResidenceShell(roofSurvey, terrain.referenceElevation, base, foundation, extrudeFootprint) : null;
  const lifeSciences = detailed && terrain && feature.id === 'way/703233794';
  const greenRoof = lifeSciences ? lifeSciencesGreenRoof(terrain, base, feature.height_m) : null;
  const modeled = lifeSciences ? lifeSciencesGeometry(feature, extrudeFootprint, foundation) : patternedRoof ?? detailedBuilding?.geometry;
  const naveHeight = review?.model_nave_roof_height_m ?? 16.98;
  const towerHeight = chapelSurvey ? chapelSurvey.tower_crown_elevation_m-terrain.referenceElevation-base
    : review?.model_tower_height_m ?? feature.height_m;
  const height = chapelSurvey ? chapelSurvey.shell_eaves_elevation_m-terrain.referenceElevation-base
    : chapel ? chapelBaseHeight * naveHeight / 16.98
    : university && review ? review.model_roof_elevation_m - terrain.referenceElevation - base
      : stage?.model_height_m ?? feature.height_m;
  const libraryRoof = hannon ? hannonRoofProfile(hannon, terrain, base, height) : null;
  const lowerFootprint = hannon ? hannonLowerFootprint(feature.footprint_xz_m, hannon) : null;
  const { footprint_xz_m: footprint, inner_rings_xz_m: holes = [] } = feature;
  const hannonGround = hannon?.ground_storey_m ?? 0;
  const passage = terrain && sites?.pereira_passage?.building_id === feature.id ? sites.pereira_passage : null;
  let geometry = modeled;
  if (hannon) {
    geometry = extrudeFootprint(hannonUpperFootprint(footprint, hannon), [], libraryRoof.deck - hannonGround).translate(0, hannonGround, 0);
  } else if (stage) {
    geometry = lawtonStageRoofGeometry(footprint,stage,terrain.referenceElevation,base);
  } else if (athletics) {
    geometry = extrudeFootprint(footprint, holes, athletics[1].shell_height_m + foundation).translate(0, -foundation, 0);
  } else {
    geometry ??= passage ? buildPereiraShell(passage, terrain, base, foundation, extrudeFootprint)
      : extrudeFootprint(chapelShellFootprint(footprint,chapelSurvey?.south_frontage), holes,
        height + foundation).translate(0, -foundation, 0);
  }
  geometry.computeBoundingBox();

  const { color, baseColor } = TARGET_APPEARANCE[feature.id] ?? { color: 0x9b5369, baseColor: 0xf1eee6 };
  const buildingColor = stage ? 0xc5c5c2 : detailedBuilding?.color ?? leavey?.colors.wall ?? baseColor;
  const finish = stage ? { roughness:.43, metalness:.48, side:THREE.DoubleSide } : { roughness:.88 };
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: buildingColor, ...finish }));
  mesh.name = feature.name || feature.id;
  mesh.position.y = base;
  if (stage) {
    const deckFootprint=lawtonStageDeckFootprint(footprint,stage,terrain.referenceElevation,base);
    const deckTop=stage.deck_elevation_m-terrain.referenceElevation-base;
    const bottom=Math.min(deckTop-.22,-foundation);
    const deck=extrudeFootprint(deckFootprint,[],deckTop-bottom).translate(0,bottom,0);
    mesh.add(buildLawtonStage(footprint,stage,deck,terrain,base));
  }
  if (hannon) {
    const lower = extrudeFootprint(lowerFootprint, [], hannonGround + foundation).translate(0, -foundation, 0);
    const groundStorey = new THREE.Mesh(lower, mesh.material);
    groundStorey.castShadow = groundStorey.receiveShadow = true;
    groundStorey.userData.walkSolid = groundStorey.userData.walkBlocker = true;
    mesh.add(groundStorey, buildHannonFacade(feature, hannon, hannonGround, terrain, base, libraryRoof));
  }
  if (detailedBuilding) mesh.add(detailedBuilding.group);
  if (greenRoof) mesh.add(greenRoof.group);
  if (leavey) mesh.add(buildLeaveyFacade(feature, leavey, roofSurvey && terrain
    ? { record: roofSurvey, base, terrain } : null));
  if (athletics) mesh.add(buildAthleticBuilding(...athletics, height));
  if (chapel) mesh.add(buildChapelParts(towerHeight, naveHeight, sites?.streetscape?.chapel_east,
    sites?.streetscape?.chapel_west, terrain, base, chapelSurvey));
  if (terrain && feature.id === 'way/364867684') {
    const bridgeExitHeight = bridgeExitElevation - terrain.referenceElevation - base;
    const sheaLevel = sites?.shea_terrace?.base_elevation_m;
    const sheaFloorHeight = Number.isFinite(sheaLevel) ? sheaLevel - terrain.referenceElevation - base : undefined;
    const entrance = sites?.university_arrival?.plaza;
    const mainEntry = entrance && { floor: entrance.sill_elevation_m - terrain.referenceElevation - base, run: entrance.façade_run_m };
    mesh.add(buildUniversityHallParts(feature.footprint_xz_m, height, bridgeExitHeight, sheaFloorHeight, mainEntry));
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.featureId = feature.id;

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry, EDGE_THRESHOLD_DEGREES),
    new THREE.LineBasicMaterial({
      color: 0x756e5f,
      transparent: true,
      opacity: feature.target ? 0.48 : 0.25,
    }),
  );
  outline.userData.defaultOpacity = outline.material.opacity;
  mesh.add(outline);

  const center = geometry.boundingBox.getCenter(new THREE.Vector3()).add(mesh.position);
  const topY = stage ? base + geometry.boundingBox.max.y : passage ? passage.highest_elevation_m - terrain.referenceElevation : libraryRoof ? base + libraryRoof.top : greenRoof ? base + greenRoof.top : detailedBuilding ? base + detailedBuilding.top : patternedRoof ? patternedRoof.boundingBox.max.y + base + (roofSurvey.turret ? 0 : 0.27)
    : base + (chapel ? towerHeight : height + (university ? 0.65 : leavey || athletics ? 0.27 : 0));
  return { feature, mesh, outline, center, color, baseColor: buildingColor, topY, hasArchitecturalDetails: Boolean(detailedBuilding || stage), roofVegetation: greenRoof?.green };
}

function makeRoadLayer(ways, bbox, campus, { color, width, elevation }) {
  const positions = [];
  for (const way of ways) {
    const { centerline_xz_m: points, osm_node_ids: nodes } = way;
    for (let i = 1; i < points.length; i++) {
      if (way.indoor_segments && !isOutdoorSegment(way, nodes[i - 1], nodes[i])) continue;
      const segment = clipSegment(points[i - 1], points[i], bbox);
      if (!segment) continue;
      for (const [from, to] of campus.segments(segment.slice(0, 2), segment.slice(2))) {
        const [x1, z1] = from, [x2, z2] = to;
        const length = Math.hypot(x2 - x1, z2 - z1);
        if (length < 1e-6) continue;

        const dx = (z1 - z2) * width / (2 * length);
        const dz = (x2 - x1) * width / (2 * length);
        const a = [x1 + dx, elevation, z1 + dz];
        const b = [x1 - dx, elevation, z1 - dz];
        const c = [x2 + dx, elevation, z2 + dz];
        const d = [x2 - dx, elevation, z2 - dz];
        positions.push(...a, ...b, ...c, ...c, ...b, ...d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
}

export function clipSegment(start, end, bounds) {
  let enter = 0;
  let leave = 1;
  for (let axis = 0; axis < 2; axis++) {
    const lower = bounds[axis];
    const upper = bounds[axis + 2];
    const delta = end[axis] - start[axis];
    if (delta === 0) {
      if (start[axis] < lower || start[axis] > upper) return null;
      continue;
    }

    const first = (lower - start[axis]) / delta;
    const second = (upper - start[axis]) / delta;
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
    if (enter > leave) return null;
  }

  const dx = end[0] - start[0];
  const dz = end[1] - start[1];
  return [start[0] + dx * enter, start[1] + dz * enter, start[0] + dx * leave, start[1] + dz * leave];
}
