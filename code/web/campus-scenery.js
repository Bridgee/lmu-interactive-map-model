import * as THREE from './vendor/three/three.module.min.js';

const EARTH_RADIUS_M = 6_371_000;
export const SCENERY_CAMERA_FAR = 120_000;

function includes([west, north, east, south], x, z) {
  return x >= west && x <= east && z >= north && z <= south;
}

function gridAxis(count, minimum, maximum, extra) {
  const axis = Array.from({ length: count }, (_, i) => THREE.MathUtils.lerp(minimum, maximum, i / (count - 1)));
  return [...new Set([...axis, ...extra.filter((value) => value > minimum && value < maximum)])].sort((a, b) => a - b);
}

function surfaceHeight(record, x, z) {
  const [west, north, east, south] = record.bounds_xz_m;
  const u = THREE.MathUtils.clamp((x - west) / (east - west), 0, 1) * (record.columns - 1);
  const v = THREE.MathUtils.clamp((z - north) / (south - north), 0, 1) * (record.rows - 1);
  const i = Math.min(Math.floor(u), record.columns - 2);
  const j = Math.min(Math.floor(v), record.rows - 2);
  const [a, b] = record.heights_m[j].slice(i, i + 2);
  const [c, d] = record.heights_m[j + 1].slice(i, i + 2);
  const above = THREE.MathUtils.lerp(a, b, u - i);
  const below = THREE.MathUtils.lerp(c, d, u - i);
  return THREE.MathUtils.lerp(above, below, v - j);
}

