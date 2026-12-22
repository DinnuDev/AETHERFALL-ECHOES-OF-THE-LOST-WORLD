import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader(), cache = new Map();
export const MODEL_BASE = `${import.meta.env?.BASE_URL ?? './'}models/`;

/** Load a character once; every use after that is a cheap skeleton clone. */
export function loadModel(name) {
  if (!cache.has(name)) cache.set(name, loader.loadAsync(`${MODEL_BASE}${name}.glb`).catch((e) => { cache.delete(name); throw new Error(`Could not load model "${name}": ${e.message || e}`); }));
  return cache.get(name);
}
export function instance(gltf, kit, details = {}) {
  const root = clone(gltf.scene), bones = {}, mats = {};
  root.traverse((o) => {
    if (o.isBone) { bones[o.name] = o; o.userData.rest = { p: o.position.clone(), q: o.quaternion.clone(), r: o.rotation.clone() }; }
    if (o.isMesh) { const n = o.material.name; mats[n] ||= kit.adopt(o.material, details[n]); o.material = mats[n]; o.castShadow = !['glow', 'energy', 'blade', 'core'].includes(n); o.receiveShadow = true; o.frustumCulled = false; }
  });
  return { root, bones, mats, animations: gltf.animations };
}
export function release(kit, inst) { for (const m of Object.values(inst.mats)) { m.dispose(); const i = kit.all.indexOf(m); if (i >= 0) kit.all.splice(i, 1); } inst.root.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose()); inst.root.removeFromParent(); }
