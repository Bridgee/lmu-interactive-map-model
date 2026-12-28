import * as THREE from './vendor/three/three.module.min.js';
import { signLettering } from './campus-sign-lettering.js';
import { tintRing } from './campus-fields.js?v=b8a';
import { groundMaterial, setGroundUV } from './campus-ground-material.js';
import { buildGardenGrasses } from './interfaith-garden.js?v=b7a';
import { addTrees } from './landscape.js?v=b8a';

export function applyLeVeckeProfiles(data, layout) {
  if (!layout?.profiles || !data.elevated_ways) return;
  data.elevated_ways = { ...data.elevated_ways };
  for (const [id, profile] of Object.entries(layout.profiles)) {
    if (data.elevated_ways[id]) data.elevated_ways[id] = { ...data.elevated_ways[id], ...profile };
  }
  const doors = data.route_endpoints?.walk.find(({ id }) => id === 'university-bridge');
  if (doors) doors.label = 'University Hall · fourth-floor bridge doors';
}

export function buildLeVeckePlanting(terrain, layout) {
  const group = new THREE.Group();
  group.name = 'LeVecke Bridge · planting at both landings';
  const soil = groundMaterial('soil', 0x77714e);
  const foliage = new THREE.MeshStandardMaterial({ color: 0x72804e, roughness: 0.99 });
  for (const ring of layout.planting_beds) {
    const bed = tintRing(ring, [], terrain, 0.105, soil, 'Bridge landing · planted bed');
    setGroundUV(bed.geometry);
    group.add(bed);
  }
  const grasses = [];
  for (const line of layout.clump_lines) {
    for (let i = 1; i < line.length; i++) {
      const [[x, z], [u, v]] = [line[i - 1], line[i]];
      const count = Math.max(1, Math.round(Math.hypot(u - x, v - z) / 0.67));
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        grasses.push([
          THREE.MathUtils.lerp(x, u, t) + 0.23 * Math.sin(j * 3.81 + i),
          THREE.MathUtils.lerp(z, v, t) + 0.23 * Math.cos(j * 2.13 + i),
          0.29 + 0.13 * Math.sin(j * 3.2) ** 2,
          0.37 + 0.44 * Math.sin(j * 2.22 + i) ** 2,
        ]);
      }
    }
  }
  group.add(buildGardenGrasses({ grasses_xzr_m: grasses }, terrain, 'LeVecke landing · bunchgrasses'));
  addTrees(group, layout.trees.map(([x, z, height, radius]) => ({
    xz_m: [x, z], height_m: height, radius_m: radius, form: 'broadleaf',
    ground_m: terrain.heightAt(x, z),
  })), foliage);
  return group;
}

