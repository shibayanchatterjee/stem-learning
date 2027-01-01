import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Blender pipeline: export a model from Blender as glTF binary (.glb), put it
// in /public/models/, then swap a procedural model for it, e.g.
//
//   const pip = await loadModel('models/pip.glb');
//   this.root.add(pip.scene);
//   const mixer = new THREE.AnimationMixer(pip.scene);
//   mixer.clipAction(pip.animations[0]).play();   // update with mixer.update(dt)
//
// Everything in the app is procedural today, so nothing calls this yet.

const loader = new GLTFLoader();
const cache = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();

export function loadModel(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  if (!cache.has(url)) {
    cache.set(
      url,
      loader.loadAsync(import.meta.env.BASE_URL + url).then((gltf) => {
        gltf.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        return { scene: gltf.scene, animations: gltf.animations };
      }),
    );
  }
  // Each caller gets its own copy so the same model can appear many times.
  return cache.get(url)!.then(({ scene, animations }) => ({ scene: scene.clone(true), animations }));
}
