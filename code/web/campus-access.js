import { useCampusGateEndpoints } from './campus-road-scope.js';
import { applyTransportRegister } from './campus-transport.js?v=access-inventory';
import { alignOutdoorWalkStops } from './campus-walk-limits.js?v=walk-site-review';
import { addTennisWalk } from './campus-tennis.js?v=tennis-center';
import { addLifeSciencesAccess } from './life-sciences-access.js?v=walk-support';
import { addPereiraAnnexApproach } from './campus-facilities.js?v=pereira-annex-rear';
import { addPereiraDoorApproaches } from './campus-pereira-passage.js?v=outdoor-segments';
import { addBerlinWallStop } from './berlin-wall.js';
import { addRainsEntrance } from './rains-frontages.js?v=rains-2025';
import { addLionsDenWalk } from './lions-den-court.js?v=lions-den';
import { applyLairPatioAccess } from './malone-lair-patio.js?v=lair-west-screen';
import { addFoleyAnnexApproach } from './foley-annex.js?v=foley-annex';
import { applyArcOfTimeSurvey } from './campus-arc-of-time.js?v=arc-of-time';
import { addHannonCourtRoutes } from './life-sciences-court.js?v=lsb-court-evening';
import { addEastHallNorthWalk } from './east-hall-exterior.js?v=walk-site-review';
import { addDoolanStairApproaches } from './site-details.js?v=walk-support';
import { addDrollingerEndpoints, classifyDrollingerStair } from './drollinger-parking.js?v=rains-crossing-surfaces';
import { applyLeVeckeProfiles } from './campus-bridge.js?v=levecke-deck';
import { addCollinsCenterStop } from './leavey-center-approaches.js?v=collins-east';
import { addGerstenCoveredWalk } from './campus-athletic-court.js?v=gersten-covered-court';
import { addUniversityForecourtWalk, scopeUniversityGarageRoads } from './campus-university-hall.js?v=garage-portals';
import { addUniversityFlagpoleEndpoint } from './campus-university-terrace.js?v=walk-support';
import { addMcCarthyEntryRoute } from './mccarthy-frontage.js?v=mccarthy-entry';
import { addFitzpatrickApproach } from './communication-arts-entries.js';
import { addMcKayQuadWalk } from './campus-south-housing.js?v=westchester-access';
import { addNativeMeadowRoutes } from './campus-native-meadows.js?v=native-meadows';
import { addEastAnnexAisleEndpoint } from './campus-eastern-aisle.js?v=east-annex-aisle';
import { addJesuitCommonsPath } from './jesuit-community.js?v=rear-lane';
import { addSpiritMarkRoute } from './campus-spirit-mark.js?v=1';
import { addFitzpatrickPassage } from './fitzpatrick-frontages.js?v=covered-arts-link';
import { addStRobertsEastApproach, addStRobertsSouthApproach, setMaloneWestEntrance } from './campus-central-buildings.js?v=malone-west-entrance';
import { addLeaveyEastStairRoute } from './leavey-east-stairs.js';
import { addSunkenGardenRoutes } from './sunken-garden-steps.js?v=xavier-rear';
import { addLeaveyPlazaEndpoint } from './campus-leavey.js?v=plaza-doors-and-ground';
import { addFiatGardenStop, addXavierEntryPath } from './campus-bluff-site.js?v=xavier-rear';
import { addChapelFrontWalk, addChapelWestEndpoint, applyChapelSurvey } from './campus-chapel.js?v=chapel-portico';
import { addLawtonRoutes } from './campus-lawton-approach.js';
import { addDelReyRoutes } from './del-rey-approach.js?v=access-inventory';
import { addWhelanLotEndpoints } from './whelan-lot.js?v=access-inventory';
import { addWhelanEntranceRoute } from './whelan-frontage.js';
import { addMbongiRoutes } from './mbongi-approach.js';
import { addFoundersRoutes } from './founders-quad.js?v=west-doors';