export function buildLeaveyApproach(data, walkways, referenceElevation) {
  const wayId = 'way/354907433';
  const connection = walkways?.[wayId]?.joins_deck;
  if (!connection) return null;
  const way = data.highways.find(({ id }) => id === wayId);
  const deck = data.highways.find(({ id }) => id === connection.deck_way);
  const profile = data.elevated_ways?.[connection.deck_way];
  if (!way || !deck || !profile) return null;
  const index = way.osm_node_ids.indexOf(connection.node);
  const deckIndex = deck.osm_node_ids.indexOf(connection.node);
  const end = way.centerline_xz_m[index];
  const next = way.centerline_xz_m[index === 0 ? 1 : index - 1];
  if (!end || !next || (deckIndex !== 0 && deckIndex !== deck.osm_node_ids.length - 1)) return null;

  const away = new THREE.Vector2(next[0] - end[0], next[1] - end[1]).normalize();
  const renderedDeck = profile.model_centerline_xz_m ?? deck.centerline_xz_m;
  const mouth = renderedDeck[deckIndex === 0 ? 0 : renderedDeck.length - 1];
  // With rails on both sides the approach runs straight to the next junction
  const railed = Boolean(connection.railed_width_m && profile.rails_beyond?.length);
  const joinLength = railed ? Math.hypot(next[0] - end[0], next[1] - end[1]) : 4.8;
  const [cutInside, cutOutside] = connection.cut_m ?? [5.5, 9];
  const shiftAt = (metres, over) => 1 - (railed ? THREE.MathUtils.clamp(metres / over, 0, 1) : THREE.MathUtils.smoothstep(metres, 0, over));
  const intoDeck = railed ? -.02 : -.36;
  const bridgeOffset = mouth.map((value, axis) => value - end[axis]);
  const deckHeight = profile.deck_elevations_m[deckIndex === 0 ? 0 : 1] - referenceElevation;
  const inlandHeight = connection.inland_elevation_m - referenceElevation;
  const length = connection.grade_length_m;
  const along = (x, z) => (x - end[0]) * away.x + (z - end[1]) * away.y;
  const grade = (metres) => THREE.MathUtils.lerp(deckHeight, inlandHeight, THREE.MathUtils.clamp(metres / length, 0, 1));

  return {
    wayId,
    // Between the rails the paving reaches the stone bases. Further on the way keeps its own width
    pavedPieces(line, width, begin, finish) {
      const pieces = line.slice(1).map((point, i) => [line[i], point, width]);
      if (!railed || (begin !== connection.node && finish !== connection.node)) return pieces;
      for (const piece of pieces) piece[2] = connection.railed_width_m;
      let from = profile.rails_beyond[0].to_xz_m;
      for (const { to_xz_m: to } of profile.rails_beyond.slice(1)) {
        pieces.push([from, to, connection.railed_width_m]);
        from = to;
      }
      return pieces;
    },
    // Keep the OSM way and IDs while joining the actual deck at the paved mouth.
    pavedLine(a, b, begin, finish) {
      if (begin !== connection.node && finish !== connection.node) return [a, b];
      const forward = begin === connection.node;
      const [first, last] = forward ? [a, b] : [b, a];
      const reach = Math.hypot(last[0] - first[0], last[1] - first[1]);
      const lead = Math.min(joinLength, reach);
      const from = [mouth[0] + away.x * intoDeck, mouth[1] + away.y * intoDeck];
      const points = [from];
      for (const metres of [0, lead / 3, lead * 2 / 3, lead]) {
        const weight = shiftAt(metres, lead);
        points.push(first.map((value, axis) =>
          THREE.MathUtils.lerp(value, last[axis], metres / reach) + weight * bridgeOffset[axis]));
      }
      if (lead < reach) points.push(last);
      return forward ? points : points.reverse();
    },
    pavementAt(x, z, terrainHeight) {
      const metres = along(x, z);
      const fade = THREE.MathUtils.smoothstep(metres, length - 2, length + 3);
      return Math.max(terrainHeight + .065, THREE.MathUtils.lerp(grade(metres), terrainHeight + .19, fade));
    },
    gradeTerrain(x, z, height) {
      // A narrow cut keeps the coarse DEM from passing through the modeled landing.
      const metres = along(x, z);
      const shift = shiftAt(metres, joinLength);
      const across = Math.abs((x - end[0] - shift * bridgeOffset[0]) * away.y
        - (z - end[1] - shift * bridgeOffset[1]) * away.x);
      const lateral = 1 - THREE.MathUtils.smoothstep(across, cutInside, cutOutside);
      const lengthwise = THREE.MathUtils.smoothstep(metres, -5, 0)
        * (1 - THREE.MathUtils.smoothstep(metres, length - 2, length + 3));
      const cut = Math.min(height, grade(metres) - 0.27);
      return THREE.MathUtils.lerp(height, cut, lateral * lengthwise);
    },
  };
}

