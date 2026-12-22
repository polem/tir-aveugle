import * as THREE from 'three';
import { scene } from './renderer';
import { canvasTexture, sprite } from './textures';
import { ANISOTROPY } from './surfaces';
import { AMBER, BONE, BRUSH, FONT, SEAL } from '../util';
import { state } from '../state';

export const veil = new THREE.Mesh(new THREE.SphereGeometry(12, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0x02030a, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, fog: false }));
veil.renderOrder = 10; scene.add(veil);
export const ear = sprite(canvasTexture(256, 256, ctx => [40, 78, 116].forEach((r, i) => {
  ctx.strokeStyle = `rgba(159,227,255,${.9 - i * .3})`; ctx.lineWidth = 5 - i; ctx.beginPath(); ctx.arc(128, 128, r, 0, 7); ctx.stroke();
})), { opacity: 0, depthTest: false });
ear.renderOrder = 20; scene.add(ear);
// With the eyes closed, only an orientation grid shows through the veil: a polar floor grid fading with distance and a
// graduated horizon, its long tick on the starting direction. No cube, no scenery. Painted textures keep the lines crisp and glowing.
export const guide = (() => {
  const CYAN = 'rgba(159,227,255,', TAU = Math.PI * 2, group = new THREE.Group();
  const layer = (geo: THREE.BufferGeometry, map: THREE.Texture, place: (mesh: THREE.Mesh) => void) => {
    map.anisotropy = ANISOTROPY;
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    mesh.renderOrder = 15; mesh.frustumCulled = false; place(mesh); group.add(mesh);
  };
  const R = 8.5, floor = canvasTexture(1024, 1024, ctx => {
    const m = 512 / R; ctx.translate(512, 512); ctx.shadowColor = CYAN + '1)'; ctx.shadowBlur = 6; ctx.strokeStyle = CYAN + '1)';
    [1.5, 3, 4.5, 6, 7.5].forEach((r, i) => { ctx.lineWidth = i % 2 ? 1.2 : 2; ctx.beginPath(); ctx.arc(0, 0, r * m, 0, TAU); ctx.stroke(); });
    for (let k = 0; k < 72; k++) {
      const a = k * TAU / 72, major = k % 6 === 0, r0 = major ? 1 : 7.2;
      ctx.lineWidth = k === 0 ? 2.5 : major ? 1.4 : 1; ctx.beginPath();
      ctx.moveTo(Math.sin(a) * r0 * m, -Math.cos(a) * r0 * m); ctx.lineTo(Math.sin(a) * 7.8 * m, -Math.cos(a) * 7.8 * m); ctx.stroke();
    }
        ctx.globalCompositeOperation = 'destination-in'; ctx.shadowBlur = 0;
    const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 512); fade.addColorStop(.15, 'rgba(255,255,255,0)'); fade.addColorStop(.4, '#fff'); fade.addColorStop(.6, 'rgba(255,255,255,.7)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fade; ctx.fillRect(-512, -512, 1024, 1024);
  });
  layer(new THREE.CircleGeometry(R, 96), floor, mesh => { mesh.rotation.x = -Math.PI / 2; mesh.position.y = .01; });
  // Canvas x runs clockwise from the starting direction; the mirrored repeat turns the cylinder's counter-clockwise u around.
  const W = 4096, H = 160, band = canvasTexture(W, H, ctx => {
    ctx.shadowColor = CYAN + '1)'; ctx.shadowBlur = 8; ctx.fillStyle = CYAN + '1)';
    ctx.fillRect(0, 98, W, 3);
    for (let k = 0; k < 72; k++) {
      const x = k * W / 72, h = k === 0 ? 70 : k % 18 === 0 ? 44 : k % 6 === 0 ? 26 : 12, w = k % 6 === 0 ? 4 : 2;
      ctx.fillRect(x - w / 2, 99 - h / 2, w, h); if (k === 0) ctx.fillRect(W - w / 2, 99 - h / 2, w, h);
    }
  });
  band.wrapS = THREE.RepeatWrapping; band.repeat.x = -1;
  layer(new THREE.CylinderGeometry(9, 9, 1.2, 128, 1, true, Math.PI), band, mesh => mesh.position.y = 1.6 + 1.2 * (.5 - 99 / H));
  group.visible = false; scene.add(group);
  return group;
})();

export function plate(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height); ctx.beginPath();
  ([[28, 3], [width - 3, 3], [width - 3, height - 28], [width - 28, height - 3], [3, height - 3], [3, 28]] satisfies [number, number][]).forEach(c => ctx.lineTo(...c)); ctx.closePath();
  ctx.fillStyle = 'rgba(6,6,8,.82)'; ctx.fill(); ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center'; ctx.strokeStyle = ctx.fillStyle = SEAL; ctx.beginPath(); ctx.roundRect(width - 66, 20, 44, 44, 6); ctx.stroke(); ctx.font = `700 32px ${FONT}`; ctx.fillText('音', width - 44, 53);
}
export function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, color = BONE, weight = 400, font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color; ctx.fillText(str, x, y, ctx.canvas.width - 60);
}

export const panelTex = canvasTexture(640, 400), panelCtx = panelTex.image.getContext('2d')!;
export const panel = sprite(panelTex);
panel.position.set(0, 3.3, -4); panel.scale.set(3.2, 2, 1); scene.add(panel);

// The clock has its own small texture so the big panel is not re-uploaded every second in VR.
export const clockTex = canvasTexture(256, 64), clockCtx = clockTex.image.getContext('2d')!, clockFace = sprite(clockTex);
clockFace.position.set(0, 3.01, -3.98); clockFace.scale.set(1.28, .32, 1); scene.add(clockFace);

const bannerTex = canvasTexture(768, 256), bannerCtx = bannerTex.image.getContext('2d')!;
export const banner = sprite(bannerTex, { depthTest: false });
banner.renderOrder = 30; banner.scale.set(1.8, .6, 1); banner.visible = false; scene.add(banner);
export function announce(over: string, title: string, sub: string) {
  plate(bannerCtx); text(bannerCtx, over, 384, 62, 30); text(bannerCtx, title, 384, 150, 84, AMBER, 400, BRUSH); text(bannerCtx, sub, 384, 212, 30);
  bannerTex.needsUpdate = true; state.bannerTime = 3;
}
