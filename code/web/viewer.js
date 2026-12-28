import { makeControls } from './campus-mobility.js?v=b9a';
import { areaSwitch, junctionRuleLayerId, shuttleLayerId, signSwitch } from './campus-map-layers.js?v=b7a';
import { stallAreaId } from './campus-parking-stalls.js?v=b7a';
import { parkingStructureByArea } from './campus-transport.js?v=parking-gis';
import { makeWalkAvatar } from './walk-avatar.js?v=grade-review';
import { campusClock, makeCampusWeather, weatherNames } from './campus-weather.js?v=interaction-audit';
import { makeCampusSky } from './campus-sky.js?v=digital-twin';
import { chapelIggyExhibit } from './chapel-iggy-exhibit.js?v=archive-14';
import { buildCampusAccessScene } from './campus-access-scene.js?v=b9a';
import { prepareCampusAccess } from './campus-access.js?v=b9a';
import { bindMapData } from './map-data.js?v=b7a';
import { makeBuildingSelection } from './building-selection.js';
import { renderSignKeys } from './campus-mobility.js?v=b9a';
import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { bindCampusExplore } from './campus-explore.js?v=b7a';
import { EYE_HEIGHT, buildReferenceShots, buildWalkRoute, createWalkPlayer, walkGuide } from './walk.js?v=navigation-focus';
import { bindPhotoReview } from './photo-review.js';
import { buildingEndpoint, campusPlaces, makePlaceIndex, officialPlace, placeCategories, placeName, searchPlaces } from './place-search.js?v=b8a';
import { drapedStrip } from './campus-terrain.js?v=b7a';
import { makeMinimap } from './minimap.js?v=b7a';
import { makeCaptureMap } from './capture-map.js?v=walking-finish';
import { registerWindowLights } from './campus-building-lights.js?v=westchester-access';
import { bindQuality, makeQuality } from './render-quality.js';
import { setMeasuredSizes } from './landscape.js?v=b8a';
import { makeDaylight, seasons, validDate, weatherPresets, solarClock } from './daylight.js?v=quality';
import { buildOutdoorPlaceSurfaces } from './campus-place-surfaces.js?v=b8a';
import { buildHannonArrivalWalk } from './campus-hannon.js?v=b6a';
import { buildAthleticsWalk } from './athletics-walk.js';
import { buildResidenceWalk } from './residences-walk.js';
import { buildLincolnWalk } from './campus-lincoln-entry.js?v=b7a';
import { buildWestHousingWalk } from './campus-west-housing.js?v=b8a';
import { buildAcademicCoreWalk, buildArtsLinkWalk } from './campus-academic-core.js?v=b8a';
import { buildLoyolaGateWalk } from './campus-entry-signs.js?v=b8a';
import { buildSouthHousingWalk } from './campus-south-housing.js?v=b8a';
import { buildSheaWalk } from './campus-shea-terrace.js?v=b8a';
import { buildEastQuadWalk } from './east-quad-walk.js';
import { buildNorthQuadWalk } from './north-quad-walk.js';
import { buildMallWalk } from './central-walk.js';
import { buildBluffWalk, buildTongvaWalk } from './bluff-walk.js?v=bluff-detail';
import { loadCampusScenery, SCENERY_CAMERA_FAR } from './campus-scenery.js?v=whole-ground-3';
import { buildBridgeWalk } from './bridge-walk.js?v=levecke-deck';
import { buildRoutedWalk } from './campus-routed-walk.js?v=navigation-focus';
import { campusNetwork, findCampusRoute } from './campus-routing.js?v=b7a';
import { bindGarageView } from './garage-view.js';

