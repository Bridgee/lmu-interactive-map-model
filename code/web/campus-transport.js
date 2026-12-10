// This register augments the preserved OSM snapshot. Its drive trips model
// campus-side visitor approaches and leave private circulation out of the map.
export function applyTransportRegister(data, register, sites) {
  data.roundabouts = (register.roundabouts ?? []).map((record) => ({
    ...record, xz_m: sites?.central?.[record.model_site]?.island_xz_m,
  }));
  data.reviewed_crossing_conflicts = register.reviewed_crossing_conflicts ?? {};
  data.visitor_excluded_segments = register.visitor_excluded_segments;
  const endpoints = data.route_endpoints.drive;
  for (const endpoint of endpoints) {
    Object.assign(endpoint, register.endpoint_details[endpoint.id]);
  }
  for (const target of register.vehicle_endpoints) {
    const way = data.highways.find(({ id }) => id === target.way_id);
    if (way?.vehicle_candidate && way.osm_node_ids.includes(target.node)
        && !endpoints.some(({ id }) => id === target.id)) endpoints.push({ ...target });
  }
}

export function physicalTrafficSigns(sites) {
  return [...(sites?.streetscape?.physical_signs ?? []), ...(sites?.loyola_corridor?.stops ?? []),
    ...(sites?.central?.loyola_circle?.stop_signs ?? []),
    ...[sites?.infill?.daum_approach?.north_bend?.no_entry].filter((entry) => entry?.id)];
}

export function parkingStructureByArea(register) {
  return new Map(Object.entries(register?.parking_structures ?? {}).flatMap(([id, facility]) =>
    Object.entries(facility.surface_roles).map(([areaId, role]) => [areaId, { id, role, facility }])));
}

export function registerStopLine(mesh, { id, line, width_m, source_ids, board_id = null, control_id = null }) {
  mesh.userData.stopLine = { id: `markings/stop-bar/${id}`, name: mesh.name, line, width_m, source_ids, board_id, control_id };
  mesh.userData.featureId = mesh.userData.stopLine.id;
}
