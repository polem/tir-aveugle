import * as THREE from 'three';
import { type Draw, bumpMaps, sprite } from '../render/textures';
import { GRAVITY, cycle, emit, softDot } from '../render/particles';
import { cam, scene } from '../render/renderer';
import { state } from '../state';
import { spinStep } from '../render/scratch';
import { height } from '../render/terrain';
import { envMap, groundBounce } from '../render/lighting';
import { PARTS, gainOf, photo, white } from '../render/surfaces';
import { model } from '../render/models';
import { armor, hullMat } from '../render/drones';
import { randFloat, smooth } from '../util';

const slugGeo = new THREE.CylinderGeometry(.035, 0, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, -.5);
const slugMat = new THREE.MeshBasicMaterial({ color: 0xffc680, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
export const slugs = [...Array(4)].map(() => {
  const slug = new THREE.Mesh(slugGeo, slugMat), head = sprite(softDot, { color: 0xffe2b0, depthWrite: false, blending: THREE.AdditiveBlending });
  head.scale.setScalar(.35); slug.add(head); slug.visible = slug.frustumCulled = false; scene.add(slug); return slug;
});
const nextSlug = cycle(slugs);
export function launch(from: THREE.Vector3, to: THREE.Vector3, onArrive?: (() => void) | null) {
  const slug = nextSlug();
  slug.position.copy(from); slug.lookAt(to); slug.userData = { onArrive, generation: state.generation, left: from.distanceTo(to), flown: 0 }; slug.visible = true;
}

export const scorches = [...Array(6)].map(() => {
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(.7, .7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDot, color: 0x0a0604, transparent: true, depthWrite: false, opacity: 0 }));
  scene.add(mark); return mark;
});
const nextScorch = cycle(scorches);
export function impact(point: THREE.Vector3) {
  const mark = nextScorch(); mark.position.copy(point).y += .025; mark.material.opacity = .85;
  // No air: dust and sparks fly on ballistic arcs instead of billowing.
  for (let i = 0; i < 6; i++) emit(point, { color: state.world.dust, size: .25, life: .9, grow: 2.5, gravity: 2, opacity: .5, spread: 1.2, lift: 1.6 });
  for (let i = 0; i < 8; i++) emit(point, { color: 0xffc680, size: .05, life: .45, gravity: GRAVITY, additive: true, spread: 3, lift: 2.5 });
}

// Debris and spent cells: ballistic, tumbling, bouncing on the terrain with friction, a puff of dust on first contact.
export interface Bit { position: THREE.Vector3; quaternion: THREE.Quaternion; velocity: THREE.Vector3; axis: THREE.Vector3; radius: number; size: number; rate: number; landed: boolean }
export const makeBit = (radius: number, body?: THREE.Object3D) => ({ position: body?.position ?? new THREE.Vector3(), quaternion: body?.quaternion ?? new THREE.Quaternion(), velocity: new THREE.Vector3(), axis: new THREE.Vector3(), radius, size: 1 } as Bit);
export function tumble(bit: Bit, dt: number) {
  bit.velocity.y -= GRAVITY * dt; bit.position.addScaledVector(bit.velocity, dt); bit.quaternion.premultiply(spinStep.setFromAxisAngle(bit.axis, bit.rate * dt));
  const floor = height(bit.position.x, bit.position.z) + bit.radius * bit.size;
  if (bit.position.y > floor) return;
  if (!bit.landed) { bit.landed = true; emit(bit.position, { color: state.world.dust, size: .15, life: .7, grow: 3, gravity: 2, opacity: .45, spread: .6, lift: .8 }); }
  bit.position.y = floor; bit.velocity.multiplyScalar(.65).y *= -.6; bit.rate *= .5;
}