const el = (id) => document.getElementById(id);
const inside = ([x, z], [west, north, east, south]) => x >= west && x <= east && z >= north && z <= south;
const preview = new URLSearchParams(location.search);
const requestedArea = preview.get('area');
const area = requestedArea === 'pilot' ? 'pilot' : 'campus';
const requestedWalk = preview.get('walk');
const activeWalkId = ['hannon', 'bridge', 'bluff', 'athletics', 'tongva', 'leavey', 'mall', 'north', 'east', 'shea', 'south', 'lincoln', 'west-housing', 'loyola-gate', 'academic-core', 'arts-link', 'hannon-hilton', 'lawton-crossing', 'palm-crossroads', 'palm-east', 'palm-quad', 'daum-lot-g', 'del-rey-lot-h', 'founders-court', 'mbongi', 'whelan-lot', 'drollinger-approach', 'hughes-terrace', 'peace-garden', 'east-annex-aisle', 'twin-oaks', 'rax-meadow', 'hannon-court', 'arc-of-time', 'foley-frontage', 'lions-den', 'spirit-mark', 'jesuit-commons', 'route'].includes(requestedWalk) ? requestedWalk : 'doolan-east';
if (requestedArea === 'engineering') {
  const url = new URL(window.location.href);
  url.searchParams.set('area', 'campus');
  if (!preview.has('landmark') && !preview.has('view') && !preview.has('shot') && !preview.has('capture')) {
    url.searchParams.set('landmark', 'engineering');
    preview.set('landmark', 'engineering');
  }
  window.history.replaceState(null, '', url);
}
const campusURL = new URL('../../data/processed/westchester_campus_scene.json?v=b7a', import.meta.url);
const terrainURL = new URL('../../data/processed/westchester_campus_terrain.json', import.meta.url);
const terrainPatchesURL = new URL('../../data/processed/westchester_terrain_patches.json?v=b7a', import.meta.url);
const residenceRoofsURL = new URL('../../data/processed/westchester_residence_roofs.json?v=1', import.meta.url);
const pilotURL = new URL('../../data/processed/westchester_pilot_scene.json', import.meta.url);
const captureURL = new URL('../../data/processed/westchester_capture_stations.json?v=digital-twin', import.meta.url);
const plantingURL = new URL('../../data/processed/westchester_planting.json?v=b7a', import.meta.url);
const sitesURL = new URL('../../data/processed/westchester_landmark_sites.json?v=b7a', import.meta.url);
const treesURL = new URL('../../data/processed/westchester_trees.json?v=10', import.meta.url);
const lanesURL = new URL('../../data/processed/westchester_campus_lanes.json?v=4', import.meta.url);
const sceneryURL = new URL('../../data/processed/westchester_walk_scenery.json?v=bluff-detail', import.meta.url);
const transportURL = new URL('../../data/processed/westchester_transport.json?v=b7a', import.meta.url);
const checkpointsURL = new URL('../../data/processed/westchester_field_checkpoints.geojson', import.meta.url);
async function loadJSON(url) {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {signal: controller.signal});
    if (!response.ok) throw new Error(`Data request for ${url.pathname} returned ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(deadline);
  }
}
async function optionalJSON(url) {
  try {
    return await loadJSON(url);
  } catch (error) {
    console.warn(error);
    return null;
  }
}

const status = el('status');
const loading = el('loading-phase');
loading.textContent = 'Loading campus data…';
const [data, checkpoints, captureRegistry, plantingLayout, terrainSource, terrainPatchSource, siteLayout, roofSource, transportSource, laneSource, treeSource] = await Promise.all([
  // A partial pilot scene cannot stand in for a campus deep link.
  loadJSON(area === 'pilot' ? pilotURL : campusURL),
  optionalJSON(checkpointsURL),
  optionalJSON(captureURL),
  area === 'pilot' ? null : optionalJSON(plantingURL),
  area === 'campus' ? optionalJSON(terrainURL) : null,
  area === 'campus' ? optionalJSON(terrainPatchesURL) : null,
  area === 'campus' ? optionalJSON(sitesURL) : null,
  area === 'campus' ? optionalJSON(residenceRoofsURL) : null,
  area === 'campus' ? optionalJSON(transportURL) : null,
  area === 'campus' ? optionalJSON(lanesURL) : null,
  area === 'campus' ? optionalJSON(treesURL) : null,
]);
if (data.schema_version !== 1 || data.buildings.length === 0) {
  throw new Error('Unsupported or empty campus scene');
}
if (laneSource?.schema_version === 1 && laneSource.origin_wgs84.join(',') === data.origin_wgs84.join(',')) data.lanes = laneSource;
if (treeSource?.schema_version === 1 && treeSource.origin_wgs84.join(',') === data.origin_wgs84.join(',')) {
  data.surveyedTrees = treeSource.trees;
  setMeasuredSizes(treeSource.sizes);
}

const map = el('map');
const viewport = el('viewport');
// Give the browser a paint opportunity before synchronous geometry work.
loading.textContent = 'Building terrain and buildings…';
await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
const attribution = el('attribution');
attribution.textContent = data.attribution;
attribution.href = data.attribution_url;

const campus = Boolean(data.campus_boundary);
const matchedPlanting = plantingLayout?.schema_version === 1
  && plantingLayout.origin_wgs84.join(',') === data.origin_wgs84.join(',');
const plantings = matchedPlanting ? plantingLayout : null;
const matchingTerrain = campus && terrainSource?.schema_version === 1
  && terrainSource.origin_wgs84.join(',') === data.origin_wgs84.join(',');
const sites = matchingTerrain && siteLayout?.schema_version === 1
  && siteLayout.origin_wgs84.join(',') === data.origin_wgs84.join(',') ? siteLayout : null;
const transport = campus && transportSource?.schema_version === 2
  && transportSource.origin_wgs84.join(',') === data.origin_wgs84.join(',') ? transportSource : null;
const access = prepareCampusAccess(data, sites, transport);
const {
    hannonCourt, arcOfTime, foleyFrontage, malone, lawton, palmApproach, palmEast, delRey, founders,
    mbongi, whelanLot, drollinger, peaceGarden, spiritMark, fitzpatrick,
    outdoorPassages,
} = access;
const { residenceRoofs, infillBuildings, model, scene, centralStairs, mobility, travelAreas, parkingStalls, landmarkSites, landscape, freeWalk, terrain, stopLines } = buildCampusAccessScene({
  data, sites, plantings, terrainSource: matchingTerrain ? terrainSource : null,
  terrainPatchSource, roofSource, access, transport,
});
const buildingFocus = new THREE.Group();
buildingFocus.name = 'Selected building footprint';
buildingFocus.userData.moves = true;
scene.add(buildingFocus);
const focusGround = terrain ?? { heightAt: () => 0 };
const buildingSelection = makeBuildingSelection(scene, model.buildings);
const focusBorder = new THREE.MeshBasicMaterial({ color: 0x742942, side: THREE.DoubleSide, toneMapped: false });
const focusHalo = new THREE.MeshBasicMaterial({ color: 0xfff8ed, side: THREE.DoubleSide, toneMapped: false });
const minimapCorners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => ({x, y, point: new THREE.Vector3()}));
let focusedFootprint;

function showBuildingFocus(feature) {
  if (feature === focusedFootprint) return;
  focusedFootprint = feature;
  for (const mesh of [...buildingFocus.children]) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  if (!feature) return;
  for (const [material, width, lift] of [[focusHalo, 1.72, .435], [focusBorder, .96, .45]]) {
    const positions = [];
    for (const ring of [feature.footprint_xz_m, ...(feature.inner_rings_xz_m ?? [])]) {
      for (let i = 0; i < ring.length; i++) {
        drapedStrip(positions, ring[i], ring[(i + 1) % ring.length], width, focusGround, lift, .005, true);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    buildingFocus.add(new THREE.Mesh(geometry, material));
  }
}
const areaPicker = el('area-picker');
const iggyRecord = sites?.chapel_iggy_exhibit;
const iggyStatus = el('iggy-exhibit-status');
const iggy = terrain && iggyRecord ? chapelIggyExhibit(scene, terrain, iggyRecord, (loaded, unavailable) => {
  const total = iggyRecord.figures.length;
  if (!iggyStatus.hidden) iggyStatus.textContent = unavailable
    ? `${loaded} of ${total} archive figures loaded. ${unavailable} unavailable.`
    : `${loaded} of ${total} archive figures loaded.`;
  renderSoon();
}) : null;
const walkCamera = new THREE.PerspectiveCamera(63, 1, 0.055, 300);
const matchingRegistry = captureRegistry?.schema_version === 1
  && captureRegistry.origin_wgs84.join(',') === data.origin_wgs84.join(',');
const navigationNetworks = new Map();
function planCampusRoute(mode, from, to, avoidSteps) {
  const entries = data.route_endpoints?.[mode];
  if (!Array.isArray(entries)) return null;
  const start = entries.find(({ id, origin_allowed }) => id === from && origin_allowed !== false);
  const end = entries.find(({ id }) => id === to);
  if (!start || !end) return null;
  const key = avoidSteps && mode === 'walk' ? 'walk-avoid-steps' : mode;
  if (!navigationNetworks.has(key)) navigationNetworks.set(key, campusNetwork(data, mode, { avoidSteps }));
  const result = start.id === end.id ? null : findCampusRoute(navigationNetworks.get(key), start.node, end.end_node ?? end.node);
  return { result, start, end, mode, avoidSteps };
}

function routePlayback({ result, start, end, mode }) {
  return buildRoutedWalk(result, data, terrain, mobility.walkHeight, start.label, end.end_label ?? end.label,
    outdoorPassages, { mode });
}

let route;
try {
  const references = matchingRegistry
    ? captureRegistry.stations.filter((station) => inside(station.xz_m, data.view_bbox_xz_m))
    : [];
  if (mobility && activeWalkId === 'route') {
    const plan = planCampusRoute(preview.get('route'), preview.get('from'), preview.get('to'), preview.get('steps') === 'avoid');
    if (plan?.result) route = routePlayback(plan);
  }
  if (activeWalkId === 'doolan-east' && checkpoints) {
    route = buildWalkRoute(checkpoints, data.origin_wgs84, references, terrain);
  }
  if (terrain && activeWalkId === 'athletics') {
    const west = routeBetween(data, 'burns-rec', 'gersten');
    const east = routeBetween(data, 'gersten', 'page-stadium');
    if (west && east) route = buildAthleticsWalk(west, east, terrain, references);
  }
  if (terrain && activeWalkId === 'bluff') {
    const bluffPath = routeBetween(data, 'chapel', 'chapel-bluff');
    if (bluffPath) route = buildBluffWalk(bluffPath, terrain, references);
  }
  if (terrain && sites?.bluff && activeWalkId === 'tongva') {
    route = buildTongvaWalk(data, terrain, sites.bluff, references);
  }
  if (terrain && sites?.lincoln_entry && activeWalkId === 'lincoln') {
    const path = routeBetween(data, 'lincoln-fountain', 'university-west');
    if (path) route = buildLincolnWalk(path, terrain, references);
  }
  if (mobility && sites?.academic_core && activeWalkId === 'academic-core') {
    const toSeaver = routeBetween(data, 'von-der-ahe-steps', 'seaver-mall');
    const toFineArts = routeBetween(data, 'seaver-mall', 'fine-arts-east');
    if (toSeaver && toFineArts) route = buildAcademicCoreWalk([toSeaver, toFineArts], mobility.walkHeight, references);
  }
  if (mobility && sites?.academic_core?.arts_link && activeWalkId === 'arts-link') {
    const toFoley = routeBetween(data, 'communication-arts-outdoor', 'foley-pond-walk');
    const toAnnex = routeBetween(data, 'foley-pond-walk', 'foley-annex-outdoor');
    if (toFoley && toAnnex) route = buildArtsLinkWalk([toFoley, toAnnex], mobility.walkHeight, references);
  }
  if (mobility && sites?.west_housing && activeWalkId === 'west-housing') {
    const lower = routeBetween(data, 'meissner-south', 'meissner-north');
    const upper = routeBetween(data, 'meissner-north', 'hannon-lawton');
    if (lower && upper) route = buildWestHousingWalk([lower, upper], terrain, mobility.walkHeight, references);
  }
  if (mobility && sites?.entry_signs && activeWalkId === 'loyola-gate') {
    const path = routeBetween(data, 'loyola-80th-west', 'alumni-flags');
    if (path) route = buildLoyolaGateWalk(path, terrain, mobility.walkHeight, references);
  }
  if (terrain && sites?.south_housing && activeWalkId === 'south') {
    const path = routeBetween(data, 'alumni-flags', 'hannon-apts');
    if (path) route = buildSouthHousingWalk(path, terrain, references);
  }
  if (terrain && sites?.shea_terrace?.surface_zones && activeWalkId === 'shea') {
    const university = data.buildings.find(({ id }) => id === sites.shea_terrace.building_id);
    if (university) route = buildSheaWalk(terrain, university, sites.shea_terrace, references);
  }
  if (terrain && sites?.east_quad && activeWalkId === 'east') {
    const path = routeBetween(data, 'east-aisle-north', 'palm-court');
    if (path) route = buildEastQuadWalk(path, terrain, references);
  }
  if (terrain && sites?.north_quad && activeWalkId === 'north') {
    const path = routeBetween(data, 'chapel', 'founders-court');
    if (path) route = buildNorthQuadWalk(path, terrain, references);
  }
  if (mobility && sites?.central && activeWalkId === 'mall') {
    const path = routeBetween(data, 'chapel', 'alumni-flags');
    if (path) route = buildMallWalk(path, terrain, centralStairs, mobility.walkHeight, references);
  }
  if (mobility && activeWalkId === 'leavey') {
    const west = routeBetween(data, 'leavey-bridge', 'omalley-court');
    const east = routeBetween(data, 'omalley-court', 'omalley-lawn');
    if (west && east) route = buildResidenceWalk(west, east, terrain, mobility.walkHeight, references);
  }
  if (mobility && activeWalkId === 'bridge') {
    const crossing = routeBetween(data, 'leavey-bridge', 'university-bridge');
    if (crossing) route = buildBridgeWalk(crossing, data.elevated_ways, mobility.walkHeight, references);
  }
  const corridorWalks = {
    'hannon-hilton': ['hannon', 'hilton-south'],
    'lawton-crossing': ['hilton-south', 'lawton-east'],
    'palm-crossroads': ['lawton-east', 'alumni-crossroads'],
    'palm-east': ['alumni-crossroads', 'palm-ignatian-east'],
    'palm-quad': ['palm-ignatian-east', 'palm-court'],
    'daum-lot-g': ['palm-court', 'lot-g-north'],
    'east-annex-aisle': ['daum-outdoor', 'lot-f'],
    'twin-oaks': ['palm-court', 'twin-oaks-grove'],
    'rax-meadow': ['east-aisle-north', 'rax-meadow-walk'],
    'hannon-court': ['arc-of-time-south','hannon-courtyard'],
    'arc-of-time': ['arc-of-time-south','arc-of-time-north'],
    'foley-frontage': ['arc-of-time-north','public-safety-frontage'],
    'lions-den': ['regents-terrace','lions-den-courtyard'],
    'spirit-mark': ['hannon','spirit-mark'],
    'del-rey-lot-h': ['lot-h-crossing', 'del-rey-landing'],
    'founders-court': ['del-rey-landing', 'founders-forecourt'],
    mbongi: ['founders-forecourt', 'mbongi-west-apron'],
    'whelan-lot': ['lot-w-chapel-walk', 'lot-w-whelan-walk'],
    'drollinger-approach': ['drollinger-service-sidewalk','drollinger-junction-sidewalk'],
    'hughes-terrace': ['hughes-ignatian-walk', 'leavey-hall-outdoor'],
    'peace-garden': ['garden-lower-walk', 'garden-upper-walk'],
    'jesuit-commons': ['chapel','jesuit-commons-entry'],
  };
  const endpoints = corridorWalks[activeWalkId];
  if (mobility && endpoints) {
    const path = routeBetween(data, ...endpoints);
    if (path) {
      const labels = endpoints.map(id => data.route_endpoints.walk.find(entry => entry.id === id).label);
      route = buildRoutedWalk(path, data, terrain, mobility.walkHeight, ...labels, outdoorPassages);
      if (route) {
        const localShots = ['east-annex-aisle','twin-oaks','rax-meadow','hannon-court','arc-of-time','foley-frontage','lions-den','spirit-mark'].includes(activeWalkId);
        route.shots = buildReferenceShots(references, activeWalkId, (_,x,z) => terrain.heightAt(x,z) + (localShots ? 0.18 : 0));
        if (localShots) {
          const point = new THREE.Vector3();
          for (const shot of route.shots) {
            let nearest = Infinity;
            for (let m = 0; m <= route.length; m += 0.5) {
              route.at(m, point);
              const distance = Math.hypot(point.x - shot.xz[0], point.z - shot.xz[1]);
              if (distance >= nearest) continue;
              nearest = distance;
              shot.distance = m;
            }
          }
        }
      }
    }
  }
  if (terrain && sites?.hannon && activeWalkId === 'hannon') {
    const approach = routeBetween(data, 'hannon-lawton', 'hannon');
    if (approach) route = buildHannonArrivalWalk(approach, terrain, references, sites.hannon, mobility?.walkHeight);
  }
} catch (error) {
  console.warn(error);
}
function routeBetween(sceneData, startId, endId) {
  const endpoints = sceneData.route_endpoints.walk;
  const start = endpoints.find(({ id }) => id === startId);
  const end = endpoints.find(({ id }) => id === endId);
  return start && end ? findCampusRoute(campusNetwork(sceneData, 'walk'), start.node, end.node) : null;
}

const guide = route && activeWalkId === 'doolan-east' ? walkGuide(route, terrain) : null;
if (guide) scene.add(guide);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.localClippingEnabled = true;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', '3D campus model. Arrow keys pan, plus and minus zoom, and Home resets the view.');
viewport.append(canvas);
const glowMaterials = registerWindowLights(scene);
const nightMaterials = new Set();
const placeObjects = [];
scene.traverse((object) => {
  if (object.isMesh && object.userData.placeId) placeObjects.push(object);
  for (const material of [object.material].flat()) {
    if (material?.userData?.nightGlow) glowMaterials.add(material);
    if (material?.userData?.nightOpacity) nightMaterials.add(material);
  }
});
const daylight = makeDaylight({ scene, renderer, origin: data.origin_wgs84, bounds: model.bounds, glowMaterials, nightMaterials });
const quality = makeQuality({ scene, renderer, daylight });
quality.set(bindQuality(preview.get('quality'), (name) => {
  quality.set(name);
  resize();
  renderSoon();
}));
const lightHourInput = el('light-hour');
const lightSeasonInput = el('light-season');
const lightDateInput = el('light-date');
const weatherInput = el('sky-weather');
const getWeather = makeCampusWeather(data.origin_wgs84);
const skySystem = makeCampusSky(scene);
let observation = null;
let weatherRequest = 0;
let weatherTimer;
const cameraInput = el('walk-camera-mode');
const mascotInput = el('walk-avatar');
const selfieMascot = el('selfie-mascot');
const mascotOption = el('walk-avatar-option');
const mascotStatus = el('walk-avatar-status');
const orbitButton = el('walk-orbit');
const orbitSettings = el('walk-orbit-settings');
const orbitPose = el('walk-orbit-pose');
const selfieShutter = el('take-selfie');
const selfieStatus = el('selfie-status');
const selfiePhotoStatus = el('selfie-photo-status');
const orbitPresets = orbitSettings.querySelectorAll('[data-orbit-angle]');
let mascotOrbit = false;
let avatarFrameTimer;
const avatar = iggyRecord?.figures.length && makeWalkAvatar({
  scene, eye: walkCamera, figures: iggyRecord.figures, terrain, cameraClearance: freeWalk?.cameraClearance,
  supportHeight: freeWalk?.visualSupport,
  onState(text) {
    mascotStatus.textContent = text;
    mascotStatus.hidden = !text || cameraInput.value !== 'third';
    selfieStatus.textContent = text;
    selfieStatus.hidden = !text;
    syncOrbitButton();
    renderSoon();
  },
});
const rainMotion = matchMedia('(prefers-reduced-motion: reduce)');
let rainFrame;
if (avatar) {
  for (const select of [mascotInput, selfieMascot]) {
    select.replaceChildren(...iggyRecord.figures.map(({ id, name }) => new Option(name.replace(/^Early 2000s · .+$/u, '2000 · Gray and red'), id)));
  }
  const preference = preview.get('mascot');
  mascotInput.value = iggyRecord.figures.some(({ id }) => id === preference)
    ? preference : iggyRecord.figures.at(-1).id;
  selfieMascot.value = mascotInput.value;
  cameraInput.value = preview.get('camera') === 'third' ? 'third' : 'first';
} else cameraInput.disabled = true;
function syncWalkCamera(save = false) {
  const third = avatar && cameraInput.value === 'third';
  mascotOption.hidden = !third;
  if (mascotOrbit && (referenceCameraActive || viewMode !== 'walk')) setMascotOrbit(false);
  syncOrbitButton();
  if (!third) mascotStatus.hidden = true;
  if ((third || mascotOrbit) && viewMode === 'walk' && !referenceCameraActive) avatar.select(mascotInput.value);
  if (save) {
    const url = new URL(location.href);
    if (third) {
      url.searchParams.set('camera', 'third');
      url.searchParams.set('mascot', mascotInput.value);
    } else {
      url.searchParams.delete('camera');
      if (avatar && mascotInput.value !== iggyRecord.figures.at(-1).id) url.searchParams.set('mascot', mascotInput.value);
      else url.searchParams.delete('mascot');
    }
    window.history.replaceState(null, '', url);
  }
  renderSoon();
}
function syncOrbitButton() {
  const canWalk = avatar && viewMode === 'walk';
  orbitButton.hidden = !canWalk;
  orbitButton.disabled = !canWalk || referenceCameraActive;
  orbitButton.title = referenceCameraActive ? 'Select Follow route to leave the fixed reference camera.' : 'Photo mode';
  selfieShutter.disabled = !avatar?.ready || !avatar.gait || Boolean(snapshotRequested || snapshotInProgress);
}

function setMascotOrbit(enabled, focus = false) {
  if (enabled === mascotOrbit || (enabled && orbitButton.disabled)) return;
  mascotOrbit = enabled;
  avatar?.setOrbit(enabled);
  explore?.setCameraLock(enabled);
  walk?.setCameraLock(enabled);
  el('clear-walk-route').disabled = enabled;
  if (enabled) {
    orbitPose.value = 'Stand';
    selfieMascot.value = mascotInput.value;
    el('walk-camera-settings').open = false;
    setEnvironmentOpen(false);
    toggleGuidedWalks(false);
    avatar.select(mascotInput.value);
    map.dataset.mascotOrbit = 'true';
    canvas.setAttribute('aria-label', 'Photo mode around the stationary mascot');
    canvas.setAttribute('aria-describedby', 'walk-orbit-help');
  } else {
    delete map.dataset.mascotOrbit;
    if (explore?.active) {
      canvas.setAttribute('aria-label', 'Explore campus on foot');
      canvas.setAttribute('aria-describedby', 'explore-help');
    } else {
      canvas.setAttribute('aria-label', 'Guided walk. Drag to look around or press Space to play.');
      canvas.removeAttribute('aria-describedby');
    }
  }
  orbitButton.setAttribute('aria-pressed', String(enabled));
  orbitSettings.hidden = !enabled;
  selfiePhotoStatus.hidden = true;
  for (const preset of orbitPresets) preset.setAttribute('aria-pressed', 'false');
  if (focus) (enabled ? canvas : orbitButton).focus({ preventScroll: true });
  renderSoon();
}

const plantsToggle = el('scene-planting');
const sceneryToggle = el('scene-scenery');
const requestedHour = preview.has('hour') ? Number(preview.get('hour')) : 13;
lightHourInput.value = Number.isFinite(requestedHour) ? requestedHour : 13;
lightSeasonInput.value = Object.hasOwn(seasons, preview.get('season')) ? preview.get('season') : 'winter';
lightDateInput.value = validDate(preview.get('date')) ? preview.get('date') : seasons[lightSeasonInput.value].date;
weatherInput.value = ['live', 'date'].includes(preview.get('weather')) || Object.hasOwn(weatherPresets, preview.get('weather'))
  ? preview.get('weather') : 'clear';
plantsToggle.checked = preview.get('plants') !== '0';
sceneryToggle.checked = preview.get('scenery') !== '0';
plantsToggle.disabled = !landscape || !landscape.treeCount;
el('plantings-control').hidden = plantsToggle.disabled;

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, campus ? 4000 : 1000);
const orbitScale = campus ? Math.max(1, model.bounds.getSize(new THREE.Vector3()).length() / 620) : 1;
const controls = new OrbitControls(camera, canvas);
controls.maxPolarAngle = Math.PI * 0.48;
controls.minZoom = 0.65;
controls.maxZoom = campus ? 56 : 12;
controls.listenToKeyEvents(canvas);

const minimap = makeMinimap(el('minimap'), data, model.bounds, sites?.ground_extent?.ring_xz_m);
const walkHeading = new THREE.Vector3();
const compassHeading = new THREE.Vector3();
const places = new Map();
const outdoorPlaces = campusPlaces(data, sites, transport);
const garageAreas = parkingStructureByArea(transport);
const outdoorSurfaces = buildOutdoorPlaceSurfaces(outdoorPlaces, terrain ?? undefined, mobility?.walkHeight);
outdoorSurfaces.highlight.userData.moves = true;
scene.add(outdoorSurfaces.highlight);
const placeIndex = makePlaceIndex(model.buildings.values(), outdoorPlaces);
const placeQuery = el('place-query');
const placeCategoriesControl = el('place-categories');
const placeDirectory = el('place-directory');
const placeResults = el('place-results');
let placeCategory = null;
let placeMatches = [];
let activeOutdoorPlace = null;
let selectedEndpoint;
let labelsVisible = preview.get('labels') !== '0';
let snapshotRequested = false;
let snapshotInProgress = false;
let referenceCameraActive = false;
let renderedWalkCamera = walkCamera;
const projected = new THREE.Vector3();
let activeBuilding = null;
let viewMode;
let scenery;
let sceneryLoad;
let displayedRouteBounds = null;
let displayedRouteLine = null;
const guidedRouteLine = route?.points.map(({ x, z }) => [x, z]);
let minimapSelection = null;
let reviewLayers;
const reviewModule = el('map-layers').dataset.reviewModule;
let frameSpan;
let width;
let height;
let animationFrame = 0;
let fountainRenderTimer = null;
const fountainSprays = [];
landmarkSites?.group.traverse((object) => {
  if (typeof object.userData.updateJet !== 'function') return;
  fountainSprays.push({ object, center: object.localToWorld(object.geometry.boundingSphere.center.clone()) });
});
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let sprayUpdatedAt = -Infinity;
const captureMap = matchingRegistry ? makeCaptureMap({
    registry: captureRegistry,
    startingFilter: preview.get('captureFilter'),
    bounds: data.view_bbox_xz_m,
    layer: el('capture-layer'),
    overlay: el('capture-arrows'),
    panel: el('capture-panel'),
    toggle: el('open-capture-map'),
    picker: el('capture-station'),
    locate: el('capture-locate'),
    onCompare: route ? (id, walkId) => openWalk(walkId ?? 'doolan-east', id) : null,
    onSelect: (station, locate) => {
      updateCaptureURL();
      if (locate) {
        focusOn(new THREE.Vector3(station.xz_m[0], 0, station.xz_m[1]), 3);
        if (window.matchMedia('(max-width: 760px)').matches) map.scrollIntoView({ block: 'start' });
      }
      renderSoon();
    },
  }) : null;
const showShot = bindPhotoReview({
  panel: el('photo-review'),
  prompt: el('photo-cue'),
  picker: el('photo-picker'),
  image: el('field-photo'),
  opacity: el('photo-opacity'),
  remove: el('photo-remove'),
  status: el('photo-status'),
  map,
  onLayoutChange: resize,
});
const explore = freeWalk && mobility && data.route_endpoints?.walk.length ? bindCampusExplore({
  canvas, camera: walkCamera, panel: el('explore-controls'), movementPad: el('walk-movement-pad'), label: el('explore-path'),
  network: campusNetwork(data, 'walk'), endpoints: data.route_endpoints.walk,
  heightAt: mobility.walkHeight, render: renderSoon,
  freeWalk,
  chooseHeading: freeWalk?.clearHeading,
  onExit: stopExplore,
}) : null;
const walk = route ? createWalkPlayer({
  route,
  camera: walkCamera,
  slider: el('walk-progress'),
  pace: el('walk-pace'), paceValue: el('walk-pace-value'),
  chooseHeading: freeWalk?.clearHeading,
  button: el('walk-play'),
  reset: el('walk-restart'),
  distance: el('walk-distance'),
  stage: el('walk-stage'),
  shotSelect: el('walk-shot'),
  onShotChange: (shot) => {
    referenceCameraActive = Boolean(shot);
    syncWalkCamera();
    showShot(shot);
    const hasSource = Boolean(shot?.sourceUrl);
    el('walk-reference').hidden = !hasSource;
    const back = el('capture-return');
    back.hidden = !shot?.stationId;
    if (shot?.stationId) {
      const link = new URL(window.location.href);
      link.searchParams.set('capture', '1');
      link.searchParams.set('station', shot.stationId);
      link.searchParams.delete('view');
      link.searchParams.delete('shot');
      back.href = link;
    }
    if (hasSource) {
      const link = el('walk-reference-link');
      link.href = shot.sourceUrl;
      link.textContent = `Open ${shot.sourceKind ?? 'Street View'} ↗`;
    }
    const building = model.buildings.get(shot?.featureId);
    if (building) selectBuilding(building);
    el('gesture-hint').textContent = shot ? 'Fixed 4:3 camera' : 'Drag to look around';
    canvas.setAttribute('aria-label', shot
      ? `Fixed ${hasSource ? 'reference' : 'field-check'} camera ${shot.id}. Space resumes walking and Home restarts.`
      : 'Walk preview. Drag or use left and right arrows to look around. Space plays or pauses, and Home restarts.');
    const location = new URL(window.location.href);
    if (shot) {
      location.searchParams.set('view', 'walk');
      location.searchParams.set('shot', shot.id);
    } else {
      location.searchParams.delete('shot');
    }
    window.history.replaceState(null, '', location);
  },
  canvas,
  isActive: () => viewMode === 'walk' && !explore?.active,
  render: renderSoon,
}) : null;

for (const building of model.buildings.values()) {
  if (!placeName(building.feature)?.trim()) continue;
  const { feature, color, center } = building;
  addPlace(feature.id, placeName(feature), color, building, null,
    new THREE.Vector3(center.x, building.topY, center.z));
}
for (const landmark of outdoorPlaces) {
  const [x, z] = landmark.xz;
  const elevated = data.elevated_ways?.[landmark.id]?.deck_elevations_m;
  const y = elevated && mobility ? mobility.walkHeight(landmark.id, x, z)
    : Number.isFinite(landmark.surfaceElevation) && terrain ? landmark.surfaceElevation - terrain.referenceElevation
      : terrain?.heightAt(x, z) ?? 0;
  addPlace(landmark.id, landmark.name, landmark.category === 'parking' ? 0x93743d : 0x457261,
    null, landmark, new THREE.Vector3(x, y + 0.4, z));
}

function addPlace(id, title, color, building, landmark, anchor) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'place';
  row.setAttribute('aria-pressed', 'false');
  const swatch = document.createElement('span');
  swatch.className = 'swatch building';
  swatch.style.setProperty('--building-color', `#${color.toString(16)}`);
  swatch.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.textContent = title;
  row.append(swatch, name);
  const record = { row, building, landmark, anchor };
  row.addEventListener('click', () => locatePlace(record));

  const label = document.createElement('button');
  label.type = 'button';
  label.className = 'map-pin';
  label.textContent = title;
  label.setAttribute('aria-pressed', 'false');
  label.addEventListener('click', () => toggleMapPlace(record));
  el('map-labels').append(label);
  places.set(id, { ...record, label });
}

function toggleMapPlace({ building, landmark, anchor }) {
  showLayerDetail();
  if ((building && activeBuilding === building) || (landmark && activeOutdoorPlace?.id === landmark.id)) {
    clearPlace();
  } else if (building) selectBuilding(building);
  else selectOutdoorPlace({ landmark, anchor });
  explore?.chooseDestination(selectedEndpoint);
  renderSoon();
}

function refreshPlaceResults() {
  const searching = Boolean(placeQuery.value.trim());
  const browsingResults = !campus || searching || placeCategory !== null;
  placeMatches = searchPlaces(placeIndex, placeQuery.value, placeCategory, campus);
  placeCategoriesControl.hidden = !campus || browsingResults;
  placeResults.hidden = !browsingResults;
  el('place-category-back').hidden = !campus;
  el('place-result-heading').textContent = searching
    ? (placeCategory ? 'Search · ' + placeCategories[placeCategory] : 'Search results')
    : placeCategories[placeCategory] ?? 'All places';
  const list = el('places');
  list.replaceChildren(...placeMatches.map((id) => places.get(id).row));
  list.scrollTop = 0;
  el('place-status').textContent = placeMatches.length
    ? (placeMatches.length === 1 ? '1 place' : placeMatches.length + ' places')
    : 'No matching places';
  el('place-submit').disabled = !browsingResults || !placeMatches.length;
  el('place-clear').hidden = !placeQuery.value;
  renderSoon();
}

