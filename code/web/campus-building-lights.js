import * as THREE from './vendor/three/three.module.min.js';

// Modeled footprints from LMU Student Housing, plus the Jesuit residences.
const residences = new Set([
  'way/420829694', 'way/420829695', 'way/420829716', 'way/420829721',
  'way/420830506', 'way/420830996', 'way/420829713', 'way/1377073412',
  'way/420670216', 'way/420670244', 'way/420670286',
  'way/420830502', 'way/420829719', 'way/420830995',
  'relation/6252341', 'relation/6252342', 'relation/6252343',
  'way/420670736', 'way/420830640',
]);

export function campusLightLevels(hour, sunElevation, marineLayer = 0) {
  const dusk = 1 - THREE.MathUtils.smoothstep(sunElevation, -6, 2 + marineLayer * 2);
  return { outdoor: dusk, residential: dusk, evening: hour >= 12 && hour < 22 ? dusk : 0 };
}

export function registerWindowLights(scene) {
  const variants = new Map();
  const materials = new Set();

  scene.traverse((object) => {
    if (!object.isMesh) return;
    const replace = (material) => {
      if (!material?.userData?.windowLight) return material;
      let building = object;
      while (building && !building.userData.featureId) building = building.parent;
      const id = building?.userData.featureId;
      const role = material.userData.windowLight;
      const scope = role === 'evening' || role === 'residential' ? role : residences.has(id) ? 'residential' : 'evening';
      const key = id ?? scope;
      let finishes = variants.get(key);
      if (!finishes) variants.set(key, finishes = new Map());
      if (finishes.has(material)) return finishes.get(material);

      const glow = material.clone();
      const tone = Array.from(key).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5;
      glow.emissive.setHex(scope === 'residential' ? 0xffcb89 : 0xffe1b2);
      glow.emissiveIntensity = 0;
      glow.userData.nightGlow = scope;
      glow.userData.glowStrength = 0.26 + tone * 0.04;
      finishes.set(material, glow);
      materials.add(glow);
      return glow;
    };
    object.material = Array.isArray(object.material) ? object.material.map(replace) : replace(object.material);
  });

  return materials;
}
