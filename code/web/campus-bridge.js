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
  const joinLength = 4.8;
  const intoDeck = -.36;
  const bridgeOffset = mouth.map((value, axis) => value - end[axis]);
  const deckHeight = profile.deck_elevations_m[deckIndex === 0 ? 0 : 1] - referenceElevation;
  const inlandHeight = connection.inland_elevation_m - referenceElevation;
  const length = connection.grade_length_m;
  const along = (x, z) => (x - end[0]) * away.x + (z - end[1]) * away.y;
  const grade = (metres) => THREE.MathUtils.lerp(deckHeight, inlandHeight, THREE.MathUtils.clamp(metres / length, 0, 1));

  return {
    wayId,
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
        const weight = 1 - THREE.MathUtils.smoothstep(metres, 0, lead);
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
      const shift = 1 - THREE.MathUtils.smoothstep(metres, 0, joinLength);
      const across = Math.abs((x - end[0] - shift * bridgeOffset[0]) * away.y
        - (z - end[1] - shift * bridgeOffset[1]) * away.x);
      const lateral = 1 - THREE.MathUtils.smoothstep(across, 5.5, 9);
      const lengthwise = THREE.MathUtils.smoothstep(metres, -5, 0)
        * (1 - THREE.MathUtils.smoothstep(metres, length - 2, length + 3));
      const cut = Math.min(height, grade(metres) - 0.27);
      return THREE.MathUtils.lerp(height, cut, lateral * lengthwise);
    },
  };
}

export function buildElevatedWalks(ways, profiles, terrain) {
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

  function lanternSpill(foot, horizontal, inward, grade) {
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
    patch.position.copy(foot).addScaledVector(inward, 0.92);
    patch.position.y += 0.036;
    patch.rotation.y = -Math.atan2(horizontal.z, horizontal.x);
    patch.rotateZ(Math.atan(grade));
    group.add(patch);
  }

  function beam(from, to, height, depth, material) {
    const vector = new THREE.Vector3().subVectors(to, from);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.addVectors(from, to).multiplyScalar(0.5);
    mesh.scale.set(vector.length(), height, depth);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), vector.normalize());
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
  function addStonePier(foot, tall, { pier_top_m: low, lamp_top_m: high }, end) {
    const above = (lift) => foot.clone().add(new THREE.Vector3(0, lift, 0));
    const block = (from, to, size, material = stonePost) => beam(above(from), above(to), size, size, material);
    const shoulder = tall ? low - .10 : low - .48, top = tall ? high - .32 : low;
    block(0, .16, .66);
    block(.16, shoulder, .54).name = end ? 'LeVecke landing · pale terminal pier' : 'LeVecke deck · stone pier';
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
    plane.position.copy(start).addScaledVector(normal, profile.width_m / 2 - 0.10);
    plane.rotation.y = yaw;
    plane.name = 'West-side welcome panel';
    group.add(plane);
    if (typeof document === 'undefined') return;
    const label = signLettering(text, span * 0.79, 0.63, { color: '#fff6e7', crest: true, luminous: true });
    label.name = 'LeVecke roadside panel · welcome and shield';
    label.position.copy(start).addScaledVector(normal, profile.width_m / 2 - 0.08);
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
    const half = (Math.min(...widths) - 0.38) / 2;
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
    const continuousRail = profile.continues_to_deck;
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
      const sideX = (v - z) / span;
      const sideZ = (x - u) / span;
      const from = new THREE.Vector3(x, heightAt(x, z) - 0.31, z);
      const to = new THREE.Vector3(u, heightAt(u, v) - 0.31, v);
      const nextProfileId = id === 'way/354907429' ? 'way/354907430' : null;
      const next = points[i + 1] ?? centers.get(nextProfileId)?.[1];
      if (finished && centers.has(id) && next) {
        const nextWidth = points[i + 1] ? profile.width_m : profiles[nextProfileId].width_m;
        pavingJoin([u, v], [x, z], next, [profile.width_m, nextWidth], heightAt(u, v), (to.y - from.y) / Math.hypot(u - x, v - z));
      }
      const slab = beam(from, to, 0.62, profile.width_m, concrete);
      slab.name = 'LeVecke · structural deck slab';
      slab.scale.x += 0.06;
      slab.userData.walkSurface = true;
      if (finished) {
        const top = new THREE.Vector3(0, 0.317, 0);
        const width = profile.width_m - 0.38;
        const paved = beam(from.clone().add(top), to.clone().add(top), 0.014, width, pavingMaterial(from.distanceTo(to), width));
        paved.name = 'LeVecke · staggered stone pavers';
        paved.userData.walkFinish = true;
        paved.scale.x += 0.028;
      }
      // The landing is an open court on the level of the deck: paving without rails
      for (const side of profile.landing ? [] : [-1, 1]) {
        const offset = side * (profile.width_m / 2 - 0.19);
        const shift = new THREE.Vector3(sideX * offset, 0.31, sideZ * offset);
        const a = from.clone().add(shift);
        const b = to.clone().add(shift);
        if (finished) {
          const trim = new THREE.Vector3(-side * sideX * 0.095, 0.019, -side * sideZ * 0.095);
          beam(a.clone().add(trim), b.clone().add(trim), 0.020, 0.18, border);
        }
        const top = new THREE.Vector3(0, 1.04, 0);
        const base = new THREE.Vector3(0, 0.18, 0);
        beam(a.clone().add(top), b.clone().add(top), 0.081, 0.108, railing);
        const guardCenter = new THREE.Vector3(0, .59, 0);
        const guard = beam(a.clone().add(guardCenter), b.clone().add(guardCenter), .96, .10, railing);
        guard.name = 'LeVecke · continuous rail collision';
        guard.scale.x += .19;
        guard.visible = false;
        guard.userData.walkBlocker = true;
        beam(a.clone().add(base), b.clone().add(base), finished ? 0.36 : 0.1, finished ? 0.22 : 0.14,
          finished ? stonePost : railing);
        if (finished) {
          const middle = new THREE.Vector3(0, 0.68, 0);
          beam(a.clone().add(middle), b.clone().add(middle), 0.057, 0.081, railing);
        }
        const horizontal = new THREE.Vector3(u - x, 0, v - z);
        const grade = (b.y - a.y) / horizontal.length();
        const inward = new THREE.Vector3(-side * sideX, 0, -side * sideZ);
        if (profile.piers) {
          const { spacing_m: step, lamp_every: every } = profile.piers;
          for (let k = Math.ceil((walked - .01) / step); k * step < walked + span - .01; k++) {
            const foot = a.clone().lerp(b, Math.max(0, k * step - walked) / span), tall = k % every === 0;
            addStonePier(foot, tall, profile.piers, k === 0 && new THREE.Vector3(x - u, 0, z - v).normalize());
            if (tall) lanternSpill(foot, horizontal, inward, grade);
          }
          continue;
        }
        const posts = Math.max(1, Math.round(a.distanceTo(b) / 2));
        for (let j = 0; j < posts; j++) {
          const foot = a.clone().lerp(b, j / posts);
          beam(foot, foot.clone().add(top), 0.075, 0.075, railing);
        }
        if (i === points.length - 1 && !continuousRail) {
          beam(b, b.clone().add(top), 0.075, 0.075, railing);
        }
      }
      walked += span;
    }
  }
  return { group, decks };
}