// Mapped sidewalk nodes that a measured kerb reached, set back to the middle of the sidewalk. IDs and the mapped position are kept.
function alignMappedWalks(data, record) {
  if (!record) return;
  for (const way of data.highways) {
    if (!way.osm_node_ids.some((node) => record.nodes[node])) continue;
    way.mapped_centerline_xz_m ??= way.centerline_xz_m;
    way.centerline_xz_m = way.osm_node_ids.map((node, i) => record.nodes[node]?.xz_m ?? way.mapped_centerline_xz_m[i]);
    way.reference_alignment = [...new Set([...(Array.isArray(way.reference_alignment) ? way.reference_alignment : []), ...record.source_ids])];
  }
}

// Apply the same campus access amendments for the viewer, GIS export and audits.
export function prepareCampusAccess(data, sites, transport) {
  alignMappedWalks(data, sites?.walk_alignments);
  useCampusGateEndpoints(data);
  if(sites?.campus_edges) {
    data.perimeterBarriers=[
      ...sites.campus_edges.segments,...sites.entry_signs.loyola_80th.walls,
      ...sites.west_perimeter.fences,sites.west_perimeter.gate
    ].map(item=>item.line_xz_m);
  }
  applyLeVeckeProfiles(data, sites?.levecke);
  scopeUniversityGarageRoads(data, sites?.university_arrival);
  addUniversityForecourtWalk(data, sites?.university_arrival);
  addMcKayQuadWalk(data, sites?.south_housing?.mckay_quad);
  addEastAnnexAisleEndpoint(data, sites?.east_annex_aisle);
  addNativeMeadowRoutes(data, sites?.native_meadows);
  const hannonCourt = sites?.academic_core?.hannon_court;
  addHannonCourtRoutes(data,hannonCourt);
  const arcOfTime = sites?.academic_core?.arc_of_time;
  applyArcOfTimeSurvey(data,arcOfTime);
  if (sites) {
    addLifeSciencesAccess(data);
    if (sites.pereira_passage) addPereiraDoorApproaches(data);
    addPereiraAnnexApproach(data, sites.facilities_frontage?.annex_rear_approach);
  }
  const foleyFrontage=sites?.academic_core?.buildings?.["way/420830132"]?.street_frontage;
  addFoleyAnnexApproach(data,foleyFrontage);
  const malone = sites?.central?.buildings?.['way/420829714'];
  addLionsDenWalk(data, malone?.north_court);
  applyLairPatioAccess(data, malone?.lair_patio);
  setMaloneWestEntrance(data, malone?.west_front);
  addRainsEntrance(data, sites?.west_housing?.rains_court?.approach);
  addMcCarthyEntryRoute(data, sites?.west_housing?.mccarthy_court);
  addXavierEntryPath(data, sites?.bluff?.xavier?.entry);
  addCollinsCenterStop(data, sites?.academic_core?.buildings?.['way/420831170']?.exterior_review?.collins_east);
  addGerstenCoveredWalk(data, sites?.athletics?.covered_court);
  addTennisWalk(data,sites?.athletics?.tennis);
  for (const endpoint of sites?.academic_core?.hughes_walk_endpoints ?? []) {
    if (!data.route_endpoints.walk.some(({ id }) => id === endpoint.id)) data.route_endpoints.walk.push(endpoint);
  }
  const lawton = sites?.lawton?.approach;
  addLawtonRoutes(data, lawton);
  for (const endpoint of [sites?.loyola_corridor?.parking?.walk_endpoint, sites?.athletics?.pool?.walk_endpoint]) {
    if (endpoint && !data.route_endpoints.walk.some(({ id }) => id === endpoint.id)) data.route_endpoints.walk.push(endpoint);
  }
  const palmApproach = sites?.central?.west_approach;
  if (palmApproach) data.route_endpoints.walk.push(palmApproach.endpoint);
  const palmEast = sites?.central?.east_approach;
  const delRey = sites?.north_quad?.del_rey_approach;
  addDelReyRoutes(data, delRey);
  const founders = sites?.north_quad?.founders_approach;
  addFoundersRoutes(data, founders);
  const mbongi = sites?.north_quad?.mbongi_approach;
  addMbongiRoutes(data, mbongi);
  const link=delRey?.lower_return;
  if (link && !data.highways.some(w=>w.id===link.id) &&
      [link.nodes[0],link.nodes.at(-1)].every(node=>data.highways.some(w=>w.osm_node_ids.includes(node)))) {
    data.highways.push({id:link.id,name:link.label,highway:'footway',footway:'sidewalk',surface:'concrete',
      pedestrian_candidate:true,vehicle_candidate:false,authored_pavement:true,width:String(link.width_m),
      osm_node_ids:link.nodes,centerline_xz_m:link.xz_m,reference_alignment:link.source_ids,source_ids:link.source_ids});
  }
  const whelanLot = sites?.north_quad?.whelan_lot;
  addWhelanLotEndpoints(data, whelanLot);
  if (palmEast) data.route_endpoints.walk.push(palmEast.endpoint);
  const drollinger = sites?.athletics?.fields?.drollinger;
  addDrollingerEndpoints(data, drollinger?.garage);
  const drollingerStair = drollinger?.garage?.west_stair;
  classifyDrollingerStair(data, drollingerStair);
  const peaceGarden = sites?.public_art?.interfaith;
  const spiritMark = sites?.public_art?.spirit_mark;
  addSpiritMarkRoute(data, spiritMark);
  addBerlinWallStop(data, sites?.public_art?.berlin_wall);
  if (peaceGarden) data.route_endpoints.walk.push(...peaceGarden.endpoints);
  addUniversityFlagpoleEndpoint(data, sites?.university_arrival?.flagpole_stairs);
  addJesuitCommonsPath(data, sites?.jesuit_community?.frontage);
  const fitzpatrick = sites?.central?.buildings?.['lmu/fitzpatrick-pavilion'];
  addFitzpatrickPassage(data,fitzpatrick);
  addFitzpatrickApproach(data, sites?.central?.buildings?.['lmu/broccoli-theater']?.north_approach);
  addFitzpatrickApproach(data, sites?.academic_core?.buildings?.['way/420830462']?.exterior_entries?.east?.route);
  addDoolanStairApproaches(data,sites?.engineering_quad?.doolan_access);
  addEastHallNorthWalk(data,sites?.central?.buildings?.['way/420829708']?.north_court);
  const outdoorPassages = [sites?.pereira_passage && { ...sites.pereira_passage, label: 'Pereira Hall · covered passage' },
    sites?.pereira_passage?.south_passage, fitzpatrick?.through_walk,sites?.forecourt?.entry?.covered_portico].filter(Boolean);
  addStRobertsEastApproach(data,sites?.central?.buildings?.['way/420829717']?.east_entry);
  addStRobertsSouthApproach(data,sites?.central?.buildings?.['way/420829717']?.lawn_entry);
  addLeaveyEastStairRoute(data, sites?.leavey?.landscape?.east_stair_walk);
  addSunkenGardenRoutes(data, sites?.north_quad?.sunken_stairways);
  addLeaveyPlazaEndpoint(data, sites?.leavey?.buildings?.['relation/6252341']?.plaza_entry);
  addFiatGardenStop(data, sites?.public_art?.fiat);
  applyChapelSurvey(data,sites?.streetscape?.chapel_survey);
  addChapelWestEndpoint(data, sites?.streetscape?.chapel_west);
  addChapelFrontWalk(data, sites?.forecourt);
  alignOutdoorWalkStops(data, sites?.walk_boundary_adjustments);
  addWhelanEntranceRoute(data,sites?.north_quad?.buildings?.['way/420829721']?.whelan_frontage);
  if (transport) applyTransportRegister(data, transport, sites);
  return {
    hannonCourt, arcOfTime, foleyFrontage, malone, lawton, palmApproach, palmEast, delRey, founders,
    mbongi, whelanLot, drollinger, drollingerStair, peaceGarden, spiritMark, fitzpatrick,
    outdoorPassages,
  };
}
