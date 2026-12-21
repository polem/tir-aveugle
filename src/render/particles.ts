import * as THREE from 'three';
import { radial } from './textures';
import { scene } from './renderer';

export const GRAVITY = 6, SLUG_SPEED = 70;
export const cycle = items => { let i = 0; return () => items[i++ % items.length]; };
export const softDot = radial(64, [[0, '#fff'], [1, 'rgba(255,255,255,0)']]);
// All particles share one instanced draw. Premultiplied output lets additive sparks and alpha-blended dust mix in it.
export const particles = [...Array(64)].map(() => ({ position: new THREE.Vector3(), velocity: new THREE.Vector3(), color: new THREE.Color(), age: 1, life: 0 }));
const sparkGeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
export const sparkAt = new THREE.InstancedBufferAttribute(new Float32Array(particles.length * 4), 4), sparkTint = new THREE.InstancedBufferAttribute(new Float32Array(particles.length * 4), 4);
sparkGeo.setAttribute('at', sparkAt); sparkGeo.setAttribute('tint', sparkTint);
export const sparks = new THREE.Mesh(sparkGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: softDot } },
  vertexShader: `attribute vec4 at, tint; varying vec4 vTint; varying vec2 vUv;
    void main() { vTint = tint; vUv = uv; vec4 mv = modelViewMatrix * vec4(at.xyz, 1.); mv.xy += position.xy * at.w; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: 'uniform sampler2D map; varying vec4 vTint; varying vec2 vUv; void main() { gl_FragColor = vTint * texture2D(map, vUv).a; }',
}));
sparks.frustumCulled = false; scene.add(sparks);
const nextParticle = cycle(particles);
export function emit(position, { color, size, life, grow = 0, gravity = 0, additive = false, opacity = 1, spread = 0, lift = 0, push }) {
  const p = nextParticle();
  p.velocity.randomDirection().multiplyScalar(spread); p.velocity.y = Math.abs(p.velocity.y) + lift;
  if (push) p.velocity.add(push);
  p.position.copy(position); p.color.set(color).convertLinearToSRGB(); Object.assign(p, { size, life, grow, gravity, opacity, additive, age: 0 });
}
