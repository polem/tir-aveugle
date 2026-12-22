// Scenery: what makes each level its own place, built on the first visit.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rock, rockGeos, sparse, thinned } from './land';
import { TREES, bark, fern, tuft } from './flora';
import { model } from './models';
import { softDot } from './particles';
import { randFloat, smooth } from '../util';
import { noise, terrain } from './terrain';
import { tint, w } from './scratch';
import { bumpMaps, canvasTexture, radial, sprite } from './textures';
import { HITS_PER_LEVEL, bearing } from '../config/levels';
import { lean } from './renderer';
import { ANISOTROPY, grain, regolith, rocky, white } from './surfaces';
import { moonTex, paintMoon, stars } from './celestial';
import type { World } from '../config/worlds';

// Sway and drift run in the vertex shader, so they cost the CPU nothing however many instances move.
export const time = { value: 0 };
function moving<M extends THREE.Material>(material: M, glsl: string) {
  material.onBeforeCompile = shader => { shader.uniforms.time = time; shader.vertexShader = 'uniform float time;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + glsl); };
  material.customProgramCacheKey = () => glsl; return material;
}
// place() poses one instance and may return its colour. Thinned sets are halved on the Quest and phones.
type Place = (o: THREE.Object3D, i: number) => THREE.Color | void;
function instances<M extends THREE.Material>(geo: THREE.BufferGeometry, material: M, count: number, place: Place, thin = true) {
  const mesh = new THREE.InstancedMesh(geo, material, count);
  for (let i = 0; i < count; i++) {
    rock.position.set(0, 0, 0); rock.rotation.set(0, 0, 0); rock.scale.setScalar(1);
    const color = place(rock, i); rock.updateMatrix(); mesh.setMatrixAt(i, rock.matrix); if (color) mesh.setColorAt(i, color);
  }
  mesh.frustumCulled = false; mesh.userData.full = count;
  if (thin) { thinned.push(mesh); if (sparse) mesh.count = Math.ceil(count / 2); }
  return mesh;
}
// The player never leaves the origin, so quads turned towards it are billboards drawn in one call.
const quad = new THREE.PlaneGeometry(1, 1);
const billboards = (map: THREE.Texture, count: number, opts: THREE.MeshBasicMaterialParameters, place: Place) => instances(quad, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...opts }), count, (o, i) => { const color = place(o, i); o.lookAt(0, o.position.y, 0); return color; });
function motes(count: number, radius: number, tall: number, opts: THREE.PointsMaterialParameters, glsl: string) {
  const at = [...Array(count)].flatMap(() => { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * radius; return [Math.sin(a) * r, Math.random() * tall, Math.cos(a) * r]; });
  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)),
    moving(new THREE.PointsMaterial({ map: softDot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, ...opts }), glsl));
  points.frustumCulled = false; return points;
}
const around = (o: THREE.Object3D, min: number, max: number) => { const a = Math.random() * 7, r = randFloat(min, max); o.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); };
const settle = (o: THREE.Object3D, world: World, sink: number) => o.position.y = terrain(o.position.x, o.position.z) * world.relief - sink;
// Rock faces: a tapered drum worn by noise at three scales, with strata stepping in as they rise. A sharp one becomes a ridged peak.
function crag(top: number, seed: number) {
  const drum = new THREE.CylinderGeometry(1, 1, 1, lean ? 36 : 72, lean ? 18 : 36).translate(0, .5, 0); drum.deleteAttribute('uv'); drum.deleteAttribute('normal');
  const geo = mergeVertices(drum, 1e-3), pos = geo.attributes.position, sharp = top < .3, n = (scale: number, tall: number) => noise.noise(w.x * scale + seed, w.y * tall, w.z * scale - seed);
  for (let i = 0; i < pos.count; i++) {
    w.fromBufferAttribute(pos, i);
    const y = w.y, strata = y * 6 + n(1.5, 1) * 1.6, step = Math.floor(strata) + smooth(strata % 1, .7, 1), ridge = 1 - Math.abs(n(2.4, .6)) * 2;
    const k = sharp ? (1 - y) ** 1.15 * (.6 + .5 * ridge + .34 * n(5, 5) + .2 * n(11, 12) + .1 * n(24, 26)) + top * y : (1 + (top - 1) * y) * (1 + .42 * n(1.7, .8) + .16 * n(5, 2) + .05 * n(14, 9)) + .05 * (3 - step);
    pos.setXYZ(i, w.x * k, y + (y > .02 ? .09 * n(3, 1) * (sharp ? 1 : y) : 0), w.z * k);
  }
  geo.computeVertexNormals(); return geo;
}
const puff = canvasTexture(128, 128, ctx => {
  for (let i = 0; i < 24; i++) {
    const x = randFloat(40, 88), y = randFloat(48, 80), r = randFloat(18, 40), g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  }
});
const petal = canvasTexture(32, 32, ctx => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(16, 16, 13, 6, .6, 0, 7); ctx.fill(); });
// Plants: lit as one volume from both faces, with some of the sun showing through leaves held against it.
function leafy(wind: string, map?: THREE.Texture) {
  const material = new THREE.MeshLambertMaterial({ map, alphaTest: map ? .4 : 0, side: THREE.DoubleSide, vertexColors: true });
  moving(material, wind); const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, gl) => {
    compile(shader, gl);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.), 3.) * .12;`);
  };
  return material;
}
const SWAY = 'transformed.xz += vec2(sin(time * 1.1 + instanceMatrix[3].x + position.y), cos(time * .8 + instanceMatrix[3].z + position.x)) * .035 * position.y * .4;';
const BLOW = 'transformed.x += sin(time * 1.6 + instanceMatrix[3].x * .6 + instanceMatrix[3].z * .4) * position.y * .22;';

type Spot = [x: number, z: number, size: number];
const spread = (count: number, min: number, max: number, small: number, big: number): Spot[] => [...Array(count)].map(() => { around(rock, min, max); return [rock.position.x, rock.position.z, randFloat(small, big)]; });
const plant = (world: World, spots: Spot[], turn = (i: number) => Math.atan2(spots[i][0], spots[i][1]), sink = 0) => (o: THREE.Object3D, i: number) => {
  const [x, z, size] = spots[i]; o.position.set(x, 0, z); settle(o, world, sink); o.scale.setScalar(size); o.rotation.y = turn(i);
};
// A soft shade under whatever stands on the ground, laid along the slope: the shadow map only covers the play area.
const shade = new THREE.MeshBasicMaterial({ map: radial(64, [[0, 'rgba(0,0,0,.75)'], [.35, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]), color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const disc = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
const grounded = (world: World, spots: Spot[], reach: number) => instances(disc, shade, spots.length, (o, i) => {
  const [x, z, size] = spots[i], d = .6, slope = (dx: number, dz: number) => (terrain(x + dx, z + dz) - terrain(x - dx, z - dz)) * world.relief / (2 * d);
  o.position.set(x, 0, z); settle(o, world, -.05); o.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, w.set(-slope(d, 0), 1, -slope(0, d)).normalize()); o.scale.setScalar(size * reach);
});
function grove(world: World, kind: keyof typeof TREES, spots: Spot[], trunk: number, greens: number[]) {
  const { wood, leaves, map } = TREES[kind](), turns = spots.map(() => Math.random() * 7);
  const pose = plant(world, spots, i => turns[i]);
  const stems = instances(wood, new THREE.MeshLambertMaterial({ color: trunk, map: bark, vertexColors: true }), spots.length, pose), tops = instances(leaves, leafy(SWAY, map), spots.length, (o, i) => { pose(o, i); return tint.set(greens[i % greens.length]).multiplyScalar(randFloat(.8, 1.15)); });
  stems.castShadow = tops.castShadow = tops.receiveShadow = true;
  return [stems, tops, grounded(world, spots, 1.9)];
}
// Tufts gather in drifts and leave the ground bare between them; short where the low drones hover, taller and wider beyond.
const meadow = (world: World, count: number, greens: number[], tall = .8, clear = 1.8) => {
  const mesh = instances(tuft, leafy(BLOW), count, (o, i) => {
    let x = 0, z = 0, r = 0, tries = 0;
    do { const a = Math.random() * 7; r = clear + Math.random() ** 1.5 * 46; x = Math.sin(a) * r; z = Math.cos(a) * r; } while (noise.noise(x * .22, z * .22, 5) + noise.noise(x * .7, z * .7, 9) * .5 < randFloat(-.45, .12) && ++tries < 6);
    o.position.set(x, 0, z); settle(o, world, .03);
    const size = randFloat(.55, 1) * tall * (.32 + .68 * smooth(r, 5, 11)), wide = size * (1.1 + r * .035); o.scale.set(wide, size, wide); o.rotation.y = Math.random() * 7; return tint.set(greens[i % greens.length]).multiplyScalar(randFloat(.7, 1.15));
  });
  mesh.receiveShadow = true; return mesh;
};
const ferns = (world: World, spots: Spot[], greens: number[]) => {
  const mesh = instances(fern.geo, leafy(BLOW, fern.map), spots.length, (o, i) => { plant(world, spots, () => Math.random() * 7)(o, i); return tint.set(greens[i % greens.length]).multiplyScalar(randFloat(.75, 1.15)); });
  mesh.receiveShadow = true; return mesh;
};
// Mossy boulders in twos and threes, ferns at their feet. They keep behind the totems, whose light tells the score.
const boulders = (world: World, count: number, min: number, max: number, greens?: number[]) => {
  const hubs = spread(count, min, max, .5, 1.5), near = (each: number, small: number, big: number, far: number) => hubs.flatMap(([x, z, size]) => [...Array(each)].map((): Spot => { around(rock, size * far * .7, size * far * 1.2); return [x + rock.position.x, z + rock.position.z, randFloat(small, big)]; }));
  const all = [...hubs, ...near(2, .25, .6, 1.3)], skin = stone(world, {}, 2.5);
  const heaps = rockGeos.map((geo, k) => { const mine = all.filter((_, i) => i % 3 === k), mesh = instances(geo, skin, mine.length, (o, i) => { plant(world, mine, () => Math.random() * 7, -.2 * mine[i][2])(o, i); o.scale.y *= randFloat(.7, 1.2); return tint.setScalar(randFloat(.75, 1.1)); }); mesh.castShadow = mesh.receiveShadow = true; return mesh; });
  return [...heaps, grounded(world, all, 1.7), ...greens ? [ferns(world, near(5, .55, 1, 1.5), greens)] : []];
};
const flowers = (world: World, count: number, colors: number[]) => instances(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), count, (o, i) => {
  around(o, 4, 26); settle(o, world, -randFloat(.12, .4)); o.scale.setScalar(randFloat(.02, .04)); return tint.set(colors[i % colors.length]);
});
const stone = (world: World, look?: THREE.MeshStandardMaterialParameters, size?: number) => rocky(world, new THREE.MeshStandardMaterial({ color: world.rock, roughness: 1, ...look }), size);
const cliffs = (world: World, count: number, min: number, max: number, wide: [number, number], tall: [number, number], top = .75) => {
  const mesh = instances(crag(top, 3), stone(world), count, o => {
    around(o, min, max); settle(o, world, 1.5); const size = randFloat(...wide); o.scale.set(size, randFloat(...tall), size * randFloat(.7, 1.3)); o.rotation.y = Math.random() * 7; return tint.setScalar(randFloat(.8, 1.05));
  });
  return mesh;
};
const fireflies = (count: number, color: number) => motes(count, 24, 5, { size: .09, color }, 'transformed += vec3(sin(time * .5 + position.y * 9.), sin(time * .7 + position.x) * .5, cos(time * .4 + position.z)) * .8;');
const falling = (count: number, color: number, size: number) => motes(count, 26, 11, { size, color, map: petal, blending: THREE.NormalBlending, toneMapped: true }, 'transformed.y = mod(position.y - time * .55, 11.); transformed.x += sin(time * .9 + position.y * 2.) * .7; transformed.z += cos(time * .7 + position.x) * .5;');
const mist = (count: number, color: number, opacity: number) => billboards(puff, count, { color, opacity }, o => { around(o, 12, 42); o.position.y = randFloat(.4, 2); o.scale.set(randFloat(14, 26), randFloat(3, 6), 1); });

// The lights are apart from their lanterns and towers so that they can glow.
const LANTERN = model('lantern_stone'), LIGHT = model('lantern_light'), TORII = model('torii'), flame = new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false });
const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide });
const lanterns = (world: World, spots: Spot[]) => [instances(LANTERN, stone(world, {}, 2), spots.length, plant(world, spots), false), instances(LIGHT, flame, spots.length, plant(world, spots), false)];

export const SCENERY: ((world: World) => THREE.Object3D)[] = [
  // The clearing: old pines, mossy boulders, ferns and fireflies.
  world => {
    const banks = mist(8, 0x90acdc, .22), group = new THREE.Group().add(...grove(world, 'tall', [...spread(22, 14.5, 25, 1.2, 1.9), ...spread(64, 25, 70, 1.5, 2.7)], 0x8a6a50, [0x4c7a5c, 0x3c6858, 0x5a8460]), ...grove(world, 'broad', spread(9, 16, 34, .8, 1.2), 0x6a5a4c, [0x5c8a50, 0x4c7c50]),
      ...boulders(world, 15, 13, 30, [0x5c9450, 0x4c8450]),
      cliffs(world, 7, 60, 110, [10, 22], [10, 24]), meadow(world, 6500, [0x5c8a58, 0x4a7a5c, 0x6c9460]), flowers(world, 160, [0xcfe0ff, 0xb4a8ff]), banks, fireflies(90, 0xffd070));
    group.userData.animate = (t: number) => banks.rotation.y = t * .01; return group;
  },
  // The canyon: mossy ochre cliffs, trees on both sides.
  world => new THREE.Group().add(cliffs(world, 9, 26, 46, [4, 8], [7, 14]), cliffs(world, 20, 60, 130, [12, 26], [26, 58]),
    ...grove(world, 'broad', [...spread(14, 14.5, 24, .8, 1.3), ...spread(46, 24, 70, 1, 1.9)], 0x9c7c5c, [0x7c9c34, 0x64882c, 0x94a83c]), ...grove(world, 'pine', spread(30, 26, 80, 1.1, 2.2), 0x8a6a4c, [0x5c7c3c, 0x4c6c38]), ...boulders(world, 16, 13, 32, [0x7ca03c, 0x64902c]),
    meadow(world, 6000, [0x8c9c3c, 0x748c34, 0xb0a850]), flowers(world, 140, [0xfff0c0, 0xffc850]), falling(50, 0x9cb040, .13)),
  // The bamboo grove: clumps of canes, light falling through the mist.
  world => {
    const hubs = spread(52, 13, 50, 1, 1), canes = [...Array(560)].map((_, i): Spot => { const [x, z] = hubs[i % hubs.length]; return [x + randFloat(-2, 2), z + randFloat(-2, 2), randFloat(.8, 1.45)]; });
    const shaft = canvasTexture(64, 256, ctx => {
      const across = ctx.createLinearGradient(0, 0, 64, 0), down = ctx.createLinearGradient(0, 0, 0, 256);
      [[0, 0], [.5, 1], [1, 0]].forEach(([stop, alpha]) => across.addColorStop(stop, `rgba(255,255,255,${alpha})`)); down.addColorStop(0, '#fff'); down.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = across; ctx.fillRect(0, 0, 64, 256); ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = down; ctx.fillRect(0, 0, 64, 256);
    });
    const rays = billboards(shaft, 9, { color: 0xfff0b8, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }, o => { around(o, 12, 30); o.position.y = 9; o.scale.set(randFloat(2, 5), 20, 1); }), banks = mist(12, 0xf0f4d4, .5);
    const group = new THREE.Group().add(...grove(world, 'bamboo', canes, 0x8ca048, [0x8cac3c, 0x74983c, 0xa8bc50]), meadow(world, 5000, [0x7c8c3c, 0x94983c], .6), rays, banks, ...boulders(world, 12, 13, 26, [0x8cb048, 0x74a03c]),
      ...lanterns(world, spread(7, 13, 20, 1, 1.2)), falling(70, 0xb8c450, .11));
    group.userData.animate = (t: number) => { banks.rotation.y = t * .012; rays.material.opacity = .16 + .05 * Math.sin(t * .6); }; return group;
  },
  // The pass: snow-laden pines under high peaks.
  world => new THREE.Group().add(cliffs(world, 16, 110, 175, [34, 60], [60, 120], .06), cliffs(world, 14, 24, 60, [2.5, 6], [3, 9]),
    ...grove(world, 'snowy', [...spread(12, 14.5, 26, .8, 1.4), ...spread(50, 26, 95, 1, 2.3)], 0x7c6450, [0xffffff, 0xe4eef4]), ...grove(world, 'pine', [...spread(10, 14.5, 28, .9, 1.6), ...spread(40, 26, 90, 1, 2.4)], 0x7c6450, [0x64907c, 0x547c70]), ...boulders(world, 16, 13, 34), meadow(world, 420, [0xc8b884, 0xa89c70], .5),
    motes(420, 26, 13, { size: .07, color: 0xffffff, opacity: .85 }, 'transformed.y = mod(position.y - time * .7, 13.); transformed.x += sin(time * .5 + position.y) * .6;')),
  // The ruins: broken arches in the flowers.
  world => {
    const worn = stone(world, { flatShading: true });
    const place = (min: number, max: number, small: number, big: number) => (o: THREE.Object3D) => { around(o, min, max); settle(o, world, .3); o.scale.setScalar(randFloat(small, big)); o.lookAt(0, o.position.y, 0); o.rotation.y += randFloat(-.5, .5); return tint.setScalar(randFloat(.8, 1.1)); };
    const arches = instances(model('arch'), worn, 9, place(15, 44, .9, 1.7), false), broken = instances(model('arch_broken'), worn, 10, place(14, 50, .8, 1.6), false), blocks = instances(new THREE.BoxGeometry(1, .7, .8), worn, 40, o => { around(o, 9, 34); settle(o, world, 0); o.scale.setScalar(randFloat(.4, 1)); o.rotation.set(randFloat(-.4, .4), Math.random() * 7, randFloat(-.4, .4)); });
    [arches, broken, blocks].forEach(mesh => mesh.castShadow = mesh.receiveShadow = true);
    return new THREE.Group().add(arches, broken, blocks, cliffs(world, 10, 80, 140, [14, 28], [18, 46]), ...grove(world, 'broad', [...spread(12, 16, 26, .9, 1.4), ...spread(40, 28, 75, 1.2, 2.1)], 0x8c6c70, [0xd878a0, 0xe89c94, 0xb8689c, 0x8c8c4c]),
      meadow(world, 5500, [0x8c8c54, 0x747c4c, 0xa8885c]), flowers(world, 420, [0xc878e8, 0xff90b8, 0xfff0d0]), falling(110, 0xffb0c8, .12), fireflies(50, 0xffc070), ...boulders(world, 12, 13, 28, [0x7c8c4c, 0x9c9c50]));
  },
  // The mirror lake. A real mirror would need a second render pass: the water is dark glass instead, with everything repeated upside down beneath it.
  world => {
    const swell = bumpMaps(256, .5, ctx => {
      const img = ctx.createImageData(256, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let h = 128; for (const [fx, fy, k] of [[2, 1, 26], [-1, 3, 20], [4, -2, 12], [3, 5, 9]]) h += Math.sin((x * fx + y * fy) * Math.PI / 128 + k) * k; img.data.fill(h, (y * 256 + x) * 4, (y * 256 + x) * 4 + 3); img.data[(y * 256 + x) * 4 + 3] = 255; }
      ctx.putImageData(img, 0, 0);
    }).normal;
    swell.repeat.setScalar(110); swell.anisotropy = ANISOTROPY;
    const water = new THREE.Mesh(new THREE.CircleGeometry(395, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1428, roughness: .62, normalMap: swell, transparent: true, opacity: .62 }));
    water.receiveShadow = true; water.renderOrder = -1;
    const mirrored = (geo: THREE.BufferGeometry, material: THREE.Material, spots: Spot[], turn = (_: number) => 0, tall = () => 1) => {
      const heights = spots.map(tall), side = (up: 1 | -1) => instances(geo, material, spots.length, (o, i) => { const [x, z, size] = spots[i]; o.position.set(x, 0, z); o.rotation.y = turn(i); o.scale.set(size, size * heights[i] * up, size); }, false);
      const standing = side(1); standing.castShadow = true; return new THREE.Group().add(standing, side(-1));
    };
    // Avenues of gates leave the player in five directions, between the totems.
    const gates = [...Array(HITS_PER_LEVEL)].flatMap((_, k) => [0, 1, 2, 3].map((n): Spot => { const a = bearing(k + .5), r = 17 + n * 9; return [Math.sin(a) * r, -Math.cos(a) * r, 1.15 + n * .1]; }));
    const lamps = spread(26, 9, 34, .8, 1.1), floats = spread(60, 7, 60, .5, 1), hills = spread(18, 175, 235, 30, 56);
    const range = mirrored(crag(.1, 8), stone(world, { side: THREE.DoubleSide }, 12), hills, i => i, () => randFloat(.7, 1.3)); range.children[0].castShadow = false;
    paintMoon();
    const moon = sprite(moonTex, { depthWrite: false }), sunk = new THREE.Points(stars.geometry, stars.material), body = world.body!;
    moon.position.set(body.at[0], -body.at[1], body.at[2]); moon.scale.set(body.size, -body.size, 1); moon.material.side = THREE.DoubleSide; moon.renderOrder = -2; sunk.scale.y = -1;
    const drift = mirrored(new THREE.CylinderGeometry(.2, .24, .3, 6).translate(0, .16, 0), flame, floats);
    const group = new THREE.Group().add(water, mirrored(TORII, painted, gates, i => Math.atan2(gates[i][0], gates[i][1])), mirrored(LANTERN, new THREE.MeshStandardMaterial({ color: 0x8088a0, roughness: 1, side: THREE.DoubleSide }), lamps), mirrored(LIGHT, flame, lamps), drift,
      range, moon, sunk, fireflies(80, 0xffc080));
    group.userData.animate = (t: number) => { swell.offset.set(t * .006, t * .004); drift.rotation.y = t * .004; }; return group;
  },
  // The sanctuary: a stone court among maples, pagodas against the burning sky.
  world => {
    const slabs = new THREE.CircleGeometry(8.6, 64).rotateX(-Math.PI / 2), uv = slabs.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 17.2 / world.deck![1], uv.getY(i) * 17.2 / world.deck![1]);
    const court = new THREE.Mesh(slabs, world.deckMat = new THREE.MeshStandardMaterial({ roughness: 1, map: grain, normalMap: regolith, roughnessMap: white, aoMap: white }));
    court.position.y = .005; court.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.RingGeometry(8.35, 8.6, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc0341c, roughness: .55 })); rim.position.y = .012; rim.receiveShadow = true;
    const towers: Spot[] = [[-26, -44, 1.3], [38, -40, 1.7], [-48, 22, 1.5], [30, 44, 1.2]], raise = plant(world, towers, undefined, .6);
    const gates = [...Array(HITS_PER_LEVEL)].map((_, k): Spot => { const a = bearing(k + .5); return [Math.sin(a) * 15, -Math.cos(a) * 15, 1.2]; }), lamps = [...Array(10)].map((_, i): Spot => { const a = i * Math.PI / 5 + .1; return [Math.sin(a) * 9.4, Math.cos(a) * 9.4, .9]; });
    const torii = instances(TORII, painted, gates.length, plant(world, gates), false), [posts, lights] = lanterns(world, lamps); torii.castShadow = posts.castShadow = true;
    return new THREE.Group().add(court, rim, torii, posts, lights, instances(model('pagoda'), painted, towers.length, raise, false), instances(model('pagoda_light'), flame, towers.length, raise, false),
      cliffs(world, 12, 90, 150, [18, 36], [24, 60], .3), ...grove(world, 'broad', [...spread(18, 16, 26, .8, 1.3), ...spread(56, 26, 75, 1, 2)], 0x6c4c3c, [0xe0481c, 0xc8301c, 0xf08024, 0xb02420]), meadow(world, 2600, [0xa86c34, 0x8c5030], .6, 9), falling(200, 0xf0581c, .14), fireflies(40, 0xff9040), ...boulders(world, 9, 13, 30, [0xa8582c, 0x8c6c30]));
  },
];
