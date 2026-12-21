import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sprite } from '../render/textures';
import { GRAVITY, cycle, emit, softDot } from '../render/particles';
import { cam, scene } from '../render/renderer';
import { state } from '../state';
import { spinStep } from '../render/scratch';
import { height } from '../render/terrain';
import { envMap, groundBounce } from '../render/lighting';
import { PARTS, gainOf, photo, white } from '../render/surfaces';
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
const box = (width: number, height: number, depth: number, x: number, y: number, z: number, tilt = 0) => new THREE.BoxGeometry(width, height, depth).rotateX(tilt).translate(x, y, z);
const tube = (radius: number, length: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(radius, radius, length, 12).rotateX(Math.PI / 2).translate(x, y, z);
const cellGeo = tube(.018, .09, 0, 0, 0);
// Railgun pointing down -z with the grip at the origin: receiver, twin rails wrapped in coils, scope, stock and an energy cell under the fore-end.
export function makeWeapon() {
  const group = new THREE.Group(), recoil = new THREE.Group(), coil = new THREE.MeshStandardMaterial({ color: 0x2a1404, emissive: 0xffb547, roughness: .4 });
  const cell = new THREE.Mesh(cellGeo, coil), muzzle = new THREE.Object3D(); muzzle.position.set(0, .012, -.72);
  recoil.add(cell, muzzle,
    new THREE.Mesh(mergeGeometries([box(.07, .09, .34, 0, 0, -.02), box(.014, .034, .5, -.024, .012, -.44), box(.014, .034, .5, .024, .012, -.44), box(.05, .02, .22, 0, .056, -.02),
      tube(.022, .16, 0, .088, -.02), box(.085, .052, .06, 0, .012, -.24), box(.085, .052, .04, 0, .012, -.67)]), gunMat),
    new THREE.Mesh(mergeGeometries([box(.04, .11, .05, 0, -.09, .08, .3), box(.055, .075, .2, 0, -.012, .25), box(.06, .05, .16, 0, -.06, -.12), box(.09, .014, .1, 0, 0, -.02), tube(.026, .03, 0, .088, -.11)]), darkMat),
    new THREE.Mesh(mergeGeometries([...[0, 1, 2, 3, 4].map(i => new THREE.TorusGeometry(.04, .008, 6, 16).translate(0, .012, -.32 - i * .07)), box(.012, .012, .46, 0, .012, -.44)]), coil));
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
  weapon.cell.visible = t > .4; weapon.cell.position.set(0, -.105 - .06 * (1 - smooth(t, .4, .5)), -.12);
  if (t > .28 && !weapon.ejected) { weapon.ejected = true; eject(weapon); }
}

// The desktop weapon lives in its own scene drawn after a depth clear, so it never clips into cubes or the ground.
export const viewScene = new THREE.Scene(), holder = new THREE.Group(), view = makeWeapon();
// A faint visor glow keeps the shaded side of the weapon readable.
export const viewFill = new THREE.DirectionalLight(0x9fe3ff), viewSun = new THREE.DirectionalLight(0xfff2dd), viewBounce = groundBounce(), VIEW_LIGHTS: [THREE.Light, number][] = [[viewSun, 9], [viewFill, 1.2], [viewBounce, 2.5]], viewFlash = new THREE.PointLight(0xffc680, 0, 3), flashLight = new THREE.PointLight(0xffc680, 0, 12);
viewFlash.position.z = .15; view.muzzle.add(viewFlash);
viewFill.position.set(-1, .6, 1); holder.add(view.group, viewFill, viewFill.target); viewScene.add(viewSun, viewBounce, holder); scene.add(flashLight); cam.userData.weapon = view; view.group.scale.setScalar(.8);
