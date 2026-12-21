import * as THREE from 'three';
import { canvasTexture } from './textures';
import { time } from './scenery';
import { PHOTOS } from './surfaces';
import { state } from '../state';
import { paintPlanet } from './celestial';
import { scene } from './renderer';
import { backdrop } from './land';
import type { SkyKind, World } from '../config/worlds';

const skyTex = canvasTexture(2, 256), sky = new THREE.Mesh(new THREE.SphereGeometry(390, 24, 12), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
skyTex.generateMipmaps = false; skyTex.minFilter = THREE.LinearFilter; sky.renderOrder = -1; sky.frustumCulled = false;
const SKIES: Record<SkyKind, string> = { cumulus: 'kloofendal_48d_partly_cloudy', overcast: 'kloofendal_overcast' }, skies: Partial<Record<SkyKind, Promise<THREE.Texture>>> = {};
const cloud = { map: { value: null as THREE.Texture | null }, color: { value: new THREE.Color() }, cover: { value: 0 }, turn: { value: 0 }, mirror: { value: 0 } };
sky.material.onBeforeCompile = shader => {
  Object.assign(shader.uniforms, { clouds: cloud.map, cloudColor: cloud.color, cloudCover: cloud.cover, cloudTurn: cloud.turn, cloudMirror: cloud.mirror, time });
  shader.fragmentShader = 'uniform sampler2D clouds; uniform vec3 cloudColor; uniform float cloudCover, cloudTurn, cloudMirror, time;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    float up = mix(vMapUv.y - .5, abs(vMapUv.y - .5), cloudMirror);
    float veil = texture2D(clouds, vec2(vMapUv.x + cloudTurn + time * .0004, up * 2.)).r * smoothstep(0., .05, up);
    diffuseColor.rgb = mix(diffuseColor.rgb, cloudColor, veil * cloudCover);`);
};
const skyMask = (kind: SkyKind) => skies[kind] ??= new THREE.TextureLoader().loadAsync(`${PHOTOS}sky/${SKIES[kind]}_mask.jpg`).then(map => { map.wrapS = THREE.RepeatWrapping; return map; });
skyMask('overcast').then(map => { state.eddies = map.image; if (state.world?.body) paintPlanet(state.world.body); }, () => {});
export function paintClouds([kind, color, cover, turn]: World['clouds']) {
  cloud.cover.value = 0; cloud.color.value.set(color); cloud.turn.value = turn; cloud.mirror.value = state.world.land === false ? 1 : 0;
  skyMask(kind).then(map => { if (state.world.clouds[0] !== kind) return; cloud.map.value = map; cloud.cover.value = cover; }, () => {});
}
export function paintSky(stops: World['sky']) {
  const ctx = skyTex.image.getContext('2d')!, g = ctx.createLinearGradient(0, 0, 0, 256);
  stops.forEach(stop => g.addColorStop(...stop)); ctx.fillStyle = g; ctx.fillRect(0, 0, 2, 256); skyTex.needsUpdate = true;
}
// The fog object stays for airless worlds too, at zero density: adding or removing it would recompile every material.
scene.fog = new THREE.FogExp2(0xffffff); backdrop.add(sky);
