// Plants: painted cards and blades on simple limbs. Each takes the normal of the crown it belongs to, on both faces, so a plant shades as one volume,
// and vertex colours that darken what lies deep inside.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lean } from './renderer';
import { canvasTexture } from './textures';
import { randFloat, smooth } from '../util';

const grey = (l: number) => `rgb(${l},${l},${l})`;
const leafCard = canvasTexture(256, 256, ctx => {
  for (let i = 0; i < 95; i++) {
    const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 98, l = 120 + i * 1.3 + randFloat(-20, 12), size = randFloat(17, 27);
    ctx.save(); ctx.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); ctx.rotate(a + randFloat(-1, 1));
    ctx.fillStyle = grey(l); ctx.beginPath(); ctx.moveTo(-size, 0); ctx.quadraticCurveTo(-size * .1, -size * .62, size, 0); ctx.quadraticCurveTo(-size * .1, size * .62, -size, 0); ctx.fill();
    ctx.strokeStyle = grey(l * .72); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-size, 0); ctx.lineTo(size * .8, 0); ctx.stroke(); ctx.restore();
  }
});
// A bough seen from above: twigs along a stem, needles along the twigs, dark towards the trunk.
const bough = (snow: boolean) => canvasTexture(512, 256, ctx => {
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = 6 + i * 10.4, side = i % 2 ? -1 : 1, reach = randFloat(84, 122) * (1 - (x / 520) ** 1.6), lean = randFloat(.5, .75), light = .45 + .55 * x / 480;
    for (let k = 0; k < reach; k += 3.2) for (const splay of [-1, 1]) {
      const l = randFloat(120, 250) * light, px = x + k * lean, py = 128 + side * k; ctx.strokeStyle = snow ? `rgb(${l * .42},${l * .62},${l * .56})` : grey(l); ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + randFloat(6, 13), py + splay * randFloat(4, 10)); ctx.stroke();
    }
    if (snow) for (let k = 0; k < reach * .8; k += 5) { ctx.fillStyle = `rgba(255,255,255,${randFloat(.75, 1)})`; ctx.beginPath(); ctx.ellipse(x + k * lean, 128 + side * k, randFloat(6, 12), randFloat(5, 9), .6 * side, 0, 7); ctx.fill(); }
  }
});
let needles: THREE.Texture | undefined;
const bambooCard = canvasTexture(256, 256, ctx => {
  for (let i = 0; i < 46; i++) {
    const x = randFloat(40, 216), y = randFloat(20, 150); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 2 + randFloat(-.9, .9)); ctx.fillStyle = grey(randFloat(120, 255));
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(32, -9, 84, 0); ctx.quadraticCurveTo(32, 9, 0, 0); ctx.fill(); ctx.restore();
  }
});
const frond = canvasTexture(128, 256, ctx => {
  for (let i = 0; i < 26; i++) {
    const y = 250 - i * 9.4, reach = 58 * Math.sin(Math.PI * (.16 + .84 * i / 26)) ** .8, l = 130 + i * 4;
    for (const side of [-1, 1]) { ctx.fillStyle = grey(l + randFloat(-15, 15)); ctx.beginPath(); ctx.moveTo(64, y); ctx.quadraticCurveTo(64 + side * reach * .5, y - 9, 64 + side * reach, y - 13); ctx.quadraticCurveTo(64 + side * reach * .5, y + 5, 64, y + 4); ctx.fill(); }
  }
  ctx.strokeStyle = '#777'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(64, 256); ctx.lineTo(64, 12); ctx.stroke();
});
export const bark = canvasTexture(128, 256, ctx => {
  ctx.fillStyle = '#8a8a8a'; ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 128, y = Math.random() * 256, tall = randFloat(14, 60), l = Math.random() < .55 ? randFloat(30, 80) : randFloat(150, 220); ctx.strokeStyle = `rgba(${l},${l},${l},.55)`; ctx.lineWidth = randFloat(1.5, 5);
    for (const dy of [-256, 0, 256]) { ctx.beginPath(); ctx.moveTo(x, y + dy); ctx.quadraticCurveTo(x + randFloat(-6, 6), y + dy + tall / 2, x, y + dy + tall); ctx.stroke(); }
  }
});
bark.wrapS = bark.wrapT = THREE.RepeatWrapping;

