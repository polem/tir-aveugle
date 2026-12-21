import * as THREE from 'three';
import { normal } from './scratch';

export type Draw = (ctx: CanvasRenderingContext2D) => void;
/** A canvas-backed texture; its image is the canvas, so it can be repainted and flagged needsUpdate. */
export type PaintedTexture = THREE.CanvasTexture & { image: HTMLCanvasElement };
export function canvasTexture(width: number, height: number, draw?: Draw, colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace, options?: CanvasRenderingContext2DSettings): PaintedTexture {
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  const t = new THREE.CanvasTexture(c) as PaintedTexture; t.colorSpace = colorSpace; draw?.(c.getContext('2d', options)!); return t;
}
export const radial = (size: number, stops: [offset: number, color: string][]) => canvasTexture(size, size, ctx => {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([offset, color]) => g.addColorStop(offset, color)); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
});
export const sprite = (map: THREE.Texture, opts?: THREE.SpriteMaterialParameters) => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, toneMapped: false, fog: false, ...opts }));

export function bumpMaps(size: number, strength: number, draw: Draw) {
  const relief = canvasTexture(size, size, draw, THREE.NoColorSpace, { willReadFrequently: true }), src = relief.image.getContext('2d')!.getImageData(0, 0, size, size).data, out = new ImageData(size, size);
  const at = (x: number, y: number) => src[((y + size) % size * size + (x + size) % size) * 4];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    normal.set((at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y + 1) - at(x, y - 1)) * strength, 255).normalize().multiplyScalar(127).addScalar(128);
    const i = (y * size + x) * 4; out.data[i] = normal.x; out.data[i + 1] = normal.y; out.data[i + 2] = normal.z; out.data[i + 3] = 255;
  }
  const maps = { relief, normal: canvasTexture(size, size, ctx => ctx.putImageData(out, 0, 0), THREE.NoColorSpace) };
  Object.values(maps).forEach(t => t.wrapS = t.wrapT = THREE.RepeatWrapping);
  return maps;
}
