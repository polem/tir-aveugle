import * as THREE from 'three';
import { type Bit, flashLight, launch, makeBit } from './weapon';
import { scene } from '../render/renderer';
import { CORNERS, DIAGONAL, carousel, hullMat, plateGeo } from '../render/drones';
import { canvasTexture, sprite } from '../render/textures';
import { state } from '../state';
import { text } from '../render/overlays';
import { AMBER, BONE, randFloat } from '../util';
import { GRAVITY, emit } from '../render/particles';
import { w } from '../render/scratch';
import { sfx } from '../audio/bank';

// A hit shatters the drone into its eight hull plates plus shards and hot fragments. One fixed pool: a second blast reuses it.
function makeDebris(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, radius: number) {
  const set = new THREE.InstancedMesh(geo, mat, count); set.visible = set.frustumCulled = false; set.castShadow = true;
  set.userData.bits = [...Array(count)].map(() => makeBit(radius));
  scene.add(set); return set;
}
export const hotMat = new THREE.MeshStandardMaterial({ color: 0x2a1404, emissive: 0xffb547 }), shardGeo = new THREE.TetrahedronGeometry(.07);
export const plates = makeDebris(plateGeo, hullMat, 8, .17), debris = [plates, makeDebris(shardGeo, hullMat, 14, .04), makeDebris(shardGeo, hotMat, 8, .04)];
export const shock = sprite(canvasTexture(128, 128, ctx => {
  ctx.strokeStyle = ctx.shadowColor = '#ffc680'; ctx.shadowBlur = 8; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(64, 64, 52, 0, 7); ctx.stroke();
}), { opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
scene.add(shock);
// The points rise above the drone; a combo adds its multiplier and turns the shock ring amber and larger.
export const popupTex = canvasTexture(256, 128), popup = sprite(popupTex, { opacity: 0, depthTest: false });
popup.renderOrder = 25; popup.scale.set(1, .5, 1); popup.visible = false; scene.add(popup);
export let ringScale = 1;
export function explode(center: THREE.Vector3, orientation: THREE.Quaternion, points = 0, streak = 0) {
  state.blastAge = state.flashAge = 0; flashLight.position.copy(center); shock.position.copy(center); state.hitStop = .06;
  shock.material.color.set(streak ? 0xffb547 : 0xffffff); ringScale = streak ? 1.6 : 1;
  const ctx = popupTex.image.getContext('2d'); ctx.clearRect(0, 0, 256, 128); ctx.textAlign = 'center';
  text(ctx, '+' + points, 128, 62, 54, BONE, 800); if (streak) text(ctx, '×' + (1 + .5 * streak), 128, 112, 36, AMBER, 800);
  popupTex.needsUpdate = true; popup.position.copy(center); state.popupAge = 0;
  emit(center, { color: 0xffe2b0, size: 1.8, life: .12, additive: true }); emit(center, { color: 0xff9a40, size: .7, life: .4, grow: 5, additive: true });
  debris.forEach(set => set.userData.bits.forEach((bit: Bit, i: number) => {
    bit.axis.randomDirection(); bit.rate = randFloat(3, 12); bit.landed = false; bit.quaternion.copy(orientation);
    if (set === plates) { bit.size = 1; bit.quaternion.setFromUnitVectors(DIAGONAL, w.copy(CORNERS[i]).normalize()).premultiply(orientation); bit.position.copy(CORNERS[i]).applyQuaternion(orientation); bit.velocity.copy(bit.position).normalize().multiplyScalar(randFloat(2, 4)); bit.position.add(center); }
    else { bit.size = randFloat(.5, 1.4); bit.velocity.randomDirection().multiplyScalar(randFloat(3, 7)); bit.position.copy(center); }
    bit.velocity.y += 1;
  }));
}

// One shared shield shell, attached to whichever wrong cube has just stopped a slug.
export const shieldMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { age: { value: 9 }, impact: { value: new THREE.Vector3() }, hex: { value: canvasTexture(96, 56, ctx => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 96, 56); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    [[0, 0], [96, 0], [0, 56], [96, 56], [48, 28]].forEach(([x, y]) => {
      ctx.beginPath(); [[32, 0], [16, 28], [-16, 28], [-32, 0], [-16, -28], [16, -28]].forEach(([dx, dy]) => ctx.lineTo(x + dx, y + dy)); ctx.closePath(); ctx.stroke();
    });
  }) } },
  vertexShader: 'varying vec3 vDir; varying vec2 vUv; void main() { vDir = normalize(position); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D hex; uniform vec3 impact; uniform float age; varying vec3 vDir; varying vec2 vUv;
    void main() {
      float angle = acos(clamp(dot(vDir, impact), -1., 1.)), ripple = exp(-pow((angle - age * 9.) * 5., 2.));
      float strength = (texture2D(hex, vUv * vec2(10., 5.)).r * .6 + .1 + ripple) * exp(-age * 5.) * (1. + 2. * exp(-angle * 3.));
      gl_FragColor = vec4(mix(vec3(.35, .85, 1.), vec3(1.), ripple) * strength, 1.);
    }`,
});
shieldMat.uniforms.hex.value.wrapS = shieldMat.uniforms.hex.value.wrapT = THREE.RepeatWrapping;
export const shield = new THREE.Mesh(new THREE.SphereGeometry(.64, 24, 16), shieldMat);
scene.add(shield);
export function deflect(cube: THREE.Object3D, point: THREE.Vector3, incoming: THREE.Vector3) {
  const bounce = incoming.clone().reflect(w.randomDirection().multiplyScalar(.6).sub(incoming).normalize());
  cube.add(shield); shieldMat.uniforms.impact.value.copy(cube.worldToLocal(w.copy(point))).normalize(); shieldMat.uniforms.age.value = 0;
  cube.userData.jolt = 0; cube.userData.push.copy(incoming).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -carousel.rotation.y);
  emit(point, { color: 0xbff4ff, size: .6, life: .1, additive: true });
  for (let i = 0; i < 10; i++) emit(point, { color: i % 2 ? 0xbff4ff : 0xffe2b0, size: .05, life: .5, gravity: GRAVITY, additive: true, spread: 2.5, push: bounce.clone().multiplyScalar(2) });
  launch(point, point.clone().addScaledVector(bounce, randFloat(5, 9))); sfx.deflect(point);
}
