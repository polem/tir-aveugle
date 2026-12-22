import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARTS, PLAIN, gainOf, grain, photo, regolith, triplanar, white } from './surfaces';
import { state } from '../state';
import { coarse, lean, scene } from './renderer';
import { groundGeo, noise, paintGround, terrain } from './terrain';
import { tint, w } from './scratch';
import { groundBounce, sunLight } from './lighting';
import { planet, stars, sun } from './celestial';
import type { Part, World } from '../config/worlds';

export function skin(world: World) {
  if (world.skin) return;
  world.skin = { soil: PLAIN, stone: PLAIN, deck: PLAIN };
  for (const part of Object.keys(PARTS) as Part[]) if (world[part]) Promise.all(PARTS[part].map(kind => photo(world[part]![0], kind)))
    // A failed download leaves the procedural surface in place.
    .then(([map, normalMap, arm = white]) => { world.skin![part] = { map, normalMap, arm, gain: gainOf(map.image) }; dress(world); }, () => {});
}
// A world's own materials are dressed even while it waits off screen, so that its shaders can be linked ahead; the shared ground and rocks follow the world on screen.
export function dress(of: World) {
  const { soil, stone, deck } = of.skin!, { material } = ground, { deckMat } = of;
  for (const [rocks, color] of [...of === state.world ? [[rockMat, new THREE.Color(of.rock)] as const, [totemMat, new THREE.Color(of.rock).lerp(TIMBER, .7)] as const] : [], ...of.stones ?? []]) {
    rocks.map = stone.map; if (!lean) rocks.normalMap = stone.normalMap!; rocks.color.copy(color).multiply(stone.gain);
  }
  if (of === state.world) {
    material.map = soil.map; if (!lean) { material.normalMap = soil.normalMap!; material.roughnessMap = material.aoMap = soil.arm; }
    [soil.map, soil.normalMap, soil.arm].forEach(map => map?.repeat.setScalar(300 / (state.world.soil?.[1] ?? 3)));
    paintGround();
  }
  if (deckMat) { deckMat.map = deck.map; deckMat.normalMap = deck.normalMap!; deckMat.roughnessMap = deckMat.aoMap = deck.arm; deckMat.color.set(of.rock).multiplyScalar((deck.gain.r + deck.gain.g + deck.gain.b) / 3); }
}

export const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 1, ...lean ? {} : { normalMap: regolith, roughnessMap: white, aoMap: white } }));
// The map is read again at an eighth of the scale and takes over with distance, where the tile would otherwise show.
if (!lean) ground.material.onBeforeCompile = shader => shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
  'diffuseColor *= mix(texture2D(map, vMapUv), texture2D(map, vMapUv * .125), smoothstep(6., 70., length(vViewPosition)) * .9);');
ground.receiveShadow = true;

// Survey markings as thin geometry rather than a big transparent disc, which cost a full-screen blend for a few lines.
export const pad = new THREE.Mesh(mergeGeometries([new THREE.RingGeometry(1.2, 1.3, 48), new THREE.RingGeometry(7.31, 7.37, 96),
  ...[...Array(24)].map((_, i) => { const from = i % 6 ? 7.03 : 6.4; return new THREE.PlaneGeometry(7.34 - from, .06).translate((7.34 + from) / 2, 0, 0).rotateZ(i * Math.PI / 12); })]).rotateX(-Math.PI / 2),
  new THREE.MeshLambertMaterial());
pad.position.y = .01; pad.receiveShadow = true;

export const rock = new THREE.Object3D(), land = new THREE.Group().add(ground);
function strew<T extends THREE.InstancedMesh>(mesh: T, minSize: number, maxSize: number, minRadius: number, reach: number) {
  for (let i = 0; i < mesh.count; i++) {
    const size = minSize + Math.random() ** 3 * (maxSize - minSize), a = Math.random() * 7, r = minRadius + Math.random() ** 2 * reach;
    rock.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); rock.position.y = terrain(rock.position.x, rock.position.z) + size * .2;
    rock.scale.set(size, size * 1.6, size); rock.rotation.set(0, Math.random() * 7, (Math.random() - .5) * .5); rock.updateMatrix();
    mesh.setMatrixAt(i, rock.matrix); mesh.setColorAt(i, tint.setScalar(.55 + Math.random() * .5));
  }
  mesh.castShadow = mesh.receiveShadow = true; land.add(mesh); return mesh;
}
// Totems are old timber, whatever the stone around them.
const TIMBER = new THREE.Color(0x9a7350);
export const rockMat = triplanar(new THREE.MeshStandardMaterial(), 3), totemMat = triplanar(new THREE.MeshStandardMaterial({ roughness: .95 }), 1.6, .4);
export const rockGeos = [0, 9, 18].map(seed => {
  const sphere = new THREE.IcosahedronGeometry(1, 3); sphere.deleteAttribute('uv'); sphere.deleteAttribute('normal');
  const geo = mergeVertices(sphere), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    w.fromBufferAttribute(pos, i);
    w.multiplyScalar(1 + noise.noise(w.x * 1.2 + seed, w.y * 1.2, w.z * 1.2) * .55 + noise.noise(w.x * 4, w.y * 4 + seed, w.z * 4) * .14);
    pos.setXYZ(i, w.x, w.y * .65, w.z);
  }
  geo.computeVertexNormals(); return geo;
});
const rockSets = rockGeos.map(geo => strew(new THREE.InstancedMesh(geo, rockMat, 14), .2, 1.3, 8, 40));
export const pebbles = strew(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), 600), .02, .1, 1.5, 22);
pebbles.castShadow = false;
// The Quest and phones cannot afford the desktop shadow map and scatter density.
export const thinned: THREE.InstancedMesh[] = [];
export let sparse: boolean;
export function setQuality(light: boolean) {
  sparse = light; thinned.forEach(mesh => { mesh.count = Math.ceil(mesh.userData.full / (light ? 2 : 1)); });
  sunLight.shadow.mapSize.setScalar(light ? 1024 : 2048); sunLight.shadow.radius = light ? 1.5 : 2.5; sunLight.shadow.map?.dispose(); sunLight.shadow.map = null;
  pebbles.count = light ? 150 : 600; rockSets.forEach(set => set.count = light ? 6 : 14);
}
setQuality(coarse);
export const skyBounce = groundBounce();
// Everything the veil hides once the eyes are fully closed.
export const backdrop = new THREE.Group().add(stars, sun, planet, land, pad);
scene.add(sunLight, skyBounce, backdrop);