export const darkMat = new THREE.MeshStandardMaterial({ envMap, color: 0x1b1d21, metalness: .5, roughness: .55, map: white, metalnessMap: white, roughnessMap: white, normalMap: armor.normal });
export const gunMat = new THREE.MeshStandardMaterial({ envMap, color: 0x50555e, metalness: .7, roughness: .8, map: white, metalnessMap: white, roughnessMap: armor.relief, normalMap: armor.normal });
// Worn plate steel for the weapon and the drone hulls, in every world and so loaded once and kept. The procedural maps above stay if it fails.
Promise.all(PARTS.deck.map(kind => photo('metal_plate_02', kind))).then(maps => {
  const gain = gainOf(maps[0].image), level = (gain.r + gain.g + gain.b) / 3;
  // The weapon's faces are a few centimetres wide: they read less than one plate of the tile, on copies sharing the upload.
  const close = maps.map(map => { const copy = map.clone(); copy.repeat.setScalar(.24); copy.needsUpdate = true; return copy; });
  maps[0].repeat.set(2, 1); maps[1].repeat.set(2, 1); maps[2]?.repeat.set(2, 1);
  for (const [metal, [map, normalMap, arm]] of [[hullMat, maps], [gunMat, close], [darkMat, close]] as const) {
    metal.map = map; metal.normalMap = normalMap; metal.normalScale.setScalar(.8); metal.color.multiplyScalar(level);
    if (arm) metal.roughnessMap = metal.metalnessMap = arm;
  }
}, () => {});
export const spentMat = new THREE.MeshStandardMaterial({ envMap, color: 0x3a3d44, metalness: .8, roughness: .4, emissive: 0xff5a1f, emissiveIntensity: .5 });
const cellGeo = new THREE.CylinderGeometry(.018, .018, .09, 12).rotateX(Math.PI / 2);
export const copperMat = new THREE.MeshStandardMaterial({ envMap, color: 0x9a4f2c, metalness: .85, roughness: .42, normalMap: armor.normal, normalScale: new THREE.Vector2(.25, .25) }), weaponMetals = [gunMat, darkMat, copperMat];
// The hand: creased leather, woven cloth, short fur.
const grained = (color: number, draw: Draw, relief: number) => { const { relief: map, normal: normalMap } = bumpMaps(256, relief, draw); return new THREE.MeshStandardMaterial({ color, roughness: 1, map, normalMap }); };
const strokes = (count: number, tall: number, wide: number, lean: number): Draw => ctx => {
  ctx.fillStyle = '#c0c0c0'; ctx.fillRect(0, 0, 256, 256); ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) { const x = Math.random() * 256, y = Math.random() * 256, l = randFloat(90, 255); ctx.strokeStyle = `rgba(${l},${l},${l},.5)`; ctx.lineWidth = wide; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + randFloat(-lean, lean), y + tall * randFloat(.5, 1)); ctx.stroke(); }
};
const weave: Draw = ctx => { for (let y = 0; y < 256; y += 8) for (let x = 0; x < 256; x += 8) { const l = ((x + y) / 8 % 2 ? 205 : 160) + randFloat(-28, 28); ctx.fillStyle = `rgb(${l},${l},${l})`; ctx.fillRect(x, y, 8, 8); } };
const gloveMat = grained(0x7c4a34, strokes(420, 26, 3, 26), .7), furMat = grained(0xa8602c, strokes(2400, 22, 2, 5), .9), sleeveMat = grained(0xb08458, weave, .8);
// Onpa's blaster in his gloved hand, pointing down -z with the grip at the origin: a steel breech, a glowing glass chamber,
// a copper barrel ending in a ring of light, and an energy cell under it.
export function makeWeapon() {
  const group = new THREE.Group(), recoil = new THREE.Group(), coil = new THREE.MeshStandardMaterial({ color: 0x3a1a04, emissive: 0xff8a26, roughness: .3 });
  const cell = new THREE.Mesh(cellGeo, coil), muzzle = new THREE.Object3D(); muzzle.position.set(0, .03, -.42);
  recoil.add(cell, muzzle, ...([['blaster_steel', gunMat], ['blaster_copper', copperMat], ['blaster_dark', darkMat], ['blaster_light', coil], ['hand_glove', gloveMat], ['hand_fur', furMat], ['hand_sleeve', sleeveMat]] as const).map(([part, material]) => new THREE.Mesh(model(part), material)));
  group.add(recoil);
  return { group, recoil, coil, cell, muzzle, age: 9, ejected: true };
}
export const casings = [...Array(6)].map(() => {
  const casing = new THREE.Mesh(cellGeo, spentMat); casing.visible = false; casing.castShadow = true;
  casing.userData = makeBit(.02, casing); scene.add(casing); return casing;
});
const nextCasing = cycle(casings);
export type Weapon = ReturnType<typeof makeWeapon>;
function eject(weapon: Weapon) {
  const casing = nextCasing(), u = casing.userData;
  weapon.cell.getWorldPosition(casing.position); weapon.group.getWorldQuaternion(casing.quaternion);
  u.velocity.set(randFloat(1.2, 1.8), randFloat(1.4, 2), randFloat(-.2, .4)).applyQuaternion(casing.quaternion); u.axis.randomDirection(); u.rate = randFloat(5, 12); u.landed = false; casing.visible = true;
  for (let i = 0; i < 3; i++) emit(casing.position, { color: 0xffffff, size: .06, life: .5, grow: 7, opacity: .22, spread: .25, push: u.velocity.clone().multiplyScalar(.4) });
}
// Timed to the shot sound: crack at 0, reload clunks at .28 and .4 s, charge whine from .5 to 1 s.
export function animateWeapon(weapon: Weapon, dt: number, dim: number) {
  const t = weapon.age += dt, kick = Math.exp(-t * 9) * Math.cos(t * 16), cycle = smooth(t, .28, .36) * (1 - smooth(t, .5, .95));
  weapon.recoil.position.z = .09 * kick; weapon.recoil.rotation.set(.2 * kick + .08 * cycle, 0, -.35 * cycle);
  weapon.coil.emissiveIntensity = (5 * Math.exp(-t * 6) + .08 + .45 * smooth(t, .5, 1)) * dim;
  weapon.cell.visible = t > .4; weapon.cell.position.set(0, -.062 - .06 * (1 - smooth(t, .4, .5)), -.12);
  if (t > .28 && !weapon.ejected) { weapon.ejected = true; eject(weapon); }
}

// The desktop weapon lives in its own scene drawn after a depth clear, so it never clips into cubes or the ground.
export const viewScene = new THREE.Scene(), holder = new THREE.Group(), view = makeWeapon();
// A faint warm light keeps the shaded side of the weapon readable.
export const viewFill = new THREE.DirectionalLight(0xffc89a), viewSun = new THREE.DirectionalLight(0xfff2dd), viewBounce = groundBounce(), VIEW_LIGHTS: [THREE.Light, number][] = [[viewSun, 9], [viewFill, 1.2], [viewBounce, 2.5]], viewFlash = new THREE.PointLight(0xffc680, 0, 3), flashLight = new THREE.PointLight(0xffc680, 0, 12);
viewFlash.position.z = .15; view.muzzle.add(viewFlash);
viewFill.position.set(-1, .6, 1); holder.add(view.group, viewFill, viewFill.target); viewScene.add(viewSun, viewBounce, holder); scene.add(flashLight); cam.userData.weapon = view; view.group.scale.setScalar(.8);