function locatePlace(record) {
  if (record.building) selectBuilding(record.building, true);
  else selectOutdoorPlace(record, true);
  el('dismiss-place').focus({ preventScroll: true });
  if (window.matchMedia('(max-width: 760px)').matches) el('building-detail').scrollIntoView({ block: 'nearest' });
}

function clearPlace() {
  reviewLayers?.clear();
  if (activeBuilding) styleBuilding(activeBuilding, false);
  activeBuilding = null;
  minimapSelection = null;
  if (activeOutdoorPlace) {
    const { row, label } = places.get(activeOutdoorPlace.id);
    row.setAttribute('aria-pressed', 'false');
    label.setAttribute('aria-pressed', 'false');
  }
  activeOutdoorPlace = null;
  outdoorSurfaces.select();
  selectedEndpoint = undefined;
  el('building-detail').hidden = true;
  el('place-drive-route').hidden = true;
  el('place-access-status').hidden = true;
  placeDirectory.hidden = false;
  el('building-access').hidden = true;
}

function updatePlaceActions(id, endpoint, sourceId) {
  selectedEndpoint = data.route_endpoints?.walk.some((target) => target.id === endpoint) ? endpoint : undefined;
  el('place-route-actions').hidden = !selectedEndpoint;
  const pool = sites?.athletics?.pool;
  const poolPlace = id === pool?.id;
  el('explore-place').hidden = !selectedEndpoint || !explore;
  el('explore-place').textContent = poolPlace ? 'Explore from the public sidewalk' : 'Explore on foot from here';
  el('explore-pool-deck').hidden = !explore || !poolPlace || !pool.deck_preview;
  const stations = captureRegistry?.stations.filter((station) =>
    station.id === sourceId || station.feature_ids?.includes(id)) ?? [];
  stations.sort((a, b) => Number(b.id === sourceId) - Number(a.id === sourceId));
  const field = stations.filter(({ kind }) => kind === 'field');
  const references = stations.filter(({ kind }) => kind === 'reference');
  const links = [...references, ...field].map((station) => {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = areaURL('campus', { capture: '1', station: station.id });
    link.textContent = station.kind === 'field' ? `Field check · ${station.label}` : station.label;
    li.append(link);
    return li;
  });
  const evidence = el('place-evidence');
  evidence.hidden = !captureMap || links.length === 0;
  evidence.open = false;
  el('place-evidence-list').replaceChildren(...links);
}

function selectOutdoorPlace({ landmark, anchor }, focus = false) {
  if (focus && viewMode === 'walk') setView('perspective');
  clearPlace();
  activeOutdoorPlace = landmark;
  minimapSelection = landmark.xz;
  outdoorSurfaces.select(landmark.id);
  const { row, label } = places.get(landmark.id);
  row.setAttribute('aria-pressed', 'true');
  label.setAttribute('aria-pressed', 'true');
  el('campus-places').open = true;
  el('building-detail').hidden = false;
  placeDirectory.hidden = true;
  el('place-model-details').open = false;
  el('building-measurements').hidden = true;
  el('building-name').textContent = landmark.name;
  const summary = el('building-summary');
  summary.hidden = !landmark.summary;
  summary.textContent = landmark.summary ?? '';
  for (const id of ['height-evidence', 'building-osm', 'arrival-preview', 'landmark-route', 'roof-comparison', 'building-walk']) {
    el(id).hidden = true;
  }
  const arrival = el('arrival-preview');
  if (terrain && landmark.arrival) {
    const { walk: segment, shot, label: linkLabel } = landmark.arrival;
    arrival.href = areaURL('campus', { view: 'walk', walk: segment, ...(shot ? { shot } : {}) });
    arrival.textContent = linkLabel;
    arrival.hidden = false;
  }
  const osm = el('building-osm');
  el('place-model-details').hidden = !landmark.osmId;
  if (landmark.osmId) {
    osm.hidden = false;
    osm.href = new URL(landmark.osmId, 'https://www.openstreetmap.org/').href;
    osm.setAttribute('aria-label', `Open the OSM record for ${landmark.name}`);
  }
  const source = el('building-official');
  source.hidden = false;
  source.textContent = 'LMU campus map ↗';
  source.removeAttribute('aria-label');
  source.href = landmark.officialUrl ?? 'https://www.lmu.edu/resources/campusmaps/interactivewestchestercampusmap/';
  const status = el('place-access-status');
  status.hidden = !landmark.routeStatus;
  status.textContent = landmark.routeStatus ?? '';
  const driveRoute = el('place-drive-route');
  const driveEndpoint = data.route_endpoints?.drive.find(({ id }) => id === landmark.driveEndpoint);
  driveRoute.hidden = !driveEndpoint;
  if (driveEndpoint) driveRoute.href = areaURL('campus', { route: 'drive', from: 'lincoln', to: driveEndpoint.id });
  updatePlaceActions(landmark.id, landmark.endpoint, landmark.sourceId);
  if (focus) focusOn(anchor, 4.2);
  renderSoon();
}

function formatHeight(heightMetres) {
  return `${heightMetres.toFixed(1)} m`;
}

function updateFountain(walking, time) {
  const active = walking && !prefersReducedMotion.matches && !document.hidden
    ? fountainSprays.filter(({ center }) => Math.hypot(walkCamera.position.x - center.x, walkCamera.position.z - center.z) < 88)
    : [];
  if (!active.length) {
    if (fountainRenderTimer !== null) clearTimeout(fountainRenderTimer);
    fountainRenderTimer = null;
    return;
  }
  if (time - sprayUpdatedAt >= 58) {
    for (const { object } of active) object.userData.updateJet(time / 1000);
    sprayUpdatedAt = time;
  }
  if (fountainRenderTimer === null) {
    fountainRenderTimer = setTimeout(() => {
      fountainRenderTimer = null;
      renderSoon();
    }, 68);
  }
}

let firstFrame = true;
function renderSoon() {
  if (animationFrame) return;
  animationFrame = requestAnimationFrame((time) => {
    animationFrame = 0;
    const walking = viewMode === 'walk';
    if (!captureMap?.active) iggy?.loadNear(walking ? walkCamera.position : controls.target);
    updateFountain(walking,time);
    const span = walking ? 115 : Math.max(camera.right - camera.left, camera.top - camera.bottom) / camera.zoom;
    daylight.focusShadows(walking ? walkCamera.position : controls.target, span);
    const third = walking && (mascotOrbit || cameraInput.value === 'third') && !referenceCameraActive;
    const walkingSpeed = (explore?.active ? explore.speed : walk?.speed) ?? 0;
    const pace = explore?.active ? explore.pace : el('walk-pace').valueAsNumber;
    renderedWalkCamera = avatar?.frame(third, time, walkingSpeed, pace) ?? walkCamera;
    if (mascotOrbit) {
      selfieShutter.disabled = !avatar.ready || !avatar.gait || Boolean(snapshotRequested || snapshotInProgress);
      if (avatar.ready) {
        selfieStatus.textContent = avatar.gait ? '' : 'Camera blocked. Turn or try another angle.';
        selfieStatus.hidden = Boolean(avatar.gait);
      }
    }
    if (iggy?.setAway(third ? avatar?.figure ?? null : null)) renderer.shadowMap.needsUpdate = true;
    if (avatar?.gait) map.dataset.mascotGait = avatar.gait;
    else delete map.dataset.mascotGait;
    clearTimeout(avatarFrameTimer);
    const avatarDelay = avatar?.nextFrameDelay(time);
    if (avatarDelay !== undefined && !document.hidden) avatarFrameTimer = setTimeout(renderSoon, avatarDelay);
    const renderCamera = walking ? renderedWalkCamera : camera;
    skySystem.frame(renderCamera, time);
    quality.frame(renderCamera, height);
    renderer.render(scene, renderCamera);
    if (firstFrame && !renderer.getContext().isContextLost()) {
      firstFrame = false;
      status.hidden = true;
    }
    clearTimeout(rainFrame);
    if (skySystem.raining && !rainMotion.matches && !document.hidden) rainFrame = setTimeout(renderSoon, 40);
    if (snapshotRequested) {
      const filename = snapshotRequested;
      snapshotRequested = false;
      snapshotInProgress = true;
      renderer.domElement.toBlob((blob) => {
        snapshotInProgress = false;
        el('save-campus-view').disabled = false;
        syncOrbitButton();
        if (filename === 'LMU-Iggy.png' && mascotOrbit) {
          selfiePhotoStatus.textContent = blob?.size ? 'Photo ready to save.' : 'The photo could not be created. Try again.';
          selfiePhotoStatus.hidden = false;
        }
        if (!blob?.size) return;
        const url = URL.createObjectURL(blob);
        const download = document.createElement('a');
        download.href = url;
        download.download = filename;
        download.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    }
    const reviewing = !walking && !captureMap?.active;
    reviewLayers?.update(reviewing, width, height);
    minimap({
      walking,
      focus: walking ? walkCamera.position : controls.target,
      heading: walking ? walkCamera.getWorldDirection(walkHeading) : null,
      selected: (reviewing && reviewLayers?.point) || minimapSelection,
      target: activeBuilding?.feature,
      viewport: viewMode === 'top' ? minimapCorners.map(({ x, y, point }) => {
        point.set(x, y, 0).unproject(camera);
        return [point.x, point.z];
      }) : null,
      route: walking ? (explore?.active ? explore.navigationLine : guidedRouteLine) : displayedRouteLine,
      paths: el('paths').checked,
      roads: el('roads').checked,
    });
    const heading = renderCamera.getWorldDirection(compassHeading);
    const azimuth = walking ? -Math.atan2(heading.x, -heading.z) : controls.getAzimuthalAngle();
    el('north-arrow').style.transform = `rotate(${azimuth}rad)`;
    if (walking) return;
    captureMap?.update(camera, width, height);
    if (!captureMap?.active) updateLabels();
    updateScale();
  });
}

document.addEventListener('visibilitychange', renderSoon);

function updateScale() {
  const pixelsPerMetre = width * camera.zoom / (camera.right - camera.left);
  const idealMetres = 96 / pixelsPerMetre;
  const magnitude = 10 ** Math.floor(Math.log10(idealMetres));
  const metres = [5, 2, 1].map((tick) => tick * magnitude).find((tick) => tick <= idealMetres);
  const scale = el('scale');
  scale.style.width = `${metres * pixelsPerMetre}px`;
  el('scale-text').textContent = `${metres} m`;
  scale.hidden = false;
}

function updateLabels() {
  const visible = [];
  const filtered = placeCategory || placeQuery.value.trim() ? new Set(placeMatches) : null;
  for (const { building, landmark, label, anchor } of places.values()) {
    const selected = (building && building === activeBuilding) || (landmark && landmark === activeOutdoorPlace);
    const listed = filtered ? filtered.has(building?.feature.id ?? landmark?.id)
      : camera.zoom > 3 && (building?.feature.target || landmark?.mapLabel !== false && (landmark || viewMode === 'top'));
    const relevant = selected || listed || (!filtered && !activeOutdoorPlace && !activeBuilding && building?.feature.target);
    if (!relevant) {
      label.hidden = true;
      continue;
    }
    projected.copy(anchor).project(camera);
    const x = (projected.x + 1) * width / 2;
    const y = (1 - projected.y) * height / 2;
    label.hidden = projected.z < -1 || projected.z > 1 || x < 46 || x > width - 46 || y < 30 || y > height - 26;
    if (!label.hidden) visible.push({ label, x, y, selected });
  }
  visible.sort((a, b) => Number(Boolean(b.selected)) - Number(Boolean(a.selected)) || a.x - b.x);
  const [left, right] = visible;
  if (visible.length === 2 && left.x <= right.x && Math.abs(left.y - right.y) < 23) {
    const distance = (left.label.offsetWidth + right.label.offsetWidth) / 2 + 5;
    const shift = Math.max(0, (distance - (right.x - left.x)) / 2);
    left.x = Math.max(left.label.offsetWidth / 2 + 4, left.x - shift);
    right.x = Math.min(width - right.label.offsetWidth / 2 - 4, right.x + shift);
    if (right.x - left.x < distance - 4) left.y -= 22;
  }
  const placed = [];
  for (const { label, x, y } of visible) {
    const halfWidth = label.offsetWidth / 2 + 3;
    if (visible.length > 2 && placed.some((other) => Math.abs(other.x - x) < other.halfWidth + halfWidth
      && Math.abs(other.y - y) < 22)) {
      label.hidden = true;
      continue;
    }
    placed.push({ x, y, halfWidth });
    label.style.left = `${x}px`;
    label.style.top = `${y}px`;
  }
}

function resize() {
  width = Math.max(1, viewport.clientWidth);
  height = Math.max(1, viewport.clientHeight);
  renderer.setSize(width, height, false);
  walkCamera.aspect = width / height;
  walkCamera.updateProjectionMatrix();
  applyFrame();
}

function applyFrame() {
  const aspect = width / height;
  const span = Math.max(frameSpan.y, frameSpan.x / aspect) * 1.16;
  camera.left = -span * aspect / 2;
  camera.right = span * aspect / 2;
  camera.bottom = -span / 2;
  camera.top = span / 2;
  camera.updateProjectionMatrix();
  renderSoon();
}

function fitSpan() {
  camera.updateMatrixWorld();
  const size = new THREE.Vector2();
  const { min, max } = model.bounds;
  const corner = new THREE.Vector3();
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) {
        corner.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        size.x = Math.max(size.x, Math.abs(corner.x) * 2);
        size.y = Math.max(size.y, Math.abs(corner.y) * 2);
      }
    }
  }
  return size;
}

function setView(mode) {
  const walking = mode === 'walk';
  if (walking && ((!walk && !explore) || viewMode === 'walk')) return;
  if (mode !== 'top' && captureMap?.active) setCaptureActive(false);
  if (!walking && explore?.active) {
    explore.stop();
    delete map.dataset.explore;
    el('start-explore').setAttribute('aria-pressed', 'false');
    const url = new URL(location.href);
    if (url.searchParams.has('explore')) {
      url.searchParams.delete('explore');
      url.searchParams.set('view', mode === 'top' ? 'top' : '3d');
      window.history.replaceState(null, '', url);
    }
  }
  viewMode = mode;
  if (!walking) setMascotOrbit(false);
  syncOrbitButton();
  map.dataset.mode = mode;
  controls.enabled = !walking;
  el('walk-controls').hidden = !walking || Boolean(explore?.active);
  el('clear-walk-route').hidden = !(walking && activeWalkId === 'route' && displayedRouteLine);
  el('walk-shot').hidden = !route?.shots.length;
  el('walk-mode-tools').hidden = !walking;
  if (walking) {
    el('campus-routes').hidden = true;
    el('show-navigation').setAttribute('aria-expanded', 'false');
  }
  if (!walking) {
    toggleGuidedWalks(false);
    el('walk-camera-settings').open = false;
  }
  el('map-labels').hidden = !labelsVisible || walking || Boolean(captureMap?.active);
  el('scale').hidden = walking;
  el('walk').setAttribute('aria-pressed', String(walking));
  el('perspective').setAttribute('aria-pressed', String(mode === 'perspective'));
  el('top').setAttribute('aria-pressed', String(mode === 'top'));
  applySceneryVisibility();
  applyLighting();
  if (guide) guide.visible = !walking && el('paths').checked;
  syncMapLayers();
  for (const building of model.buildings.values()) {
    styleBuilding(building, building === activeBuilding);
  }
  if (walking) {
    canvas.setAttribute('aria-label', 'Walk preview. Drag or use left and right arrows to look around. Space plays or pauses, and Home restarts.');
    el('gesture-hint').textContent = 'Drag to look around';
    syncWalkCamera();
    walk?.placeCamera();
    return;
  }

  walk?.leave();
  canvas.setAttribute('aria-label', '3D campus model. Arrow keys pan, plus and minus zoom, and Home resets the view.');
  canvas.removeAttribute('aria-describedby');
  controls.target.copy(model.center);
  const offset = mode === 'top'
    ? new THREE.Vector3(0, 350, 0.01)
    : new THREE.Vector3(153, 258, 228);
  camera.position.copy(model.center).addScaledVector(offset, orbitScale);
  camera.zoom = 1;
  controls.enableRotate = mode !== 'top';
  controls.update();

  frameSpan = fitSpan();
  applyFrame();
  el('gesture-hint').textContent = mode === 'top'
    ? 'Drag to pan · Scroll or pinch to zoom · Right-click to select'
    : 'Drag to pan · Shift-drag to orbit · Scroll or pinch to zoom';
  controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
  controls.mouseButtons.RIGHT = mode === 'top' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  controls.touches.ONE = THREE.TOUCH.PAN;
  controls.touches.TWO = mode === 'top' ? THREE.TOUCH.DOLLY_PAN : THREE.TOUCH.DOLLY_ROTATE;
}

let exploreReturn;

function startPoolDeck() {
  const pool = sites?.athletics?.pool;
  if (!explore || !pool?.deck_preview) return false;
  const { start_xz_m: [x, z], look_at_xz_m: [lookX, lookZ] } = pool.deck_preview;
  const feet = freeWalk.visualSupport(x, z, pool.coping_elevation_m - terrain.referenceElevation);
  if (feet == null) return false;
  if (explore.active) stopExplore();
  return startExplore(undefined, {
    origin: [x, feet + EYE_HEIGHT, z],
    heading: Math.atan2(lookX - x, lookZ - z),
    id: 'pool-deck',
  });
}

