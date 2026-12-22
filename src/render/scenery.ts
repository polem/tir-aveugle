// Scenery: what makes each level its own place, built on the first visit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ground, rock, sparse, thinned } from './land';
import { model } from './models';
import { softDot } from './particles';
import { randFloat, smooth } from '../util';
import { noise, terrain } from './terrain';
import { tint, w } from './scratch';
import { bumpMaps, canvasTexture, sprite } from './textures';
import { ANISOTROPY, grain, regolith, rocky, white } from './surfaces';
import { planetTex, stars } from './celestial';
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
function crag(sides: number, top: number, seed: number, wobble: number) {
  const geo = new THREE.CylinderGeometry(top, 1, 1, sides, 5).translate(0, .5, 0), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    w.fromBufferAttribute(pos, i); const k = 1 + noise.noise(w.x * 1.7 + seed, w.y * 3, w.z * 1.7) * wobble;
    pos.setXYZ(i, w.x * k, w.y, w.z * k);
  }
  return geo;
}
const puff = canvasTexture(128, 128, ctx => {
  for (let i = 0; i < 24; i++) {
    const x = randFloat(40, 88), y = randFloat(48, 80), r = randFloat(18, 40), g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  }
});
// Line work for the ground to emit, drawn nine times over so the tile wraps.
function tiled(paths: [x: number, y: number][][], strokes: [width: number, style: string][], repeat: number) {
  const map = canvasTexture(512, 512, ctx => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 512, 512); ctx.lineJoin = ctx.lineCap = 'round';
    for (const [width, style] of strokes) for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      ctx.lineWidth = width; ctx.strokeStyle = style; ctx.beginPath();
      paths.forEach(path => path.forEach(([x, y], i) => i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy))); ctx.stroke();
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.setScalar(repeat); map.anisotropy = 4; return map;
}
export const GLOW = {
  cracks: () => tiled([...Array(60)].map(() => {
    let x = Math.random() * 512, y = Math.random() * 512, a = Math.random() * 7;
    return [...Array(14)].map(() => [x += Math.cos(a += randFloat(-.8, .8)) * 22, y += Math.sin(a) * 22]);
  }), [[9, 'rgba(255,255,255,.2)'], [2.5, '#fff']], 10),
};
export const noGlow = canvasTexture(1, 1);
ground.material.emissiveMap = noGlow;

// Vegetation: painted cards on simple limbs. Cards take the normal of the crown they belong to, on both faces, so a tree shades as one volume.
const leafCard = canvasTexture(256, 256, ctx => {
  for (let i = 0; i < 150; i++) {
    const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 100, l = randFloat(150, 255); ctx.fillStyle = `rgb(${l},${l},${l})`;
    ctx.beginPath(); ctx.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, randFloat(12, 20), randFloat(6, 9), Math.random() * 7, 0, 7); ctx.fill();
  }
});
const needleCard = canvasTexture(256, 128, ctx => {
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const x = Math.random() ** .8 * 235, l = randFloat(120, 255), side = Math.random() < .5 ? -1 : 1, reach = randFloat(20, 56) * (1 - x / 330);
    ctx.strokeStyle = `rgb(${l},${l},${l})`; ctx.lineWidth = randFloat(2, 4); ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x + randFloat(8, 22), 64 + side * reach); ctx.stroke();
  }
});
const bambooCard = canvasTexture(256, 256, ctx => {
  for (let i = 0; i < 46; i++) {
    const x = randFloat(40, 216), y = randFloat(20, 150), l = randFloat(140, 255); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 2 + randFloat(-.9, .9)); ctx.fillStyle = `rgb(${l},${l},${l})`;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(32, -9, 84, 0); ctx.quadraticCurveTo(32, 9, 0, 0); ctx.fill(); ctx.restore();
  }
});
const grassCard = canvasTexture(128, 128, ctx => {
  for (let i = 0; i < 26; i++) {
    const x = randFloat(20, 108), tip = x + randFloat(-26, 26), y = randFloat(4, 70), blade = ctx.createLinearGradient(0, 128, 0, y); blade.addColorStop(0, '#555'); blade.addColorStop(1, '#fff');
    ctx.fillStyle = blade; ctx.beginPath(); ctx.moveTo(x - 4, 128); ctx.quadraticCurveTo(x - 2, 70, tip, y); ctx.quadraticCurveTo(x + 4, 70, x + 4, 128); ctx.fill();
  }
});
const petal = canvasTexture(32, 32, ctx => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(16, 16, 13, 6, .6, 0, 7); ctx.fill(); });
function leafy(map: THREE.Texture, wind: string) {
  const material = new THREE.MeshLambertMaterial({ map, alphaTest: .4, side: THREE.DoubleSide });
  moving(material, wind); const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, gl) => { compile(shader, gl); shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  return material;
}
const SWAY = 'transformed.xz += vec2(sin(time * 1.1 + instanceMatrix[3].x + position.y), cos(time * .8 + instanceMatrix[3].z + position.x)) * .035 * position.y * .4;';
const BLOW = 'transformed.x += sin(time * 1.6 + instanceMatrix[3].x * .6 + instanceMatrix[3].z * .4) * position.y * .22;';

