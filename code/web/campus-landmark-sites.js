import { buildMeasuredStructures } from './campus-measured-structures.js?v=b8a';
import { buildRecordedEntrances } from './recorded-entrances.js?v=b8a';
import { trafficLayerId } from './campus-map-layers.js?v=b7a';
import * as THREE from './vendor/three/three.module.min.js';
import { buildFoleyFrontageTrees } from './foley-annex.js?v=b8a';
import { buildArcOfTime } from './campus-arc-of-time.js?v=b8a';
import { buildHannonCourt } from './life-sciences-court.js?v=b8a';
import { buildUniversityArrival } from './campus-university-hall.js?v=b8a';
import { buildLincolnEntry } from './campus-lincoln-entry.js?v=b7a';
import { buildPereiraPassage } from './campus-pereira-passage.js?v=b7a';
import { buildSouthHousingGround } from './campus-south-housing.js?v=b8a';
import { buildSheaTerrace } from './campus-shea-terrace.js?v=b8a';
import { buildEastQuadGround } from './campus-east-quad.js?v=b7a';
import { addPalmCourtDetail } from './palm-quad.js?v=b8a';
import { addDaumApproach } from './daum-approach.js?v=b8a';
import { addDelReyApproach } from './del-rey-approach.js?v=b8a';
import { buildNorthQuadGround } from './campus-north-quad.js?v=b8a';
import { addWhelanLotDetails } from './whelan-lot.js?v=b8a';
import { addMbongiGround } from './mbongi-approach.js?v=b8a';
import { addFoundersQuad } from './founders-quad.js?v=b8a';
import { buildCentralGround } from './campus-central.js?v=b8a';
import { buildMappedStairs } from './campus-stairs.js?v=walk-junctions';
import { buildBluffLetters, buildBluffSite, buildXavierEntryGarden, clippedHedges } from './campus-bluff-site.js?v=b8a';
import { buildWestHousingGround } from './campus-west-housing.js?v=b8a';
import { buildEntrySigns } from './campus-entry-signs.js?v=b8a';
import { addHedges } from './leavey-center-approaches.js?v=b8a';
import { addLoyolaCorridor } from './campus-loyola-corridor.js?v=b8a';
import { buildAcademicGround } from './campus-academic-core.js?v=b8a';
import { buildAthleticGround } from './campus-athletics.js?v=b8a';
import { buildCageVerge, buildLotGDetails } from './campus-infill.js?v=b9a';
import { buildSportsFields, buildEastParking, tintRing } from './campus-fields.js?v=b8a';
import { buildAlumniEast, buildAlumniWest } from './alumni-west.js?v=b8a';
import { buildLawtonApproach } from './campus-lawton-approach.js?v=b8a';
import { buildLawtonSeating } from './campus-lawton.js?v=lawton-stage';
import { buildXavierRearGround } from './xavier-rear.js?v=b8a';
import { buildLeaveyEastStairGround } from './leavey-east-stairs.js?v=b8a';
import { addUniversityShortStayGround } from './university-short-stay.js?v=b8a';
import { addWhelanEntranceGround } from './whelan-frontage.js?v=b8a';
import { buildRobertsNorthLink } from './st-roberts-north-link.js?v=b7a';
import { buildSunkenGardenStairs } from './sunken-garden-steps.js?v=b8a';
import { buildLeaveyCourtyard, buildLeaveyPlazaGround } from './campus-leavey.js?v=b8a';
import { buildStreetscape } from './campus-streetscape.js?v=b8a';
import { buildRoadMarkings } from './campus-road-markings.js';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js?v=gis-exhibit';
import { buildJesuitGround } from './jesuit-community.js?v=b8a';
import { buildFacilitiesGround } from './campus-facilities.js?v=b9a';
import { buildGardenGrasses, buildInterfaithGarden, buildPeaceGardenApproach } from './interfaith-garden.js?v=b7a';
import { buildNativeMeadows } from './campus-native-meadows.js?v=b8a';
import { buildEastHallNorthCourt } from './east-hall-exterior.js?v=b8a';
import { buildEastAnnexAisle } from './campus-eastern-aisle.js?v=b8a';
import { buildLeVeckePlanting } from './campus-bridge.js?v=b8a';
import { buildPublicArt } from './campus-public-art.js?v=b8a';
import { buildSpiritMark } from './campus-spirit-mark.js?v=b7a';
import { buildChildrensCenterGround } from './childrens-center.js?v=b8a';
import { buildCampusLighting } from './campus-lighting.js?v=westchester-access';
import { buildChapelFrontEntry, buildChapelWestRamp, chapelFrontApronProfile } from './campus-chapel.js?v=b8a';