export function buildElevatedWalks(ways, profiles, terrain, approach) {
  const group = new THREE.Group();
  group.name = 'Elevated walks · LeVecke Bridge';
  const decks = new Map();
  const concrete = new THREE.MeshStandardMaterial({ color: 0xa59d89, roughness: 0.95 });
  const pavers = new THREE.MeshStandardMaterial({ color: 0x9d9185, roughness: 0.96 });
  const border = new THREE.MeshStandardMaterial({ color: 0x926053, roughness: 0.94 });
  const stonePost = new THREE.MeshStandardMaterial({ color: 0xc5bda9, roughness: 0.94 });
  const railing = new THREE.MeshStandardMaterial({ color: 0x4f564f, roughness: 0.82 });
  const cap = new THREE.MeshStandardMaterial({ color: 0x67766b, roughness: 0.72 });
  const plaque = new THREE.MeshStandardMaterial({ color: 0x4b453c, roughness: 0.77 });
  const pierTop = new THREE.CylinderGeometry(0.145, 0.183, 0.073, 12);
  const lamp = new THREE.MeshStandardMaterial({ color: 0xe7e9e4, emissive: 0xe1e8e1, emissiveIntensity: 0, roughness: 0.41 });
  lamp.userData.nightGlow = true;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const spillGeometry = new THREE.PlaneGeometry(3.6, 2.0).rotateX(-Math.PI / 2);
  let spillMaterial;

  function lanternSpill(foot, horizontal, inward, grade, reach) {
    if (typeof document === 'undefined') return;
    if (!spillMaterial) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const context = canvas.getContext('2d');
      const radial = context.createRadialGradient(32, 32, 0, 32, 32, 32);
      radial.addColorStop(0, 'rgba(207, 222, 233, 0.56)');
      radial.addColorStop(0.46, 'rgba(207, 222, 233, 0.26)');
      radial.addColorStop(1, 'rgba(207, 222, 233, 0)');
      context.fillStyle = radial;
      context.fillRect(0, 0, 64, 64);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      spillMaterial = new THREE.MeshBasicMaterial({
        map: texture, transparent: true, opacity: 0, depthWrite: false, toneMapped: false,
        blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      spillMaterial.userData.nightOpacity = 0.70;
    }
    const patch = new THREE.Mesh(spillGeometry, spillMaterial);
    patch.name = 'Bridge lantern light on paving';
    patch.position.copy(foot).addScaledVector(inward, reach);
    patch.position.y += 0.036;
    patch.rotation.y = -Math.atan2(horizontal.z, horizontal.x);
    patch.rotateZ(Math.atan(grade));
    group.add(patch);
  }

  // Along a slope the piece stays upright across it. A vertical piece takes the given turn
  function beam(from, to, height, depth, material, yaw = 0) {
    const vector = new THREE.Vector3().subVectors(to, from);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.scale.set(vector.length(), height, depth);
    vector.normalize();
    if (Math.abs(vector.y) > .99) {
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), vector)
        .premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
    } else {
      const across = new THREE.Vector3(-vector.z, 0, vector.x).normalize();
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(vector, new THREE.Vector3().crossVectors(across, vector), across));
    }
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function pavingMaterial(length, width) {
    if (typeof document === 'undefined') return pavers;
    const texture = document.createElement('canvas');
    texture.width = texture.height = 128;
    const ctx = texture.getContext('2d');
    ctx.fillStyle = '#746b62';
    ctx.fillRect(0, 0, 128, 128);
    const shades = ['#a2988d', '#9b9289', '#a99c8d', '#958982'];
    for (let row = 0; row < 4; row++) {
      for (let column = -1; column < 4; column++) {
        const shade = ((column + 4) + row * 3) % shades.length;
        ctx.fillStyle = shades[shade];
        ctx.fillRect(column * 32 + (row % 2) * 16 + 1, row * 32 + 1, 30, 30);
      }
    }
    const map = new THREE.CanvasTexture(texture);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, Math.round(length / 0.76)), Math.max(1, Math.round(width / 0.58)));
    map.anisotropy = 4;
    const paving = pavers.clone();
    paving.color.set(0xffffff);
    paving.map = map;
    return paving;
  }

  // Two stepped stone blocks. Every third pier is taller and carries a lantern with a green cap. Heights above the deck
  function addStonePier(foot, tall, { pier_top_m: low, lamp_top_m: high }, end, yaw, plinth) {
    const above = (lift) => foot.clone().add(new THREE.Vector3(0, lift, 0));
    const block = (from, to, size, material = stonePost) => beam(above(from), above(to), size, size, material, yaw);
    const shoulder = tall ? low - .10 : low - .48, top = tall ? high - .32 : low;
    // On a stone base the plinth stands on top of it
    block(plinth, plinth + .16, .66);
    block(plinth + .16, shoulder, .54).name = end ? 'LeVecke landing · pale terminal pier' : 'LeVecke deck · stone pier';
    block(shoulder, top - .07, .38);
    block(top - .07, top, .45);
    if (tall) {
      block(top, high - .16, .22, lamp);
      const cover = new THREE.Mesh(pierTop, cap);
      cover.name = 'LeVecke pier · rounded green lamp cap';
      cover.scale.set(1.25, 2.2, 1.25);
      cover.position.copy(above(high - .08));
      cover.castShadow = true;
      group.add(cover);
    }
    if (end) {
      const marker = new THREE.Mesh(geometry, plaque);
      marker.scale.set(.28, .24, .018);
      marker.rotation.y = Math.atan2(end.x, end.z);
      marker.position.copy(above(.95)).addScaledVector(end, .28);
      marker.name = 'LeVecke terminal pier · visible metal plaque face';
      group.add(marker);
    }
  }

  // Rails, stone bases and piers on both sides of one straight piece. The points lie on the paving in the middle
  function guardRun(profile, from, to, walked, { finished, last, footing = 0, sides = [-1, 1], pierOnly = false }) {
    const span = Math.hypot(to.x - from.x, to.z - from.z);
    const sideX = (to.z - from.z) / span, sideZ = (from.x - to.x) / span;
    const base = profile.base ?? { height_m: finished ? .36 : .1, width_m: finished ? .22 : .14 };
    const half = profile.width_m / 2;
    const railAt = half - (profile.rail_inset_m ?? .19);
    // A measured base reaches from the edge of the slab to the clear paving. Otherwise it is centered below the rail
    const baseAt = profile.base ? half - base.width_m / 2 : railAt;
    for (const side of sides) {
      const beside = (offset) => new THREE.Vector3(sideX * offset * side, 0, sideZ * offset * side);
      const a = from.clone().add(beside(railAt)), b = to.clone().add(beside(railAt));
      const c = from.clone().add(beside(baseAt)), d = to.clone().add(beside(baseAt));
      const up = (point, lift) => point.clone().add(new THREE.Vector3(0, lift, 0));
      if (!pierOnly) {
        if (finished && !footing) {
          const trim = beside(profile.base ? half - base.width_m - .09 : railAt - .095);
          beam(up(from.clone().add(trim), .019), up(to.clone().add(trim), .019), .020, .18, border);
        }
        beam(up(a, 1.04), up(b, 1.04), .081, .108, railing).name = 'LeVecke · top rail';
        const guard = beam(up(c, .59), up(d, .59), .96, profile.base ? base.width_m : .10, railing);
        guard.name = 'LeVecke · continuous rail collision';
        guard.scale.x += .19;
        guard.visible = false;
        guard.userData.walkBlocker = true;
        const middle = profile.base ? (base.height_m - footing) / 2 : .18;
        const stone = beam(up(c, middle), up(d, middle), base.height_m + footing, base.width_m, finished ? stonePost : railing);
        stone.name = 'LeVecke · stone base below the rail';
        if (finished) beam(up(a, profile.base ? .77 : .68), up(b, profile.base ? .77 : .68), .057, .081, railing);
      }
      const horizontal = new THREE.Vector3(to.x - from.x, 0, to.z - from.z);
      const grade = (b.y - a.y) / span;
      const inward = beside(-1);
      if (profile.piers) {
        const { spacing_m: step, lamp_every: every } = profile.piers;
        for (let k = Math.ceil((walked - .01) / step); k * step < walked + span - .01; k++) {
          const foot = a.clone().lerp(b, Math.max(0, k * step - walked) / span), tall = k % every === 0;
          addStonePier(foot, tall, profile.piers, k === 0 && horizontal.clone().negate().normalize(),
            -Math.atan2(horizontal.z, horizontal.x), pierOnly ? 0 : profile.base?.height_m ?? 0);
          if (tall) lanternSpill(foot, horizontal, inward, grade, profile.base ? 1.5 : .92);
        }
        continue;
      }
      const posts = Math.max(1, Math.round(a.distanceTo(b) / 2));
      for (let j = 0; j < posts; j++) {
        const foot = a.clone().lerp(b, j / posts);
        beam(foot, up(foot, 1.04), .075, .075, railing);
      }
      if (last) beam(b, up(b, 1.04), .075, .075, railing);
    }
  }

  function addBridgeArch(profile, points, heightAt) {
    const [fromX, fromZ] = points[0];
    const [endX, endZ] = points.at(-1);
    const dx = endX - fromX;
    const dz = endZ - fromZ;
    const length = Math.hypot(dx, dz);
    const normal = new THREE.Vector3(dz / length, 0, -dx / length);
    const yaw = -Math.atan2(dz, dx);
    const { span_fractions: [left, right], arch_depth_m: depth, sign_text: text } = profile.visible_structure;
    const span = (right - left) * length;
    const start = new THREE.Vector3(fromX + left * dx, 0, fromZ + left * dz);
    start.y = heightAt(start.x, start.z);

    const spanRise = heightAt(start.x + (right - left) * dx, start.z + (right - left) * dz) - start.y;
    const section = new THREE.Shape().moveTo(0, 0).lineTo(span, spanRise);
    for (let i = 16; i >= 0; i--) {
      const t = i / 16;
      section.lineTo(t * span, t * spanRise - 0.72 - depth * (2 * t - 1) ** 2);
    }
    section.closePath();
    const archGeometry = new THREE.ExtrudeGeometry(section, { depth: 0.28, bevelEnabled: false }).translate(0, 0, -0.14);
    for (const side of [-1, 1]) {
      const edge = side * (profile.width_m / 2 - 0.27);
      const arch = new THREE.Mesh(archGeometry, concrete);
      arch.position.copy(start).addScaledVector(normal, edge);
      arch.rotation.y = yaw;
      arch.castShadow = arch.receiveShadow = true;
      arch.name = 'Concrete arch girder';
      group.add(arch);
      for (const t of [left, right]) {
        const foot = new THREE.Vector3(fromX + t * dx, 0, fromZ + t * dz).addScaledVector(normal, edge);
        foot.y = terrain.heightAt(foot.x, foot.z);
        const head = foot.clone();
        head.y = heightAt(foot.x, foot.z) + 0.95;
        if (head.y > foot.y) beam(foot, head, 0.84, 0.70, concrete);
      }

    }
    const plane = new THREE.Mesh(
      new THREE.ShapeGeometry(section),
      new THREE.MeshStandardMaterial({ color: 0x823a4c, side: THREE.DoubleSide, roughness: 0.95 }),
    );
    plane.position.copy(start).addScaledVector(normal, profile.width_m / 2 + 0.012);
    plane.rotation.y = yaw;
    plane.name = 'West-side welcome panel';
    group.add(plane);
    if (typeof document === 'undefined') return;
    const label = signLettering(text, span * 0.79, 0.63, { color: '#fff6e7', crest: true, luminous: true });
    label.name = 'LeVecke roadside panel · welcome and shield';
    label.position.copy(start).addScaledVector(normal, profile.width_m / 2 + 0.032);
    label.position.x += dx * (right - left) / 2;
    label.position.z += dz * (right - left) / 2;
    label.position.y += spanRise / 2 - 0.36;
    label.rotation.y = yaw + Math.PI;
    label.rotateZ(-Math.atan2(spanRise, span));
    group.add(label);
  }

  function pavingJoin(point, before, after, widths, y, grade) {
    const shift = (end, previous) => {
      const direction = new THREE.Vector2(end[0] - point[0], end[1] - point[1]).normalize();
      if (previous) direction.negate();
      return direction;
    };
    const forward = shift(after, false);
    const back = shift(before, true);
    const half = Math.min(...widths) / 2;
    const normal = new THREE.Vector2(back.y + forward.y, -back.x - forward.x).normalize();
    const tangent = new THREE.Vector2(-normal.y, normal.x);
    const shape = new THREE.PlaneGeometry(0.48, 2 * half).rotateX(-Math.PI / 2);
    const vertices = shape.attributes.position;
    for (let j = 0; j < vertices.count; j++) {
      const u = vertices.getX(j);
      // This tangent/normal basis is mirrored in XZ. Flip the transverse
      // UV axis so the top of the joint still faces up after remapping.
      const v = -vertices.getZ(j);
      vertices.setXYZ(j, point[0] + tangent.x * u + normal.x * v, u * grade, point[1] + tangent.y * u + normal.y * v);
    }
    shape.computeVertexNormals();
    const join = new THREE.Mesh(shape, pavingMaterial(0.48, 2 * half).clone());
    join.material.side = THREE.DoubleSide;
    join.material.polygonOffset = true;
    join.material.polygonOffsetFactor = -1;
    join.material.polygonOffsetUnits = -1;
    join.position.y = y + 0.017;
    join.receiveShadow = true;
    join.name = 'LeVecke · corner paving join';
    join.userData.walkSurface = true;
    group.add(join);
  }

  const clearOf = (profile, width) => width - 2 * (profile.base?.width_m ?? .19);
  const centers = new Map(ways.filter(({ id }) => profiles[id]?.model_centerline_xz_m)
    .map(({ id }) => [id, profiles[id].model_centerline_xz_m]));
  for (const { id, centerline_xz_m: mappedPoints } of ways) {
    const profile = profiles[id];
    if (!profile) continue;
    const points = profile.model_centerline_xz_m ?? mappedPoints;
    const [startX, startZ] = mappedPoints[0];
    const [endX, endZ] = mappedPoints.at(-1);
    const spanX = endX - startX;
    const spanZ = endZ - startZ;
    const span2 = spanX ** 2 + spanZ ** 2;
    const [startHeight, endHeight] = profile.deck_elevations_m;
    const finished = profile.finish === 'pavers' || Boolean(profile.deck_finish ?? profile.visible_structure?.deck_finish);
    const heightAt = (x, z) => {
      const proportion = ((x - startX) * spanX + (z - startZ) * spanZ) / span2;
      return THREE.MathUtils.lerp(startHeight, endHeight, THREE.MathUtils.clamp(proportion, 0, 1)) - terrain.referenceElevation;
    };
    decks.set(id, { heightAt, width: profile.width_m });
    let walked = 0;
    if (profile.visible_structure) addBridgeArch(profile, points, heightAt);
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1];
      const [u, v] = points[i];
      const span = Math.hypot(u - x, v - z);
      const from = new THREE.Vector3(x, heightAt(x, z) - 0.31, z);
      const to = new THREE.Vector3(u, heightAt(u, v) - 0.31, v);
      const nextProfileId = id === 'way/354907429' ? 'way/354907430' : null;
      const next = points[i + 1] ?? centers.get(nextProfileId)?.[1];
      if (finished && centers.has(id) && next) {
        const nextWidth = points[i + 1] ? clearOf(profile, profile.width_m) : clearOf(profiles[nextProfileId], profiles[nextProfileId].width_m);
        pavingJoin([u, v], [x, z], next, [clearOf(profile, profile.width_m), nextWidth], heightAt(u, v), (to.y - from.y) / Math.hypot(u - x, v - z));
      }
      const slab = beam(from, to, 0.62, profile.width_m, concrete);
      slab.name = 'LeVecke · structural deck slab';
      slab.scale.x += 0.06;
      slab.userData.walkSurface = true;
      if (finished) {
        const top = new THREE.Vector3(0, 0.317, 0);
        const width = profile.base ? profile.width_m - 2 * profile.base.width_m : profile.width_m - 0.38;
        const paved = beam(from.clone().add(top), to.clone().add(top), 0.014, width, pavingMaterial(from.distanceTo(to), width));
        paved.name = 'LeVecke · staggered stone pavers';
        paved.userData.walkFinish = true;
        paved.scale.x += 0.028;
      }
      // The landing is an open court on the level of the deck: paving without rails
      if (!profile.landing) {
        const lift = new THREE.Vector3(0, .31, 0);
        guardRun(profile, from.clone().add(lift), to.clone().add(lift), walked, { finished, last: i === points.length - 1 && !profile.continues_to_deck });
      }
      walked += span;
    }
    // The rails go on beside the graded approach, with the same spacing of the piers. Past the last pair one side is open
    if (approach) {
      let [x, z] = points.at(-1);
      for (const { to_xz_m: [u, v], sides, lone_pier_side: lone } of profile.rails_beyond ?? []) {
        const length = Math.hypot(u - x, v - z), pieces = Math.ceil(length / 1.8);
        const at = (t) => {
          const px = THREE.MathUtils.lerp(x, u, t), pz = THREE.MathUtils.lerp(z, v, t);
          const paved = Math.hypot(px - points.at(-1)[0], pz - points.at(-1)[1]) > .01;
          return new THREE.Vector3(px, paved ? approach.pavementAt(px, pz, terrain.heightAt(px, pz)) : heightAt(px, pz), pz);
        };
        for (let k = 0; k < pieces; k++) guardRun(profile, at(k / pieces), at((k + 1) / pieces), walked + length * k / pieces, { finished, footing: .7, sides });
        if (lone) guardRun(profile, at(1 - .3 / length), at(1), walked + length - .3, { finished, sides: [lone], pierOnly: true });
        walked += length;
        [x, z] = [u, v];
      }
    }
  }
  return { group, decks };
}
