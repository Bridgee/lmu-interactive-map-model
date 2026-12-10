// Architectural meshes can live under the building shell or in a separate
// site group with an explicit owner. Keep the surrounding scene out of the tint.
export function makeBuildingSelection(scene, buildings) {
  const parts = new Map();
  function collect(object, buildingId) {
    if (object.userData.garageSurface) return;
    const owner = object.userData.buildingOwnerId ?? object.userData.featureId;
    if (buildings.has(owner)) buildingId = owner;
    if (buildingId && object.isMesh && object.material) {
      if (!parts.has(buildingId)) parts.set(buildingId, []);
      parts.get(buildingId).push(object);
    }
    for (const child of object.children) collect(child, buildingId);
  }
  collect(scene);

  const originalMaterials = new Map();
  const highlights = new Map();
  let activeId;

  function tinted(original) {
    if (!original?.color || original.colorWrite === false || original.isShaderMaterial) return original;
    if (highlights.has(original)) return highlights.get(original);
    const material = original.clone();
    material.onBeforeCompile = (shader, renderer) => {
      original.onBeforeCompile.call(material, shader, renderer);
      // Tint the rendered surface, including texture and instanced colors.
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', [
        'outgoingLight = mix(outgoingLight, vec3(0.57, 0.17, 0.30), 0.32);',
        '#include <opaque_fragment>',
      ].join('\n'));
    };
    material.customProgramCacheKey = () => original.customProgramCacheKey() + '|building-selection';
    highlights.set(original, material);
    return material;
  }

  return {
    select(id) {
      if (activeId === id) return;
      for (const [mesh, material] of originalMaterials) mesh.material = material;
      originalMaterials.clear();
      for (const material of highlights.values()) material.dispose();
      highlights.clear();
      activeId = id;
      for (const mesh of parts.get(id) ?? []) {
        const { material } = mesh;
        originalMaterials.set(mesh, material);
        mesh.material = Array.isArray(material) ? material.map(tinted) : tinted(material);
      }
    },
    syncLighting() {
      for (const [original, highlighted] of highlights) {
        if (original.emissive) {
          highlighted.emissive.copy(original.emissive);
          highlighted.emissiveIntensity = original.emissiveIntensity;
        }
      }
    },
  };
}
