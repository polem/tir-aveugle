import * as THREE from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { cam, lean, maxRatio, renderer, scene } from './renderer';
import { viewScene } from '../game/weapon';
import { time } from './scenery';

// Dynamic resolution: the pixel ratio drops while frames run late and climbs back once they are comfortably on time. A lone hitch, such as a shader linking, is no reason to.
export let pixelRatio = maxRatio, slowFor = 0, fastFor = 0, film: EffectComposer | undefined;
export function pace(dt: number) {
  if (renderer.xr.isPresenting) return;
  slowFor = dt > 1 / 45 ? slowFor + Math.min(dt, .1) : 0; fastFor = dt < 1 / 58 ? fastFor + dt : 0;
  const next = slowFor > .5 ? Math.max(pixelRatio - .25, .75) : fastFor > 4 ? Math.min(pixelRatio + .25, maxRatio) : pixelRatio;
  if (next !== pixelRatio) { pixelRatio = next; slowFor = fastFor = 0; renderer.setPixelRatio(pixelRatio); film?.setPixelRatio(pixelRatio); }
}
addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); film?.setSize(innerWidth, innerHeight);
});
// Desktop only: bloom on what burns brightest, then a lens's falloff, fringes and grain. Phones and the Quest draw straight to the screen.
// Tone mapping is folded into the grade, and SMAA replaces MSAA: a multisampled half-float target cost twice the whole frame.
export const weaponPass = new RenderPass(viewScene, cam), grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, time },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    void main() {
      vec2 off = vUv - .5; float edge = dot(off, off);
      vec3 color = vec3(texture2D(tDiffuse, vUv - off * edge * .004).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + off * edge * .004).b);
      color = sRGBTransferOETF(vec4(ACESFilmicToneMapping(color), 1.)).rgb * (1. - smoothstep(.12, .7, edge) * .42);
      color += (fract(sin(dot(vUv * 1e3 + fract(time * 7.), vec2(12.9898, 78.233))) * 43758.5453) - .5) * .035;
      gl_FragColor = vec4(color, 1.);
    }`,
});
grade.material.toneMapped = false;
weaponPass.clear = false; weaponPass.clearDepth = true;
if (!lean) {
  film = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * pixelRatio, innerHeight * pixelRatio, { type: THREE.HalfFloatType }));
  film.setPixelRatio(pixelRatio); film.setSize(innerWidth, innerHeight);
  [new RenderPass(scene, cam), weaponPass, new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .35, .5, .88), grade, new SMAAPass(innerWidth, innerHeight)].forEach(pass => film!.addPass(pass));
}
