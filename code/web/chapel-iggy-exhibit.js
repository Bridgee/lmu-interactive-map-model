import * as THREE from './vendor/three/three.module.min.js';

export function chapelIggyExhibit(scene, terrain, exhibit, onProgress) {
  const group = new THREE.Group();
  group.name = exhibit.name;
  group.userData.featureId = exhibit.id;
  scene.add(group);
  // The figures stand on the landing between the two flights of the front steps.
  const ground = (x, z) => exhibit.standing_elevation_m === undefined
    ? terrain.heightAt(x, z) + .025 : exhibit.standing_elevation_m - terrain.referenceElevation + .004;
  let requested = false;
  let loaded = 0;
  let unavailable = 0;
  let away = null;

  async function loadFigures() {
    const { GLTFLoader } = await import('./vendor/three/GLTFLoader.js');
    const loader = new GLTFLoader();
    const figures = exhibit.figures.values();
    async function loadRow() {
      for (const record of figures) {
        try {
          const { scene: model, animations } = await loader.loadAsync(new URL('../../' + record.asset + '?v=' + record.sha256.slice(0, 12), import.meta.url).href);
          const pose = animations.find(({ name }) => name === 'Archive pose');
          if (pose) {
            const mixer = new THREE.AnimationMixer(model);
            mixer.clipAction(pose).play();
            mixer.update(0);
          }
          model.rotation.y = THREE.MathUtils.degToRad(record.heading_degrees);
          model.updateMatrixWorld(true);
          model.traverse((mesh) => {
            if (!mesh.isMesh) return;
            if (mesh.isSkinnedMesh) mesh.skeleton.update();
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          });
          const bounds = new THREE.Box3().setFromObject(model, true);
          if (bounds.isEmpty()) throw new Error('Empty exhibit model');
          const center = bounds.getCenter(new THREE.Vector3());
          const [x, z] = record.xz_m;
          model.position.set(x - center.x, ground(x, z) - bounds.min.y, z - center.z);
          model.name = record.name;
          model.userData = { ...model.userData, featureId: record.id, asset: record.asset, source: exhibit.source_url };
          // The archive pose is static in the campus scene. The archive retains
          // all animation clips for the standalone viewer.
          model.visible = record.id !== away;
          group.add(model);
          loaded++;
        } catch (error) {
          unavailable++;
          console.warn('Unable to load Iggy exhibit figure', record.id, error);
        }
        onProgress(loaded, unavailable);
      }
    }
    await Promise.all([loadRow(), loadRow()]);
  }

  return {
    // The figure that walks with the visitor leaves its place on the steps.
    setAway(id) {
      if (id === away) return false;
      away = id;
      for (const model of group.children) model.visible = model.userData.featureId !== away;
      return true;
    },
    loadNear(point) {
      const [x, z] = exhibit.center_xz_m;
      if (requested || Math.hypot(point.x - x, point.z - z) > 145) return;
      requested = true;
      onProgress(0, 0);
      loadFigures().catch((error) => {
        console.warn('Unable to load the Iggy exhibit viewer', error);
        onProgress(0, exhibit.figures.length);
      });
    },
  };
}
