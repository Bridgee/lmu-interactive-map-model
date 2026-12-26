import { parkingStallLayerId } from './campus-parking-stalls.js?v=b7a';
export const corridorLayerId = (mode) => `${mode}-corridors`;
// One line per lane, drawn above the corridors. The lane data is a separate file
export const laneLayerId = 'drive-lanes';
export const travelAreaLayerId = (mode) => `${mode}-areas`;
export const trafficLayerId = 'traffic-controls';
export const priorityReviewLayerId = 'traffic-priority-review';
export const junctionRuleLayerId = 'junction-rules';
export const shuttleLayerId = 'shuttle-stops';
// Switches of the map panel. A traffic control belongs to one of them, an area too
export const signSwitch = (control) => ({ stop: 'signs-stop', give_way: 'signs-stop', stop_line: 'signs-stop', crossing: 'signs-crossings',
  traffic_signals: 'signs-signals', gate: 'signs-gates', lift_gate: 'signs-gates', bollard: 'signs-gates' }[control] ?? 'signs-other');
export function areaSwitch(record, facilities = {}) {
  if (record.garageSurface || /^lot-[dlu]-/.test(record.id)) return 'area-garages';
  if (/^lot-f-|^east-annex-aisle$/.test(record.id) || facilities[record.id] || record.parking) return 'area-lots';
  // Aprons and underpasses repeat the road surface. They stay in the data and open from a link
  return record.mode === 'walk' ? 'area-plazas' : null;
}
export const travelAreaFeatureId = (id) => `travel-area/${id}`;

export const transportMapLayers = {
  'walk-corridors': { label: 'Mapped walking corridors', geometry_role: 'outdoor_route_centerline' },
  'drive-corridors': { label: 'Mapped driving corridors', geometry_role: 'visitor_route_centerline' },
  'walk-areas': { label: 'Plazas, terraces and walking parts of garages', geometry_role: 'area_outline_or_modeled_surface' },
  'drive-areas': { label: 'Parking lots, garages and driveways', geometry_role: 'area_outline_or_modeled_surface' },
  [parkingStallLayerId]: { label: 'Open-air parking stalls', geometry_role: 'modeled_marking_outline' },
  [trafficLayerId]: { label: 'Traffic signs, stop lines and crossings', geometry_role: 'control_board_marking_or_roundabout' },
  [priorityReviewLayerId]: { label: 'Junctions where OpenStreetMap gives no priority. Rules are in westchester_campus_lanes.json', geometry_role: 'field_review_point' },
};

// Map layers lie a hand above the ground, but paving, kerbs and slopes rise in between. Their depth is moved towards the eye by a few
// decimetres, so ground never covers them. Position and data stay, and walls, hedges and planters still hide what is behind them
export const LAYER_CLEARANCE = { surface: .35, sign: 1.5 };
const raised = new WeakSet();
export function keepAboveGround(root, metres = LAYER_CLEARANCE.surface) {
  root?.traverse((object) => {
    for (const material of [object.material ?? []].flat()) {
      if (raised.has(material)) continue;
      raised.add(material);
      const before = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey.bind(material);
      material.onBeforeCompile = (shader, renderer) => {
        before(shader, renderer);
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          vec4 nearer = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + ${metres.toFixed(2)}, 1.0);
          if (nearer.w > 0.05) gl_Position.z = nearer.z / nearer.w * gl_Position.w;`);
      };
      material.customProgramCacheKey = () => key() + '|above-ground-' + metres;
      material.needsUpdate = true;
    }
  });
  return root;
}
