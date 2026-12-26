import * as THREE from './vendor/three/three.module.min.js';
import { campusTerrain } from './campus-terrain.js?v=b7a';
import { gradeDrollingerDeck } from './campus-fields.js?v=b7a';
import { gradeDelReyTerrace } from './del-rey-approach.js?v=b7a';
import { recordedWalkProfiles } from './recorded-walks.js?v=b7a';
import { drollingerFieldAccess, drollingerGarageGrade, drollingerPortalPavement } from './drollinger-parking.js?v=b7a';
import { buildLeaveyApproach } from './campus-bridge.js?v=b7a';
import { gradeLincolnServiceRamp, lincolnRampDetail } from './campus-lincoln-entry.js?v=b7a';
import { universityGarageGrade, universityGarageProfiles } from './campus-university-hall.js?v=b7a';
import { universityFlagpoleTerrace } from './campus-university-terrace.js?v=b7a';
import { pereiraAnnexWalkProfile } from './campus-facilities.js?v=b7a';
import { peaceGardenTerrainControls, peaceGardenWalkSurfaces } from './interfaith-garden.js?v=b7a';
import { leaveyEastStairGroundControls } from './leavey-east-stairs.js?v=b7a';
import { whelanEntryPavement } from './whelan-frontage.js?v=b7a';
import { robertsNorthPavement, robertsNorthTerrainControls } from './st-roberts-north-link.js?v=b7a';
import { sunkenGardenTerrainControls, sunkenGardenWalkProfiles } from './sunken-garden-steps.js?v=b7a';
import { gradeBoveTerrace } from './bove-terrace.js';
import { gradeWestReturns } from './campus-perimeter.js?v=b7a';
import { gradeSheaTerrace } from './campus-shea-terrace.js?v=b7a';
import { gradeEastAnnexAisle } from './campus-eastern-aisle.js?v=b7a';
import { gradeHannonCourt } from './life-sciences-court.js?v=b7a';
import { gradeRainsRoadside } from './rains-frontages.js?v=b7a';
import { gradeArcOfTimeStair } from './campus-arc-of-time.js?v=b7a';
import { chapelFrontProfiles, chapelWestRampProfile } from './campus-chapel.js?v=b7a';
import { FOUNDERS_COURT_LIFT } from './founders-quad.js?v=b7a';
import { maloneTerraceRampProfile } from './malone-terrace-ramp.js?v=b7a';
import { MALONE_WEST_APRON_LIFT } from './campus-central-buildings.js?v=b7a';
import { roadGrades } from './road-grades.js';

function gradeSurveyedPaths(surveys, datum) {
  const reaches = surveys.map(({ width_m: width, collar_m: collar = 1.6, shoulder_m: shoulder = .2, knots_xzy_m: knots }) => {
    const halfWidth = width / 2;
    const xs = knots.map(([x]) => x), zs = knots.map(([,z]) => z);
    const pad = halfWidth + collar;
    const bounds = [Math.min(...xs)-pad,Math.min(...zs)-pad,Math.max(...xs)+pad,Math.max(...zs)+pad];
    const segments = knots.slice(1).map(([x, z, h], i) => {
      const [ax, az, ah] = knots[i];
      const dx = x - ax, dz = z - az;
      return { ax, az, y: ah - datum, dx, dz, rise: h - ah, square: dx * dx + dz * dz };
    });
    return { halfWidth, collar, shoulder, bounds, segments };
  });
  return (x, z, ground) => {
    let strength = 0, elevation = ground;
    for (const { halfWidth, collar, shoulder, bounds:[left,top,right,bottom], segments } of reaches) {
      if (x<left || x>right || z<top || z>bottom) continue;
      let nearest = Infinity, at = ground;
      for (const { ax, az, y, dx, dz, rise, square } of segments) {
        const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / square, 0, 1);
        const distance = Math.hypot(x - ax - t * dx, z - az - t * dz);
        if (distance >= nearest) continue;
        nearest = distance;
        at = y + t * rise;
      }
      const weight = 1 - THREE.MathUtils.smoothstep(nearest, halfWidth + shoulder, halfWidth + collar);
      if (weight <= strength) continue;
      strength = weight;
      elevation = at;
    }
    return THREE.MathUtils.lerp(ground, elevation, strength);
  };
}

