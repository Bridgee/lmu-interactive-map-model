// Even carriageway surface from road_grades.py: a smooth height every step_m metres, with the distance to the nearest road edge.
// On the road and full_m past its edge the ground is that surface. By end_m it is the plain terrain again.
// Beside a bank both distances are shorter and the mesh is finer, so that the slope keeps its height.
export function roadGrades(source) {
  if (!source) return null;
  const { origin_xz_m: [west, north], step_m: step, columns, full_m: full, end_m: end, bank_full_m: bankFull, bank_end_m: bankEnd, runs } = source;
  const nodes = new Map();
  for (const [row, first, heights, distances, banks] of runs) {
    heights.forEach((height, i) => nodes.set(row * columns + first + i, [height / 1000, distances[i] / 10, Number(banks[i])]));
  }
  function sample(x, z) {
    const u = (x - west) / step, v = (z - north) / step;
    const i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= columns - 1) return null;
    const key = j * columns + i;
    const corners = [nodes.get(key), nodes.get(key + 1), nodes.get(key + columns), nodes.get(key + columns + 1)];
    if (corners.some((corner) => !corner)) return null;
    const s = u - i, t = v - j;
    return [0, 1, 2].map((k) => (1 - t) * ((1 - s) * corners[0][k] + s * corners[1][k]) + t * ((1 - s) * corners[2][k] + s * corners[3][k]));
  }
  return {
    grade(x, z, height) {
      const at = sample(x, z);
      if (!at || at[1] >= end) return height;
      const from = full + (bankFull - full) * at[2], to = end + (bankEnd - end) * at[2];
      const t = Math.min(1, Math.max(0, (at[1] - from) / (to - from)));
      return at[0] + (height - at[0]) * t * t * (3 - 2 * t);
    },
    // 0: plain terrain, 1: beside a road, 2: beside a road with a bank
    detail(left, top, right, bottom) {
      let found = 0;
      const last = Math.floor((right - west) / step), low = Math.floor((bottom - north) / step);
      for (let j = Math.max(0, Math.ceil((top - north) / step)); j <= low; j++) {
        for (let i = Math.max(0, Math.ceil((left - west) / step)); i <= Math.min(last, columns - 1); i++) {
          const node = nodes.get(j * columns + i);
          if (node?.[1] < end) found = Math.max(found, node[2] && node[1] > 0 ? 2 : 1);
        }
      }
      return found;
    },
  };
}