function terrainRing(record, inner, reference, fineHeight, blendWidth, seamStep = 0) {
  const [west, north, east, south] = record.bounds_xz_m;
  // Close vertices along the seam, so that no sky shows between this ring and the finer ground inside it
  const along = (from, to) => (seamStep ? Array.from({ length: Math.ceil((to - from) / seamStep) + 1 }, (_, i) => Math.min(to, from + i * seamStep)) : [from, to]);
  const xs = gridAxis(record.columns, west, east, along(inner[0], inner[2]));
  const zs = gridAxis(record.rows, north, south, along(inner[1], inner[3]));
  const positions = new Float32Array(xs.length * zs.length * 3);
  const uv = new Float32Array(xs.length * zs.length * 2);
  const indices = [];
  for (const [row, z] of zs.entries()) {
    for (const [column, x] of xs.entries()) {
      const index = row * xs.length + column;
      const nearestX = THREE.MathUtils.clamp(x, inner[0], inner[2]);
      const nearestZ = THREE.MathUtils.clamp(z, inner[1], inner[3]);
      const gap = Math.hypot(nearestX - x, nearestZ - z);
      const detailWeight = 1 - THREE.MathUtils.smoothstep(gap, 0, blendWidth);
      const absolute = surfaceHeight(record, x, z);
      const blended = detailWeight ? THREE.MathUtils.lerp(absolute, fineHeight(nearestX, nearestZ), detailWeight) : absolute;
      const bend = (x ** 2 + z ** 2) / (2 * EARTH_RADIUS_M);
      positions.set([x, blended - reference - bend, z], index * 3);
      uv.set([(x - west) / (east - west), 1 - (z - north) / (south - north)], index * 2);
      if (row === 0 || column === 0) continue;
      if (includes(inner, (x + xs[column - 1]) / 2, (z + zs[row - 1]) / 2)) continue;
      const a = index - xs.length - 1;
      indices.push(a, index - 1, a + 1, a + 1, index - 1, index);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.computeBoundingSphere();
  return geometry;
}

function textureCoords(record, x, z) {
  const [west, north, east, south] = record.bounds_xz_m;
  return [(x - west) / (east - west), 1 - (z - north) / (south - north)];
}

function boundaryMeasure(ring, x, z) {
  let inside = false;
  let distanceSquared = Infinity;
  for (let index = 1; index < ring.length; index++) {
    const [a, b] = ring[index - 1];
    const [c, d] = ring[index];
    if ((b > z) !== (d > z) && x < a + (z - b) * (c - a) / (d - b)) inside = !inside;
    const dx = c - a;
    const dz = d - b;
    const denominator = dx ** 2 + dz ** 2;
    if (!denominator) continue;
    const t = THREE.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / denominator, 0, 1);
    distanceSquared = Math.min(distanceSquared, (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2);
  }
  return inside ? 0 : Math.sqrt(distanceSquared);
}

function outsideSkin(ground, record, campus) {
  // Reuse the local DEM triangles so the transition cannot intersect the ground mesh.
  const geometry = (ground.wholeGeometry ?? ground.surface.geometry).clone();
  const position = geometry.attributes.position;
  const texture = new Float32Array(position.count * 2);
  const mask = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    texture.set(textureCoords(record, x, z), i * 2);
    mask[i] = THREE.MathUtils.smoothstep(boundaryMeasure(campus, x, z), 5, 22);
    position.setY(i, position.getY(i) + 0.045);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(texture, 2));
  geometry.setAttribute('weight', new THREE.BufferAttribute(mask, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function contextBuildingGeometry(buildings, record, ground) {
  const positions = [];
  const texture = [];
  const weights = [];
  const vector = ([x, z]) => new THREE.Vector2(x, z);
  const add = ([x, z], y, weight, coords) => {
    positions.push(x, y, z);
    texture.push(...coords);
    weights.push(weight);
  };
  for (const { outline_xz_m: outline, holes_xz_m: holes, height_m: height, anchor_xz_m: anchor } of buildings) {
    const rings = [outline, ...holes];
    const vertices = rings.flat();
    const roof = ground.heightAt(...anchor) + height;
    const roofTriangles = THREE.ShapeUtils.triangulateShape(outline.map(vector), holes.map((ring) => ring.map(vector)));
    for (const [a, b, c] of roofTriangles) {
      for (const i of [c, b, a]) add(vertices[i], roof, 1, textureCoords(record, ...vertices[i]));
    }
    const wallColor = textureCoords(record, ...anchor);
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const ay = Math.min(roof - 0.22, ground.heightAt(...a)) - 0.12;
        const by = Math.min(roof - 0.22, ground.heightAt(...b)) - 0.12;
        const facing = Math.abs(b[0] - a[0]) / Math.max(0.01, Math.hypot(b[0] - a[0], b[1] - a[1]));
        const shade = 0.42 + 0.10 * facing;
        for (const [point, height] of [[a, ay], [a, roof], [b, by], [b, by], [a, roof], [b, roof]]) {
          add(point, height, shade, wallColor);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(texture, 2));
  geometry.setAttribute('weight', new THREE.Float32BufferAttribute(weights, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

function buildStreetlights(records, localBounds, localHeight, nearbyHeight, reference, uniforms) {
  const positions = new Float32Array(records.length * 3);
  const warm = new Float32Array(records.length);
  records.forEach(([x, z, warmth], index) => {
    const local = includes(localBounds, x, z);
    const elevation = local ? localHeight(x, z) : nearbyHeight(x, z) - (x ** 2 + z ** 2) / (2 * EARTH_RADIUS_M);
    positions.set([x, elevation - reference + 8, z], index * 3);
    warm[index] = warmth;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('warm', new THREE.BufferAttribute(warm, 1));
  const material = new THREE.ShaderMaterial({
    uniforms,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float warm;
      varying float viewDistance;
      varying float warmth;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        warmth = warm;
        viewDistance = length(view.xyz);
        gl_PointSize = clamp(1560.0 / max(1.0, viewDistance), 1.4, 5.0);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      uniform float daylightLevel;
      uniform float cloudiness;
      uniform float marineLayer;
      varying float viewDistance;
      varying float warmth;
      void main() {
        float nucleus = 1.0 - smoothstep(0.08, 0.49, length(gl_PointCoord - vec2(0.5)));
        float night = 1.0 - smoothstep(0.015, 0.23, daylightLevel);
        float range = exp(-viewDistance / mix(mix(4300.0, 3200.0, cloudiness), 1050.0, marineLayer));
        vec3 bulb = mix(vec3(0.54, 0.64, 0.76), vec3(0.89, 0.54, 0.24), warmth);
        gl_FragColor = vec4(bulb, nucleus * range * night * 0.63);
        #include <colorspace_fragment>
      }
    `,
  });
  const fixtures = new THREE.Points(geometry, material);
  fixtures.name = 'Public Bureau of Street Lighting streetlight positions';
  fixtures.visible = false;
  fixtures.renderOrder = 3;
  return fixtures;
}

function scenerySurface(texture, uniforms, mode) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, raster: { value: texture } },
    toneMapped: false,
    defines: {
      ...(mode ? { VERTEX_WEIGHT: 1, [mode]: 1 } : {}),
      ...(uniforms.nightRaster.value ? { NIGHT_LIGHTS: 1 } : {}),
    },
    transparent: mode === 'TERRAIN_OVERLAY',
    depthWrite: mode !== 'TERRAIN_OVERLAY',
    side: mode === 'CONTEXT_BUILDINGS' ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: `
      varying vec2 texCoord;
      varying vec3 scenePosition;
      #ifdef VERTEX_WEIGHT
        attribute float weight;
        varying float surfaceWeight;
      #endif
      void main() {
        #ifdef VERTEX_WEIGHT
          surfaceWeight = weight;
        #endif
        texCoord = uv;
        scenePosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D raster;
      uniform vec3 skyColor;
      uniform float daylightLevel;
      uniform float cloudiness;
      uniform float horizonRange;
      uniform float marineLayer;
      uniform float groundReference;
      #ifdef NIGHT_LIGHTS
        uniform sampler2D nightRaster;
        uniform vec4 nightBounds;
      #endif
      varying vec2 texCoord;
      varying vec3 scenePosition;
      #ifdef VERTEX_WEIGHT
        varying float surfaceWeight;
      #endif
      void main() {
        vec4 aerial = texture2D(raster, texCoord);
        float distanceM = length(scenePosition.xz - cameraPosition.xz);
        vec3 sea = vec3(0.098, 0.199, 0.255);
        vec3 earth = mix(sea, aerial.rgb * 0.90, smoothstep(0.12, 0.85, aerial.a));
        #ifdef CONTEXT_BUILDINGS
          vec3 wall = mix(vec3(0.32, 0.295, 0.25), aerial.rgb, 0.34);
          earth = mix(wall * (0.73 + surfaceWeight * 0.19), aerial.rgb,
            smoothstep(0.55, 1.0, surfaceWeight));
        #endif
        float hazeDistance = mix(26500.0, 13700.0, cloudiness);
        float haze = (1.0 - exp(-distanceM / hazeDistance)) * 0.91;
        // Sample the low coastal layer along the sight line so high ridges retain some silhouette.
        float fromAltitude = cameraPosition.y + groundReference;
        float toAltitude = scenePosition.y + groundReference
          + dot(scenePosition.xz, scenePosition.xz) / 12742000.0;
        float lowAir = 0.0;
        for (int i = 0; i < 5; i++) {
          float altitude = mix(fromAltitude, toAltitude, (float(i) + 0.5) * 0.2);
          lowAir += 1.0 - smoothstep(65.0, 265.0, altitude);
        }
        float marineExtinction = exp(-distanceM * lowAir * 0.2 / 1950.0);
        float marineAmount = marineLayer * (1.0 - marineExtinction) * 0.97;
        haze = haze + (1.0 - haze) * marineAmount;
        vec3 terrain = earth * mix(vec3(0.105, 0.120, 0.180), vec3(1.0), daylightLevel);
        float edge = smoothstep(horizonRange, horizonRange * 1.45, distanceM);
        float visibility = clamp(max(haze, edge), 0.0, 1.0);
        vec3 result = mix(terrain, skyColor, visibility);
        #ifdef NIGHT_LIGHTS
          float darkness = 1.0 - smoothstep(0.015, 0.23, daylightLevel);
          if (darkness > 0.01) {
            vec2 observation = (scenePosition.xz - nightBounds.xy) / (nightBounds.zw - nightBounds.xy);
            float light = texture2D(nightRaster, vec2(observation.x, 1.0 - observation.y)).r;
            float radiance = pow(light, 2.4) * smoothstep(450.0, 1800.0, distanceM);
            radiance *= exp(-distanceM / mix(21000.0, 13500.0, cloudiness)) * (1.0 - edge);
            radiance *= mix(1.0, marineExtinction, marineLayer);
            result += darkness * radiance * vec3(0.082, 0.061, 0.038);
          }
        #endif
        float opacity = 1.0;
        #ifdef TERRAIN_OVERLAY
          opacity = surfaceWeight;
          if (opacity < 0.005) discard;
        #endif
        gl_FragColor = vec4(result, opacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

export async function loadCampusScenery(url, ground, bounds, origin, campus) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Walk scenery request returned ${response.status}`);
  const data = await response.json();
  if (data.schema_version !== 1 || data.origin_wgs84.join(',') !== origin.join(',')) {
    throw new Error('Walk scenery uses a different campus origin');
  }

  const tiles = [data.near, data.region];
  const loader = new THREE.TextureLoader();
  const loadTexture = (path) => loader.loadAsync(new URL(path, import.meta.url).href);
  const [textures, nightTexture] = await Promise.all([
    Promise.all(tiles.map(({ texture }) => loadTexture(texture))),
    data.night_lights ? loadTexture(data.night_lights.texture).catch(() => null) : null,
  ]);
  const uniforms = {
    skyColor: { value: new THREE.Color(0xd5e6f0) },
    daylightLevel: { value: 1 },
    cloudiness: { value: 0 },
    marineLayer: { value: 0 },
    groundReference: { value: ground.referenceElevation },
    horizonRange: { value: 52_000 },
    nightRaster: { value: nightTexture },
    nightBounds: { value: new THREE.Vector4(...data.region.bounds_xz_m) },
  };
  const group = new THREE.Group();
  group.name = 'USGS regional scenery and NAIP aerial texture';
  const localHeight = (x, z) => ground.heightAt(x, z) + ground.referenceElevation;
  const nearbyHeight = (x, z) => surfaceHeight(data.near, x, z);
  const innerBounds = [bounds, data.near.bounds_xz_m];
  const innerHeights = [localHeight, nearbyHeight];

  tiles.forEach((tile, index) => {
    const texture = textures[index];
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const geometry = terrainRing(tile, innerBounds[index], ground.referenceElevation,
      innerHeights[index], index === 0 ? 240 : 1600, index === 0 ? 8 : 0);
    const mesh = new THREE.Mesh(geometry, scenerySurface(texture, uniforms));
    mesh.name = index === 0 ? 'Westchester and Playa Vista vicinity' : 'Los Angeles basin and coastline';
    group.add(mesh);
  });
  if (campus?.length) {
    const overlay = new THREE.Mesh(outsideSkin(ground, data.near, campus),
      scenerySurface(textures[0], uniforms, 'TERRAIN_OVERLAY'));
    overlay.name = 'Aerial transition outside the campus outline';
    group.add(overlay);
  }
  if (data.context_buildings?.length) {
    const geometry = contextBuildingGeometry(data.context_buildings, data.near, ground);
    const buildings = new THREE.Mesh(geometry, scenerySurface(textures[0], uniforms, 'CONTEXT_BUILDINGS'));
    buildings.name = 'Nearby off-campus buildings from County GIS';
    group.add(buildings);
  }
  const streetlights = data.streetlights?.length
    ? buildStreetlights(data.streetlights, bounds, localHeight, nearbyHeight, ground.referenceElevation, uniforms) : null;
  if (streetlights) group.add(streetlights);
  return {
    group,
    nightLights: Boolean(nightTexture),
    streetlights: Boolean(streetlights),
    setAtmosphere({ skyColor, daylightLevel, cloudiness, marineLayer }) {
      uniforms.skyColor.value.copy(skyColor);
      uniforms.daylightLevel.value = daylightLevel;
      uniforms.cloudiness.value = cloudiness;
      uniforms.marineLayer.value = marineLayer;
      if (streetlights) streetlights.visible = daylightLevel < 0.23;
    },
  };
}
