import { parkingStallLayerId } from './campus-parking-stalls.js';
export const corridorLayerId = (mode) => `${mode}-corridors`;
// One line per lane, drawn above the corridors. The lane data is a separate file
export const laneLayerId = 'drive-lanes';
export const travelAreaLayerId = (mode) => `${mode}-areas`;
export const trafficLayerId = 'traffic-controls';
export const priorityReviewLayerId = 'traffic-priority-review';
export const travelAreaFeatureId = (id) => `travel-area/${id}`;

export const transportMapLayers = {
  'walk-corridors': { label: 'Mapped walking corridors', geometry_role: 'outdoor_route_centerline' },
  'drive-corridors': { label: 'Mapped driving corridors', geometry_role: 'visitor_route_centerline' },
  'walk-areas': { label: 'Paved pedestrian areas and garage access', geometry_role: 'area_outline_or_modeled_surface' },
  'drive-areas': { label: 'Vehicle areas and parking', geometry_role: 'area_outline_or_modeled_surface' },
  [parkingStallLayerId]: { label: 'Modeled parking stalls', geometry_role: 'modeled_marking_outline' },
  [trafficLayerId]: { label: 'Traffic signs, stop lines and crossings', geometry_role: 'control_board_marking_or_roundabout' },
  [priorityReviewLayerId]: { label: 'Traffic priorities to verify', geometry_role: 'field_review_point' },
};