const card = (width: number, tall: number, at: THREE.Vector3, facing: THREE.Vector3) => {
  const geo = new THREE.PlaneGeometry(width, tall).rotateZ(Math.random() * 7).rotateX(randFloat(-1, 1)).rotateY(Math.random() * 7).translate(at.x, at.y, at.z), normals = geo.attributes.normal;
  for (let i = 0; i < 4; i++) normals.setXYZ(i, facing.x, facing.y, facing.z);
  return geo;
};
function crown(count: number, center: THREE.Vector3, reach: THREE.Vector3, size: number) {
  return [...Array(count)].map(() => {
    const out = new THREE.Vector3().randomDirection().multiplyScalar(randFloat(.55, 1)), at = out.clone().multiply(reach).add(center); out.y += .35;
    return card(size, size, at, out.normalize());
  });
}
const pole = (from: [number, number, number], to: [number, number, number], base: number, tip: number) => {
  const a = new THREE.Vector3(...from), span = new THREE.Vector3(...to).sub(a);
  return new THREE.CylinderGeometry(tip, base, span.length(), 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, span.clone().normalize())).translate(...a.addScaledVector(span, .5).toArray());
};
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
// Models are about seven metres tall, feet on the origin.
const TREES = {
  broad: () => ({
    wood: mergeGeometries([pole([0, -.4, 0], [.15, 1.6, .1], .34, .22), pole([.15, 1.5, .1], [-.1, 3.4, 0], .23, .15), pole([.1, 1.8, .1], [1.5, 3.6, .5], .14, .06), pole([0, 2.2, 0], [-1.5, 3.9, -.4], .14, .06), pole([-.05, 2.8, 0], [.3, 4.6, -1.2], .12, .05), pole([-.1, 3.2, 0], [-.3, 5.2, .5], .13, .05)]),
    leaves: mergeGeometries([...crown(26, at(0, 5.1, 0), at(1.7, 1.2, 1.7), 1.7), ...crown(16, at(1.7, 4, .5), at(1.1, .8, 1.1), 1.5), ...crown(16, at(-1.7, 4.3, -.4), at(1.1, .8, 1.1), 1.5), ...crown(12, at(.3, 4.6, -1.5), at(1, .8, 1), 1.4)]), map: leafCard,
  }),
  pine: () => ({
    wood: pole([0, -.4, 0], [0, 7, 0], .22, .03),
    leaves: mergeGeometries([...Array(10)].flatMap((_, tier) => { const y = 1.1 + tier * .62, reach = 2.1 * (1 - tier / 10.8), count = 8 - (tier >> 2); return [...Array(count)].flatMap((_, k) => [-.65, .65].map(tilt => {
      const a = k * Math.PI * 2 / count + tier * .8, geo = new THREE.PlaneGeometry(reach, reach * .62 + .25).translate(reach / 2, 0, 0).rotateX(-Math.PI / 2 + tilt).rotateZ(-.32).rotateY(a).translate(0, y + .35, 0), normals = geo.attributes.normal;
      for (let i = 0; i < 4; i++) normals.setXYZ(i, Math.cos(a) * .75, .65, -Math.sin(a) * .75);
      return geo;
    })); })), map: needleCard,
  }),
  bamboo: () => ({
    wood: mergeGeometries([...Array(9)].flatMap((_, i) => [new THREE.CylinderGeometry(.052, .055, 1, 7, 1, true).translate(0, i + .3, 0), new THREE.CylinderGeometry(.066, .066, .045, 7).translate(0, i + .8, 0)])),
    leaves: mergeGeometries([...Array(13)].map((_, i) => { const a = i * 2.4, y = 4.2 + i * .42, out = at(Math.cos(a) * .8, .5, Math.sin(a) * .8); return card(1.9, 1.5, at(Math.cos(a) * .55, y, Math.sin(a) * .55), out.normalize()); })), map: bambooCard,
  }),
};
type Spot = [x: number, z: number, size: number];
const spread = (count: number, min: number, max: number, small: number, big: number): Spot[] => [...Array(count)].map(() => { around(rock, min, max); return [rock.position.x, rock.position.z, randFloat(small, big)]; });
function grove(world: World, kind: keyof typeof TREES, spots: Spot[], bark: number, greens: number[]) {
  const { wood, leaves, map } = TREES[kind](), turns = spots.map(() => Math.random() * 7);
  const pose = (o: THREE.Object3D, i: number) => { const [x, z, size] = spots[i]; o.position.set(x, 0, z); settle(o, world, 0); o.scale.setScalar(size); o.rotation.y = turns[i]; };
  const stems = instances(wood, new THREE.MeshLambertMaterial({ color: bark }), spots.length, pose), tops = instances(leaves, leafy(map, SWAY), spots.length, (o, i) => { pose(o, i); return tint.set(greens[i % greens.length]).multiplyScalar(randFloat(.8, 1.15)); });
  stems.castShadow = tops.castShadow = tops.receiveShadow = true;
  return [stems, tops];
}
const tuft = mergeGeometries([0, 1, 2].map(i => { const geo = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0).rotateY(i * Math.PI / 3), normals = geo.attributes.normal; for (let k = 0; k < 4; k++) normals.setXYZ(k, 0, 1, 0); return geo; }));
// Short where the low drones hover, taller beyond.
const meadow = (world: World, count: number, greens: number[], tall = .8, clear = 1.8) => instances(tuft, leafy(grassCard, BLOW), count, (o, i) => {
  const a = Math.random() * 7, r = clear + Math.random() ** 1.3 * 30; o.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); settle(o, world, .03);
  const size = randFloat(.5, 1) * tall * (.3 + .7 * smooth(r, 6, 11)); o.scale.set(size * 1.2, size, size * 1.2); o.rotation.y = Math.random() * 7; return tint.set(greens[i % greens.length]).multiplyScalar(randFloat(.75, 1.15));
});
const flowers = (world: World, count: number, colors: number[]) => instances(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), count, (o, i) => {
  around(o, 4, 26); settle(o, world, -randFloat(.12, .4)); o.scale.setScalar(randFloat(.02, .04)); return tint.set(colors[i % colors.length]);
});
const cliffs = (world: World, count: number, min: number, max: number, wide: [number, number], tall: [number, number], top = .75) => {
  const mesh = instances(crag(11, top, 3, .4), rocky(world, new THREE.MeshStandardMaterial({ color: world.rock, roughness: 1, flatShading: true })), count, o => {
    around(o, min, max); settle(o, world, 1.5); const size = randFloat(...wide); o.scale.set(size, randFloat(...tall), size * randFloat(.7, 1.3)); o.rotation.y = Math.random() * 7; return tint.setScalar(randFloat(.75, 1.05));
  });
  mesh.castShadow = true; return mesh;
};
const fireflies = (count: number, color: number) => motes(count, 24, 5, { size: .09, color }, 'transformed += vec3(sin(time * .5 + position.y * 9.), sin(time * .7 + position.x) * .5, cos(time * .4 + position.z)) * .8;');
const falling = (count: number, color: number, size: number) => motes(count, 26, 11, { size, color, map: petal, blending: THREE.NormalBlending, toneMapped: true }, 'transformed.y = mod(position.y - time * .55, 11.); transformed.x += sin(time * .9 + position.y * 2.) * .7; transformed.z += cos(time * .7 + position.x) * .5;');
const mist = (count: number, color: number, opacity: number) => billboards(puff, count, { color, opacity }, o => { around(o, 12, 42); o.position.y = randFloat(.4, 2); o.scale.set(randFloat(14, 26), randFloat(3, 6), 1); });