const facing = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => { for (let i = 0; i < geo.attributes.normal.count; i++) geo.attributes.normal.setXYZ(i, x, y, z); return geo; };
/** Paints a grey level per vertex, from its position. */
function tone(geo: THREE.BufferGeometry, level: (x: number, y: number, z: number) => number) {
  const { position } = geo.attributes, colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) colors.fill(level(position.getX(i), position.getY(i), position.getZ(i)), i * 3, i * 3 + 3);
  return geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
const card = (width: number, tall: number, at: THREE.Vector3, out: THREE.Vector3, level: number) =>
  tone(facing(new THREE.PlaneGeometry(width, tall).rotateZ(Math.random() * 7).rotateX(randFloat(-1, 1)).rotateY(Math.random() * 7).translate(at.x, at.y, at.z), out.x, out.y, out.z), () => level);
function crown(count: number, center: THREE.Vector3, reach: THREE.Vector3, size: number) {
  return [...Array(count)].map(() => {
    const out = new THREE.Vector3().randomDirection().multiplyScalar(randFloat(.5, 1)), at = out.clone().multiply(reach).add(center), level = .3 + .7 * smooth(out.y + out.length() * .7, -.2, 1.2); out.y += .35;
    return card(size, size, at, out.normalize(), level);
  });
}
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Point = [x: number, y: number, z: number];
const pole = (from: Point, to: Point, base: number, tip: number, sides = 8) => {
  const a = at(...from), span = at(...to).sub(a), geo = new THREE.CylinderGeometry(tip, base, span.length(), sides, 1, true), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(base * 6)), uv.getY(i) * span.length() / 1.6);
  return geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, span.clone().normalize())).translate(...a.addScaledVector(span, .5).toArray());
};
const roots = (radius: number) => [pole([0, -.5, 0], [0, .45, 0], radius * 1.9, radius * 1.05), ...[0, 1, 2, 3, 4].map(k => { const a = k * 1.26 + randFloat(-.3, .3); return pole([Math.cos(a) * radius * 3.4, -.25, Math.sin(a) * radius * 3.4], [Math.cos(a) * radius * .5, .55, Math.sin(a) * radius * .5], radius * .22, radius * .5, 5); })];
const wood = (parts: THREE.BufferGeometry[]) => tone(mergeGeometries(parts), (_, y) => .5 + .5 * smooth(y, -.3, 1.4));

