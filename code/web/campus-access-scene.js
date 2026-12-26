import { registerWalkFixtures } from './campus-walk-fixtures.js';
import { addVergeGrades } from './campus-verges.js';
import { buildParkingStallLayer } from './campus-parking-stalls.js?v=b7a';
import { keepAboveGround } from './campus-map-layers.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { physicalTrafficSigns } from './campus-transport.js?v=access-inventory';
import { makeFreeWalk } from './campus-free-walk.js?v=b5m';
import { campusWalkLimits } from './campus-walk-limits.js?v=b7a';
import { campusRoadScope } from './campus-road-scope.js';
import { maskMaloneServiceGround } from './malone-service-frontage.js?v=b7a';
import { buildModel } from './model.js?v=b7a';
import { lifeSciencesRecess, lifeSciencesVehicleOnly, lifeSciencesWalkProfiles, maskLifeSciencesRecesses } from './life-sciences-access.js?v=b7a';
import { arcOfTimeStairs } from './campus-arc-of-time.js?v=b7a';
import { hannonCourtProfiles } from './life-sciences-court.js?v=b7a';
import { buildSiteDetails, doolanEastPlatformProfile } from './site-details.js?v=b7a';
import { EYE_HEIGHT } from './walk.js?v=campus-explorer';
import { buildCampusTrees, buildLandscape } from './landscape.js?v=b7a';
import { buildEngineeringDetails } from './engineering-details.js?v=b7a';
import { buildWestchesterTerrain } from './westchester-terrain.js?v=b7a';
import { cutDrollingerStairOpening, drollingerCoreRecess, drollingerStairRecess, maskDrollingerStairGround } from './drollinger-parking.js?v=b7a';
import { buildMobilityAreas } from './campus-mobility-areas.js?v=b7a';
import { buildCampusMobility, makeControls } from './campus-mobility.js?v=b7a';
import { maskUniversityGarageOpenings } from './campus-university-hall.js?v=b7a';
import { buildUniversityFlagpoleStairs, maskUniversityFlagpoleGround } from './campus-university-terrace.js?v=b7a';
import { maskSheaTerrace } from './campus-shea-terrace.js?v=b7a';
import { buildLandmarkSites } from './campus-landmark-sites.js?v=b7a';
import { spiritMarkWalkProfile } from './campus-spirit-mark.js?v=b7a';
import { leaveyEastStairProfiles } from './leavey-east-stairs.js?v=b7a';
import { eastWingRecess } from './leavey-east-stairs.js?v=b7a';
import { sunkenGardenTerrainCut } from './sunken-garden-steps.js?v=b7a';
import { buildStreetFrontages } from './campus-streetscape.js?v=b7a';
import { lawtonStairProfile } from './campus-lawton-approach.js?v=b7a';
import { delReyGarageCuts, maskDelReyGarageGround, delReyWalkProfiles, maskDelReyStairGround } from './del-rey-approach.js?v=b7a';

// 'Curb returns at mapped crossings' stay out: the roadway above them must hide them at every angle.
const upperFinishes = new Set(['Junction · contiguous asphalt apron',
  'LMU Drive · full-width asphalt at University Hall', 'Hughes Terrace · asphalt to the field gate',
  'Loyola Circle · north asphalt to the flagpole court', 'Pereira Annex · charcoal asphalt parking apron',
  'Gersten forecourt · concrete approach to Tennis Center', 'Whelan Lane · Lot W entrance · asphalt parking lane',
  'Rosecrans Lane · planted traffic island', 'Palm Quad · drought-tolerant planting bed',
  'Gersten south · asphalt service apron', 'McCarthy court · rose-tinted concrete',
  'Pereira south · formed concrete apron and door approach', 'Ignatian Commons · shade garden']);