// The lights are apart from their lanterns and towers so that they can glow.
const LANTERN = model('lantern_stone'), LIGHT = model('lantern_light'), TORII = model('torii'), flame = new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false });
const painted = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide });

export const SCENERY: ((world: World) => THREE.Object3D)[] = [
  // The clearing: a ring of broad trees, grass, fireflies.
  world => {
    const banks = mist(8, 0x90acdc, .22), group = new THREE.Group().add(...grove(world, 'broad', [...spread(26, 14.5, 24, .9, 1.4), ...spread(50, 24, 62, 1.2, 2.2)], 0x4a4038, [0x4c7a4a, 0x3c6a50, 0x5c8450]),
      cliffs(world, 7, 60, 110, [10, 22], [10, 24]), meadow(world, 6500, [0x5c8a58, 0x4a7a5c, 0x6c9460]), flowers(world, 160, [0xcfe0ff, 0xb4a8ff]), banks, fireflies(90, 0xffd070));
    group.userData.animate = (t: number) => banks.rotation.y = t * .01; return group;
  },
  // The canyon: mossy ochre cliffs, trees on both sides.
  world => new THREE.Group().add(cliffs(world, 9, 26, 46, [4, 8], [7, 14]), cliffs(world, 20, 60, 130, [12, 26], [26, 58]),
    ...grove(world, 'broad', [...spread(14, 14.5, 24, .8, 1.3), ...spread(46, 24, 70, 1, 1.9)], 0x6c5440, [0x6c8c30, 0x587c2c, 0x88a038]), ...grove(world, 'pine', spread(24, 28, 80, 1, 2), 0x5c4634, [0x4c6c34, 0x3c5c30]),
    meadow(world, 6000, [0x8c9c3c, 0x748c34, 0xb0a850]), flowers(world, 140, [0xfff0c0, 0xffc850]), falling(50, 0x9cb040, .13)),
  // The bamboo grove: clumps of canes, light falling through the mist.
  world => {
    const hubs = spread(34, 13, 46, 1, 1), canes = [...Array(360)].map((_, i): Spot => { const [x, z] = hubs[i % hubs.length]; return [x + randFloat(-2, 2), z + randFloat(-2, 2), randFloat(.8, 1.45)]; });
    const shaft = canvasTexture(64, 256, ctx => {
      const across = ctx.createLinearGradient(0, 0, 64, 0), down = ctx.createLinearGradient(0, 0, 0, 256);
      [[0, 0], [.5, 1], [1, 0]].forEach(([stop, alpha]) => across.addColorStop(stop, `rgba(255,255,255,${alpha})`)); down.addColorStop(0, '#fff'); down.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = across; ctx.fillRect(0, 0, 64, 256); ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = down; ctx.fillRect(0, 0, 64, 256);
    });
    const rays = billboards(shaft, 9, { color: 0xfff0b8, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }, o => { around(o, 12, 30); o.position.y = 9; o.scale.set(randFloat(2, 5), 20, 1); }), banks = mist(12, 0xf0f4d4, .5);
    const lanterns = spread(7, 13, 20, 1, 1.2), stand = (o: THREE.Object3D, i: number) => { const [x, z, size] = lanterns[i]; o.position.set(x, 0, z); settle(o, world, 0); o.scale.setScalar(size); };
    const group = new THREE.Group().add(...grove(world, 'bamboo', canes, 0x8ca048, [0x8cac3c, 0x74983c, 0xa8bc50]), meadow(world, 5000, [0x7c8c3c, 0x94983c], .6), rays, banks,
      instances(LANTERN, rocky(world, new THREE.MeshStandardMaterial({ color: world.rock, roughness: 1 }), 2), 7, stand, false), instances(LIGHT, flame, 7, stand, false), falling(70, 0xb8c450, .11));
    group.userData.animate = (t: number) => { banks.rotation.y = t * .012; rays.material.opacity = .16 + .05 * Math.sin(t * .6); }; return group;
  },
  // The pass: snow-laden pines under high peaks.
  world => new THREE.Group().add(cliffs(world, 16, 110, 175, [34, 60], [60, 120], .06), cliffs(world, 14, 24, 60, [2.5, 6], [3, 9]),
    ...grove(world, 'pine', [...spread(20, 14.5, 26, .8, 1.4), ...spread(80, 26, 95, 1, 2.3)], 0x5c4838, [0x4c7060, 0x5c8074, 0xb8ccd8]), meadow(world, 420, [0xc8b884, 0xa89c70], .5),
    motes(420, 26, 13, { size: .07, color: 0xffffff, opacity: .85 }, 'transformed.y = mod(position.y - time * .7, 13.); transformed.x += sin(time * .5 + position.y) * .6;')),
  // The ruins: broken arches in the flowers.
  world => {
    const stone = rocky(world, new THREE.MeshStandardMaterial({ color: world.rock, roughness: 1, flatShading: true }));
    const place = (min: number, max: number, small: number, big: number) => (o: THREE.Object3D) => { around(o, min, max); settle(o, world, .3); o.scale.setScalar(randFloat(small, big)); o.lookAt(0, o.position.y, 0); o.rotation.y += randFloat(-.5, .5); return tint.setScalar(randFloat(.8, 1.1)); };
    const arches = instances(model('arch'), stone, 9, place(15, 44, .9, 1.7), false), broken = instances(model('arch_broken'), stone, 10, place(14, 50, .8, 1.6), false), blocks = instances(new THREE.BoxGeometry(1, .7, .8), stone, 40, o => { around(o, 9, 34); settle(o, world, 0); o.scale.setScalar(randFloat(.4, 1)); o.rotation.set(randFloat(-.4, .4), Math.random() * 7, randFloat(-.4, .4)); });
    [arches, broken, blocks].forEach(mesh => mesh.castShadow = mesh.receiveShadow = true);
    return new THREE.Group().add(arches, broken, blocks, cliffs(world, 10, 80, 140, [14, 28], [18, 46]), ...grove(world, 'broad', [...spread(12, 16, 26, .9, 1.4), ...spread(40, 28, 75, 1.2, 2.1)], 0x5c4450, [0xd878a0, 0xe89c94, 0xb8689c, 0x8c8c4c]),
      meadow(world, 5500, [0x8c8c54, 0x747c4c, 0xa8885c]), flowers(world, 420, [0xc878e8, 0xff90b8, 0xfff0d0]), falling(110, 0xffb0c8, .12), fireflies(50, 0xffc070));
  },
  // The mirror lake. A real mirror would need a second render pass: the water is dark glass instead, with everything repeated upside down beneath it.
  world => {
    const swell = bumpMaps(256, .5, ctx => {
      const img = ctx.createImageData(256, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let h = 128; for (const [fx, fy, k] of [[2, 1, 26], [-1, 3, 20], [4, -2, 12], [3, 5, 9]]) h += Math.sin((x * fx + y * fy) * Math.PI / 128 + k) * k; img.data.fill(h, (y * 256 + x) * 4, (y * 256 + x) * 4 + 3); img.data[(y * 256 + x) * 4 + 3] = 255; }
      ctx.putImageData(img, 0, 0);
    }).normal;
    swell.repeat.setScalar(110); swell.anisotropy = ANISOTROPY;
    const water = new THREE.Mesh(new THREE.CircleGeometry(395, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1428, roughness: .35, normalMap: swell, transparent: true, opacity: .62 }));
    water.receiveShadow = true; water.renderOrder = -1;
    // In pairs, each followed by its reflection.
    const mirrored = (geo: THREE.BufferGeometry, material: THREE.Material, spots: Spot[], turn: (i: number) => number, tall = () => 1) => {
      const heights = spots.map(tall), mesh = instances(geo, material, spots.length * 2, (o, i) => { const [x, z, size] = spots[i >> 1]; o.position.set(x, 0, z); o.rotation.y = turn(i >> 1); o.scale.set(size, size * heights[i >> 1] * (i & 1 ? -1 : 1), size); }, false);
      mesh.castShadow = true; return mesh;
    };
    const facing = (spots: Spot[]) => (i: number) => Math.atan2(spots[i][0], spots[i][1]);
    // Avenues of gates leave the player in five directions, between the totems.
    const gates = [0, 1, 2, 3, 4].flatMap(k => [0, 1, 2, 3].map((n): Spot => { const a = (k - 1.5) * 2 * Math.PI / 5 + .32, r = 17 + n * 9; return [Math.sin(a) * r, -Math.cos(a) * r, 1.15 + n * .1]; }));
    const lamps = spread(26, 9, 34, .8, 1.1), floats = spread(60, 7, 60, .5, 1), hills = spread(18, 130, 200, 26, 52);
    const hill = rocky(world, new THREE.MeshStandardMaterial({ color: world.rock, roughness: 1, flatShading: true, side: THREE.DoubleSide }), 20);
    const moon = sprite(planetTex, { depthWrite: false }), sunk = new THREE.Points(stars.geometry, stars.material), body = world.body!;
    moon.position.set(body.at[0], -body.at[1], body.at[2]); moon.scale.set(body.size, -body.size, 1); moon.material.side = THREE.DoubleSide; moon.renderOrder = -2; sunk.scale.y = -1;
    const drift = mirrored(new THREE.CylinderGeometry(.2, .24, .3, 6).translate(0, .16, 0), flame, floats, () => 0);
    const group = new THREE.Group().add(water, mirrored(TORII, painted(), gates, facing(gates)), mirrored(LANTERN, new THREE.MeshStandardMaterial({ color: 0x8088a0, roughness: 1, side: THREE.DoubleSide }), lamps, () => 0), mirrored(LIGHT, flame, lamps, () => 0), drift,
      mirrored(crag(9, .1, 8, .4), hill, hills, i => i, () => randFloat(.7, 1.3)), moon, sunk, fireflies(80, 0xffc080));
    group.userData.animate = (t: number) => { swell.offset.set(t * .006, t * .004); drift.rotation.y = t * .004; }; return group;
  },
  // The sanctuary: a stone court among maples, pagodas against the burning sky.
  world => {
    const slabs = new THREE.CircleGeometry(8.6, 64).rotateX(-Math.PI / 2), uv = slabs.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 17.2 / world.deck![1], uv.getY(i) * 17.2 / world.deck![1]);
    const court = new THREE.Mesh(slabs, world.deckMat = new THREE.MeshStandardMaterial({ roughness: 1, map: grain, normalMap: regolith, roughnessMap: white, metalnessMap: white, aoMap: white, metalness: 0 }));
    court.position.y = .005; court.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.RingGeometry(8.35, 8.6, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc0341c, roughness: .55 })); rim.position.y = .012; rim.receiveShadow = true;
    const towers: Spot[] = [[-26, -44, 1.3], [38, -40, 1.7], [-48, 22, 1.5], [30, 44, 1.2]], raise = (o: THREE.Object3D, i: number) => { const [x, z, size] = towers[i]; o.position.set(x, 0, z); settle(o, world, .6); o.scale.setScalar(size); o.rotation.y = Math.atan2(x, z); };
    const gates = [0, 1, 2, 3, 4].map((k): Spot => { const a = (k - 1.5) * 2 * Math.PI / 5 + .32; return [Math.sin(a) * 15, -Math.cos(a) * 15, 1.2]; }), lamps = [...Array(10)].map((_, i): Spot => { const a = i * Math.PI / 5 + .1; return [Math.sin(a) * 9.4, Math.cos(a) * 9.4, .9]; });
    const stand = (spots: Spot[]) => (o: THREE.Object3D, i: number) => { const [x, z, size] = spots[i]; o.position.set(x, 0, z); settle(o, world, 0); o.scale.setScalar(size); o.rotation.y = Math.atan2(x, z); };
    const torii = instances(TORII, painted(), 5, stand(gates), false), posts = instances(LANTERN, rocky(world, new THREE.MeshStandardMaterial({ color: world.rock, roughness: 1 }), 2), 10, stand(lamps), false); torii.castShadow = posts.castShadow = true;
    return new THREE.Group().add(court, rim, torii, posts, instances(LIGHT, flame, 10, stand(lamps), false), instances(model('pagoda'), painted(), 4, raise, false), instances(model('pagoda_light'), flame, 4, raise, false),
      cliffs(world, 12, 90, 150, [18, 36], [24, 60], .3), ...grove(world, 'broad', [...spread(18, 16, 26, .8, 1.3), ...spread(56, 26, 75, 1, 2)], 0x3c2824, [0xe0481c, 0xc8301c, 0xf08024, 0xb02420]), meadow(world, 2600, [0xa86c34, 0x8c5030], .6, 9), falling(200, 0xf0581c, .14), fireflies(40, 0xff9040));
  },
];
