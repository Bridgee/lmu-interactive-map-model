const EARTH_RADIUS_M = 6371008.8;
const DIRECTION_LENGTH_M = 15;
const RADIANS_PER_DEGREE = Math.PI / 180;

export function stationCoordinates(station, origin) {
  if (station.lonlat?.length === 2 && station.lonlat.every(Number.isFinite)) return station.lonlat;
  const [x, z] = station.xz_m ?? [];
  if (!Number.isFinite(x) || !Number.isFinite(z) || origin?.length !== 2) return null;
  const latitude = origin[1] * RADIANS_PER_DEGREE;
  const eccentricitySquared = 0.0066943799901413165;
  const radiusRatio = Math.sqrt(1 - eccentricitySquared * Math.sin(latitude) ** 2);
  const longitudeRadius = 6378137 * Math.cos(latitude) / radiusRatio;
  const latitudeRadius = 6378137 * (1 - eccentricitySquared) / radiusRatio ** 3;
  return [origin[0] + x / (longitudeRadius * RADIANS_PER_DEGREE),
    origin[1] - z / (latitudeRadius * RADIANS_PER_DEGREE)].map((coordinate) => Number(coordinate.toFixed(8)));
}

function headingTarget([lon, lat], heading) {
  const radians = RADIANS_PER_DEGREE;
  const north = lat * radians;
  const direction = heading * radians;
  const distance = DIRECTION_LENGTH_M / EARTH_RADIUS_M;
  const latitude = Math.asin(Math.sin(north) * Math.cos(distance)
    + Math.cos(north) * Math.sin(distance) * Math.cos(direction));
  const longitude = lon * radians + Math.atan2(Math.sin(direction) * Math.sin(distance) * Math.cos(north),
    Math.cos(distance) - Math.sin(north) * Math.sin(latitude));
  return [longitude / radians, latitude / radians].map((coordinate) => Number(coordinate.toFixed(8)));
}

export function fieldCaptureGeoJSON(registry) {
  const features = [];
  for (const station of registry.stations) {
    if (station.kind !== 'field') continue;
    const coordinates = stationCoordinates(station, registry.origin_wgs84);
    if (!coordinates) continue;
    const { id, label, status, priority, position_basis: basis, detail, views } = station;
    const capture = views.map(({ heading_degrees: heading, detail: framing }) => ({ heading_degrees: heading, detail: framing }));
    features.push({
      type: 'Feature',
      id,
      geometry: { type: 'Point', coordinates },
      properties: { kind: 'field_point', label, status, priority, basis, detail, capture },
    });
    for (const [index, { heading_degrees: heading, detail: framing }] of capture.entries()) {
      if (!Number.isFinite(heading)) continue;
      features.push({
        type: 'Feature',
        id: `${id}-direction-${index + 1}`,
        geometry: { type: 'LineString', coordinates: [coordinates, headingTarget(coordinates, heading)] },
        properties: { kind: 'photo_direction', station_id: id, label, heading_degrees: heading, detail: framing },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

export function fieldCaptureDownload(registry, link) {
  const output = fieldCaptureGeoJSON(registry);
  if (!output.features.length) return;
  const file = new Blob([JSON.stringify(output, null, 2), '\n'], { type: 'application/geo+json' });
  link.href = URL.createObjectURL(file);
  link.hidden = false;
}