function startExplore(endpoint, entry) {
  if (!explore || explore.active) return;
  setMascotOrbit(false);
  walk?.leave();
  const walking = viewMode === 'walk';
  const facing = (walking ? walkCamera : camera).getWorldDirection(new THREE.Vector3());
  const starts = [endpoint, 'alumni-flags'].filter(Boolean).map((id) => {
    const target = data.route_endpoints.walk.find((entry) => entry.id === id);
    const way = target && data.highways.find((edge) =>
      (edge.pedestrian_candidate || edge.shared_parking_access) && edge.osm_node_ids.includes(target.node));
    const point = way?.centerline_xz_m[way.osm_node_ids.indexOf(target.node)];
    return point && [point[0], mobility.walkHeight(way.id, ...point) + EYE_HEIGHT, point[1]];
  });
  const pool = sites?.athletics?.pool;
  const poolLook = endpoint && endpoint === pool?.walk_endpoint?.id && pool.deck_preview?.look_at_xz_m;
  const sidewalkStart = starts[0];
  let heading = Math.hypot(facing.x, facing.z) > .03 ? Math.atan2(facing.x, facing.z) : Math.PI;
  if (entry) heading = entry.heading;
  else if (poolLook && sidewalkStart) {
    heading = Math.atan2(poolLook[0] - sidewalkStart[0], poolLook[1] - sidewalkStart[2]);
  }
  const [x, z] = minimapSelection ?? [controls.target.x, controls.target.z];
  const mapPoint = camera.zoom > 2.2 && [x, terrain.heightAt(x, z) + EYE_HEIGHT, z];
  const origins = entry ? [entry.origin]
    : endpoint ? starts : [walking ? walkCamera.position.toArray() : mapPoint, ...starts];
  exploreReturn = viewMode === 'walk' ? null : {
    mode: viewMode, position: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom,
  };
  if (!walking) setView('walk');
  if (!origins.some((origin) => origin && explore.start(origin, heading))) {
    if (!walking) setView(exploreReturn.mode);
    el('gesture-hint').textContent = 'Start exploring from an outdoor campus location.';
    return;
  }
  map.dataset.explore = 'true';
  toggleGuidedWalks(false);
  el('start-explore').setAttribute('aria-pressed', 'true');
  el('campus-routes').hidden = true;
  el('show-navigation').setAttribute('aria-expanded', 'false');
  const url = new URL(location.href);
  url.searchParams.set('view', 'walk');
  url.searchParams.delete('walk');
  url.searchParams.delete('shot');
  if (entry) url.searchParams.set('explore', entry.id);
  else url.searchParams.delete('explore');
  window.history.replaceState(null, '', url);
  el('walk-controls').hidden = true;
  el('gesture-hint').textContent = 'Drag to look around';
  canvas.setAttribute('aria-label', 'Explore campus on foot');
  canvas.setAttribute('aria-describedby', 'explore-help');
  canvas.focus({ preventScroll: true });
  renderSoon();
  return true;
}

function stopExplore() {
  if (!explore?.active) return;
  setView(exploreReturn?.mode ?? 'perspective');
  if (exploreReturn) {
    camera.position.copy(exploreReturn.position);
    controls.target.copy(exploreReturn.target);
    camera.zoom = exploreReturn.zoom;
    camera.updateProjectionMatrix();
    controls.update();
    renderSoon();
  } else focusOn(walkCamera.position, 5);
  exploreReturn = null;
  const url = new URL(location.href);
  url.searchParams.set('view', viewMode === 'top' ? 'top' : '3d');
  url.searchParams.delete('explore');
  window.history.replaceState(null, '', url);
  el('walk').focus({ preventScroll: true });
}

function changeZoom(multiplier) {
  camera.zoom = THREE.MathUtils.clamp(camera.zoom * multiplier, controls.minZoom, controls.maxZoom);
  camera.updateProjectionMatrix();
  controls.update();
  renderSoon();
}

function focusOn(point, zoom) {
  camera.position.sub(controls.target).add(point);
  controls.target.copy(point);
  camera.zoom = Math.max(camera.zoom, zoom);
  camera.updateProjectionMatrix();
  controls.update();
}

const heightSources = {
  lidar_roof_and_dem: 'USGS lidar roof returns + 3DEP ground',
  lidar_roof_zones_and_dem: 'USGS lidar roof planes + 3DEP ground',
  county_height_crosscheck_lidar: 'County GIS cross-checked with USGS lidar',
  osm_height_tag: 'OSM height tag',
  estimated_context_default: 'Context estimate',
};

function showBuildingAccess(buildingId) {
  const routes = data.route_endpoints?.walk ?? [];
  const available = new Set([buildingEndpoint(buildingId, transport), ...(transport?.exterior_access_points ?? [])
    .filter(({ building_id }) => building_id === buildingId).map(({ endpoint }) => endpoint)]);
  const entries = [...available].map((endpoint) => routes.find(({ id }) => id === endpoint)).filter(Boolean);
  const panel = el('building-access');
  const list = el('building-access-list');
  panel.hidden = !entries.length;
  panel.open = false;
  list.replaceChildren(...entries.map(({ label, id }) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.textContent = label;
    link.href = areaURL('campus', { route: 'walk', from: id === 'chapel' ? 'alumni-flags' : 'chapel', to: id });
    item.append(link);
    return item;
  }));
}

function selectBuilding(building, focus = false) {
  if (focus && viewMode === 'walk') setView('perspective');
  clearPlace();
  activeBuilding = building;
  const selection = places.get(building.feature.id)?.anchor ?? building.center;
  minimapSelection = selection ? [selection.x, selection.z] : null;
  styleBuilding(building, true);
  const { feature, center } = building;
  showBuildingAccess(feature.id);
  el('campus-places').open = true;
  el('building-detail').hidden = false;
  placeDirectory.hidden = true;
  el('place-model-details').open = false;
  el('building-measurements').hidden = false;
  el('place-model-details').hidden = false;
  el('building-name').textContent = placeName(feature) || 'Unnamed building';
  const review = terrain ? feature.height_review : null;
  const residence = residenceRoofs?.buildings[feature.id];
  const official = officialPlace(feature.id);
  const reviewHeight = review?.model_nave_roof_height_m !== undefined
    ? `Nave ≈ ${review.model_nave_roof_height_m.toFixed(1)} m · Tower ${formatHeight(review.model_tower_height_m)}`
    : review ? `Roof ≈ ${review.model_roof_elevation_m.toFixed(1)} m elevation` : '';
  const range = (values) => {
    const low = Math.min(...values).toFixed(1);
    const high = Math.max(...values).toFixed(1);
    return low === high ? `${low} m` : `${low}–${high} m`;
  };
  const id = feature.id;
  const east = sites?.east_quad?.buildings?.[id];
  const north = sites?.north_quad?.buildings?.[id];
  const west = sites?.west_housing?.buildings?.[id];
  const academic = sites?.academic_core?.buildings?.[id];
  const xavier = sites?.bluff?.xavier?.id === id ? sites.bluff.xavier : null;
  const south = sites?.south_housing?.buildings?.[id];
  const passage = sites?.pereira_passage?.building_id === id ? sites.pereira_passage : null;
  const central = sites?.central?.buildings?.[id];
  const chapelSurvey = id === 'way/420830503' ? sites?.streetscape?.chapel_survey : null;
  const libraryWing = sites?.hannon?.feature_id === id ? sites.hannon.square_wing : null;
  const infill = infillBuildings?.[id];
  const measuredGround = (infill?.observed_levels?.length ? infill.median_perimeter_ground_m : undefined) ?? residence?.ground_perimeter_m.median ?? west?.median_perimeter_ground_m ?? academic?.median_perimeter_ground_m ?? xavier?.median_perimeter_ground_m ?? east?.median_perimeter_ground_m ?? north?.perimeter_ground_m[1] ?? south?.median_perimeter_ground_m ?? passage?.median_perimeter_ground_m ?? central?.median_perimeter_ground_m ?? libraryWing?.median_perimeter_ground_m;
  const roofPlanes = residence?.zones.map(({ roof_elevation_m: elevation }) => elevation)
    ?? [...(west?.zones.map(({ deck_m, ridge_m }) => [deck_m, ridge_m]).flat() ?? []), west?.tower.top_elevation_m,
      ...(academic?.zones.map(({ roof_elevation_m }) => roof_elevation_m) ?? []),
      ...(infill?.observed_levels?.map(({ elevation_m }) => elevation_m) ?? []),
      ...(academic?.equipment.map(({ top_elevation_m }) => top_elevation_m) ?? []),
      xavier?.low_roof_elevation_m, ...(xavier?.roof_parts.map(({ roof_elevation_m }) => roof_elevation_m) ?? []),
      east?.roof_elevation_m, east?.highest_elevation_m, north?.roof_elevation_m, north?.highest_elevation_m, south?.roof_elevation_m, south?.highest_elevation_m,
      libraryWing?.main_roof_elevation_m, libraryWing?.skylight_top_elevation_m,
      central?.highest_elevation_m, central?.low_roof_elevation_m, central?.annex_roof_elevation_m, central?.roof_well?.floor_elevation_m, central?.roof_elevation_m,
      ...(central?.roof_equipment?.map(({ top_elevation_m }) => top_elevation_m) ?? []),
      ...(passage?.solid_parts.map((part) => part.roof_elevation_m) ?? [])].filter(Number.isFinite);
  const turret = residence?.turret?.cap_elevation_m;
  const aboveGround = Number.isFinite(measuredGround) ? roofPlanes.map((elevation) => elevation - measuredGround) : [];
  const modeledHeight = aboveGround.length
    ? `≈ ${range(aboveGround)}${turret ? ` · turret ≈ ${formatHeight(turret - measuredGround)}` : ''}` : '';
  const chapelHeight = chapelSurvey
    ? `Nave ridge ≈ ${chapelSurvey.roofs[0].ridge_elevation_m.toFixed(2)} m · Tower crown ≈ ${chapelSurvey.tower_crown_elevation_m.toFixed(2)} m NAVD88`
    : '';
  el('building-height').textContent = chapelHeight || reviewHeight || modeledHeight || official?.heightText || formatHeight(feature.height_m);
  el('building-elevation-label').hidden = !roofPlanes.length;
  el('building-elevation').hidden = !roofPlanes.length;
  if (roofPlanes.length) el('building-elevation').textContent = `${range(roofPlanes)} NAVD88`;
  el('building-ground-label').hidden = !Number.isFinite(measuredGround);
  el('building-ground').hidden = !Number.isFinite(measuredGround);
  if (Number.isFinite(measuredGround)) el('building-ground').textContent = `${measuredGround.toFixed(1)} m NAVD88`;
  const heightEvidence = el('height-evidence');
  heightEvidence.hidden = !review;
  if (review) heightEvidence.href = review.city_url;
  const routeLink = el('landmark-route');
  const destination = official?.campusRoute;
  routeLink.hidden = !terrain || !destination;
  if (destination) {
    routeLink.textContent = destination.label;
    routeLink.href = areaURL('campus', { route: 'walk', from: destination.from, to: destination.to, ...destination.view });
  }
  const arrivalLink = el('arrival-preview');
  arrivalLink.hidden = !terrain || !official?.arrivalWalk;
  if (!arrivalLink.hidden) {
    arrivalLink.href = areaURL('campus', { view: 'walk', walk: official.arrivalWalk, place: feature.id,
      ...(official.arrivalShot ? { shot: official.arrivalShot } : {}) });
    arrivalLink.textContent = official.arrivalLabel ?? 'Preview the entrance walk';
  }
  const roofComparison = el('roof-comparison');
  roofComparison.hidden = !campus || feature.id !== 'way/703233794';
  roofComparison.href = areaURL('campus', { view: 'walk', shot: 'LSB-N4' });
  el('building-source').textContent = chapelSurvey ? 'USGS 3DEP B23 lidar and LA County roof outlines' : review
    ? (review.model_nave_roof_height_m
      ? 'Nave: City EIR · Tower: County/OSM · City estimate ≈ 41.1 m'
      : 'Roof: City EIR cross-check · Ground reference varies by side')
    : (Number.isFinite(measuredGround) ? 'USGS lidar · heights above median perimeter ground'
      : official?.heightSource ?? heightSources[feature.height_source] ?? 'OSM floors × 3.6 m');
  const osm = el('building-osm');
  osm.hidden = !/^(way|relation)\//.test(feature.id);
  if (!osm.hidden) {
    osm.href = new URL(feature.id, 'https://www.openstreetmap.org/').href;
    osm.setAttribute('aria-label', `Open the OSM record for ${el('building-name').textContent}`);
  } else {
    osm.removeAttribute('href');
  }
  const summary = el('building-summary');
  summary.hidden = !official?.summary && !infill;
  summary.textContent = official?.summary ?? infill?.status ?? 'Roof and outline checked against aerial imagery. Building details await field review.';
  const source = el('building-official');
  const officialLink = official?.mapUrl ?? official?.officialUrl;
  source.hidden = !officialLink;
  source.textContent = official?.mapUrl ? 'LMU map location ↗' : 'LMU building page ↗';
  if (officialLink) {
    source.href = officialLink;
    source.setAttribute('aria-label', `Open the official LMU listing for ${placeName(feature)}`);
  } else {
    source.removeAttribute('href');
  }

  el('building-walk').hidden = !walk || !official?.walkLabel;
  el('walk-entry').textContent = official?.walkLabel ?? '';
  el('walk-arrival').hidden = !official?.arrivalShot;

  updatePlaceActions(feature.id, buildingEndpoint(feature.id, transport));
  if (focus) focusOn(center, infill ? 5.4 : 2.45);
  renderSoon();
}

function styleBuilding(building, selected) {
  const { feature, outline } = building;
  const walking = viewMode === 'walk';
  const highlighted = selected && !walking;
  outline.material.color.setHex(highlighted ? 0x742942 : 0x756e5f);
  if (selected || focusedFootprint === feature) {
    buildingSelection.select(highlighted ? feature.id : undefined);
    showBuildingFocus(highlighted ? feature : null);
  }
  outline.material.opacity = walking ? 0.12 : highlighted ? 1 : outline.userData.defaultOpacity;
  const place = places.get(feature.id);
  if (place) {
    place.row.setAttribute('aria-pressed', String(selected));
    place.label.setAttribute('aria-pressed', String(selected));
  }
}

const ruleText = {
  all_way_stop: 'All-way stop. Every driver stops. The first to stop goes first.',
  side_stop: 'The side road has a STOP sign. Traffic on the main road goes first.',
  roundabout: 'Roundabout. Traffic on the ring goes first.',
  right_hand: 'No sign known. The first to arrive goes first. If two arrive together, the driver on the right goes first.',
  turn_order: 'No sign known. Turning drivers wait for oncoming traffic.',
  goes_round: 'The road ends here. There is room to drive round in one sweep.',
  turns_round: 'The road ends here. A car turns by going forward, back and forward again.',
  backs_out: 'The road ends here. A car has to back out.',
};
let ruleMarkers, shuttleMarkers;

let selectedLayerId;

function setEnvironmentOpen(open) {
  const panel = el('environment-controls');
  const button = el('show-environment');
  if (panel.hidden === !open) return;
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) {
    setLayersOpen(false);
    el('campus-routes').hidden = true;
    el('show-navigation').setAttribute('aria-expanded', 'false');
    toggleGuidedWalks(false);
    el('walk-camera-settings').open = false;
    lightSeasonInput.focus({ preventScroll: true });
  }
  renderSoon();
}

function setLayersOpen(open) {
  el('map-layers').hidden = !open;
  el('show-map-layers').setAttribute('aria-expanded', String(open));
  if (open) {
    setEnvironmentOpen(false);
    toggleGuidedWalks(false);
    el('walk-camera-settings').open = false;
    el('campus-routes').hidden = true;
    el('show-navigation').setAttribute('aria-expanded', 'false');
  }
}

function showLayerDetail(active, id) {
  if (active) reviewLayers?.base();
  selectedLayerId = id;
  if (active !== 'area-detail') {
    travelAreas?.highlight(null);
    el('area-picker').value = '';
  }
  for (const id of ['area-detail', 'parking-stall-detail', 'traffic-detail', 'rule-detail', 'shuttle-detail']) {
    el(id).hidden = id !== active;
  }
}

function showJunctionRule(record) {
  minimapSelection = record.xz_m;
  showLayerDetail('rule-detail', record.id);
  el('rule-name').textContent = record.name;
  const signed = ['all_way_stop', 'side_stop'].includes(record.rule);
  el('rule-info').textContent = [ruleText[record.rule],
    record.conflicts?.one_lane > 0 && 'Where both directions share one lane, the car inside comes out first.',
    record.crosswalks > 0 && 'Drivers wait for people on the crosswalks.',
    record.unmarked_walks > 0 && 'People also cross here without paint. Who goes first there is not known.',
    record.what && `${record.what}.`,
    record.what ? 'Worked out from the paving, for a passenger car. Not checked on site.' : signed ? 'Based on known signs. Not checked on site.' : 'Based on the general rules of the road. Not checked on site.'].filter(Boolean).join(' ');
  el('rule-id').textContent = record.id;
  renderSoon();
}