export function buildWestchesterTerrain(data, terrainSource, terrainPatchSource, sites, plantings) {
  const interpretedLawns = (plantings?.zones ?? []).flatMap((zone) => zone.patches
    .filter((patch) => patch.surface === 'lawn' && patch.elevation !== 'roof')
    .map((patch) => ({ surface: patch.ground_surface ?? 'grass', footprint_xz_m: [...patch.ring_xz_m, patch.ring_xz_m[0]] })));
  const leaveyApproach = sites ? buildLeaveyApproach(data, sites.walkways, terrainSource.reference_elevation_m) : null;
  const wayById = new Map(data.highways.map(way => [way.id, way]));
  const garden = sites?.public_art?.interfaith;
  const mbongiBank = sites?.north_quad?.mbongi_approach?.bluff_bank;
  const maloneRamp = sites?.central?.buildings?.['way/420829714']?.terrace_ramp;
  const localPavement = gradeSurveyedPaths([
    ...peaceGardenTerrainControls(garden,wayById),
    ...robertsNorthTerrainControls(sites?.central?.st_roberts_north_link,wayById),
    ...(maloneRamp?.controls ?? []),
    ...(sites?.university_arrival?.short_stay_crossing?.approach_controls ?? []),
    ...sunkenGardenTerrainControls(sites?.north_quad?.sunken_stairways,wayById),
    ...(mbongiBank?.pavement_controls ?? []),
    ...leaveyEastStairGroundControls(sites?.leavey?.landscape?.east_stair_walk),
    ...(sites?.leavey?.landscape?.surveyed_pavement ?? []),
    ...(sites?.streetscape?.rains_junction?.surveyed_pavement ?? []),
    ...(sites?.streetscape?.surveyed_pavement ?? []),
    ...(sites?.infill?.buildings?.['way/420831181']?.east?.ground_controls ?? []),
    ...(sites?.west_housing?.rains_court?.surveyed_pavement ?? []),
  ], terrainSource.reference_elevation_m);
  const lincolnGrade = sites?.lincoln_entry ? gradeLincolnServiceRamp(sites.lincoln_entry.service_ramp, terrainSource.reference_elevation_m) : null;
  const universityGrade = universityGarageGrade(sites?.university_arrival, terrainSource?.reference_elevation_m);
  const drollinger = sites?.athletics?.fields?.drollinger;
  const drollingerField = data.land_surfaces?.find(({ id }) => id === drollinger?.id);
  const gradeDeck = gradeDrollingerDeck(drollingerField,drollinger,terrainSource?.reference_elevation_m);
  const gradeGarage = drollingerGarageGrade(drollingerField,drollinger?.garage,terrainSource?.reference_elevation_m);
  const flagpoleTerrace = universityFlagpoleTerrace(sites?.university_arrival?.flagpole_stairs,terrainSource.reference_elevation_m);
  const sheaBuilding = data.buildings.find(({ id }) => id === sites?.shea_terrace?.building_id);
  const westReturns = gradeWestReturns(sheaBuilding,sites?.west_perimeter?.upper_edge,terrainSource?.reference_elevation_m);
  const sheaGrade = gradeSheaTerrace(sheaBuilding?.footprint_xz_m, sites?.shea_terrace, terrainSource?.reference_elevation_m);
  const boveGrade = gradeBoveTerrace(sites?.public_art?.nine_muses?.terrace, terrainSource.reference_elevation_m);
  const eastAisleGrade = gradeEastAnnexAisle(sites?.east_annex_aisle, terrainSource?.reference_elevation_m);
  const delReyGrade = gradeDelReyTerrace(sites?.north_quad?.del_rey_approach, terrainSource?.reference_elevation_m);
  const hannonCourt = sites?.academic_core?.hannon_court;
  const arcOfTime = sites?.academic_core?.arc_of_time;
  const hannonCourtGrade = gradeHannonCourt(hannonCourt,terrainSource?.reference_elevation_m);
  const arcStairGrade=gradeArcOfTimeStair(arcOfTime,terrainSource?.reference_elevation_m);
  const rainsRoadside = gradeRainsRoadside(sites?.west_housing?.rains_roadside, terrainSource.reference_elevation_m);
  const matchingPatches = terrainPatchSource?.schema_version === 1
    && terrainPatchSource.origin_wgs84.join(',') === data.origin_wgs84.join(',')
    && terrainPatchSource.reference_elevation_m === terrainSource.reference_elevation_m;
  const roads = matchingPatches ? roadGrades(terrainPatchSource.road_grades) : null;
  const gradeTerrain = (x, z, source) => {
    const height = roads?.grade(x, z, source) ?? source;
    const westCampus = localPavement(x, z, leaveyApproach?.gradeTerrain(x, z, height) ?? height);
    const rainsGrade = rainsRoadside?.(x,z,westCampus) ?? westCampus;
    const westEntry = lincolnGrade?.(x, z, rainsGrade) ?? rainsGrade;
    const graded = gradeGarage(x,z,gradeDeck(x,z,universityGrade(x,z,westEntry)));
    if (delReyGrade && x > -30 && x < 40 && z > -350 && z < -280) return delReyGrade(x,z,graded);
    if (eastAisleGrade && x > 51.8 && z > -139 && z < -17.7) return eastAisleGrade(x,z,graded);
    const arrivalGrade = flagpoleTerrace?.grade(x,z,graded) ?? graded;
    const terraceGrade = westReturns(x,z,sheaGrade?.(x,z,arrivalGrade) ?? arrivalGrade);
    const gardenGrade = boveGrade?.(x,z,terraceGrade) ?? terraceGrade;
    const courtGrade = hannonCourtGrade?.(x,z,gardenGrade) ?? gardenGrade;
    return arcStairGrade?.(x,z,courtGrade) ?? courtGrade;
  };
  const rampDetail = lincolnGrade && lincolnRampDetail(sites.lincoln_entry.service_ramp);
  const groundDetail = (...box) => Math.max(roads?.detail(...box) ?? 0, rampDetail?.(...box) ?? 0);
  const terrainPatches = matchingPatches ? terrainPatchSource.patches : [];
  const bluffBankSurfaces = mbongiBank ? [
    { surface:'mulch', footprint_xz_m:mbongiBank.mulch_ring_xz_m },
    { surface:'bluff_lawn', footprint_xz_m:mbongiBank.lawn_ring_xz_m },
  ] : [];
  const terrain = campusTerrain(terrainSource, data.view_bbox_xz_m, [...bluffBankSurfaces, ...(drollinger?.garage?.ground_surfaces ?? []), ...(data.land_surfaces ?? []), ...interpretedLawns, ...(sites?.bluff?.ground_surfaces ?? []),
      ...(sites?.entry_signs?.ground_surfaces ?? []), ...(sites?.academic_core?.ground_surfaces ?? [])],
      gradeTerrain, terrainPatches, groundDetail, sites?.ground_extent?.ring_xz_m);
  const pavementProfiles = universityGarageProfiles(sites?.university_arrival, terrain);
  for (const [id, profile] of peaceGardenWalkSurfaces(garden,wayById,terrain)) {
    pavementProfiles.set(id, profile.tread ? {...profile,stairs:true} : profile);
  }
  for (const {way_id,profile} of sunkenGardenWalkProfiles(sites?.north_quad?.sunken_stairways,wayById,terrain)) {
    pavementProfiles.set(way_id,{...profile,stairs:true});
  }
  for (const [id,profile] of robertsNorthPavement(sites?.central?.st_roberts_north_link,wayById,terrain)) pavementProfiles.set(id,profile);
  const whelan=sites?.north_quad?.buildings?.['way/420829721']?.whelan_frontage;
  if (whelan) pavementProfiles.set(whelan.entry_path.way_id,whelanEntryPavement(whelan,terrain));
  const fieldAccess = drollingerFieldAccess(drollinger, terrain);
  if (fieldAccess) pavementProfiles.set(fieldAccess.way, fieldAccess);
  const annexApproach=pereiraAnnexWalkProfile(sites?.facilities_frontage?.annex_rear_approach,terrain);
  if (annexApproach) pavementProfiles.set(annexApproach.way,annexApproach);
  const vehiclePortal = drollingerPortalPavement(drollinger,terrain);
  if (vehiclePortal) pavementProfiles.set(vehiclePortal.way,vehiclePortal);
  for (const [id, profile] of flagpoleTerrace?.profiles ?? []) pavementProfiles.set(id,profile);
  for (const [id, profile] of chapelFrontProfiles(terrain,sites?.forecourt)) {
    pavementProfiles.set(id,profile);
  }
  const chapel = sites?.streetscape?.chapel_west;
  const chapelRamp = chapelWestRampProfile(terrain,chapel);
  if (chapelRamp) pavementProfiles.set(chapel.walk_link.id,chapelRamp);
  if (maloneRamp) pavementProfiles.set(maloneRamp.way_id,maloneTerraceRampProfile(terrain,maloneRamp));
  const malone = sites?.central?.buildings?.['way/420829714']?.west_front?.approach;
  if (malone) pavementProfiles.set(malone.id, {
    heightAt: (x,z) => terrain.heightAt(x,z) + MALONE_WEST_APRON_LIFT,
    width: malone.width_m,
  });
  for (const way of sites?.north_quad?.founders_approach?.routes ?? []) {
    if (way.authored_pavement) pavementProfiles.set(way.id, {
      heightAt: (x,z) => terrain.heightAt(x,z) + FOUNDERS_COURT_LIFT,
      width: way.width_m,
    });
  }
  for (const [id, profile] of recordedWalkProfiles(sites?.recorded_walks, terrain.referenceElevation)) pavementProfiles.set(id, profile);
  return { terrain, leaveyApproach, pavementProfiles, flagpoleTerrace };
}
