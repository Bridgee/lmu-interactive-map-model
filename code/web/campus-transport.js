// This register augments the preserved OSM snapshot. Its drive trips model
// campus-side visitor approaches and leave private circulation out of the map.
export function applyTransportRegister(data, register, sites) {
  // A directional OSM signal node describes controlled travel, not a
  // surveyed pole. Only infer a facing when exactly one inbound way fits.
  for (const signal of data.traffic_controls ?? []) {
    if (signal.control !== 'traffic_signals' || !['forward','backward'].includes(signal.direction)) continue;
    const matches = [];
    for (const way of data.highways.filter(w => w.vehicle_candidate)) {
      const i = way.osm_node_ids.indexOf(Number(signal.id.split('/')[1]));
      const j = i + (signal.direction === 'forward' ? -1 : 1);
      if (i < 0 || !way.centerline_xz_m[j]) continue;
      const [x,z] = way.centerline_xz_m[i], [u,v] = way.centerline_xz_m[j];
      if (Math.hypot(u-x,v-z)<.01) continue;
      matches.push({way_id:way.id,from_node:way.osm_node_ids[j],
        yaw_deg:Math.round(Math.atan2(u-x,v-z)*1800/Math.PI)/10,basis:'direction_tag_only'});
    }
    if (matches.length===1) signal.signal_approach = matches[0];
  }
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
