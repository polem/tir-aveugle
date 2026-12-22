import * as THREE from 'three';
import { bumpMaps, canvasTexture } from './textures';
import { lean, renderer } from './renderer';
import { tint } from './scratch';
import type { Part, Surface, World } from '../config/worlds';

export const grain = canvasTexture(256, 256, ctx => {
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { ctx.fillStyle = `rgba(48,48,48,${Math.random() * .5})`; ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
});
export const regolith = bumpMaps(512, 2.5, ctx => {
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2500; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 1.5 + Math.random() ** 4 * 22, pit = Math.random() < .3;
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      if (x + dx + r < 0 || x + dx - r > 512 || y + dy + r < 0 || y + dy - r > 512) continue;
      const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      g.addColorStop(0, pit ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.4)'); g.addColorStop(.8, pit ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g; ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
}).normal;
grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
export const ANISOTROPY = Math.min(renderer.capabilities.getMaxAnisotropy(), lean ? 4 : 8);
grain.anisotropy = ANISOTROPY; if (!lean) regolith.anisotropy = ANISOTROPY;

// Surfaces: photo-scanned maps fetched on a world's first visit. Until they land, and if they never do, the procedural grain stands in.
// gain is the inverse of a colour map's mean: palette colours are multiplied by it, so a photo brings its grain and the world keeps its own colours.
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!; probe.canvas.width = probe.canvas.height = 8;
export function gainOf(image: CanvasImageSource) {
  probe.drawImage(image, 0, 0, 8, 8);
  const px = probe.getImageData(0, 0, 8, 8).data, mean = new THREE.Color(0);
  for (let i = 0; i < px.length; i += 4) mean.add(tint.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace));
  return mean.setRGB(64 / mean.r, 64 / mean.g, 64 / mean.b);
}
export const white = canvasTexture(1, 1, ctx => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1, 1); }, THREE.NoColorSpace);
export const PLAIN: Surface = { map: grain, normalMap: regolith, arm: white, gain: gainOf(grain.image) };
export const PHOTOS = 'textures/', photos: Record<string, Promise<THREE.Texture>> = {};
export const photo = (slug: string, kind: string) => photos[slug + kind] ??= new THREE.ImageLoader().loadAsync(`${PHOTOS}${slug}/${slug}_${kind}_${lean ? 512 : '1k'}.jpg`).then(image => {
  const map = new THREE.Texture(image);
  map.colorSpace = kind === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.needsUpdate = true;
  // Anisotropic filtering multiplies the fetches: lean devices pay for it on the colour map only.
  if (kind === 'diff' || !lean) map.anisotropy = ANISOTROPY;
  return map;
});
// arm packs occlusion, roughness and metalness in the channels three.js reads them from.
// The ground fills nearly half of every frame: lean devices shade it with its colour map alone.
export const PARTS: Record<Part, string[]> = lean ? { soil: ['diff'], stone: ['diff'], deck: ['diff', 'nor_gl'] } : { soil: ['diff', 'nor_gl', 'arm'], stone: ['diff', 'nor_gl'], deck: ['diff', 'nor_gl', 'arm'] };
export const photosOf = (world: World | undefined) => Object.values(world?.skin ?? {}).flatMap(part => part === PLAIN ? [] : [part.map, part.normalMap, part.arm]);

// World-space triplanar mapping for meshes without usable UVs: rocks and crags share one texel density whatever their scale.
// The tile size is a uniform, so materials that differ only by it share one program.
export const cap = { color: { value: new THREE.Color() }, amount: { value: 0 }, high: { value: 0 } };
// Desktop reads the sides again seven times larger, so that no tile shows on a cliff.
const side = (axes: string) => lean ? `texture2D(map, vTri.${axes}).rgb` : `mix(texture2D(map, vTri.${axes}).rgb, texture2D(map, vTri.${axes} * .14).rgb, .5)`;
export function triplanar<M extends THREE.Material>(material: M, size: number, share = 1) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { triSize: { value: size }, capColor: cap.color, capAmount: cap.amount, capHigh: cap.high, capShare: { value: share } });
    shader.vertexShader = 'uniform float triSize;\nvarying vec3 vTri;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 triPos = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        triPos = instanceMatrix * triPos;
      #endif
      vTri = (modelMatrix * triPos).xyz / triSize;`);
    shader.fragmentShader = 'uniform vec3 capColor; uniform float triSize, capAmount, capHigh, capShare; varying vec3 vTri;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      #ifdef FLAT_SHADED
        vec3 triW = cross(dFdx(vTri), dFdy(vTri));
      #else
        vec3 triW = inverseTransformDirection(vNormal, viewMatrix);
      #endif
      float triUp = normalize(triW).y + capHigh * smoothstep(4., 60., vTri.y * triSize);
      triW = pow(abs(normalize(triW)), vec3(4.)); triW /= triW.x + triW.y + triW.z;
      diffuseColor.rgb *= ${side('zy')} * triW.x + texture2D(map, vTri.xz).rgb * triW.y + ${side('xy')} * triW.z;
      // Moss, snow or leaves lie on what faces up, along an edge broken by the stone's own relief.
      float grit = dot(texture2D(map, vTri.xz * .5).rgb, vec3(.33));
      diffuseColor.rgb = mix(diffuseColor.rgb, capColor * (.6 + grit), min(capAmount * 1.2, 1.) * capShare * smoothstep(.65 - .5 * capAmount, 1. - .5 * capAmount, triUp + (grit - .4) * .8));`).replace('#include <normal_fragment_maps>', `
      #ifdef USE_NORMALMAP
        vec3 triN = inverseTransformDirection(normal, viewMatrix);
        vec3 triX = texture2D(normalMap, vTri.zy).xyz * 2. - 1., triY = texture2D(normalMap, vTri.xz).xyz * 2. - 1., triZ = texture2D(normalMap, vTri.xy).xyz * 2. - 1.;
        triX = vec3(triX.xy * normalScale + triN.zy, abs(triX.z) * triN.x); triY = vec3(triY.xy * normalScale + triN.xz, abs(triY.z) * triN.y); triZ = vec3(triZ.xy * normalScale + triN.xy, abs(triZ.z) * triN.z);
        normal = normalize((viewMatrix * vec4(triX.zyx * triW.x + triY.xzy * triW.y + triZ.xyz * triW.z, 0.)).xyz);
      #endif`);
  };
  material.customProgramCacheKey = () => 'triplanar'; return material;
}
export const rocky = (world: World, material: THREE.MeshStandardMaterial, size = world.stone[1]) => { (world.stones ??= []).push([material, material.color.clone()]); return triplanar(material, size); };
