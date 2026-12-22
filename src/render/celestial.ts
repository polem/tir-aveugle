import * as THREE from 'three';
import { v } from './scratch';
import { canvasTexture, radial, sprite } from './textures';
import { noise } from './terrain';
import { smooth } from '../util';

const starPositions = [...Array(1600)].flatMap(() => v.setFromSphericalCoords(350, Math.acos(Math.random()), Math.random() * 7).toArray());
export const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3)),
  new THREE.PointsMaterial({ sizeAttenuation: false, toneMapped: false, fog: false }));
const glare = radial(256, [[0, '#fff'], [.165, '#fff'], [.19, 'rgba(255,255,255,.42)'], [.26, 'rgba(255,255,255,.2)'], [.4, 'rgba(255,255,255,.08)'], [.65, 'rgba(255,255,255,.02)'], [1, 'rgba(255,255,255,0)']]);
export const sun = sprite(glare, { depthWrite: false, blending: THREE.AdditiveBlending });
// A full moon: grey seas, bright-rimmed craters, a soft limb.
export const moonTex = canvasTexture(512, 512), moon = sprite(moonTex, { depthWrite: false });
export function paintMoon() {
  const ctx = moonTex.image.getContext('2d')!, img = ctx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const u = (x - 256) / 190, v = (y - 256) / 190, r = Math.hypot(u, v); if (r > 1.01) continue;
    const z = Math.sqrt(Math.max(1 - r * r, 0)), n = (k: number, seed: number) => noise.noise(u * k + seed, v * k, z * k), light = (238 - smooth(n(1.7, 3) + n(4, 8) * .35, .02, .4) * 66 + n(9, 1) * 16 + n(26, 4) * 10) * (.72 + .28 * z ** .6);
    img.data.set([light, light * .985, light * .95, 255 * smooth(1.01 - r, 0, .015)], (y * 512 + x) * 4);
  }
  ctx.putImageData(img, 0, 0); ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * 7, d = Math.sqrt(Math.random()) * 172, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, r = 2 + Math.random() ** 4 * 17, flat = Math.sqrt(1 - (d / 192) ** 2);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(flat, 1); ctx.fillStyle = 'rgba(70,72,84,.16)'; ctx.strokeStyle = 'rgba(255,255,250,.34)'; ctx.lineWidth = 1 + r * .12; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  moonTex.needsUpdate = true;
}
