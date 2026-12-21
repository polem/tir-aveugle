import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { clamp, smooth } from '../util';
import { state } from '../state';
import { WORLDS } from '../config/worlds';
import { tint, w } from './scratch';

export const noise = new ImprovedNoise();
export const CRATERS = [[38, -30, 9], [-45, 12, 12], [10, 52, 7], [-28, -48, 6], [60, 35, 14]];
export function terrain(x: number, z: number) {
  const r = Math.hypot(x, z);
  let h = 1.5 + Math.sin(x * .05 + Math.sin(z * .03) * 2) * 2.2 + Math.sin(z * .08 + x * .02) * 1.2 + noise.noise(x * .035, z * .035, 0) * 3 + noise.noise(x * .15, z * .15, 7) * .5
    + smooth(r, 60, 150) * Math.abs(Math.sin(x * .021 + 1) * Math.cos(z * .024)) * 24;
  for (const [cx, cz, size] of CRATERS) { const d = Math.hypot(x - cx, z - cz) / size; h += size * (.25 * Math.min(d * d - 1, 0) + .1 * Math.exp(-((d - 1) ** 2) * 30)); }
  // Level around the player so the lowest cubes are never buried.
  return h * smooth(r, 9, 30);
}
export const height = (x: number, z: number) => terrain(x, z) * state.world.relief;
// The grid is squeezed towards the player: fine triangles nearby, coarse ones at the horizon.
export const groundGeo = new THREE.PlaneGeometry(2, 2, 180, 180).rotateX(-Math.PI / 2), groundPos = groundGeo.attributes.position, groundUvs: number[] = [], groundMix: number[] = [];
for (let i = 0; i < groundPos.count; i++) {
  const u = groundPos.getX(i), v = groundPos.getZ(i), spread = 150 * Math.max(Math.abs(u), Math.abs(v)) ** .8, x = u * spread, z = v * spread;
  groundPos.setXYZ(i, x, terrain(x, z), z); groundUvs.push(x / 300, z / 300);
  let ejecta = 0;
  for (const [cx, cz, size] of CRATERS) {
    const d = Math.hypot(x - cx, z - cz) / size;
    if (d > .9 && d < 2.5) ejecta = Math.max(ejecta, (1 - (d - .9) / 1.6) * (.5 + .5 * Math.sin(Math.atan2(z - cz, x - cx) * 11 + size)));
  }
  groundMix.push(clamp(.5 + noise.noise(x * .05, z * .05, 3) * .9, 0, 1), ejecta * .7);
}
groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(groundPos.count * 3, 3)); groundGeo.setAttribute('uv', new THREE.Float32BufferAttribute(groundUvs, 2));
groundGeo.computeVertexNormals();
// The shadow map only covers the play area, so dune and crater shadows further out are baked into the vertex colours, once per world.
// The rays march through a 2 m height field: evaluating the terrain itself for seven suns would stall the load.
const FIELD = 271, field = Float32Array.from({ length: FIELD * FIELD }, (_, i) => terrain(i % FIELD * 2 - 270, Math.floor(i / FIELD) * 2 - 270));
function fieldHeight(x: number, z: number) {
  const fx = x / 2 + 135, fz = z / 2 + 135, ix = Math.floor(fx), iz = Math.floor(fz), a = fx - ix, b = fz - iz, k = iz * FIELD + ix;
  return (field[k] * (1 - a) + field[k + 1] * a) * (1 - b) + (field[k + FIELD] * (1 - a) + field[k + FIELD + 1] * a) * b;
}
WORLDS.forEach(world => {
  const { relief } = world;
  w.set(...world.sun.dir).normalize();
  world.lit = Uint8Array.from({ length: groundPos.count }, (_, i) => {
    const x = groundPos.getX(i), y = groundPos.getY(i) * relief, z = groundPos.getZ(i);
    if (Math.hypot(x, z) > 16) for (let t = 4; t < 120; t *= 1.25) if (fieldHeight(x + w.x * t, z + w.z * t) * relief > y + w.y * t + .15) return 0;
    return 1;
  });
});
export function paintGround() {
  const colors = groundGeo.attributes.color, [base, dark, ejecta] = state.world.ground.map(color => new THREE.Color(color));
  for (let i = 0; i < colors.count; i++) {
    tint.copy(base).lerp(dark, groundMix[i * 2]).lerp(ejecta, groundMix[i * 2 + 1]).multiply(state.world.skin!.soil.gain).multiplyScalar(state.world.lit![i]);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  colors.needsUpdate = true;
}