// Departures of today's timetable first. A service whose last day has passed is left out
function showShuttleStop(stop) {
  minimapSelection = stop.xz_m;
  showLayerDetail('shuttle-detail', stop.id);
  const { services, stops, source } = data.lanes.shuttle, today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const minutes = (text) => { const [h, m] = text.split(':').map(Number); return h * 60 + m; };
  const hour = (text) => { const [h, m] = text.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h % 24 < 12 ? 'AM' : 'PM'}`; };
  el('shuttle-name').textContent = stop.name;
  const lines = services.filter(({ last_day: last }) => !last || last >= today).map(({ id, name, first_day: first }) => {
    const calls = stop.calls[id], gaps = calls.slice(1).map((text, i) => minutes(text) - minutes(calls[i])), low = Math.min(...gaps), high = Math.max(...gaps);
    return `${name}${first > today ? ` (from ${first})` : ''}: ${hour(calls[0])} to ${hour(calls.at(-1))}, every ${low === high ? low : `${low} to ${high}`} minutes.`;
  });
  const others = stops.filter(({ id }) => id !== stop.id).map(({ name }) => name.replace(' shuttle stop', ''));
  el('shuttle-info').textContent = [...lines, `Other stops: ${others.join('; ')}.`, 'Times are approximate. Holidays and breaks are not in this record.'].join('\n');
  el('shuttle-source').href = source;
  el('shuttle-id').textContent = stop.id;
  renderSoon();
}

function buildShuttleStops() {
  const stops = data.lanes?.shuttle?.stops.filter(({ xz_m: at }) => at);
  if (!mobility || !stops?.length) return;
  shuttleMarkers = makeControls(stops.map((stop) => ({ ...stop, control: 'shuttle_stop' })), terrain, shuttleLayerId);
  shuttleMarkers.name = 'Shuttle stops';
  shuttleMarkers.visible = false;
  scene.add(shuttleMarkers);
  el('shuttle-layer').hidden = false;
}

function buildJunctionRules() {
  const rules = [...data.lanes?.junctions ?? [], ...data.lanes?.ends ?? []];
  if (!mobility || !rules?.length) return;
  ruleMarkers = makeControls(rules.map((rule) => ({ ...rule, control: rule.rule === 'roundabout' ? 'roundabout_rule' : rule.rule })), terrain, junctionRuleLayerId);
  ruleMarkers.name = 'Who goes first at junctions';
  ruleMarkers.visible = false;
  scene.add(ruleMarkers);
  el('rule-layer').hidden = false;
}

// The switch in the heading of a group stands for all switches below it
const layerGroups = [...document.querySelectorAll('[data-layer-group]')].map((group) => ({
  master: group.querySelector('.layer-master'),
  parts: () => [...group.querySelectorAll(':scope > label:not([hidden]) > input')],
}));
function syncLayerMasters() {
  for (const { master, parts } of layerGroups) {
    const on = parts().filter((input) => input.checked).length;
    master.checked = on > 0 && on === parts().length;
    master.indeterminate = on > 0 && !master.checked;
    master.disabled = parts().every((input) => input.disabled);
  }
}
for (const { master, parts } of layerGroups) {
  master.addEventListener('change', () => {
    const on = master.checked;
    for (const input of parts()) {
      if (input.disabled || input.checked === on) continue;
      input.checked = on;
      input.dispatchEvent(new Event('change'));
    }
    syncLayerMasters();
  });
}

let pointerStart;
const raycaster = new THREE.Raycaster();
raycaster.layers.enableAll();
canvas.addEventListener('pointerdown', (event) => {
  if (mascotOrbit || (viewMode === 'walk' && !explore?.active)) return;
  const selects = event.button === 0 || (event.button === 2 && viewMode !== 'walk');
  pointerStart = event.isPrimary && selects
    ? { id: event.pointerId, button: event.button, x: event.clientX, y: event.clientY }
    : null;
});
canvas.addEventListener('pointercancel', () => { pointerStart = null; });
canvas.addEventListener('pointerup', (event) => {
  const start = pointerStart;
  pointerStart = null;
  if (mascotOrbit || (viewMode === 'walk' && !explore?.active) || !start || start.id !== event.pointerId || start.button !== event.button
    || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return;

  const rect = canvas.getBoundingClientRect();
  if (!explore?.active && !captureMap?.active &&
      reviewLayers?.pick(event.clientX - rect.left, event.clientY - rect.top)) return;
  const pointer = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    1 - ((event.clientY - rect.top) / rect.height) * 2,
  );
  raycaster.setFromCamera(pointer, explore?.active ? renderedWalkCamera : camera);
  if (garageView && garageView.pick(raycaster)) return;
  function selectLayer(id, show) {
    if (selectedLayerId === id && el('map-layers').querySelector('.building-detail:not([hidden])')) {
      showLayerDetail();
      minimapSelection = null;
    } else {
      clearPlace();
      setLayersOpen(true);
      show();
    }
    renderSoon();
  }
  if (!explore?.active && ruleMarkers?.visible) {
    const [rule] = raycaster.intersectObjects(ruleMarkers.children, false);
    if (rule) {
      selectLayer(rule.object.userData.id, () => showJunctionRule(rule.object.userData));
      return;
    }
  }
  if (!explore?.active && shuttleMarkers?.visible) {
    const [stop] = raycaster.intersectObjects(shuttleMarkers.children, false);
    if (stop) {
      selectLayer(stop.object.userData.id, () => showShuttleStop(stop.object.userData));
      return;
    }
  }
  if (!explore?.active && mobility?.traffic.visible) {
    const [sign] = raycaster.intersectObjects(mobility.traffic.children.filter(({ visible }) => visible), false);
    if (sign) {
      selectLayer(sign.object.userData.id, () => showTrafficControl(sign.object.userData));
      return;
    }
  }
  if (!explore?.active && parkingStalls?.layer.visible) {
    const [parkingHit] = raycaster.intersectObject(parkingStalls.picker, false);
    const stall = parkingHit && parkingStalls.atFace(parkingHit.faceIndex);
    if (stall) {
      selectLayer(stall.id, () => showParkingStall(stall));
      return;
    }
  }
  const [hit] = raycaster.intersectObjects(model.pickingMeshes, false);
  const artHit = !captureMap?.active && raycaster.intersectObjects(placeObjects, false)[0];
  const outdoorId = artHit && artHit.distance < (hit?.distance ?? Infinity) ? artHit.object.userData.placeId
    : !captureMap?.active && outdoorSurfaces.hit(raycaster, hit?.distance);
  const outdoor = outdoorId && places.get(outdoorId);
  if (travelAreas && !explore?.active && !captureMap?.active) {
    const visible = Object.values(travelAreas.layers).filter((layer) => layer.visible).flatMap((layer) => layer.children.filter((mesh) => mesh.visible));
    const [area] = raycaster.intersectObjects(visible, false);
    if (area && (area.distance <= (hit?.distance ?? Infinity) + .04 || !area.object.material.depthTest)) {
      selectLayer(area.object.userData.id, () => showTravelArea(area.object.userData));
      return;
    }
  }
  const record = outdoor || (hit && places.get(hit.object.userData.featureId));
  if (record) toggleMapPlace(record);
});

function bindButton(id, action) {
  const button = el(id);
  button.addEventListener('click', action);
  button.disabled = false;
}
const signSwitches = ['signs-stop', 'signs-crossings', 'signs-signals', 'signs-gates', 'signs-other'];
function syncMapLayers() {
  const walking = viewMode === 'walk';
  outdoorSurfaces.highlight.visible = !captureMap?.active;
  model.paths.visible = !mobility && !walking && el('paths').checked;
  model.roads.visible = !mobility && !walking && el('roads').checked;
  if (mobility) {
    mobility.finishSurfaces.visible = true;
    mobility.detailedPaths.visible = true;
    mobility.paths.visible = el('paths').checked;
    mobility.roads.visible = el('roads').checked;
    if (mobility.lanes) mobility.lanes.visible = el('lanes').checked;
    mobility.routeOverlay.visible = !walking;
    mobility.arrows.visible = el('traffic-directions').checked;
    for (const pin of mobility.traffic.children) pin.visible = el(signSwitch(pin.userData.control)).checked;
    mobility.traffic.visible = signSwitches.some((id) => el(id).checked);
  }
  if (guide) guide.visible = !walking && el('paths').checked;
  el('corridor-controls').hidden = walking && !mobility;
  el('paths').disabled = el('roads').disabled = walking && !mobility;
  el('show-map-labels').disabled = walking;
  if (travelAreas) syncTravelAreas();
  if (ruleMarkers) ruleMarkers.visible = viewMode !== 'walk' && !captureMap?.active && el('junction-rules').checked;
  if (shuttleMarkers) shuttleMarkers.visible = viewMode !== 'walk' && !captureMap?.active && el('shuttle-stops').checked;
  syncLayerMasters();
  renderSoon();
}

canvas.addEventListener('keydown', (event) => {
  if (viewMode === 'walk') return;
  if (event.key === '+' || event.key === '=') changeZoom(1.25);
  else if (event.key === '-') changeZoom(1 / 1.25);
  else if (event.key === 'Home') setView(viewMode);
  else return;
  event.preventDefault();
});
canvas.addEventListener('webglcontextlost', () => {
  walk?.pause();
  loading.textContent = 'The graphics context closed. Reload to reopen the map.';
  el('reload-map').hidden = false;
  status.hidden = false;
});

// Garage floors lifted out of the ground. Their data file is fetched when somebody opens a garage
const garageView = campus ? bindGarageView({
  scene, camera, controls, map, renderSoon,
  load: () => loadJSON(new URL('../../data/processed/westchester_garage_levels.json', import.meta.url)),
  targets: () => model.pickingMeshes,
  overhead: () => { if (viewMode !== 'perspective') setView('perspective'); },
}) : null;

function showTravelArea(record) {
  showLayerDetail('area-detail', record.id);
  travelAreas.highlight(record);
  const center = travelAreas.meshes.get(record.id)?.geometry.boundingBox.getCenter(new THREE.Vector3());
  if (center) minimapSelection = [center.x, center.z];
  areaPicker.value = record.id;
  el('area-name').textContent = record.name;
  const elevation = record.elevation_range_m;
  const height = elevation && (elevation[0] === elevation[1] ? elevation[0] : elevation.join('–'));
  el('area-technical').open = false;
  el('area-info').textContent = record.detail ?? '';
  el('area-spec').textContent = [record.level, height && `${height} m NAVD88`,
    record.material && `Model finish: ${record.material.kind}`,
    record.access && `OSM access tag · ${record.access}`].filter(Boolean).join(' · ');
  el('area-gis-id').textContent = record.featureId;
  const source = el('area-source');
  const station = record.source_ids?.find((id) => captureRegistry?.stations.some((entry) => entry.id === id));
  source.hidden = !station && !record.osmId;
  if (station) {
    source.href = areaURL('campus', { capture: 1, station });
    source.textContent = 'View mapped reference';
  } else if (record.osmId) {
    source.href = new URL(record.osmId, 'https://www.openstreetmap.org/').href;
    source.textContent = 'Open OpenStreetMap record';
  }
  const facility = transport?.parking_facilities?.[record.id];
  const garage = garageAreas.get(record.id);
  const policyLink = el('area-parking');
  const sourceId = garage?.facility.source_ids[0] ?? facility?.source_id;
  const officialPolicy = sourceId && sourceId !== 'osm' ? transport.sources[sourceId] : null;
  policyLink.hidden = !officialPolicy;
  if (officialPolicy) policyLink.href = officialPolicy;
  const policy = el('area-policy');
  policy.hidden = !garage && !facility;
  policy.textContent = garage?.facility.policy_summary ?? facility?.access_review ?? {
    student_permit_listed: 'LMU lists student-permit parking here.',
    visitor_pay_station_listed: 'LMU lists a visitor pay station here. Follow the posted stall signs.',
    verify_current_access: 'Check the current lot signs for permit eligibility.',
  }[facility?.parking_policy] ?? 'Check posted stall markings and lot signs.';
  const parking = data.lanes?.parking, alsoHere = parking?.also[parking.places[record.id] ?? parking.places[garage?.id]];
  if (alsoHere && !policy.hidden) policy.textContent += ' Also here, by LMU: ' + Object.entries(alsoHere).map(([kind, list]) => {
    const levels = list.map(({ level }) => level).filter(Boolean).join(', ');
    return kind + (levels ? ` (${levels})` : '') + (kind === 'charging' ? ', up to 4 hours' : '');
  }).join('; ') + '. Numbers are not published.';
  // The restriction concerns one floor, even when selecting a garage portal.
  const reserved = { 'lot-d': 'P3', 'lot-l': 'the lower parking floor', 'lot-u': 'P1' }[garage?.id];
  const manual = el('area-reservation');
  manual.hidden = !reserved;
  if (reserved) {
    manual.href = transport.sources['LMU-DPT-STAFF-2025'];
    if (garage.id !== 'lot-u') {
      policy.textContent += ' The 2025 manual reserves ' + reserved +
        ' for long-term faculty/staff permits on weekdays from 8 am to 5 pm. Check posted signs.';
    }
  }
  const level = transport?.parking_level_inventory?.find(({ area_id }) => area_id === record.id);
  if (garage) {
    el('area-spec').textContent += ' · ' + garage.facility.name;
    if (level) el('area-spec').textContent += ' · Interior driving lanes await survey';
  }
  const endpointId = record.endpoint ?? transport?.area_endpoints[record.id];
  const endpoint = data.route_endpoints?.[record.mode]?.find(({ id }) => id === endpointId);
  const routeLink = el('area-route');
  routeLink.hidden = !endpoint;
  if (!endpoint && !facility?.access_review) el('area-info').textContent += ' No dedicated route approach is registered for this area.';
  if (endpoint) routeLink.textContent = garage ? 'Route to the exterior approach' : 'Plan a route to this approach';
  if (endpoint) routeLink.href = areaURL('campus', {
    route: record.mode, from: record.mode === 'drive' ? 'lincoln' : 'chapel', to: endpoint.id,
  });
  renderSoon();
}

function showParkingStall(stall) {
  const areaId = stallAreaId(stall, data.lanes?.parking?.places, transport?.area_endpoints);
  const facility = transport?.parking_facilities?.[areaId] ?? (stall.facility_name && { name: stall.facility_name });
  minimapSelection = [0, 1].map((axis) =>
    stall.ring_xz_m.reduce((sum, corner) => sum + corner[axis], 0) / stall.ring_xz_m.length);
  renderSoon();
  showLayerDetail('parking-stall-detail', stall.id);
  el('parking-stall-title').textContent = facility?.name ?? 'Parking stall';
  const kind = data.lanes?.parking?.kinds?.[stall.kind];
  el('parking-stall-info').textContent = [
    stall.kind === 'unknown' ? 'Kind of space not known.' : stall.kind === 'ordinary' ? 'Ordinary space. No symbol seen from above.' : kind && `${kind.meaning}.`,
    stall.kind !== 'unknown' && kind?.condition && `${kind.condition}.`,
    kind?.minutes && `Up to ${kind.minutes / 60} hours.`,
    stall.basis === 'count_estimated_from_curb_length' && 'Parallel parking. Single stalls are estimated from the curb length.',
    'Check posted parking signs.'].filter(Boolean).join(' ');
  const link = el('stall-approach');
  const target = transport?.area_endpoints?.[areaId];
  const plan = target && planCampusRoute('drive', 'lincoln', target, false);
  link.hidden = !plan?.result;
  if (plan?.result) {
    link.href = areaURL('campus', { route: 'drive', from: 'lincoln', to: target, view: '3d' });
    el('parking-stall-info').textContent += ' From Lincoln to the lot approach only. No stall availability data.';
  } else link.removeAttribute('href');
  el('parking-stall-gis').textContent = stall.id;
}

let linkedArea;      // an area without a switch of its own, opened from a link
function syncTravelAreas() {
  const inMap = !captureMap?.active;
  el('travel-areas').hidden = !inMap;
  if (parkingStalls) {
    parkingStalls.layer.visible = inMap && el('parking-stalls').checked;
    el('stall-key').hidden = !parkingStalls.layer.visible;
    if (!parkingStalls.layer.visible) el('parking-stall-detail').hidden = true;
  }
  for (const layer of Object.values(travelAreas.layers)) {
    layer.visible = inMap;
    for (const mesh of layer.children) {
      const part = areaSwitch(mesh.userData, transport?.parking_facilities);
      mesh.visible = part ? el(part).checked : mesh.userData.id === linkedArea;
    }
  }
  const visible = [...travelAreas.meshes.values()].filter((mesh) => mesh.parent.visible && mesh.visible);
  const current = areaPicker.value;
  el('area-controls').hidden = visible.length === 0;
  areaPicker.replaceChildren(new Option('Choose an area…', ''),
    ...visible.map(({ userData: { id, name } }) => new Option(name, id)));
  if (visible.some((mesh) => mesh.userData.id === current)) areaPicker.value = current;
  else {
    el('area-detail').hidden = true;
    travelAreas.highlight(null);
  }
}

function bindTravelAreas() {
  if (preview.has('areas') || preview.has('area-id') || preview.has('stalls') || preview.has('traffic')) setLayersOpen(true);
  if (parkingStalls?.records.length) {
    el('parking-stall-layer').hidden = false;
    el('parking-stalls').checked = preview.get('stalls') === '1';
    el('parking-stalls').addEventListener('change', syncMapLayers);
  }
  const initial = preview.get('areas');
  const requested = travelAreas.meshes.get(preview.get('area-id'));
  if (requested) {
    queueMicrotask(() => {
      if (viewMode === 'walk' || captureMap?.active) return;
      showTravelArea(requested.userData);
      focusOn(requested.geometry.boundingBox.getCenter(new THREE.Vector3()), 19);
      renderSoon();
    });
  }
  // Links from before the panel had four switches
  const linked = requested && areaSwitch(requested.userData, transport?.parking_facilities);
  if (linked) el(linked).checked = true;
  else linkedArea = requested?.userData.id;
  if (['walk', 'both'].includes(initial)) el('area-plazas').checked = el('area-garages').checked = true;
  if (['drive', 'both'].includes(initial)) el('area-lots').checked = el('area-garages').checked = true;
  areaPicker.addEventListener('change', () => {
    const area = travelAreas.meshes.get(areaPicker.value);
    if (!area) {
      el('area-detail').hidden = true;
      travelAreas.highlight(null);
      return;
    }
    showTravelArea(area.userData);
    focusOn(area.geometry.boundingBox.getCenter(new THREE.Vector3()), 6);
    renderSoon();
  });
  syncMapLayers();
}

function showTrafficControl(item) {
  if (item.xz_m) minimapSelection = item.xz_m;
  renderSoon();
  showLayerDetail('traffic-detail', item.id);
  el('traffic-name').textContent = item.name ?? (item.stop === 'all' ? 'All-way stop'
    : item.control.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase()));
  const relatedMarking = el('traffic-related-marking');
  const pairedLine = item.control !== 'stop_line' && stopLines.find(({ board_id, control_id }) =>
    item.id === control_id || item.id === board_id || item.modelSigns.some(({ id }) => id === board_id));
  relatedMarking.hidden = !pairedLine;
  if (pairedLine) relatedMarking.href = areaURL('campus', { view: 'top', traffic: pairedLine.id });
  const qualifiers = [item.sign, item.maxspeed && `Maxspeed ${item.maxspeed}`, item.direction && `Direction tag ${item.direction}`,
    item.crossing && `Crossing tag ${item.crossing}`].filter(Boolean);
  if (item.control === 'roundabout') {
    qualifiers.push('One-way counterclockwise ring', 'Simulation entry rule yields to circulating traffic');
    if (item.entry_signs_status === 'field_check_required') qualifiers.push('Entry sign faces pending field check');
  }
  const sourceId = item.control_id ?? item.ring_way_id ?? item.related_way_id ?? (item.id.startsWith('node/') ? item.id : null);
  const yaw = item.modelSigns[0]?.heading_degrees ?? item.signal_approach?.yaw_deg;
  if (Number.isFinite(yaw)) qualifiers.push(`Tab faces approaching traffic · ${Math.round(180-yaw+360)%360}° from north`);
  if (item.signal_approach) qualifiers.push('Mapped approach only · signal head location and timing unverified');
  if (item.related_way_direction === 'backward') qualifiers.push('Matches the mapped one-way direction');
  if (item.vehicle_access) qualifiers.push(`Vehicle access tag ${item.vehicle_access}`);
  for (const record of item.modelSigns) {
    qualifiers.push(record.reference_status === 'osm_control_estimated_board'
      ? 'Estimated sign placement from the OSM control' : `Observed model: ${record.label}`);
  }
  if (item.control === 'stop_line') {
    qualifiers.push(item.control_id ? 'Paint linked to the corresponding STOP control.' : 'Paint is modeled. Confirm the associated control in the field.');
  } else {
    if (!item.modelSigns.length) qualifiers.push('Mapped in the archived OSM snapshot');
    if (!sourceId) qualifiers.push('Observed separately from mapped controls');
  }
  el('traffic-info').textContent = qualifiers.join(' · ');
  const source = el('traffic-source');
  source.hidden = !sourceId;
  if (sourceId) source.href = new URL(sourceId, 'https://www.openstreetmap.org/').href;
  const evidence = el('traffic-evidence');
  const station = [item.field_check_id, ...(item.source_ids ?? []), ...item.modelSigns.flatMap(({ source_ids }) => source_ids)]
    .find((id) => captureRegistry?.stations.some((entry) => entry.id === id));
  evidence.hidden = !station;
  evidence.textContent = item.field_check_id ? 'Open field checklist' : 'View observed sign reference';
  if (station) evidence.href = areaURL('campus', { capture: 1, station });
}

function areaURL(next, additions = {}) {
  const url = new URL(window.location.href);
  const current = new URLSearchParams(url.search);
  url.search = '';
  url.searchParams.set('area', next);
  for (const key of ['hour', 'season', 'date', 'weather', 'plants', 'scenery', 'areas', 'layers', 'labels', 'camera', 'mascot', 'pace']) {
    if (current.has(key)) url.searchParams.set(key, current.get(key));
  }
  for (const [key, value] of Object.entries(additions)) url.searchParams.set(key, value);
  return url.href;
}

function showCampusMap(mode, shareRouteView = false) {
  const previous = viewMode === 'walk' ? walkCamera.position.clone() : controls.target.clone();
  const zoomBefore = viewMode === 'walk' ? 5 : camera.zoom;
  if (viewMode !== mode) setView(mode);
  if (!displayedRouteBounds || captureMap?.active) {
    if (shareRouteView && !captureMap?.active) focusOn(previous, zoomBefore);
    if (shareRouteView) {
      const url = new URL(location.href);
      url.searchParams.set('view', mode === 'top' ? 'top' : '3d');
      url.searchParams.delete('shot');
      window.history.replaceState(null, '', url);
    }
    return;
  }
  const center = displayedRouteBounds.getCenter(new THREE.Vector3());
  const size = displayedRouteBounds.getSize(new THREE.Vector3());
  if (mode === 'perspective') {
    const offset = new THREE.Vector3(-237, 169, 226);
    camera.position.copy(controls.target).addScaledVector(offset, orbitScale);
    controls.update();
    frameSpan = fitSpan();
    applyFrame();
  }
  const diagonal = Math.hypot(size.x, size.z);
  const across = mode === 'perspective' ? diagonal : size.x;
  const along = mode === 'perspective' ? diagonal * 0.52 + size.y : size.z;
  const zoom = Math.min(9, (camera.right - camera.left) / Math.max(across * 1.38, 110),
    (camera.top - camera.bottom) / Math.max(along * 1.45, 110));
  focusOn(center, zoom);
  if (shareRouteView) {
    const url = new URL(location.href);
    url.searchParams.set('view', mode === 'perspective' ? '3d' : 'top');
    url.searchParams.delete('shot');
    window.history.replaceState(null, '', url);
  }
  renderSoon();
}

function bindCampusRoutes() {
  const form = el('campus-route-form');
  const mode = el('campus-route-mode');
  const from = el('campus-route-start');
  const to = el('campus-route-end');
  const summary = el('campus-route-status');
  const avoidStepsInput = el('campus-route-avoid-steps');
  const alternate = el('campus-route-alternate');
  const withSteps = el('route-with-steps');
  withSteps.addEventListener('click', () => {
    avoidStepsInput.checked = false;
    syncRouteOptions();
    previewRoute(false, viewMode === 'walk');
    (viewMode === 'walk' ? playback : show).focus({ preventScroll: true });
  });
  const playback = el('campus-route-playback');
  const endpoints = data.route_endpoints;
  const show = el('show-campus-route');
  const panel = el('campus-routes');
  const opener = el('show-navigation');
  const clear = el('clear-campus-route');
  const clearWalk = el('clear-walk-route');
  const swap = el('reverse-route');

  function openNavigation(open, focus = true) {
    if (open) {
      setLayersOpen(false);
      setEnvironmentOpen(false);
      toggleGuidedWalks(false);
      el('walk-camera-settings').open = false;
    }
    panel.hidden = !open;
    opener.setAttribute('aria-expanded', String(open));
    if (focus) (open ? from : opener).focus({ preventScroll: true });
  }

  function clearRoute() {
    mobility.showRoute(null);
    displayedRouteBounds = displayedRouteLine = null;
    summary.textContent = '';
    summary.hidden = withSteps.hidden = alternate.hidden = clearWalk.hidden = true;
    clear.disabled = true;
    const url = new URL(location.href);
    for (const key of ['route', 'from', 'to', 'steps']) url.searchParams.delete(key);
    if (url.searchParams.get('walk') === 'route') {
      url.searchParams.delete('walk');
      url.searchParams.delete('shot');
      if (viewMode === 'walk' && !explore?.active) {
        setView('top');
        url.searchParams.set('view', 'top');
      }
    }
    window.history.replaceState(null, '', url);
    renderSoon();
  }

  function loadEndpoints(start, end) {
    const entries = endpoints[mode.value];
    const origins = entries.filter(({ origin_allowed }) => origin_allowed !== false);
    from.replaceChildren(...origins.map(({ label, id }) => new Option(label, id)));
    to.replaceChildren(...entries.map(({ label, end_label, id }) => new Option(end_label ?? label, id)));
    from.value = origins.some(({ id }) => id === start) ? start : origins[0].id;
    to.value = entries.some(({ id }) => id === end) ? end : entries[1].id;
  }

  function syncRouteOptions() {
    const driving = mode.value === 'drive';
    el('campus-route-options').hidden = driving;
    swap.disabled = ![...from.options].some(({ value }) => value === to.value);
    el('campus-route-step-note').hidden = driving || !avoidStepsInput.checked;
  }

  function previewRoute(scroll, keepWalk = false) {
    const avoidSteps = mode.value === 'walk' && avoidStepsInput.checked;
    const plan = planCampusRoute(mode.value, from.value, to.value, avoidSteps);
    if (!plan) return;
    const { result, start, end } = plan;
    const onGuidedRoute = keepWalk && !explore?.active && activeWalkId === 'route';
    mobility.showRoute(result, mode.value);
    displayedRouteBounds = null;
    displayedRouteLine = result?.points ?? null;
    // A failed preview also owns a URL and a status. Let Clear release both.
    clear.disabled = false;
    withSteps.hidden = true;
    clearWalk.hidden = !(onGuidedRoute && result);
    summary.hidden = false;
    const url = new URL(window.location.href);
    url.searchParams.set('route', mode.value);
    url.searchParams.set('from', from.value);
    url.searchParams.set('to', to.value);
    if (!keepWalk && url.searchParams.get('walk') === 'route') {
      url.searchParams.delete('walk');
      if (url.searchParams.get('view') === 'walk') url.searchParams.set('view', 'top');
    }
    if (avoidSteps) url.searchParams.set('steps', 'avoid');
    else url.searchParams.delete('steps');
    window.history.replaceState(null, '', url);
    alternate.hidden = mode.value !== 'walk' || to.value !== 'university-hall' || from.value === 'university-bridge';
    if (!alternate.hidden) {
      alternate.href = areaURL('campus', { route: 'walk', from: from.value, to: 'university-bridge', view: '3d',
        ...(avoidSteps ? { steps: 'avoid' } : {}) });
    }
    if (!result) {
      if (start.id === end.id) summary.textContent = 'Choose two different locations.';
      else if (avoidSteps) {
        const other = planCampusRoute('walk', from.value, to.value, false)?.result;
        const stairRoute = other?.edges.some(edge => edge.stairs);
        summary.textContent = stairRoute ? 'No mapped route avoids steps between these points.' :
          'No mapped walking route connects these points, even with steps.';
        if (stairRoute) {
          withSteps.textContent = 'Allow steps and preview · ' + Math.round(other.metres).toLocaleString('en-US') + ' m';
          withSteps.hidden = false;
        }
      }
      else summary.textContent = 'This map has no connected route for those points.';
      renderSoon();
      return;
    }
    const parts = [`${Math.round(result.metres).toLocaleString('en-US')} m`];
    const hasSteps = result.edges.some(({ stairs }) => stairs);
    if (avoidSteps) parts.push('Avoids mapped steps');
    if (mode.value === 'walk' && hasSteps) parts.push('Includes mapped steps');
    if (result.edges.some(({ way }) => way.startsWith('lmu/') || data.highways.some(({ id, reference_alignment: aligned }) => id === way && aligned))) {
      parts.push('Includes an imagery-aligned path');
    }
    if (mode.value === 'walk' && result.edges.some(({ way }) => data.elevated_ways?.[way]?.bridge)) {
      parts.push('Crosses LeVecke Bridge');
    }
    if (mode.value === 'drive') {
      const traffic = [['stop', 'mapped stop'], ['give_way', 'mapped yield'], ['traffic_signals', 'mapped signal']];
      for (const [kind, label] of traffic) {
        const count = result.controls.filter(({ control }) => control === kind).length;
        if (count) parts.push(`${count} ${label}${count === 1 ? '' : 's'}`);
      }
      if (end.basis) parts.push(end.basis);
      parts.push('Check gate access and signs on site');
    }
    summary.textContent = parts.join(' · ');
    if (captureMap?.active) setCaptureActive(false);
    displayedRouteBounds = new THREE.Box3();
    for (const { point: [x, z], height } of mobility.routePositions(result)) {
      displayedRouteBounds.expandByPoint(new THREE.Vector3(x, height, z));
    }
    if (keepWalk) renderSoon();
    else {
      showCampusMap(viewMode === 'perspective' ? 'perspective' : 'top', true);
      openNavigation(true, false);
    }
    if (scroll && window.matchMedia('(max-width: 760px)').matches) map.scrollIntoView({ block: 'start' });
  }

  opener.hidden = false;
  bindButton('show-navigation', () => openNavigation(panel.hidden));
  bindButton('close-navigation', () => openNavigation(false));
  bindButton('clear-campus-route', () => {
    clearRoute();
    show.focus({ preventScroll: true });
  });
  clear.disabled = true;
  bindButton('clear-walk-route', () => {
    clearRoute();
    opener.focus({ preventScroll: true });
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      openNavigation(false);
    }
  });
  swap.addEventListener('click', () => {
    [from.value, to.value] = [to.value, from.value];
    syncRouteOptions();
    if (!summary.hidden) previewRoute(false, viewMode === 'walk');
  });
  for (const endpoint of [from, to]) endpoint.addEventListener('change', () => {
    syncRouteOptions();
    if (!summary.hidden) previewRoute(false, viewMode === 'walk');
  });
  const initialMode = preview.get('route');
  mode.value = Object.hasOwn(endpoints, initialMode) ? initialMode : 'walk';
  avoidStepsInput.checked = preview.get('steps') === 'avoid';
  loadEndpoints(preview.get('from'), preview.get('to'));
  syncRouteOptions();
  avoidStepsInput.addEventListener('change', () => {
    syncRouteOptions();
    if (displayedRouteBounds || new URLSearchParams(location.search).has('route')) previewRoute(false, viewMode === 'walk');
  });
  mode.addEventListener('change', () => {
    syncRouteOptions();
    loadEndpoints(from.value, to.value);
    syncRouteOptions();
    if (!summary.hidden) previewRoute(false, viewMode === 'walk');
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.submitter !== playback && viewMode !== 'walk') {
      previewRoute(true);
      return;
    }
    const plan = planCampusRoute(mode.value, from.value, to.value, mode.value === 'walk' && avoidStepsInput.checked);
    if (!plan?.result) {
      previewRoute(false, true);
      return;
    }
    if (!routePlayback(plan)) {
      summary.hidden = false;
      summary.textContent = 'The route can be shown on the map. A clear camera path is unavailable.';
      return;
    }
    const url = areaURL('campus', { route: plan.mode, from: plan.start.id, to: plan.end.id,
      view: 'walk', walk: 'route', autoplay: '1', ...(plan.avoidSteps ? { steps: 'avoid' } : {}) });
    window.location.assign(url);
  });
  function usePlace(direction) {
    if (!selectedEndpoint) return;
    mode.value = 'walk';
    loadEndpoints(direction === 'from' ? selectedEndpoint : from.value, direction === 'to' ? selectedEndpoint : to.value);
    syncRouteOptions();
    if (!summary.hidden) previewRoute(false, viewMode === 'walk');
    openNavigation(true, false);
    if (matchMedia('(max-width: 760px)').matches) map.scrollIntoView({ block: 'start' });
    (direction === 'to' ? from : to).focus({ preventScroll: true });
  }
  bindButton('route-from-place', () => usePlace('from'));
  bindButton('route-to-place', () => usePlace('to'));
  if (Object.hasOwn(endpoints, initialMode)) previewRoute(false, viewMode === 'walk' && (activeWalkId === 'route' || explore?.active));
}

function effectiveWeatherTime() {
  const season = lightSeasonInput.value;
  if (weatherInput.value === 'live') return campusClock();
  return {
    date: validDate(lightDateInput.value) ? lightDateInput.value : seasons[season].date,
    hour: lightHourInput.valueAsNumber,
  };
}

function applyLighting() {
  const { date, hour } = effectiveWeatherTime();
  const weather = observation?.preset ?? (Object.hasOwn(weatherPresets, weatherInput.value) ? weatherInput.value : 'clear');
  const walking = viewMode === 'walk';
  const light = daylight.update(date, hour, walking, weather, scenery?.group.visible, observation);
  buildingSelection.syncLighting();
  scenery?.setAtmosphere(light);
  skySystem.update(light, walking);
  el('light-time').value = light.label;
  lightHourInput.setAttribute('aria-valuetext', light.label);
  map.dataset.light = light.elevation < -3 ? 'night' : 'day';
  const nightScenery = scenery?.group.visible && light.daylightLevel < 0.23;
  landscape?.setSeason(lightSeasonInput.value);
  renderSoon();
}

function syncWeather() {
  const mode = weatherInput.value;
  const online = mode === 'live' || mode === 'date';
  clearTimeout(weatherTimer);
  observation = null;
  const version = ++weatherRequest;
  lightHourInput.disabled = lightDateInput.disabled = lightSeasonInput.disabled = mode === 'live';
  el('weather-report').hidden = !online;
  applyLighting();
  if (!online) return;
  el('weather-status').value = 'Loading campus weather…';
  const { date, hour } = effectiveWeatherTime();
  const queryHour = mode === 'date' ? solarClock(date, hour).hour : hour;
  getWeather(mode, date, queryHour).then((record) => {
    if (version !== weatherRequest) return;
    observation = record;
    el('weather-status').value = `${record.basis} · ${weatherNames[record.preset]}${mode === 'live' ? ' · ' + date : ''}`;
    applyLighting();
  }).catch((error) => {
    if (version !== weatherRequest) return;
    el('weather-status').value = error instanceof RangeError
      ? error.message + ' Using clear sky.' : 'Weather unavailable. Using clear sky.';
  });
  if (mode === 'live') weatherTimer = setTimeout(syncWeather, 10 * 60_000);
}

function applySceneryVisibility() {
  const relevant = Boolean(terrain) && viewMode === 'walk';
  const enabled = relevant && sceneryToggle.checked;
  terrain?.showSurroundings(relevant);
  el('scenery-control').hidden = !relevant;
  if (scenery) scenery.group.visible = enabled;
  const far = scenery?.group.visible ? SCENERY_CAMERA_FAR : 300;
  if (walkCamera.far !== far) {
    walkCamera.far = far;
    walkCamera.updateProjectionMatrix();
  }
  if (enabled && !sceneryLoad) {
    sceneryLoad = loadCampusScenery(sceneryURL, terrain, data.view_bbox_xz_m, data.origin_wgs84, data.campus_boundary?.footprint_xz_m)
      .then((result) => {
        scenery = result;
        scene.add(scenery.group);
        applySceneryVisibility();
        applyLighting();
      })
      .catch((error) => {
        console.warn(error);
        sceneryLoad = null;
        sceneryToggle.checked = false;
        el('scenery-status').textContent = 'Scenery could not load. Toggle to retry.';
      });
  }
}

function applyPlantingVisibility() {
  if (landscape) landscape.vegetation.visible = plantsToggle.checked;
  if (landmarkSites) landmarkSites.vegetation.visible = plantsToggle.checked;
  const greenRoof = model.buildings.get('way/703233794')?.roofVegetation;
  if (greenRoof) greenRoof.visible = plantsToggle.checked;
  renderer.shadowMap.needsUpdate = true;
  renderSoon();
}

function saveEnvironment() {
  const page = new URL(window.location.href);
  page.searchParams.set('season', lightSeasonInput.value);
  page.searchParams.set('hour', lightHourInput.value);
  if (validDate(lightDateInput.value)) page.searchParams.set('date', lightDateInput.value);
  else page.searchParams.delete('date');
  if (weatherInput.value === 'clear') page.searchParams.delete('weather');
  else page.searchParams.set('weather', weatherInput.value);
  if (plantsToggle.checked) page.searchParams.delete('plants');
  else page.searchParams.set('plants', '0');
  if (sceneryToggle.checked) page.searchParams.delete('scenery');
  else page.searchParams.set('scenery', '0');
  window.history.replaceState(null, '', page);
}

function updateCaptureURL() {
  const page = new URL(window.location.href);
  if (captureMap.active) {
    page.searchParams.set('capture', '1');
    page.searchParams.set('station', captureMap.selected.id);
    if (captureMap.filter === 'all') page.searchParams.delete('captureFilter');
    else page.searchParams.set('captureFilter', captureMap.filter);
    page.searchParams.delete('view');
    page.searchParams.delete('shot');
  } else {
    page.searchParams.delete('capture');
    page.searchParams.delete('station');
    page.searchParams.delete('captureFilter');
  }
  window.history.replaceState(null, '', page);
}

function setCaptureActive(enabled) {
  if (enabled && viewMode !== 'top') setView('top');
  captureMap.setActive(enabled);
  if (enabled) el('capture-tools').open = true;
  map.dataset.capture = String(enabled);
  el('map-labels').hidden = !labelsVisible || enabled || viewMode === 'walk';
  updateCaptureURL();
  if (travelAreas) syncTravelAreas();
  if (ruleMarkers) ruleMarkers.visible = viewMode !== 'walk' && !captureMap?.active && el('junction-rules').checked;
  if (shuttleMarkers) shuttleMarkers.visible = viewMode !== 'walk' && !captureMap?.active && el('shuttle-stops').checked;
  syncLayerMasters();
  renderSoon();
}

width = Math.max(1, viewport.clientWidth);
height = Math.max(1, viewport.clientHeight);
setView(['top', '2d'].includes(preview.get('view')) ? 'top' : 'perspective');
resize();
controls.addEventListener('change', renderSoon);
new ResizeObserver(resize).observe(viewport);
el('area-campus').href = areaURL('campus');
if (campus) el('area-campus').setAttribute('aria-current', 'page');
if (campus) {
  for (const [category, label] of [['', 'All places'], ...Object.entries(placeCategories)]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.category = category;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-controls', 'place-results');
    button.addEventListener('click', () => {
      placeCategory = category;
      refreshPlaceResults();
      el('place-category-back').focus();
    });
    placeCategoriesControl.append(button);
  }
  placeCategoriesControl.hidden = false;
  for (const id of ['bluff', 'university', 'bridge', 'leavey', 'hannon', 'athletics', 'central', 'north', 'east', 'south']) {
    const link = el(`landmark-${id}`);
    link.href = areaURL('campus', { landmark: id });
    link.hidden = !terrain;
  }
  const iggyLink = el('landmark-chapel-mascots');
  iggyLink.href = areaURL('campus', { landmark: 'chapel-mascots' });
  iggyLink.hidden = !iggy;
  const archive = el('iggy-archive-source');
  if (iggy) {
    archive.href = iggyRecord.source_url;
    el('iggy-exhibit').hidden = iggyStatus.hidden = preview.get('landmark') !== 'chapel-mascots';
  }
  el('terrain-attribution').hidden = !terrain;
  el('path-label').textContent = 'Mapped walking corridors';
  el('road-label').textContent = 'Mapped driving corridors';
  el('lane-layer').hidden = el('lane-note').hidden = !data.lanes;
  el('traffic-layer-controls').hidden = !mobility;
  el('traffic-layer-gis').hidden = el('gis-note').hidden = !mobility;
  el('direction-layer').hidden = !mobility;
  buildJunctionRules();
  buildShuttleStops();
  for (const id of [...signSwitches, 'junction-rules', 'shuttle-stops', 'area-lots', 'area-garages', 'area-plazas']) el(id).addEventListener('change', syncMapLayers);
  el('traffic-directions').addEventListener('change', syncMapLayers);
  if (travelAreas) bindTravelAreas();
  el('tongva-walk-link').hidden = !sites?.bluff;
  el('shea-walk-link').hidden = !sites?.shea_terrace;
  el('lincoln-walk-link').hidden = !sites?.lincoln_entry;
  el('west-housing-walk-link').hidden = !sites?.west_housing;
  el('loyola-gate-walk-link').hidden = !sites?.entry_signs;
  const bluffLettersLink = el('bluff-letters-link');
  bluffLettersLink.href = areaURL('campus', { landmark: 'bluff-letters' });
  bluffLettersLink.hidden = !sites?.bluff?.letters;
  el('academic-core-walk-link').hidden = !sites?.academic_core;
  el('arts-link-walk').hidden = !sites?.academic_core?.arts_link;
  el('lawton-hilton-walk').hidden = !lawton;
  el('lawton-crossing-walk').hidden = !lawton;
  el('palm-crossroads-walk').hidden = !lawton || !palmApproach;
  el('palm-east-walk').hidden = !palmApproach || !palmEast;
  el('palm-quad-walk').hidden = !palmEast || !sites?.east_quad?.court_detail;
  el('daum-lot-g-walk').hidden = !sites?.infill?.daum_approach;
  el('east-annex-aisle-walk').hidden = !sites?.east_annex_aisle;
  el('twin-oaks-walk').hidden = !sites?.native_meadows;
  el('rax-meadow-walk').hidden = !sites?.native_meadows;
  el('hannon-court-walk').hidden = !hannonCourt;
  el('arc-of-time-walk').hidden = !arcOfTime;
  el('foley-frontage-walk').hidden = !foleyFrontage;
  el('lions-den-walk').hidden = !malone?.north_court;
  el('del-rey-lot-h-walk').hidden = !delRey;
  el('founders-court-walk').hidden = !founders;
  el('mbongi-walk').hidden = !mbongi;
  el('whelan-lot-walk').hidden = !whelanLot;
  el('drollinger-approach-walk').hidden = !drollinger?.garage;
  for (const landmark of ['drollinger-field', 'burns-sand']) {
    const link = el(landmark + '-link');
    link.href = areaURL('campus', { landmark });
    link.hidden = !sites?.athletics?.fields;
  }
  const academicLink = el('academic-core-link');
  academicLink.href = areaURL('campus', { landmark: 'academic-core' });
  academicLink.hidden = !sites?.academic_core;
  el('place-query').placeholder = 'Chapel, library, University Hall…';
}
bindButton('show-environment', () => {
  const opening = el('environment-controls').hidden;
  setEnvironmentOpen(opening);
  if (!opening) el('show-environment').focus({ preventScroll: true });
});
bindButton('show-map-layers', () => setLayersOpen(el('map-layers').hidden));
// The static export omits the local research module and its data entirely.
if (campus && terrain && reviewModule) {
  import(reviewModule).then(({ mountReview }) => {
    reviewLayers = mountReview({
      map, panel: el('map-layers'), camera, controls, terrain, origin: data.origin_wgs84,
      renderSoon, open: () => setLayersOpen(true),
      reset: () => { clearPlace(); showLayerDetail(); },
      preview, card: () => activeBuilding?.feature.id ?? activeOutdoorPlace?.id
    });
    renderSoon();
  }).catch(error => console.warn('Local GIS review unavailable', error));
}
lightHourInput.addEventListener('input', applyLighting);
lightHourInput.addEventListener('change', () => {
  if (weatherInput.value === 'date') syncWeather();
  saveEnvironment();
});
function changeEnvironment() {
  syncWeather();
  saveEnvironment();
}
lightSeasonInput.addEventListener('change', () => {
  lightDateInput.value = seasons[lightSeasonInput.value].date;
  changeEnvironment();
});
lightDateInput.addEventListener('change', changeEnvironment);
weatherInput.addEventListener('change', changeEnvironment);
cameraInput.addEventListener('change', () => syncWalkCamera(true));
mascotInput.addEventListener('change', () => {
  selfieMascot.value = mascotInput.value;
  syncWalkCamera(true);
});
selfieMascot.addEventListener('change', () => {
  mascotInput.value = selfieMascot.value;
  syncWalkCamera(true);
});
orbitButton.addEventListener('click', () => setMascotOrbit(true, true));
el('done-selfie').addEventListener('click', () => setMascotOrbit(false, true));
orbitPose.addEventListener('change', () => {
  avatar?.selectOrbitPose(orbitPose.value);
  renderSoon();
});
for (const button of orbitPresets) {
  button.addEventListener('click', () => {
    avatar?.selectOrbitAngle(button.dataset.orbitAngle);
    for (const preset of orbitPresets) preset.setAttribute('aria-pressed', String(preset === button));
    renderSoon();
  });
}
for (const button of orbitSettings.querySelectorAll('[data-orbit-zoom]')) {
  button.addEventListener('click', () => {
    avatar?.zoomOrbit(button.dataset.orbitZoom === 'in' ? -.18 : .18);
    renderSoon();
  });
}

const orbitArrow = { ArrowLeft: [-.17, 0], ArrowRight: [.17, 0], ArrowUp: [0, .095], ArrowDown: [0, -.095] };
map.addEventListener('keydown', (event) => {
  if (!mascotOrbit || event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  setMascotOrbit(false, true);
});
canvas.addEventListener('keydown', (event) => {
  if (!mascotOrbit) return;
  const angles = orbitArrow[event.key];
  if (angles) {
    avatar.rotateOrbit(...angles);
    if (angles[0]) for (const preset of orbitPresets) preset.setAttribute('aria-pressed', 'false');
  }
  else if (event.key === '+' || event.key === '=') avatar.zoomOrbit(-.18);
  else if (event.key === '-') avatar.zoomOrbit(.18);
  else return;
  event.preventDefault();
  renderSoon();
});
let orbitDrag;
canvas.addEventListener('pointerdown', (event) => {
  if (!mascotOrbit || !event.isPrimary || event.button !== 0) return;
  orbitDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!mascotOrbit || event.pointerId !== orbitDrag?.id) return;
  const yaw = (orbitDrag.x - event.clientX) * .008;
  avatar.rotateOrbit(yaw, (event.clientY - orbitDrag.y) * .007);
  if (yaw) for (const preset of orbitPresets) preset.setAttribute('aria-pressed', 'false');
  orbitDrag.x = event.clientX;
  orbitDrag.y = event.clientY;
  renderSoon();
});
canvas.addEventListener('lostpointercapture', () => { orbitDrag = undefined; });
canvas.addEventListener('wheel', (event) => {
  if (!mascotOrbit) return;
  event.preventDefault();
  avatar.zoomOrbit(Math.sign(event.deltaY) * .085);
  renderSoon();
}, { passive: false });
for (const id of ['explore-pace', 'walk-pace']) {
  el(id).addEventListener('input', (event) => {
    const url = new URL(location.href);
    const other = el(id === 'walk-pace' ? 'explore-pace' : 'walk-pace');
    other.value = event.target.value;
    const label = `${other.value}×`;
    el(`${other.id}-value`).value = label;
    other.setAttribute('aria-valuetext', `${label} walking speed`);
    url.searchParams.set('pace', other.value);
    window.history.replaceState(null, '', url);
  });
}
sceneryToggle.addEventListener('change', () => {
  el('scenery-status').textContent = '';
  applySceneryVisibility();
  applyLighting();
  saveEnvironment();
});
plantsToggle.addEventListener('change', () => {
  applyPlantingVisibility();
  saveEnvironment();
});
applyPlantingVisibility();
bindButton('perspective', () => showCampusMap('perspective', true));
bindButton('top', () => showCampusMap('top', true));
el('minimap-dock').hidden = false;
el('minimap-dock').addEventListener('toggle', renderSoon);
bindButton('overview-map', () => {
  const point = viewMode === 'walk' ? walkCamera.position.clone() : controls.target.clone();
  const selected = reviewLayers?.point ?? minimapSelection;
  if (viewMode !== 'walk' && selected) {
    const [x, z] = selected;
    point.set(x, (terrain?.heightAt(x, z) ?? 0) + 4, z);
  }
  showCampusMap('top', true);
  focusOn(point, 5);
  renderSoon();
});
if (captureMap) {
  el('capture-tools').hidden = false;
  bindButton('open-capture-map', async () => {
    if (!captureMap.active) await exitExpandedMap();
    setCaptureActive(!captureMap.active);
    if (captureMap.active) map.scrollIntoView({ block: 'nearest' });
  });
}
bindButton('zoom-in', () => changeZoom(1.25));
bindButton('zoom-out', () => changeZoom(1 / 1.25));
bindButton('reset', () => setView(viewMode));
bindButton('map-search', async () => {
  await exitExpandedMap();
  el('campus-places').open = true;
  placeQuery.focus();
});
bindMapData(el('map-data'));
renderSignKeys(el('map-layers'));
bindButton('show-place-on-map', () => {
  const record = places.get(activeOutdoorPlace?.id ?? activeBuilding?.feature.id);
  if (!record) return;
  if (viewMode === 'walk') setView('perspective');
  focusOn(record.anchor, 4.2);
  map.scrollIntoView({ block: 'nearest' });
  canvas.focus({ preventScroll: true });
});
bindButton('dismiss-place', () => {
  const previous = places.get(activeOutdoorPlace?.id ?? activeBuilding?.feature.id);
  clearPlace();
  (previous?.row.isConnected && !placeResults.hidden ? previous.row : placeQuery).focus();
  renderSoon();
});
el('show-map-labels').checked = labelsVisible;
bindButton('show-map-labels', () => {
  labelsVisible = el('show-map-labels').checked;
  el('map-labels').hidden = !labelsVisible || viewMode === 'walk' || Boolean(captureMap?.active);
  const url = new URL(location.href);
  if (labelsVisible) url.searchParams.delete('labels');
  else url.searchParams.set('labels', '0');
  window.history.replaceState(null, '', url);
  renderSoon();
});
function saveCampusView() {
  if (snapshotRequested || snapshotInProgress || (mascotOrbit && !avatar.gait)) return;
  el('save-campus-view').disabled = true;
  selfieShutter.disabled = true;
  selfiePhotoStatus.hidden = true;
  snapshotRequested = mascotOrbit ? 'LMU-Iggy.png' : 'LMU-Westchester.png';
  renderSoon();
}
bindButton('save-campus-view', saveCampusView);
bindButton('take-selfie', saveCampusView);
canvas.addEventListener('keydown', (event) => {
  if (event.code === 'KeyP' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) saveCampusView();
});
if (explore) {
  bindButton('start-explore', () => startExplore());
  bindButton('explore-pool-deck', () => {
    if (startPoolDeck()) map.scrollIntoView({ block: 'nearest' });
  });
  bindButton('explore-place', () => {
    if (explore.active) stopExplore();
    startExplore(selectedEndpoint);
    map.scrollIntoView({ block: 'nearest' });
  });
} else el('start-explore').hidden = true;
const fullscreen = el('fullscreen-campus');
fullscreen.hidden = false;
function syncFullScreen() {
  const expanded = map.classList.contains('map-expanded');
  const open = document.fullscreenElement === map || expanded;
  fullscreen.setAttribute('aria-pressed', String(open));
  const label = open ? 'Exit full screen' : 'Full screen';
  fullscreen.setAttribute('aria-label', label);
  fullscreen.title = label;
  fullscreen.querySelector('span').textContent = label;
  document.documentElement.classList.toggle('campus-map-expanded', expanded);
}
async function exitExpandedMap() {
  if (document.fullscreenElement === map) await document.exitFullscreen();
  if (map.classList.contains('map-expanded')) {
    map.classList.remove('map-expanded');
    syncFullScreen();
  }
}
bindButton('fullscreen-campus', async () => {
  if (map.classList.contains('map-expanded')) {
    map.classList.remove('map-expanded');
  } else if (document.fullscreenElement === map) {
    await document.exitFullscreen();
  } else if (document.fullscreenEnabled && map.requestFullscreen) {
    try {
      await map.requestFullscreen();
    } catch {
      map.classList.add('map-expanded');
    }
  } else {
    map.classList.add('map-expanded');
  }
  syncFullScreen();
});
document.addEventListener('fullscreenchange', syncFullScreen);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (!el('environment-controls').hidden) {
    setEnvironmentOpen(false);
    el('show-environment').focus({ preventScroll: true });
    event.preventDefault();
    return;
  }
  if (!el('map-layers').hidden) {
    setLayersOpen(false);
    el('show-map-layers').focus({ preventScroll: true });
    event.preventDefault();
    return;
  }
  if (!map.classList.contains('map-expanded')) return;
  map.classList.remove('map-expanded');
  syncFullScreen();
  fullscreen.focus();
});
placeQuery.disabled = placeIndex.length === 0;
placeQuery.addEventListener('input', () => {
  if (!el('building-detail').hidden) clearPlace();
  refreshPlaceResults();
});
function clearPlaceQuery() {
  placeQuery.value = '';
  refreshPlaceResults();
}
el('place-category-back').addEventListener('click', () => {
  const previousCategory = placeCategory;
  placeCategory = null;
  clearPlaceQuery();
  (Array.from(placeCategoriesControl.children).find((button) => button.dataset.category === previousCategory) ?? placeQuery).focus();
});
el('place-clear').addEventListener('click', () => {
  clearPlaceQuery();
  placeQuery.focus();
});
placeQuery.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  if (event.key === 'ArrowDown' && placeMatches.length) {
    if (!el('building-detail').hidden) clearPlace();
    if (placeResults.hidden) {
      placeCategory = '';
      refreshPlaceResults();
    }
    places.get(placeMatches[0]).row.focus();
    event.preventDefault();
  } else if (event.key === 'Escape' && placeQuery.value) {
    clearPlaceQuery();
    event.preventDefault();
  }
});
el('places').addEventListener('keydown', (event) => {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key) || !event.target.matches('.place')) return;
  event.preventDefault();
  const next = event.key === 'ArrowDown' ? event.target.nextElementSibling : event.target.previousElementSibling ?? placeQuery;
  next?.focus();
});
el('place-search').addEventListener('submit', (event) => {
  event.preventDefault();
  const first = places.get(placeMatches[0]);
  if (first) locatePlace(first);
});
refreshPlaceResults();
el('paths').addEventListener('change', syncMapLayers);
el('roads').addEventListener('change', syncMapLayers);
el('lanes').addEventListener('change', syncMapLayers);
if (walk || explore) {
  bindButton('walk', () => {
    if (viewMode === 'walk') return;
    if (explore) startExplore(camera.zoom > 2 || preview.has('place') ? selectedEndpoint : undefined);
    else setView('walk');
  });
  bindButton('walk-entry', () => openWalk('doolan-east'));
  bindButton('walk-arrival', () => {
    const official = officialPlace(activeBuilding?.feature.id);
    if (official?.arrivalShot) openWalk(official.arrivalWalk ?? 'doolan-east', official.arrivalShot);
  });
}

function openWalk(walkId, shot) {
  setMascotOrbit(false);
  if (activeWalkId !== walkId) {
    window.location.assign(areaURL('campus', { view: 'walk', walk: walkId, ...(shot ? { shot } : {}) }));
    return;
  }
  if (explore?.active) {
    explore.stop();
    delete map.dataset.explore;
    el('start-explore').setAttribute('aria-pressed', 'false');
    viewMode = undefined;
  }
  const url = new URL(location.href);
  url.searchParams.set('view', 'walk');
  url.searchParams.set('walk', walkId);
  url.searchParams.delete('explore');
  if (!shot) url.searchParams.delete('shot');
  window.history.replaceState(null, '', url);
  setView('walk');
  toggleGuidedWalks(false);
  if (shot) walk.goToShot(shot);
  else walk.restart();
  el(shot ? 'walk-shot' : 'walk-play').focus({ preventScroll: true });
  map.scrollIntoView({ block: 'nearest' });
}

const guidedToggle = el('choose-guided-walk');
const guidedMenu = el('guided-walk-menu');
for (const link of guidedMenu.querySelectorAll('a:not([hidden])')) {
  const parameters = new URL(link.href).searchParams;
  const walkId = parameters.get('walk');
  const shot = parameters.get('shot');
  const target = { view: 'walk', walk: walkId, ...(shot ? { shot } : {}) };
  link.href = areaURL('campus', target);
  link.addEventListener('click', (event) => {
    link.href = areaURL('campus', target);
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openWalk(walkId, shot);
  });
  if (walkId === activeWalkId && !shot) link.setAttribute('aria-current', 'true');
}
function toggleGuidedWalks(open) {
  if (open) el('walk-camera-settings').open = false;
  el('guided-walk-menu').hidden = !open;
  el('choose-guided-walk').setAttribute('aria-expanded', String(open));
}
guidedToggle.addEventListener('click', () => toggleGuidedWalks(guidedMenu.hidden));
el('walk-camera-settings').addEventListener('toggle', (event) => {
  if (event.target.open) toggleGuidedWalks(false);
});

const requestedRecord = places.get(preview.get('place'));
const requestedPlace = requestedRecord?.building;
const walkPlace = { 'jesuit-commons':'way/420830318', 'spirit-mark': 'lmu/place/spirit-mark', 'peace-garden': 'lmu/place/interfaith-garden', 'east-annex-aisle': 'lmu/place/east-annex-aisle', 'twin-oaks': 'lmu/place/twin-oaks-pollinator-garden', 'rax-meadow': 'lmu/place/rax-meadow', 'hughes-terrace': 'way/420831170', 'drollinger-approach': 'way/420670216', 'whelan-lot': 'way/420829721', mbongi: 'way/420831404', 'founders-court': 'way/420830500', 'del-rey-lot-h': 'way/420830506', 'daum-lot-g': 'way/420831181', 'palm-quad': 'way/420829695', 'palm-east': 'way/420829712', 'palm-crossroads': 'way/420829720', 'hannon-hilton': 'way/420831008', 'lawton-crossing': 'way/420831008', hannon: 'way/420670217', bridge: 'way/364867684', shea: 'lmu/place/shea-terrace', south: 'way/420830995', 'west-housing': 'way/420670216', 'loyola-gate': 'way/1377085430', 'academic-core': 'way/420829720', 'arts-link': 'way/420830462', lincoln: 'way/364867684', bluff: 'way/420830503', tongva: 'way/420670286', mall: 'way/420829717', north: 'way/420830500', east: 'way/420829695', leavey: 'relation/6252341', athletics: 'way/1377085430' }[activeWalkId];
const inspectedBuilding = campus && !requestedRecord ? model.buildings.get(preview.get('inspect')) : undefined;
const firstPlace = requestedPlace ?? inspectedBuilding ?? (route ? model.buildings.get(walkPlace) : null) ?? [...model.buildings.values()].find(({ feature }) => feature.target);
if (requestedRecord?.landmark) selectOutdoorPlace(requestedRecord, true);
else if (route && preview.get('view') === 'walk' && places.get(walkPlace)?.landmark) selectOutdoorPlace(places.get(walkPlace));
else if (firstPlace && (requestedPlace || inspectedBuilding || !campus || preview.get('view') === 'walk')) {
  selectBuilding(firstPlace, Boolean(requestedPlace || inspectedBuilding));
}
if (captureMap && preview.get('capture') === '1') {
  setCaptureActive(true);
  captureMap.select(preview.get('station'));
} else if (preview.get('view') === 'walk' || preview.has('shot')) {
  if ((walk && (preview.has('shot') || requestedWalk)) || !explore) {
    setView('walk');
    if (preview.has('shot')) walk?.goToShot(preview.get('shot'));
  } else if (preview.get('explore') !== 'pool-deck' || !startPoolDeck()) {
    startExplore(preview.has('place') ? selectedEndpoint : undefined);
  }
}
if (mobility) bindCampusRoutes();
if (activeWalkId === 'route' && viewMode === 'walk' && walk && preview.get('autoplay') === '1') {
  const url = new URL(location.href);
  url.searchParams.delete('autoplay');
  window.history.replaceState(null, '', url);
  walk.play();
}
const landmarks = {
  'founders-court': { xz: [-40,-321], direction: [-178,190,223], zoom: 10.8, place: 'way/420830500' },
  'del-rey': { xz: [-15,-345], direction: [166,194,225], zoom: 10.1, place: 'way/420830506' },
  'daum-approach': { xz: [36,-170], direction: [240,182,-210], zoom: 8.5, place: 'way/420831181' },
  rosecrans: { xz: [-11,-199], direction: [-142,174,-244], zoom: 7.9, place: 'way/420831181' },
  'palm-quad': { xz: [-32,-124], direction: [-205,150,-13], zoom: 11.1, place: 'way/420829695' },
  'von-der-ahe-roof': { xz: [-264.4,-76.5], direction: [114,225,146], zoom: 13.4 },
  'hannon-roof': { xz: [-435,-145], direction: [98,207,137], zoom: 12.3, place: 'way/420670217' },
  'malone-detail': { xz: [-134, -158], direction: [105, 158, -238], zoom: 11, place: 'way/420829714' },
  'sftv-pavilion': { xz: [-224, -12], direction: [261, 128, 119], zoom: 10.8, place: 'lmu/fitzpatrick-pavilion' },
  'burns-fine-arts': { xz: [-244, 80], direction: [113, 112, 238], zoom: 11.3, place: 'relation/6255315' },
  'palm-east': { xz: [-136, -112], direction: [-26, 168, -238], zoom: 8.5, place: 'way/420829712' },
  'palm-crossroads': { xz: [-243, -113], direction: [-21, 211, -252], zoom: 7.9, place: 'way/420829720' },
  'lawton-hilton': { xz: [-382, -117], direction: [115, 135, 252], zoom: 9.4, place: 'way/420831008' },
  'hilton-lane': { xz: [-377, -174], direction: [-95, 159, -215], zoom: 9.8, place: 'way/420831008' },
  'leavey-road': { xz: [-619, 155], direction: [83, 153, 255], zoom: 9.0, place: 'relation/6252343' },
  'burns-pool': { xz: [-44, 109], direction: [-142, 198, -208], zoom: 12.5, place: 'way/299220262' },
  'gersten-west': { xz: [-152, 197], direction: [-205, 132, -105], zoom: 12.0, place: 'way/1377085430' },
  'burns-frontage': { xz: [-117, 99], direction: [100, 133, -252], zoom: 11.5, place: 'way/1377085429' },
  'pereira-quad': { xz: [-27, 17], direction: [102, 167, 236], zoom: 11.7, place: 'lmu/place/pereira-quad' },
  'jesuit-community': { xz: [-370, -233], direction: [136, 170, 242], zoom: 9.7, place: 'lmu/place/arrupe-house' },
  'pereira-annex-west': { xz:[5.17,-14.7],direction:[-1.18,4.4,11.9],nearby:true,zoom:67,focusHeight:2.1,place:'lmu/pereira-annex' },
  'pereira-annex-north': { xz:[11,-23.8],direction:[12,12,-16],nearby:true,zoom:62,focusHeight:1.47,place:'lmu/pereira-annex' },
  'pereira-annex': { xz: [11,-13], direction: [192,138,42], zoom: 12, place: 'lmu/pereira-annex' },
  'facilities-lane': { xz: [24,75], direction: [144,146,-216], zoom: 11, place: 'way/420831011' },
  'engineering-aisle': { xz: [20.6, 14], direction: [-125, 150, 228], zoom: 11.5, place: 'way/420831080' },
  'whelan-entry': { xz: [-152, -278], direction: [188, 153, 224], zoom: 11.2, place: 'way/420830503' },
  'drollinger-field': { xz: [-482, 63], direction: [-120, 197, 153], zoom: 7.4, place: 'way/420670215' },
  'burns-sand': { xz: [-182,134], direction: [-185, 175, 177], zoom: 10.0, place: 'lmu/place/burns-sand' },
  'lot-f': { xz: [52, 29], direction: [198, 200, -88], zoom: 12.6, place: 'lmu/place/lot-f' },
  'east-annexes': { xz: [42, -92], direction: [230, 168, -63], zoom: 12, place: 'way/420830972' },
  'lsb-roof': { xz: [-114, 22], direction: [-160, 205, 110], zoom: 10.4, place: 'way/703233794' },
  'peace-garden': { xz: peaceGarden?.center_xz_m, direction: [-153, 147, 143], zoom: 14.4, focusHeight: 2.5, place: 'lmu/place/interfaith-garden' },
  'leavey-hall': { xz: [-356, 22], direction: [74, 188, -215], zoom: 11.7, place: 'way/420831170' },
  'chapel-mascots': { xz: iggyRecord?.center_xz_m, direction: [0, 9, 32], nearby: true, zoom: 50, focusHeight: 2.1 },
  'chapel-detail': { xz: [-203, -312], direction: [35, 137, 289], zoom: 11.0, place: 'way/420830503' },
  'bird-nest': { xz: [-78,-396], direction: [80, 146, 210], zoom: 13, place: 'way/420831404' },
  'spirit-mark': { xz:spiritMark?.center_xz_m, direction:[90,58,76], zoom:21, focusHeight:2.15, place:'lmu/place/spirit-mark' },
  'slow-time-garden': { xz: sites?.public_art?.slow_time_garden?.center_xz_m, direction: [30, 100, 175], zoom: 33, focusHeight: 1.1, place: 'lmu/place/slow-time-garden' },
  'berlin-wall': { xz: sites?.public_art?.berlin_wall?.center_xz_m, direction: [-170, 260, -120], zoom: 52, focusHeight: 1.45, place: 'lmu/place/berlin-wall' },
  'bodhi-tree': { xz: sites?.public_art?.bodhi_tree?.center_xz_m, direction: [114, 110, 148], zoom: 56, focusHeight: 1.2, place: 'lmu/place/bodhi-tree' },
  'ignatius-pilgrim': { xz: sites?.public_art?.ignatius_pilgrim?.center_xz_m, direction: [206, 124, -114], zoom: 53, focusHeight: 1.05, place: 'lmu/place/ignatius-pilgrim' },
  'fatima-shrine': { xz: sites?.public_art?.fatima_shrine?.center_xz_m, direction: [103, 141, 154], zoom: 38, focusHeight: .9, place: 'lmu/place/fatima-shrine' },
  'hank-gathers': { xz: sites?.public_art?.hank_gathers?.center_xz_m, direction: [-190, 110, -70], zoom: 42, focusHeight: 2.2, place: 'lmu/place/hank-gathers' },
  'mother-and-child': { xz: sites?.public_art?.mother_and_child?.center_xz_m, direction:[38,66,202],zoom:56,focusHeight:.70,place:'lmu/place/mother-and-child' },
  'nine-muses': { direction:[3.9,1.80,-5.5], zoom:125, focusHeight:1.02, nearby:true,place:'lmu/place/nine-muses' },
  'ut-vitam-habeant': { direction:[-4.8,.38,.1], zoom:170, focusHeight:1.46, nearby:true,place:'lmu/place/ut-vitam-habeant' },
  'shea-virgin-mary': { direction:[-3.04,.7,-2.87], zoom:175, focusHeight:.99, nearby:true,place:'lmu/place/shea-virgin-mary' },
  'lawton-bust': { xz: sites?.public_art?.lawton_bust?.center_xz_m, direction:[41,60,212],zoom:53,focusHeight:.94,place:'lmu/place/lawton-bust' },
  'iggy-statue': { xz: sites?.public_art?.iggy?.center_xz_m, direction: [-187, 110, 32], zoom: 15.0, focusHeight: 1.35, place: 'lmu/place/iggy-statue' },
  'student-memorial': { xz: sites?.public_art?.student_memorial?.center_xz_m, direction: [-97, 137, -183], zoom: 14.5, focusHeight: 2.8, place: 'lmu/place/student-memorial' },
  'lawton-stage': { xz: [-351.27,-86.47], direction: [-188,130,65], zoom: 14.9, focusHeight: 2.9, place: 'way/1372589054' },
  'regents-terrace': { xz: [-200,-188], direction: [61, 180, -237], zoom: 11, place: 'lmu/place/regents-terrace' },
  'academic-core': { xz: [-232, -14], direction: [90, 191, 236], zoom: 5.9, place: 'way/420829720' },
  'bluff-letters': { xz: [-339, -334], direction: [64, 137, -239], zoom: 15.5, place: 'lmu/place/bluff-letters' },
  'west-housing': { xz: [-527, -40], direction: [170, 138, 215], zoom: 8.1, place: 'way/420670216' },
  south: { xz: [-312, 157], direction: [163, 147, 208], zoom: 5.6, place: 'way/420830995' },
  east: { xz: [-36, -116], direction: [-244, 147, 8], zoom: 6.7, place: 'way/420829695' },
  north: { xz: [-76, -333], direction: [152, 195, 248], zoom: 4.4, place: 'way/420830500' },
  central: { xz: [-202, -95], direction: [80, 193, 303], zoom: 3.05, place: 'way/420829717' },
  bluff: { xz: [-219, -325], direction: [102, 137, 310], zoom: 8.0, place: 'way/420830503' },
  'uhall-entry': { xz: [-760, 208], direction: [-239, 154, -104], zoom: 12, place: 'way/364867684' },
  university: { xz: [-755, 290], direction: [-281, 205, 236], zoom: 3.95, place: 'way/364867684' },
  bridge: { xz: [-674, 152], direction: [-285, 136, -176], zoom: 10.4, place: 'way/364867684' },
  'leavey-east-stairs': { xz:[-624.2,20.5],direction:[5.3,19,-16],nearby:true,zoom:49,focusHeight:1.3,place:'relation/6252341' },
  leavey: { xz: [-652, 73], direction: [-153, 161, 271], zoom: 7.5, place: 'relation/6252342' },
  hannon: { xz: [-433, -118], direction: [185, 154, 244], zoom: 10.1, place: 'way/420670217' },
  'pride-park': { xz: [-66, 248], direction: [-134, 158, -202], zoom: 10.8, place: 'lmu/place/pride-park' },
  'lions-cage': { xz: [-64, 350], direction: [135, 143, -197], zoom: 10.9, place: 'way/420830771' },
  athletics: { xz: [-106, 230], direction: [-122, 209, 234], zoom: 4.7, place: 'way/1377085430' },
  engineering: { xz: [-19, 24], direction: [156, 208, 254], zoom: 5.1, place: 'way/703233794' },
};
const landmark = landmarks[preview.get('landmark')];
const landmarkPlace = landmark && places.get(landmark.place);
const landmarkPoint = landmark?.xz ?? landmarkPlace?.landmark?.xz;
if (terrain && landmarkPoint && viewMode !== 'walk' && !preview.has('route') && !captureMap?.active) {
  const [x, z] = landmarkPoint;
  const view = ['top', '2d'].includes(preview.get('view')) ? 'top' : 'perspective';
  setView(view);
  if (view === 'perspective') {
    const scale = landmark.nearby ? 1 : orbitScale;
    camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(...landmark.direction), scale);
    if (landmark.nearby) controls.maxZoom = 175;
  }
  if (landmarkPlace?.building) selectBuilding(landmarkPlace.building);
  else if (landmarkPlace?.landmark) selectOutdoorPlace(landmarkPlace);
  const elevation = landmarkPlace?.landmark?.surfaceElevation;
  const base = landmark.nearby && Number.isFinite(elevation) ? elevation - terrain.referenceElevation : terrain.heightAt(x, z);
  focusOn(new THREE.Vector3(x, base + (landmark.focusHeight ?? 7), z), landmark.zoom);
}
const selectedTraffic = preview.has('traffic') && mobility?.traffic.children
  .find(({ userData }) => userData.id === preview.get('traffic') || (userData.modelSigns?.length && userData.control_id === preview.get('traffic')));
if (selectedTraffic && !captureMap?.active && viewMode !== 'walk' && !preview.has('route')) {
  setView(['top', '2d'].includes(preview.get('view')) ? 'top' : 'perspective');
  el(signSwitch(selectedTraffic.userData.control)).checked = true;
  syncMapLayers();
  focusOn(selectedTraffic.position, 16);
  setLayersOpen(true);
  showTrafficControl(selectedTraffic.userData);
}
// Old links name a node of the road network, new ones a junction
const linkedRule = preview.has('review') && ruleMarkers?.children.find(({ userData: { id, nodes } }) =>
  id === preview.get('review') || nodes.some((node) => preview.get('review').endsWith(`/${node}`)));
if (linkedRule && !captureMap?.active && viewMode !== 'walk') {
  el('junction-rules').checked = true;
  syncMapLayers();
  setLayersOpen(true);
  showJunctionRule(linkedRule.userData);
  focusOn(linkedRule.position, 14);
}
const linkedStop = preview.has('stop') && shuttleMarkers?.children.find(({ userData: { id } }) => id.endsWith(`/${preview.get('stop')}`));
if (linkedStop && !captureMap?.active && viewMode !== 'walk') {
  el('shuttle-stops').checked = true;
  syncMapLayers();
  setLayersOpen(true);
  showShuttleStop(linkedStop.userData);
  focusOn(linkedStop.position, 14);
}
const visibleLayerControls = [
  'paths', 'roads', 'lanes', 'traffic-directions', 'shuttle-stops', ...signSwitches, 'junction-rules', 'parking-stalls', 'area-lots', 'area-garages', 'area-plazas',
];
if (preview.has('layers')) {
  const former = { 'traffic-signs': signSwitches, 'area-walk': ['area-plazas', 'area-garages'], 'area-drive': ['area-lots', 'area-garages'] };
  const restored = new Set(preview.get('layers').split(',').flatMap((id) => former[id] ?? [id]));
  for (const id of visibleLayerControls) el(id).checked = restored.has(id);
  if (linkedRule) el('junction-rules').checked = true;
  if (linkedStop) el('shuttle-stops').checked = true;
  if (selectedTraffic) el(signSwitch(selectedTraffic.userData.control)).checked = true;
  syncMapLayers();
}
for (const id of visibleLayerControls) {
  el(id).addEventListener('change', () => {
    const url = new URL(location.href);
    const enabled = visibleLayerControls.filter((key) => el(key).checked);
    url.searchParams.delete('areas');
    if (enabled.length || url.searchParams.has('stalls') || url.searchParams.has('traffic')) {
      url.searchParams.set('layers', enabled.join(','));
    } else url.searchParams.delete('layers');
    window.history.replaceState(null, '', url);
  });
}
syncWeather();
loading.textContent = 'Drawing the first map view…';
renderSoon();