const boughs = (tiers: number, from: number, wide: number) => mergeGeometries([...Array(tiers)].flatMap((_, tier) => {
  const up = tier / tiers, y = from + (7.1 - from) * up, reach = wide * (1 - up) ** .85 + .22, count = 8 - Math.floor(up * 4);
  return [...Array(count)].flatMap((_, k) => {
    const a = k * Math.PI * 2 / count + tier * .9 + randFloat(-.15, .15), long = reach * randFloat(.85, 1.12), droop = -.42 + up * .5;
    return [-.5, .5].map(tilt => tone(facing(new THREE.PlaneGeometry(long, long * .55 + .2, 2, 1).translate(long / 2, 0, 0).rotateX(-Math.PI / 2 + tilt).rotateZ(droop).rotateY(a).translate(0, y, 0), Math.cos(a) * .7, .7, -Math.sin(a) * .7),
      (x, _y, z) => (.45 + .55 * up) * (.45 + .55 * smooth(Math.hypot(x, z) / reach, .1, .9))));
  });
}));
const PINE = [pole([0, .3, 0], [0, 7.2, 0], .25, .04), ...roots(.24)];
// Models are about seven metres tall, feet on the origin.
export const TREES = {
  broad: () => ({
    wood: wood([...roots(.3), pole([0, .2, 0], [.15, 1.7, .1], .32, .24), pole([.15, 1.6, .1], [-.1, 3.4, 0], .25, .15), pole([.1, 1.8, .1], [1.5, 3.6, .5], .15, .06), pole([0, 2.2, 0], [-1.5, 3.9, -.4], .15, .06), pole([-.05, 2.8, 0], [.3, 4.6, -1.2], .12, .05), pole([-.1, 3.2, 0], [-.3, 5.2, .5], .13, .05)]),
    leaves: mergeGeometries([...crown(30, at(0, 5.1, 0), at(1.8, 1.2, 1.8), 1.6), ...crown(18, at(1.8, 4, .5), at(1.1, .75, 1.1), 1.35), ...crown(18, at(-1.8, 4.3, -.4), at(1.1, .75, 1.1), 1.35), ...crown(14, at(.3, 4.6, -1.7), at(1, .75, 1), 1.3), ...crown(12, at(-.4, 4.2, 1.6), at(1, .6, .9), 1.25)]), map: leafCard,
  }),
  pine: () => ({ wood: wood(PINE), leaves: boughs(15, 1.5, 2), map: needles ??= bough(false) }),
  // Old pines of the clearing: bare trunks below, boughs far above.
  tall: () => ({ wood: wood([...PINE, ...[...Array(7)].map((_, i) => { const a = i * 2.4, y = 1.5 + i * .28; return pole([0, y, 0], [Math.cos(a) * .7, y + .06, Math.sin(a) * .7], .035, .012, 4); })]), leaves: boughs(11, 3, 1.7), map: needles ??= bough(false) }),
  snowy: () => ({ wood: wood(PINE), leaves: boughs(15, 1.2, 2.1), map: bough(true) }),
  bamboo: () => ({
    wood: tone(mergeGeometries([...Array(9)].flatMap((_, i) => [new THREE.CylinderGeometry(.052, .055, 1, 5, 1, true).translate(0, i + .3, 0), new THREE.CylinderGeometry(.066, .066, .045, 5, 1, true).translate(0, i + .8, 0)])), (_, y) => .45 + .55 * smooth(y, 0, 5)),
    leaves: mergeGeometries([...Array(15)].map((_, i) => { const a = i * 2.4, y = 3.8 + i * .4, out = at(Math.cos(a) * .8, .5, Math.sin(a) * .8); return card(1.9, 1.5, at(Math.cos(a) * .55, y, Math.sin(a) * .55), out.normalize(), .55 + .03 * i); })), map: bambooCard,
  }),
};
export const fern = { map: frond, geo: mergeGeometries([...Array(9)].map((_, k) => {
  const a = k * .7 + randFloat(-.2, .2), long = randFloat(.8, 1.1), rise = randFloat(.45, .7), geo = new THREE.PlaneGeometry(.42, 1, 1, 5), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const v = pos.getY(i) + .5; pos.setXYZ(i, pos.getX(i), Math.sin(v * 2.3) * rise, v * long); }
  return tone(facing(geo.rotateY(a), Math.sin(a) * .4, .9, Math.cos(a) * .4), (x, _y, z) => .35 + .65 * Math.min(Math.hypot(x, z), 1));
})) };
// Curved blades, each narrowing to a point; the roots take the shade of the tuft.
const BLADES = lean ? 6 : 11;
export const tuft = mergeGeometries([...Array(BLADES)].map((_, k) => {
  const a = k * 2.4, r = Math.sqrt(k / BLADES) * .42, tall = randFloat(.55, 1.05), bend = randFloat(.12, .5), geo = new THREE.PlaneGeometry(lean ? .11 : .075, 1, 1, lean ? 2 : 3), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const v = pos.getY(i) + .5; pos.setXYZ(i, pos.getX(i) * (1 - v * .92), v * tall, v * v * bend); }
  geo.deleteAttribute('uv');
  return tone(facing(geo.rotateY(a + randFloat(-.6, .6)).translate(Math.cos(a) * r, 0, Math.sin(a) * r), 0, 1, 0), (_, y) => .22 + .78 * smooth(y, 0, .8));
}));
