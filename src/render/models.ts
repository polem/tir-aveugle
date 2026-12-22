import type * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Every prop, modelled in Blender by models/build.py.
const parts: Record<string, THREE.BufferGeometry> = {};
export async function loadModels() {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('models/props.glb');
  scene.traverse(part => { if ((part as THREE.Mesh).isMesh) parts[part.name] = (part as THREE.Mesh).geometry; });
}
export const model = (name: string) => parts[name];