import { addWestPerimeter } from './campus-perimeter.js?v=b8a';

export function buildLandmarkSites(data, sites, terrain) {
  const group = new THREE.Group();
  const signs = new THREE.Group();
  const roadMarkings = new THREE.Group();
  const crossingMarkings = new THREE.Group();
  crossingMarkings.userData.mapLayerId = trafficLayerId;
  group.name = 'Landmark paving, walls, and wayfinding';
  signs.name = 'Reference wayfinding panels';
  group.add(signs, roadMarkings, crossingMarkings);
  const ways = new Map(data.highways.map((way) => [way.id, way]));
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide });
  const stone = material(0xd9cbb2);
  const curb = material(0xaca79a);
  const white = material(0xfff8e6);
  const signboard = material(0x585146);
  const signPost = material(0x756c5a);
  function surface(name, positions, surfaceMaterial, parent = group) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    if (surfaceMaterial.map) setGroundUV(geometry);
    const mesh = new THREE.Mesh(geometry, surfaceMaterial);
    mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function box(parent, surfaceMaterial, width, height, depth, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), surfaceMaterial);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }

  const { north_xz_m: front, south_xz_m: curbside, width_m: width, panel_layout: layout } = sites.forecourt;
  if (layout) {
    const paving = [], joints = [];
    const fromZ = front[1], toZ = curbside[1];
    const apron = chapelFrontApronProfile(terrain,sites.forecourt);
    const floor = apron ?? terrain;
    const lift = apron ? 0 : layout.top_lift_m;
    const bed = [];
    drapedStrip(bed, front, curbside, width, floor, lift - .021);
    for (let row = 0; row < layout.rows; row++) {
      const from = THREE.MathUtils.lerp(fromZ, toZ, row / layout.rows);
      const to = THREE.MathUtils.lerp(fromZ, toZ, (row + 1) / layout.rows);
      const panelWidth = width / layout.columns;
      for (let column = 0; column < layout.columns; column++) {
        const centerX = front[0] - width / 2 + (column + 0.5) * panelWidth;
        drapedStrip(paving, [centerX, from + 0.013], [centerX, to - 0.013],
          panelWidth - 0.026, floor, lift);
      }
      if (row) drapedStrip(joints, [front[0] - width / 2, from], [front[0] + width / 2, from],
        0.026, floor, lift - .012);
    }
    surface('Sacred Heart Chapel · forecourt slab foundation', bed, material(0xaba69a));
    surface('Sacred Heart Chapel · light concrete panels', paving, groundMaterial('concrete', 0xd6cec0)).userData.walkSurface = true;
    surface('Sacred Heart Chapel · concrete control joints', joints, material(0xafa897));
  } else {
    const paving = [];
    drapedStrip(paving, front, curbside, width, terrain, 0.19);
    surface('Chapel forecourt paving', paving, stone);
  }

  if (sites.forecourt.entry) group.add(buildChapelFrontEntry(terrain,sites.forecourt));
  for (const record of sites.crosswalks) {
    const paint = [];
    const way = ways.get(record.id);
    if (!way) continue;
    const [[x, z], [endX, endZ]] = [way.centerline_xz_m[0], way.centerline_xz_m.at(-1)];
    const length = Math.hypot(endX - x, endZ - z);
    const dx = (endX - x) / length;
    const dz = (endZ - z) / length;
    const { bar_spacing_m: spacing = .81, bar_width_m: bar = .31, marking_width_m: width = 2.7,
      first_bar_m: first = .45, end_margin_m: margin = 0, lift_m: paintLift = .24, paint_offset_m: beside = 0, bars_off_road: [offStart, offEnd] = [0, 0] } = record;
    const startX = x - dz * beside, startZ = z + dx * beside;      // the paint can lie beside the line people walk along
    const steps = [];
    for (let step = first; step + bar < length - margin; step += spacing) steps.push(step);
    for (const step of steps.slice(offStart, steps.length - offEnd)) {
      drapedStrip(paint, [startX + dx * step, startZ + dz * step],
        [startX + dx * (step + bar), startZ + dz * (step + bar)], width, terrain, paintLift);
    }
    if (paint.length) {
      const marking = surface(`Zebra markings · ${record.id}`, paint, white, crossingMarkings);
      Object.assign(marking.userData, {
        featureId: `markings/${record.id}`, mapLayerId: trafficLayerId, wayId: record.id, sourceIds: record.source_ids,
      });
    }
  }

  const shortStay=sites.university_arrival?.short_stay_crossing;
  if (shortStay) addUniversityShortStayGround(group,roadMarkings,terrain,shortStay);

  const markings = sites.bridge_road_markings;
  const bridgeRoad = ways.get(markings?.way);
  if (bridgeRoad) {
    const from = bridgeRoad.osm_node_ids.indexOf(markings.first_node);
    const to = bridgeRoad.osm_node_ids.indexOf(markings.last_node);
    const line = from >= 0 && to > from ? bridgeRoad.centerline_xz_m.slice(from, to + 1) : [];
    for (const [label, offsets, paint] of [
      ['Double yellow', markings.center_line_offsets_m, material(0xd8af5d)],
      ['White road edges', markings.edge_line_offsets_m, white],
    ]) {
      const positions = [];
      for (const offset of offsets) {
        const stripe = line.map(([x, z], i) => {
          const [a, b] = line[Math.max(0, i - 1)];
          const [c, d] = line[Math.min(line.length - 1, i + 1)];
          const ratio = offset / Math.hypot(c - a, d - b);
          return [x + (d - b) * ratio, z - (c - a) * ratio];
        });
        for (let i = 1; i < stripe.length; i++) {
          drapedStrip(positions, stripe[i - 1], stripe[i], 0.11, terrain, 0.155);
        }
      }
      surface(`${label} · below LeVecke Bridge`, positions, paint, roadMarkings);
    }
  }

  const driveway = ways.get(sites.driveway_edges.way);
  if (driveway && !sites.university_arrival) {
    const [[ax, az], [bx, bz]] = driveway.centerline_xz_m;
    const distance = Math.hypot(bx - ax, bz - az);
    const edges = [];
    for (const side of [-1, 1]) {
      const off = side * sites.driveway_edges.width_m / 2 / distance;
      const x = ax + (bz - az) * off;
      const z = az - (bx - ax) * off;
      const u = bx + (bz - az) * off;
      const v = bz - (bx - ax) * off;
      for (let i = 0; i < 8; i++) {
        const vertex = (t, lift) => {
          const xx = THREE.MathUtils.lerp(x, u, t);
          const zz = THREE.MathUtils.lerp(z, v, t);
          return [xx, terrain.heightAt(xx, zz) + lift, zz];
        };
        const t = i / 8;
        const next = (i + 1) / 8;
        const a = vertex(t, -0.02), b = vertex(next, -0.02);
        const c = vertex(t, 0.42), d = vertex(next, 0.42);
        edges.push(...a, ...b, ...c, ...c, ...b, ...d);
      }
    }
    surface('University Hall driveway verge walls', edges, curb);
  }

  for (const { id, xz_m: [x, z], width_m: w, heading_degrees: heading } of sites.signs) {
    const panel = new THREE.Group();
    panel.name = id;
    panel.position.set(x, terrain.heightAt(x, z), z);
    panel.rotation.y = Math.PI - THREE.MathUtils.degToRad(heading);
    for (const side of [-1, 1]) box(panel, signPost, 0.062, 0.95, 0.062, side * w * 0.38, 0.475, 0);
    box(panel, signboard, w, 0.37, 0.09, 0, 0.9, 0);
    signs.add(panel);
  }
  const sheaBuilding = data.buildings.find(({ id }) => id === sites.shea_terrace?.building_id);
  addWestPerimeter(group,terrain,sites.west_perimeter,sheaBuilding,tintRing,sites.campus_edges);
  const shea = sheaBuilding && sites.shea_terrace.surface_zones ? buildSheaTerrace(terrain, sheaBuilding, sites.shea_terrace) : null;
  if (shea) group.add(shea.group);
  if (sites.university_arrival) group.add(buildUniversityArrival(sites.university_arrival, terrain));
  if (sites.lincoln_entry) group.add(buildLincolnEntry(terrain, sites.lincoln_entry, signs, roadMarkings));
  if (sites.west_housing) group.add(buildWestHousingGround(terrain, sites.west_housing));
  if (sites.academic_core) group.add(buildAcademicGround(terrain, sites.academic_core));
  if (sites.academic_core?.shuttle_plaza) addHedges(group, terrain, sites.academic_core.shuttle_plaza.hedge_lines, 'Lawton Plaza');
  if (sites.pereira_passage) group.add(buildPereiraPassage(sites.pereira_passage, terrain));
  if (sites.south_housing) group.add(buildSouthHousingGround(data, terrain, sites.south_housing));
  if (sites.east_quad) group.add(buildEastQuadGround(terrain, sites.east_quad, signs, roadMarkings));
  if (sites.north_quad) group.add(buildNorthQuadGround(terrain, sites.north_quad, signs, roadMarkings));
  if (sites.central) group.add(buildCentralGround(terrain, sites.central, signs, roadMarkings,
    data.roundabouts?.find(({ model_site }) => model_site === 'loyola_circle')));
  if (sites.bluff) group.add(buildBluffSite(terrain, sites.bluff));
  if (sites.bluff?.xavier?.rear_entry) group.add(buildXavierRearGround(sites.bluff.xavier.rear_entry,terrain));
  if (sites.central?.clipped_hedges) group.add(clippedHedges(sites.central.clipped_hedges, terrain, 'Saint Roberts Hall · clipped hedge along the east wall'));
  if (sites.bluff?.xavier?.entry?.apron_xz_m) group.add(buildXavierEntryGarden(terrain, sites.bluff.xavier.entry));
  if (sites.streetscape?.chapel_west) group.add(buildChapelWestRamp(terrain, sites.streetscape.chapel_west));
  if (sites.campus_lighting) group.add(buildCampusLighting(terrain, sites.campus_lighting.fixtures));
  if (sites.jesuit_community?.frontage) group.add(buildJesuitGround(terrain, sites.jesuit_community.frontage));
  if (sites.childrens_center) group.add(buildChildrensCenterGround(sites.childrens_center, terrain));
  if (sites.public_art) group.add(buildPublicArt(sites.public_art, terrain));
  const spiritMark = sites.public_art?.spirit_mark;
  if (spiritMark) group.add(buildSpiritMark(spiritMark, terrain));
  const peaceGarden = sites.public_art?.interfaith;
  if (peaceGarden) {
    group.add(buildInterfaithGarden(peaceGarden, terrain));
    if (peaceGarden.approach_detail) group.add(buildPeaceGardenApproach(peaceGarden,ways,terrain,tintRing));
  }
  if (sites.central?.st_roberts_north_link) group.add(buildRobertsNorthLink(sites.central.st_roberts_north_link,ways,terrain));
  if (sites.north_quad?.sunken_stairways) group.add(buildSunkenGardenStairs(sites.north_quad.sunken_stairways,ways,terrain));
  if (sites.bluff?.letters) group.add(buildBluffLetters(terrain, sites.bluff.letters));
  if (sites.athletics) group.add(buildAthleticGround(data, terrain, sites.athletics));
  if (sites.recorded_entrances) group.add(buildRecordedEntrances(sites.recorded_entrances, terrain));
  if (sites.facilities_frontage) group.add(buildFacilitiesGround(terrain, sites.facilities_frontage));
  if (sites.east_parking) group.add(buildEastParking(terrain, sites.east_parking));
  if (sites.infill?.lot_g) {
    const lotG = data.land_surfaces?.find(({ id }) => id === 'way/1377087181');
    group.add(buildLotGDetails(terrain, sites.infill.lot_g, lotG?.footprint_xz_m));
  }
  if (sites.infill?.south_cage_verge) group.add(buildCageVerge(terrain, sites.infill.south_cage_verge));
  if (sites.measured_structures) group.add(buildMeasuredStructures(terrain, sites.measured_structures.records));
  if (sites.athletics?.fields) {
    const {fields,pool} = sites.athletics;
    // The detailed deck replaces the earlier single bank of pool seats.
    const stands = pool?.deck_2026?.bleachers?.length
      ? fields.stands.filter(s=>s.label!=='Burns poolside bleachers') : fields.stands;
    group.add(buildSportsFields(terrain, {...fields,stands}, data.land_surfaces ?? []));
  }
  if (sites.leavey) {
    group.add(buildLeaveyEastStairGround(sites.leavey.landscape?.east_stair_walk,terrain),
      buildLeaveyCourtyard(terrain, sites.leavey),
      buildLeaveyPlazaGround(terrain, sites.leavey.buildings?.['relation/6252341']?.plaza_entry));
  }
  for (const layout of [...(sites.leavey?.landscape?.stairways ?? []), ...(sites.central?.stairways ?? []),
    ...(sites.academic_core?.stairs ?? []), ...(peaceGarden?.approach_detail ? [] : peaceGarden?.stairs ?? [])]) {
    const way = ways.get(layout.way_id);
    if (way && !sites.central?.regents_fan?.way_ids.includes(way.id)) group.add(buildMappedStairs(way, terrain, layout));
  }
  for (const { xz_m: [x, z], heading_degrees: heading, width_m: width } of sites.leavey?.landscape?.benches ?? []) {
    const seat = new THREE.Group();
    seat.name = 'Leavey 4 · path-side bench';
    seat.position.set(x, terrain.heightAt(x, z), z);
    seat.rotation.y = Math.PI - THREE.MathUtils.degToRad(heading);
    const wood = material(0xa18562);
    for (const side of [-1, 1]) box(seat, signPost, 0.092, 0.48, 0.41, side * width * 0.35, 0.24, 0);
    box(seat, wood, width, 0.075, 0.46, 0, 0.48, 0);
    for (const rise of [0.66, 0.80]) box(seat, wood, width, 0.095, 0.064, 0, rise, -0.21);
    group.add(seat);
  }
  if (sites.lawton) group.add(buildLawtonSeating(terrain, sites.lawton.seating));
  const entrySteps = sites.hannon?.entry_steps;
  const steps = entrySteps && ways.get(entrySteps.way_id)?.centerline_xz_m;
  if (steps && !sites.lawton?.approach) {
    const [[x, z], [endX, endZ]] = steps;
    const dx = endX - x, dz = endZ - z;
    const base = terrain.heightAt(x, z);
    const top = terrain.heightAt(endX, endZ);
    const count = entrySteps.model_treads;
    const rise = Math.abs(top - base) / count;
    const yaw = -Math.atan2(dz, dx);
    const risers = new THREE.Group();
    risers.name = 'Hannon Library · mapped approach steps';
    for (let i = 0; i < count; i++) {
      const tread = new THREE.Group();
      const fraction = (i + 0.5) / count;
      tread.position.set(x + fraction * dx, THREE.MathUtils.lerp(base, top, fraction) + 0.18, z + fraction * dz);
      tread.rotation.y = yaw;
      box(tread, stone, Math.hypot(dx, dz) / count, rise + 0.22, entrySteps.width_m, 0, 0, 0);
      risers.add(tread);
    }
    group.add(risers);
  }
  const vegetation = new THREE.Group();
  if (sites.entry_signs) group.add(buildEntrySigns(terrain, sites.entry_signs, signs, roadMarkings, vegetation));
  if (sites.loyola_corridor) addLoyolaCorridor(group, roadMarkings, signs, vegetation, terrain, sites.loyola_corridor, data.land_surfaces);
  vegetation.name = 'Observed street-side planting';
  if (shea) vegetation.add(shea.vegetation);
  const foleyStreet=sites.academic_core?.buildings?.['way/420830132']?.street_frontage;
  if(foleyStreet) vegetation.add(buildFoleyFrontageTrees(terrain,foleyStreet));
  if (sites.academic_core?.arc_of_time) {
    const arc = buildArcOfTime(terrain,data,sites.academic_core.arc_of_time);
    group.add(arc.group);
    vegetation.add(arc.vegetation);
  }
  if (sites.academic_core?.hannon_court) {
    const courtyard = buildHannonCourt(terrain,sites.academic_core.hannon_court);
    group.add(courtyard.group);
    vegetation.add(courtyard.vegetation);
  }
  if (sites.native_meadows) {
    const meadows = buildNativeMeadows(terrain, sites.native_meadows);
    group.add(meadows.group);
    vegetation.add(meadows.vegetation);
  }
  const eastHallNorthCourt = sites.central?.buildings?.['way/420829708']?.north_court;
  if (eastHallNorthCourt) group.add(buildEastHallNorthCourt(terrain,eastHallNorthCourt));
  if (sites.east_annex_aisle) group.add(buildEastAnnexAisle(terrain, sites.east_annex_aisle, roadMarkings, signs, vegetation));
  if (sites.levecke) vegetation.add(buildLeVeckePlanting(terrain, sites.levecke));
  if (peaceGarden) vegetation.add(buildGardenGrasses(peaceGarden, terrain));
  const lotLStair = sites.athletics?.fields?.drollinger?.garage?.west_stair;
  if (lotLStair?.grasses_xzr_m) vegetation.add(buildGardenGrasses(lotLStair,terrain,'Lot L · exterior stair bunchgrasses'));
  const northStair = sites.athletics?.fields?.drollinger?.garage?.north_stair;
  if (northStair?.grasses_xzr_m) vegetation.add(buildGardenGrasses(northStair,terrain,'Lot L · bunchgrasses at the north stair'));
  const bodhi = sites.public_art?.bodhi_tree;
  if (bodhi?.grasses_xzr_m) {
    vegetation.add(buildGardenGrasses(bodhi, terrain, 'Bodhi lawn · roadside bunchgrasses'));
  }
  if (sites.north_quad?.founders_approach) addFoundersQuad(group, vegetation, terrain, sites.north_quad.founders_approach);
  if (sites.north_quad?.del_rey_approach) addDelReyApproach(group, signs, vegetation, terrain, sites.north_quad.del_rey_approach);
  if (sites.infill?.daum_approach) addDaumApproach(group, signs, vegetation, terrain, sites.infill.daum_approach);
  if (sites.east_quad?.court_detail) addPalmCourtDetail(group, vegetation, terrain, sites.east_quad.court_detail);
  if (sites.central?.west_approach) {
    const approach = buildAlumniWest(terrain, ways, sites.central.west_approach);
    group.add(approach.group);
    vegetation.add(approach.vegetation);
  }
  if (sites.central?.east_approach) {
    const approach = buildAlumniEast(terrain, ways, sites.central.east_approach);
    group.add(approach.group);
    vegetation.add(approach.vegetation);
  }
  if (sites.lawton?.approach) {
    const approach = buildLawtonApproach(terrain, ways, sites.lawton.approach, entrySteps);
    group.add(approach.group);
    vegetation.add(approach.vegetation);
  }
  if (sites.north_quad?.mbongi_approach) addMbongiGround(group, roadMarkings, terrain, sites.north_quad.mbongi_approach);
  const whelan=sites.north_quad?.buildings?.['way/420829721']?.whelan_frontage;
  if (whelan) addWhelanEntranceGround(group,vegetation,terrain,whelan);
  if (sites.north_quad?.whelan_lot) addWhelanLotDetails(group, roadMarkings, terrain, sites.north_quad.whelan_lot);
  if (sites.streetscape) buildStreetscape(roadMarkings, signs, vegetation, ways, terrain, sites.streetscape);
  if (sites.road_markings) buildRoadMarkings(roadMarkings, terrain, sites.road_markings);
  return { group, signs, roadMarkings, crossingMarkings, vegetation };
}
