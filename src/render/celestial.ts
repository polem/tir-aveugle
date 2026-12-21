import * as THREE from 'three';
import { normal, v, w } from './scratch';
import { canvasTexture, radial, sprite } from './textures';
import { noise } from './terrain';
import { state } from '../state';
import { SUN } from './lighting';
import type { Body } from '../config/worlds';

const starPositions = [...Array(1600)].flatMap(() => v.setFromSphericalCoords(350, Math.acos(Math.random()), Math.random() * 7).toArray());
export const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3)),
  new THREE.PointsMaterial({ sizeAttenuation: false, toneMapped: false, fog: false }));
const glare = radial(128, [[0, '#fff'], [.18, '#fff'], [.2, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']]);
export const [sun, twin] = [0, 1].map(() => sprite(glare, { depthWrite: false, blending: THREE.AdditiveBlending }));
export const planetTex = canvasTexture(512, 512), planet = sprite(planetTex, { depthWrite: false });
export function paintPlanet({ at, bands, rings, clouds, daylit }: Body) {
  const ctx = planetTex.image.getContext('2d')!, band = (from: number, to: number) => {
    [.5, .9, .3, 1, .75, .2, .6].forEach((alpha, i) => { ctx.globalAlpha = alpha; ctx.beginPath(); ctx.ellipse(256, 256, 226 + i * 4, 30.5 + i * .55, -.3, from, to); ctx.stroke(); });
    ctx.globalAlpha = 1;
  };
  ctx.clearRect(0, 0, 512, 512); ctx.lineWidth = 3; if (rings) { ctx.strokeStyle = rings; band(0, 7); }
  ctx.save(); ctx.beginPath(); ctx.arc(256, 256, 180, 0, 7); ctx.clip();
  // The bands flow and curl, then take the eddies of a photographed overcast, squashed into the planet's latitudes.
  const flat = Object.assign(document.createElement('canvas'), { width: 360, height: 360 }), flatCtx = flat.getContext('2d')!;
  bands.forEach((color, i) => { flatCtx.fillStyle = color; flatCtx.fillRect(0, i * 45, 360, 45); });
  const still = flatCtx.getImageData(0, 0, 360, 360), flowed = flatCtx.createImageData(360, 360);
  for (let y = 0; y < 360; y++) for (let x = 0; x < 360; x++) {
    const sy = Math.min(359, Math.max(0, Math.round(y + 16 * noise.noise(x / 60, y / 26, 3) + 5 * noise.noise(x / 22, y / 10, 5)))), from = (sy * 360 + x) * 4, to = (y * 360 + x) * 4;
    for (let c = 0; c < 4; c++) flowed.data[to + c] = still.data[from + c];
  }
  flatCtx.putImageData(flowed, 0, 0);
  if (state.eddies) { flatCtx.globalCompositeOperation = 'soft-light'; for (let i = 0; i < 3; i++) flatCtx.drawImage(state.eddies, i * 300, 0, 724, 256, 0, i * 120, 360, 120); }
  ctx.filter = 'blur(.8px)'; ctx.drawImage(flat, 76, 76); ctx.filter = 'none';
  const limb = ctx.createRadialGradient(256, 256, 90, 256, 256, 181);
  limb.addColorStop(0, 'rgba(0,0,0,0)'); limb.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = limb; ctx.fillRect(0, 0, 512, 512);
  if (clouds) { ctx.fillStyle = clouds; for (let i = 0; i < 46; i++) { ctx.beginPath(); ctx.ellipse(Math.random() * 512, 76 + Math.random() * 360, 14 + Math.random() * 50, 4 + Math.random() * 9, Math.random() - .5, 0, 7); ctx.fill(); } }
  // The night side is a dark disc slid away from the sun, as the sun and the planet stand in the sky.
  w.set(...at).normalize(); v.set(0, 1, 0).cross(w).normalize(); normal.crossVectors(w, v);
  const x = -SUN.dot(v), y = SUN.dot(normal), slide = (60 + 170 * (1 - SUN.dot(w))) / (Math.hypot(x, y) || 1);
  ctx.fillStyle = '#030305'; ctx.globalCompositeOperation = daylit ? 'destination-out' : 'source-over';
  ctx.beginPath(); ctx.arc(256 - x * slide, 256 + y * slide, 215, 0, 7); ctx.fill(); ctx.restore();
  if (rings) band(0, Math.PI);
  planetTex.needsUpdate = true;
}
