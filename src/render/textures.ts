import * as THREE from 'three';
import { normal } from './scratch';

export function canvasTexture(width, height, draw, colorSpace = THREE.SRGBColorSpace, options) {
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  const t = new THREE.CanvasTexture(c); t.colorSpace = colorSpace; draw?.(c.getContext('2d', options)); return t;
}
export const radial = (size, stops) => canvasTexture(size, size, ctx => {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(stop => g.addColorStop(...stop)); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
});
export const sprite = (map, opts) => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, toneMapped: false, fog: false, ...opts }));

export function bumpMaps(size, strength, draw) {
  const relief = canvasTexture(size, size, draw, THREE.NoColorSpace, { willReadFrequently: true }), src = relief.image.getContext('2d').getImageData(0, 0, size, size).data, out = new ImageData(size, size);
  const at = (x, y) => src[((y + size) % size * size + (x + size) % size) * 4];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    normal.set((at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y + 1) - at(x, y - 1)) * strength, 255).normalize().multiplyScalar(127).addScalar(128);
    const i = (y * size + x) * 4; out.data[i] = normal.x; out.data[i + 1] = normal.y; out.data[i + 2] = normal.z; out.data[i + 3] = 255;
  }
  const maps = { relief, normal: canvasTexture(size, size, ctx => ctx.putImageData(out, 0, 0), THREE.NoColorSpace) };
  Object.values(maps).forEach(t => t.wrapS = t.wrapT = THREE.RepeatWrapping);
  return maps;
}
