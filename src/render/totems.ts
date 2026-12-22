import * as THREE from 'three';
import { backdrop, rockGeos, rockMat, totemMat } from './land';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { model } from './models';
import { height } from './terrain';
import { state } from '../state';
import { HITS_PER_LEVEL, bearing } from '../config/levels';

// One per hit to land, around the player beyond the drones: each hit lights the next.
const totems = [...Array(HITS_PER_LEVEL)].map((_, i) => {
  const mesh = new THREE.Mesh(model('totem_stone'), totemMat), light = new THREE.Mesh(model('totem_light'), new THREE.MeshStandardMaterial({ color: 0x080604, emissive: 0xff8a26, emissiveIntensity: 0 }));
  const a = bearing(i);
  mesh.position.set(Math.sin(a) * 11, 0, -Math.cos(a) * 11); mesh.receiveShadow = true; mesh.add(light);
  const footing = new THREE.Mesh(mergeGeometries([...Array(7)].map((_, k) => {
    const b = k * .9 + i, size = .26 + (k * 37 + i * 11) % 7 * .045;
    return rockGeos[k % 3].clone().scale(size, size * .8, size).rotateY(b * 3).translate(Math.sin(b) * .85, .04, Math.cos(b) * .62);
  })), rockMat);
  footing.receiveShadow = true; mesh.add(footing); backdrop.add(mesh); return { mesh, light };
});
export function plantTotems() {
  totems.forEach(({ mesh }) => { mesh.position.y = height(mesh.position.x, mesh.position.z) - .1; mesh.lookAt(0, mesh.position.y, 0); });
}
export function lightTotems(dt: number) {
  totems.forEach(({ light: { material } }, i) => material.emissiveIntensity += ((i < state.hits && !state.finished ? 3.2 : 0) - material.emissiveIntensity) * Math.min(dt * 5, 1));
}
