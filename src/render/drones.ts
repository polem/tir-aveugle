import * as THREE from 'three';
import { backdrop } from './land';
import { model } from './models';
import { bumpMaps, radial } from './textures';
import { randFloat } from '../util';
import { envMap } from './lighting';
import { white } from './surfaces';
import { state } from '../state';
import { v } from './scratch';

export const carousel = new THREE.Group(); backdrop.add(carousel);
export const armor = bumpMaps(512, 5, ctx => {
  ctx.scale(2, 2); ctx.fillStyle = '#909090'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) { ctx.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},.05)`; ctx.fillRect(0, y, 256, 1); }
  ctx.strokeStyle = ctx.fillStyle = '#303030'; ctx.lineWidth = 5; ctx.strokeRect(34, 34, 188, 188);
  for (let i = 0; i < 5; i++) ctx.fillRect(70, 150 + i * 12, 116, 5);
  [52, 204].forEach(x => [52, 204].forEach(y => { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }));
  ctx.fillStyle = '#c8c8c8'; ctx.fillRect(70, 62, 116, 60);
  // Handling wear: dull blotches and bright hairline scratches.
  for (let i = 0; i < 50; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = randFloat(8, 40), g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},.1)`); g.addColorStop(1, 'rgba(128,128,128,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = .4; ctx.beginPath();
  for (let i = 0; i < 90; i++) { const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 7, l = randFloat(4, 30); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }
  ctx.stroke();
});
// Lathe-turned finish for the drone hulls: streaks along the latitudes vary the roughness, a few scratches cross them.
const brushed = bumpMaps(512, .8, ctx => {
  ctx.fillStyle = '#8c8c8c'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, length = 30 + Math.random() ** 2 * 300;
    ctx.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .12})`; ctx.fillRect(x, y, length, 1); ctx.fillRect(x - 512, y, length, 1);
  }
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = .6; ctx.beginPath();
  for (let i = 0; i < 40; i++) { const x = Math.random() * 512, y = Math.random() * 512, a = randFloat(.3, 2.8), l = randFloat(10, 60); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }
  ctx.stroke();
});
Object.values(brushed).forEach(map => map.repeat.set(3, 2));
// Training drones: dark riveted plates, a core glowing through the seam at the equator and one round red eye.
const HULL = .34;
export const hullMat = new THREE.MeshStandardMaterial({ envMap, color: 0x5a6068, metalness: .75, roughness: .6, map: white, metalnessMap: white, roughnessMap: brushed.relief, normalMap: brushed.normal, normalScale: new THREE.Vector2(.35, .35), emissive: 0x16110f, side: THREE.DoubleSide });
// A partial sphere keeps the UVs of the whole one.
function hullCap(from: number, to: number, segments = 32, sweep = Math.PI * 2) {
  const geo = new THREE.SphereGeometry(HULL, segments, 12, 0, sweep, from, to - from), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sweep / (Math.PI * 2), 1 - (from + (1 - uv.getY(i)) * (to - from)) / Math.PI);
  return geo;
}
const droneGeo = model('drone_hull'), coreGeo = model('drone_core'), pupilGeo = model('drone_pupil'), pupilMat = new THREE.MeshBasicMaterial({ color: 0xffd8c8, toneMapped: false });
// A hit breaks the hull into its eight octants.
export const DIAGONAL = new THREE.Vector3(-1, 1, 1).normalize(), plateGeo = hullCap(0, Math.PI / 2, 6, Math.PI / 2).translate(.17, -.17, -.17);
export const CORNERS = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => new THREE.Vector3(x, y, z).multiplyScalar(.17))));
export const underglow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  map: radial(128, [[0, 'rgba(255,255,255,.5)'], [.55, 'rgba(255,255,255,.12)'], [.8, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]) }), 12);
underglow.frustumCulled = false; underglow.position.y = .03; backdrop.add(underglow);
export let cubes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
export function buildCubes(layout: THREE.Vector3[]) {
  // The cores' materials hold no GPU resource of their own: disposing the last one would only delete their program, to be linked again right away.
  cubes.forEach(c => carousel.remove(c));
  carousel.rotation.y = 0;
  cubes = layout.map(p => {
    const c = new THREE.Mesh(droneGeo, hullMat), core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ toneMapped: false }));
    c.castShadow = c.receiveShadow = true; c.userData = { gone: 9, jolt: 9, home: p, push: new THREE.Vector3() }; c.add(core, new THREE.Mesh(pupilGeo, pupilMat)); c.position.copy(p); carousel.add(c); return c;
  });
}
export function targetPosition() { return cubes[state.target].getWorldPosition(v); }
