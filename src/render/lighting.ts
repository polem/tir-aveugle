import * as THREE from 'three';
import { renderer } from './renderer';
import { canvasTexture } from './textures';
import { WORLDS } from '../config/worlds';
import { tint } from './scratch';

// One sun casts the shadows; the fill is a hemisphere light, the sky's colour from above and what bounces off the ground from below.
// Nothing else is lit by the surroundings: only the metals pay for an environment map, prefiltered once per world so a level change renders nothing.
export const SUN = new THREE.Vector3();
export const sunLight = new THREE.DirectionalLight(); sunLight.castShadow = true;
Object.assign(sunLight.shadow.camera, { left: -18, right: 18, near: 1, far: 120 }); sunLight.shadow.bias = -.0004; sunLight.shadow.normalBias = .02;
const pmrem = new THREE.PMREMGenerator(renderer), horizon = canvasTexture(256, 128);
WORLDS.forEach(world => {
  const ctx = horizon.image.getContext('2d')!;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 128); ctx.fillStyle = tint.set(world.bounce[0]).getStyle(); ctx.fillRect(0, 66, 256, 62);
  horizon.needsUpdate = true; world.envMap = pmrem.fromEquirectangular(horizon).texture;
});
pmrem.dispose(); horizon.dispose();
export const envMap = WORLDS[0].envMap!, groundBounce = () => new THREE.HemisphereLight(0x000000);
