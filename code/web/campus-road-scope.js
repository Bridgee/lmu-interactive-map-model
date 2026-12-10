// The same local-metre OSM polygon limits the road meshes, minimap and route graph.
const tolerance = 1e-8;
const scopes = new WeakMap();
const unrestricted = { includes: () => true, segments: (a, b) => [[a, b]] };
const cross = (a, b, c, d) => a * d - b * c;

function edges(ring) {
  return ring.reduce((result, [x, z], index) => {
    const [u, v] = ring[(index + 1) % ring.length];
    if (x !== u || z !== v) result.push([x, z, u - x, v - z]);
    return result;
  }, []);
}

function contains([x, z], border) {
  let inside = false;
  for (const [u, v, dx, dz] of border) {
    const a = x - u, b = z - v;
    if (Math.abs(cross(a, b, dx, dz)) < tolerance && a * (a - dx) + b * (b - dz) <= tolerance) return true;
    if ((v > z) !== (v + dz > z) && a < dx * b / dz) inside = !inside;
  }
  return inside;
}

export function campusRoadScope(boundary) {
  const ring = boundary?.footprint_xz_m;
  if (!ring || ring.length < 3) return unrestricted;
  if (scopes.has(boundary)) return scopes.get(boundary);
  const outer = edges(ring);
  const holes = (boundary.inner_rings_xz_m ?? []).map(edges);
  const borders = [outer, ...holes].flat();
  const west = Math.min(...ring.map(([x]) => x)), east = Math.max(...ring.map(([x]) => x));
  const north = Math.min(...ring.map(([,z]) => z)), south = Math.max(...ring.map(([,z]) => z));

  function includes(point) {
    const [x, z] = point;
    return x >= west - tolerance && x <= east + tolerance && z >= north - tolerance && z <= south + tolerance
      && contains(point, outer) && !holes.some(border => contains(point, border));
  }

  function segments(a, b) {
    if (Math.max(a[0], b[0]) < west || Math.min(a[0], b[0]) > east
      || Math.max(a[1], b[1]) < north || Math.min(a[1], b[1]) > south) return [];
    const [x, z] = a, dx = b[0] - x, dz = b[1] - z;
    const cuts = [0, 1];
    for (const [u, v, sx, sz] of borders) {
      const divisor = cross(dx, dz, sx, sz);
      if (Math.abs(divisor) < tolerance) continue;
      const t = cross(u - x, v - z, sx, sz) / divisor;
      const w = cross(u - x, v - z, dx, dz) / divisor;
      if (t > tolerance && t < 1 - tolerance && w >= -tolerance && w <= 1 + tolerance) cuts.push(t);
    }
    cuts.sort((a, b) => a - b);
    const point = (t) => t === 0 ? a : t === 1 ? b : [x + dx * t, z + dz * t];
    const intervals = [];
    for (let i = 1; i < cuts.length; i++) {
      const from = cuts[i - 1], to = cuts[i];
      if (to - from <= tolerance || !includes(point((from + to) / 2))) continue;
      const previous = intervals.at(-1);
      if (previous && from - previous[1] <= tolerance) previous[1] = to;
      else intervals.push([from, to]);
    }
    return intervals.map(([from, to]) => [point(from), point(to)]);
  }

  const scope = { includes, segments };
  scopes.set(boundary, scope);
  return scope;
}

export function useCampusGateEndpoints(data) {
  if (!data.campus_boundary) return;
  const lincoln = data.route_endpoints?.drive?.find(({ id }) => id === 'lincoln');
  if (lincoln?.node === 5226115243) {
    lincoln.label = 'LMU Drive · Lincoln entrance';
    lincoln.end_label = 'LMU Drive · Lincoln exit';
    lincoln.end_node = 13414585575;
  }
  const loyola = data.route_endpoints?.walk?.find(({ id }) => id === 'loyola-80th-west');
  if (loyola?.node === 13022714555) loyola.node = 10115232124;
}