// Road paint stays above those finishes from every angle.
const roadPaint = /^Zebra markings|crosswalk stripe|crosswalk marks|zebra (?:bars|crossings)|painted (?:STOP|stop|arrows|word)|(?:white|yellow) .*lines?$|cent(?:er|re) (?:lines?|paint)|edge paint|short-stay|parking-lane line|speed cushion markings/;

export function buildCampusAccessScene({ data, sites, plantings, terrainSource, terrainPatchSource, roofSource, access, transport }) {
  const campus = Boolean(data.campus_boundary);
  const { hannonCourt, arcOfTime, malone, lawton, delRey, drollingerStair, peaceGarden, spiritMark } = access;
  const sheaBuilding = data.buildings.find(({ id }) => id === sites?.shea_terrace?.building_id);
  const drollingerStairCut = drollingerStairRecess(drollingerStair);
  const northStairDown = sites?.athletics?.fields?.drollinger?.garage?.north_stair?.down;
  const northStairCut = drollingerStairRecess(northStairDown);
  const drollingerCoreCut = drollingerCoreRecess(sites?.athletics?.fields?.drollinger?.garage?.east_reveal?.stair_core);
  const delReyCuts = delReyGarageCuts(delRey).map(({ a, b, near, far }) => {
    const run=Math.hypot(b[0]-a[0],b[1]-a[1]), ux=(b[0]-a[0])/run, uz=(b[1]-a[1])/run;
    return (x,z) => { const s=(x-a[0])*ux+(z-a[1])*uz, d=-(x-a[0])*uz+(z-a[1])*ux; return s>0 && s<run && d>near && d<far; };
  });
  const { terrain, leaveyApproach, pavementProfiles, flagpoleTerrace } = terrainSource
    ? buildWestchesterTerrain(data, terrainSource, terrainPatchSource, sites, plantings)
    : { terrain: null, leaveyApproach: null };
  const sunkenGardenCut = terrain && sunkenGardenTerrainCut(sites?.north_quad?.sunken_stairways,
    new Map(data.highways.map((way) => [way.id, way])), terrain.surface.material,
    eastWingRecess(sites?.leavey?.landscape?.east_stair_walk?.wall_side_stair));
  if (terrain) {
    maskUniversityGarageOpenings(terrain.surface.material, sites?.university_arrival);
    maskDelReyStairGround(terrain.surface.material, delRey?.stair);
    maskDelReyGarageGround(terrain.surface.material, delRey);
    maskDrollingerStairGround(terrain.surface.material, drollingerStair, sites?.athletics?.fields?.drollinger?.garage?.east_reveal, northStairDown);
    maskMaloneServiceGround(terrain.surface.material,malone?.service_well);
    maskUniversityFlagpoleGround(terrain.surface.material, flagpoleTerrace);
    maskSheaTerrace(terrain.surface.material, sheaBuilding?.footprint_xz_m, sites?.shea_terrace);
    if (sites) maskLifeSciencesRecesses(terrain.surface.material);
  }
  const residenceRoofs = sites && roofSource?.schema_version === 1
    && roofSource.origin_wgs84.join(',') === data.origin_wgs84.join(',') ? roofSource : null;
  const infillBuildings = sites?.infill?.buildings;
  for (const feature of data.buildings) {
    feature.name ??= infillBuildings?.[feature.id]?.name ?? null;
  }
  const model = buildModel(data, terrain, sites, residenceRoofs);
  const scene = new THREE.Scene();
  scene.add(model.group);
  if (flagpoleTerrace) scene.add(buildUniversityFlagpoleStairs(flagpoleTerrace,terrain));
  const doolanAccess = sites?.engineering_quad?.doolan_access;
  scene.add(buildSiteDetails(model.buildings, terrain, doolanAccess));
  const doolanWalk = terrain && doolanAccess?.east_platform
    ? ['way/1077827130', 'lmu/path/doolan-south-stair'].map((way_id) => ({
      way_id, profile: doolanEastPlatformProfile(terrain, doolanAccess.east_platform),
    })) : [];
  const centralStairs = sites?.central?.stairways ?? [];
  const lawtonStair = lawton && lawtonStairProfile(data.highways.find(({id}) => id === lawton.steps.way), terrain, lawton.steps);
  // Whole pavement areas where a strip per mapped line left gaps, stubs and overlaps
  data.ground_patches = sites?.streetscape?.ground_patches?.patches;
  data.pavement_hidden = sites?.streetscape?.ground_patches?.hidden_walk_segments;
  // The delivery drive of University Hall goes on under the lawn at the level of its portal
  const covered = terrain && sites?.lincoln_entry?.service_ramp;
  if (covered?.covered_way_id) pavementProfiles.set(covered.covered_way_id, {
    authoredSurface: true, heightAt: () => covered.portal_floor_elevation_m - terrain.referenceElevation,
  });
  const mobility = terrain ? buildCampusMobility(data, terrain, sites?.walkways, leaveyApproach,
    [...(sites?.leavey?.landscape?.stairways ?? []), ...leaveyEastStairProfiles(sites?.leavey?.landscape?.east_stair_walk,terrain), ...centralStairs, ...doolanWalk, ...(sites?.academic_core?.stairs ?? []),
      ...(peaceGarden?.approach_detail ? [] : peaceGarden?.stairs ?? []), ...delReyWalkProfiles(delRey, terrain), ...hannonCourtProfiles(data,terrain,hannonCourt),
      ...arcOfTimeStairs(data,terrain,arcOfTime), ...spiritMarkWalkProfile(data,spiritMark,terrain),
      ...(sites ? lifeSciencesWalkProfiles(terrain) : []),
      ...(lawtonStair ? [{ way_id: lawton.steps.way, profile: lawtonStair }] : [])], sites?.central?.regents_fan, pavementProfiles, physicalTrafficSigns(sites), sites?.streetscape?.junction_fit) : null;
  if (mobility) scene.add(mobility.group);
  const landmarkSites = sites ? buildLandmarkSites(data, sites, terrain) : null;
  if (landmarkSites) scene.add(landmarkSites.group, landmarkSites.vegetation);
  if (sites?.streetscape) scene.add(buildStreetFrontages(model.buildings, terrain, sites.streetscape));

  // These finishes lie within millimetres of the pavement around them. Draw them on top; heights stay as they are.
  scene.traverse(({ name, material }) => {
    if (!material || Array.isArray(material)) return;
    const paint = roadPaint.test(name);
    if (paint || upperFinishes.has(name)) Object.assign(material, { polygonOffset: true, polygonOffsetFactor: paint ? -3 : -2, polygonOffsetUnits: paint ? -16 : -8 });
  });

  const landscape = campus ? (terrain ? buildCampusTrees(data, plantings, terrain, model.buildings) : null)
    : data.land_surfaces ? buildLandscape(data, plantings) : null;
  if (landscape) scene.add(landscape.group);
  if (data.land_surfaces) scene.add(buildEngineeringDetails(model.buildings, data.highways, terrain, sites?.engineering_quad, hannonCourt));
  const stopLines = [];
  if (mobility) {
    scene.traverse(({ userData }) => {
      if (userData.stopLine) stopLines.push(userData.stopLine);
    });
    const lineMarkers = makeControls(stopLines.map((record) => ({
      ...record, control: 'stop_line', modelSigns: [],
      xz_m: record.line[0].map((axis, i) => (axis + record.line[1][i]) / 2),
    })), terrain);
    for (const marker of [...lineMarkers.children]) mobility.traffic.add(marker);
    // Stop lines drawn with the other road paint, listed in the campus database
    const further = (data.lanes?.stop_lines ?? []).filter(({ xz_m: [x, z] }) => !lineMarkers.children.some(({ position }) => Math.hypot(position.x - x, position.z - z) < 3));
    const paint = makeControls(further.map((record) => ({ ...record, name: 'Painted stop line', control: 'stop_line', modelSigns: [] })), terrain);
    for (const marker of [...paint.children]) mobility.traffic.add(marker);
  }
  const travelAreas = terrain && data.land_surfaces
    ? buildMobilityAreas(terrain, data.land_surfaces, sites?.mobility_areas ?? [], scene, transport?.parking_facilities) : null;
  if (travelAreas) scene.add(travelAreas.group);
  const parkingStalls = travelAreas && buildParkingStallLayer(scene, terrain, data.lanes?.stalls, data.lanes?.parking);
  if (parkingStalls) scene.add(keepAboveGround(parkingStalls.layer));
  const allowsFootTravel = terrain && campusWalkLimits(data,sites,terrain,sunkenGardenCut);
  const poolApron = sites?.athletics?.pool?.apron_ring_xz_m;
  const poolGround = poolApron && campusRoadScope({ footprint_xz_m: poolApron });
  cutDrollingerStairOpening(scene,mobility,drollingerStair);
  // Two raised sidewalk transitions between Drollinger and Lawton Plaza.
  const joins = [];
  if (drollingerStair) joins.push({way:'way/1305997892',point:drollingerStair.centerline_xz_m[0]});
  const rains = data.highways.find(w=>w.id==='way/816965794');
  const corner = rains?.centerline_xz_m[rains.osm_node_ids.indexOf(7630230492)];
  if (corner) joins.push({way:rains.id,point:corner},{way:'way/816965793',point:corner});
  // At these two joins a raised apron meets ordinary paving, not bare terrain.
  for (const [way,node] of [['way/1191915544',7630064716],['way/1077827097',9882120392],['way/1077827098',9882120392]]) {
    const road=data.highways.find(w=>w.id===way);
    const point=road?.centerline_xz_m[road.osm_node_ids.indexOf(node)];
    if(point) joins.push({way,point,pavedSeam:true});
  }
  if (campus && terrain && sites) addVergeGrades(scene,terrain);
  if (terrain && campus) registerWalkFixtures(scene);
  const freeWalk = terrain ? makeFreeWalk({
      joins,
      scene, buildings:model.meshes, bounds:data.view_bbox_xz_m, eyeHeight:EYE_HEIGHT,
      groundHeight:(x,z)=>poolGround?.includes([x,z]) || sunkenGardenCut?.(x,z) || drollingerStairCut(x,z) || drollingerCoreCut(x,z) || northStairCut(x,z) || delReyCuts.some(cut=>cut(x,z)) || flagpoleTerrace?.recess(x,z) || (sites && lifeSciencesRecess(x,z))
        ? null : terrain.heightAt(x,z),
      allowed:(x,z,feet)=>allowsFootTravel(x,z,feet) && !(sites && lifeSciencesVehicleOnly(terrain,x,z,feet)),
    }) : null;
  if (freeWalk && mobility) {
    // Route and GIS heights refer to the same physical layer as the walker.
    // Only snap within one permitted step of the authored profile. Keep the
    // original profile inside voids or below other levels of a structure.
    const approaches=new Set(data.highways.filter(w=>w.pedestrian_candidate||w.shared_parking_access).map(w=>w.id));
    const baseHeight=mobility.walkHeight;
    mobility.driveHeight=baseHeight;
    mobility.walkHeight=(way,x,z)=>{
      const h=baseHeight(way,x,z);
      if(!approaches.has(way)) return h;
      const p=freeWalk.routePosition([x,h+EYE_HEIGHT,z]);
      return p && Math.abs(p[1]-EYE_HEIGHT-h)<=.34 ? p[1]-EYE_HEIGHT : h;
    };
    mobility.alignCorridors(freeWalk.visualSupport);
  }
  return { residenceRoofs, infillBuildings, model, scene, centralStairs, mobility, travelAreas, parkingStalls, landmarkSites, landscape, freeWalk, terrain, stopLines };
}
