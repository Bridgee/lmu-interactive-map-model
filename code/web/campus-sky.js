import * as THREE from './vendor/three/three.module.min.js';

function cloudTexture() {
  const size = 128;
  const bytes = new Uint8Array(size * size);
  let seed = 63597;
  for (const [gridSize, weight] of [[8, .48], [16, .30], [32, .15], [64, .07]]) {
    const grid = Float32Array.from({ length: gridSize ** 2 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
    const at = (x, y) => grid[(y % gridSize) * gridSize + (x % gridSize)];
    for (let y = 0; y < size; y++) {
      const v = y * gridSize / size;
      const j = Math.floor(v);
      const q = THREE.MathUtils.smoothstep(v - j, 0, 1);
      for (let x = 0; x < size; x++) {
        const u = x * gridSize / size;
        const i = Math.floor(u);
        const p = THREE.MathUtils.smoothstep(u - i, 0, 1);
        const top = THREE.MathUtils.lerp(at(i, j), at(i + 1, j), p);
        const bottom = THREE.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), p);
        bytes[y * size + x] += Math.round(255 * weight * THREE.MathUtils.lerp(top, bottom, q));
      }
    }
  }
  const texture = new THREE.DataTexture(bytes, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function makeCampusSky(scene) {
  const uniforms = {
    cloudPattern: { value: cloudTexture() },
    horizonColor: { value: new THREE.Color() },
    upperColor: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() },
    sunDirection: { value: new THREE.Vector3() },
    visibility: { value: 0 },
    cloudCover: { value: 0 },
    daylight: { value: 1 },
    wind: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: `
      varying vec3 viewDirection;
      void main() {
        viewDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 viewDirection;
      uniform sampler2D cloudPattern;
      uniform vec3 horizonColor, upperColor, sunColor, sunDirection;
      uniform float visibility, cloudCover, daylight, wind;
      void main() {
        vec3 d = normalize(viewDirection);
        vec3 sky = mix(horizonColor, upperColor, smoothstep(0.0, .85, d.y));
        float alignment = max(0.0, dot(d, sunDirection));
        float disc = smoothstep(.99992, .999985, alignment);
        float glow = pow(alignment, 48.0) * .22;
        sky += sunColor * (disc * 2.2 + glow) * visibility;
        vec2 uv = d.xz / (max(d.y, .06) + .21) * .235 + vec2(wind, wind * .32);
        float mass = texture2D(cloudPattern, uv).r;
        float threshold = mix(.75, .28, cloudCover);
        float clouds = smoothstep(threshold, threshold + .16, mass) * smoothstep(-.004, .17, d.y);
        vec3 cloudColor = mix(horizonColor * .67, vec3(.83, .87, .89), daylight * (.82 - cloudCover * .32));
        cloudColor += sunColor * glow * visibility;
        sky = mix(sky, cloudColor, clouds * min(1.0, cloudCover * 2.9));
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 18), material);
  sphere.frustumCulled = false;
  sphere.renderOrder = -10;
  const count = 460;
  const drops = Float32Array.from({ length: count * 3 }, () => Math.random());
  const positions = new THREE.BufferAttribute(new Float32Array(count * 6), 3);
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position', positions);
  const rain = new THREE.LineSegments(rainGeometry,
    new THREE.LineBasicMaterial({ color: 0xb6c9d8, transparent: true, opacity: .33, depthWrite: false }));
  rain.frustumCulled = false;
  sphere.visible = rain.visible = false;
  scene.add(sphere, rain);

  function update(light, walking) {
    sphere.visible = walking;
    uniforms.horizonColor.value.copy(light.skyColor);
    uniforms.upperColor.value.set(0x102338).lerp(new THREE.Color(0x659ace), light.daylightLevel)
      .lerp(light.skyColor, light.cloudiness * .77);
    uniforms.sunColor.value.set(light.elevation < 11 ? 0xffa35d : 0xffF4ce);
    uniforms.sunDirection.value.copy(light.sunDirection);
    uniforms.visibility.value = light.elevation > -1 ? light.directWeather : 0;
    uniforms.cloudCover.value = light.cloudiness;
    uniforms.daylight.value = light.daylightLevel;
    const intensity = light.rain ?? 0;
    rain.visible = walking && intensity > .02;
    rain.material.opacity = .17 + intensity * .18;
    rainGeometry.setDrawRange(0, Math.ceil(count * intensity) * 2);
  }

  function frame(camera, now) {
    if (!sphere.visible) return;
    sphere.position.copy(camera.position);
    const seconds = now / 1000;
    uniforms.wind.value = seconds * .002;
    if (!rain.visible) return;
    rain.position.copy(camera.position);
    const length = .24 + rain.material.opacity * .68;
    for (let i = 0; i < rainGeometry.drawRange.count / 2; i++) {
      const x = ((drops[i * 3] + seconds * .16) % 1 - .5) * 24;
      const z = (drops[i * 3 + 2] - .5) * 24;
      const y = (1 - (drops[i * 3 + 1] + seconds * .7) % 1) * 13 - 5;
      positions.setXYZ(i * 2, x, y, z);
      positions.setXYZ(i * 2 + 1, x - .20, y + length, z + .06);
    }
    positions.needsUpdate = true;
  }

  return { update, frame, get raining() { return rain.visible; } };
}
