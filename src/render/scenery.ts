// Scenery: what makes each level its own place, built on the first visit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ground, rock, sparse, thinned } from './land';
import { GRAVITY, emit, softDot } from './particles';
import { randFloat, smooth } from '../util';
import { CRATERS, noise, terrain } from './terrain';
import { tint, v, w } from './scratch';
import { bumpMaps, canvasTexture, sprite } from './textures';
import { ANISOTROPY, grain, regolith, rocky, white } from './surfaces';
import { planetTex, stars, sun, twin } from './celestial';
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
  caustics: () => tiled([...Array(46)].map(() => {
    const x = Math.random() * 512, y = Math.random() * 512, radii = [...Array(12)].map(() => randFloat(18, 62));
    return [...Array(13)].map((_, i) => [x + Math.cos(i * Math.PI / 6) * radii[i % 12], y + Math.sin(i * Math.PI / 6) * radii[i % 12]]);
  }), [[14, 'rgba(255,255,255,.1)'], [5, 'rgba(255,255,255,.3)']], 16),
};
export const noGlow = canvasTexture(1, 1);
ground.material.emissiveMap = noGlow;

export const SCENERY: ((world: World) => THREE.Object3D)[] = [
  world => {
    const butte = crag(9, .7, 0, .3), mat = rocky(world, new THREE.MeshStandardMaterial({ color: world.rock, roughness: 1, flatShading: true }));
    const hoodoos = instances(butte, mat, 14, o => {
      around(o, 13, 45); settle(o, world, .5); const s = randFloat(.5, 1.3);
      o.scale.set(s, randFloat(2.5, 7), s); o.rotation.y = Math.random() * 7; return tint.setScalar(randFloat(.6, 1));
    });
    hoodoos.castShadow = true;
    return new THREE.Group().add(hoodoos, instances(butte, mat, 16, o => {
      around(o, 55, 135); settle(o, world, 2); const s = randFloat(6, 16);
      o.scale.set(s, randFloat(12, 36), s * randFloat(.7, 1.3)); o.rotation.y = Math.random() * 7; return tint.setScalar(randFloat(.6, 1));
    }));
  },
  world => {
    const hubs = [...Array(20)].map(() => { around(rock, 13, 60); return [rock.position.x, rock.position.z, randFloat(2, 9)]; });
    // Columns snap to a hexagonal lattice, as cooling basalt does.
    const columns = instances(new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, .5, 0), rocky(world, new THREE.MeshStandardMaterial({ color: 0x62666c, roughness: .75, flatShading: true })), 320, (o, i) => {
      const [x, z, tall] = hubs[i % 20], a = Math.random() * 7, d = Math.random() * 4.5, row = Math.round(Math.cos(a) * d / 1.125);
      o.position.set(x + (Math.round(Math.sin(a) * d / 1.3) + (row & 1) / 2) * 1.3, -1, z + row * 1.125);
      o.scale.set(.75, 1.5 + tall * (1.2 - d / 4.5) * randFloat(.6, 1), .75); return tint.setScalar(randFloat(.6, 1.1));
    });
    const banks = billboards(puff, 14, { color: 0xe4eaec, opacity: .6 }, o => { around(o, 10, 40); o.position.y = randFloat(.3, 2); o.scale.set(randFloat(14, 26), randFloat(3, 6), 1); });
    const group = new THREE.Group().add(columns, banks);
    group.userData.animate = (t: number) => banks.rotation.y = t * .012;
    return group;
  },
  world => {
    const peaks: [x: number, y: number, z: number, size: number][] = [];
    const cones = instances(crag(10, .3, 5, .25), rocky(world, new THREE.MeshStandardMaterial({ color: 0x1a1518, roughness: .8, flatShading: true })), 7, (o, i) => {
      const a = i * .9 + Math.random() * .4, r = randFloat(105, 150), s = randFloat(35, 60), tall = randFloat(30, 65);
      o.position.set(Math.sin(a) * r, -2, Math.cos(a) * r); o.scale.set(s, tall, s); peaks.push([o.position.x, tall, o.position.z, 70]);
    }, false);
    const lakes = CRATERS.map(([x, z, size]) => {
      const y = (terrain(x, z) + size * .09) * world.relief; peaks.push([x, y + size * .4, z, size * 3.5]);
      return new THREE.CircleGeometry(size * .62, 20).rotateX(-Math.PI / 2).translate(x, y, z);
    });
    const glows = billboards(softDot, peaks.length, { color: 0xff6a20, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }, (o, i) => { o.position.fromArray(peaks[i]); o.scale.setScalar(peaks[i][3]); });
    const group = new THREE.Group().add(cones, glows, new THREE.Mesh(mergeGeometries(lakes), new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false })),
      motes(260, 28, 16, { size: .09, color: 0xff8a3a }, 'transformed.y = mod(position.y + time * .7, 16.); transformed.x += sin(time * .6 + position.z) * .5;'));
    group.userData.animate = (t: number) => glows.material.opacity = .45 + .12 * Math.sin(t * 1.3);
    return group;
  },
  world => {
    const hole = new THREE.Vector3(...world.body!.at).normalize(), shell = new THREE.SphereGeometry(1, 56, 20, 0, Math.PI * 2, 0, 1.75), pos = shell.attributes.position, open: boolean[] = [];
    for (let i = 0; i < pos.count; i++) {
      w.fromBufferAttribute(pos, i); const k = 1 + noise.noise(w.x * 4, w.y * 4, w.z * 4) * .12 + noise.noise(w.x * 11, w.y * 11, w.z * 11) * .04;
      pos.setXYZ(i, w.x * k * 100, w.y * k * 52, w.z * k * 100);
      open.push(w.fromBufferAttribute(pos, i).normalize().dot(hole) > Math.cos(.42 + noise.noise(w.x * 5, w.y * 5, w.z * 5) * .12));
    }
    const faces = shell.index!.array; shell.setIndex([...Array(faces.length / 3)].flatMap((_, f) => { const face = [...faces.subarray(f * 3, f * 3 + 3)]; return face.some(i => open[i]) ? [] : face; }));
    // Only the bounce reaches the inside of the vault: the sun is outside and the shell casts no shadow.
    const vault = new THREE.Mesh(shell, rocky(world, new THREE.MeshStandardMaterial({ color: 0x8fb8dc, roughness: .5, flatShading: true, side: THREE.BackSide, emissive: 0x0a2a4a })));
    const ice = rocky(world, new THREE.MeshStandardMaterial({ color: 0xbfe4ff, roughness: .12, metalness: .2, flatShading: true, emissive: 0x1c5a8c, emissiveIntensity: .6, envMap: world.envMap }));
    const spires = instances(new THREE.ConeGeometry(1, 1, 5).translate(0, .5, 0), ice, 120, (o, i) => {
      const hanging = i % 3 === 2, s = randFloat(.8, 3.5);
      around(o, 12, hanging ? 85 : 92); o.scale.set(s, s * randFloat(3, 7), s); o.rotation.set(randFloat(-.25, .25) + (hanging ? Math.PI : 0), Math.random() * 7, randFloat(-.25, .25));
      if (!hanging) return void settle(o, world, .5);
      o.position.y = 52 * Math.sqrt(1 - (Math.hypot(o.position.x, o.position.z) / 100) ** 2) + 3;
      if (v.copy(o.position).normalize().dot(hole) > .8) o.scale.setScalar(0);
    });
    return new THREE.Group().add(vault, spires, motes(160, 30, 14, { size: .06, color: 0xcfeaff, opacity: .7 }, 'transformed.y = mod(position.y - time * .25, 14.); transformed.x += sin(time * .3 + position.y) * .3;'));
  },
  world => {
    const hubs = [...Array(18)].map(() => { around(rock, 10, 50); return [rock.position.x, rock.position.z]; });
    const blade = canvasTexture(64, 256, ctx => {
      const across = ctx.createLinearGradient(0, 0, 64, 0);
      ([[0, '#5a6a50'], [.42, '#d8e8c8'], [.5, '#fff'], [.58, '#d8e8c8'], [1, '#5a6a50']] satisfies [number, string][]).forEach(stop => across.addColorStop(...stop)); ctx.fillStyle = across; ctx.fillRect(0, 0, 64, 256);
      ctx.strokeStyle = 'rgba(30,50,30,.35)'; ctx.beginPath();
      for (let y = 0; y < 256; y += 7) { ctx.moveTo(32, y + 6); ctx.lineTo(0, y); ctx.moveTo(32, y + 6); ctx.lineTo(64, y); }
      ctx.stroke();
      for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(${Math.random() < .5 ? '20,30,10' : '210,200,120'},${Math.random() * .3})`; ctx.beginPath(); ctx.arc(Math.random() * 64, Math.random() * 256, randFloat(1, 5), 0, 7); ctx.fill(); }
    });
    const kelp = instances(new THREE.PlaneGeometry(1, 1, 1, 10).translate(0, .5, 0), moving(new THREE.MeshLambertMaterial({ color: 0x2a7a4c, map: blade, side: THREE.DoubleSide }),
      'transformed.x *= 1. - position.y * .75; transformed.x += sin(time * .9 + instanceMatrix[3].x * .7 + position.y * 4.) * position.y * .9;'), 270, (o, i) => {
      const [x, z] = hubs[i % 18]; o.position.set(x + randFloat(-2.5, 2.5), 0, z + randFloat(-2.5, 2.5)); settle(o, world, .3);
      o.scale.set(randFloat(.4, .9), randFloat(4, 13), 1); o.rotation.y = Math.random() * 7; return tint.setScalar(randFloat(.5, 1.2));
    });
    const branches = mergeGeometries([...Array(7)].map((_, i) => new THREE.CylinderGeometry(.07, .17, 1, 5).translate(0, .5, 0).scale(1, randFloat(.6, 1.2), 1).rotateZ(i ? randFloat(.3, .9) : 0).rotateY(i * 2.4)));
    const coral = instances(branches, rocky(world, new THREE.MeshLambertMaterial({ flatShading: true }), .8), 80, (o, i) => {
      around(o, 8.5, 40); settle(o, world, .1); o.scale.setScalar(randFloat(1, 3.5)); o.rotation.y = Math.random() * 7; return tint.set([0xff4fa0, 0xffb040, 0x7a5cff, 0x40ffd0][i % 4]);
    });
    const bulbs = instances(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x2ad0c0, toneMapped: false }), 14, o => { around(o, 13, 40); settle(o, world, 0); o.scale.setScalar(randFloat(.6, 2.2)); });
    const shaft = canvasTexture(64, 256, ctx => {
      const across = ctx.createLinearGradient(0, 0, 64, 0), down = ctx.createLinearGradient(0, 0, 0, 256);
      [[0, 0], [.5, 1], [1, 0]].forEach(([at, alpha]) => across.addColorStop(at, `rgba(255,255,255,${alpha})`)); down.addColorStop(0, '#fff'); down.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = across; ctx.fillRect(0, 0, 64, 256); ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = down; ctx.fillRect(0, 0, 64, 256);
    });
    const rays = billboards(shaft, 8, { color: 0x6fe8dc, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }, o => { around(o, 12, 32); o.position.y = 14; o.scale.set(randFloat(4, 9), 30, 1); });
    const group = new THREE.Group().add(kelp, coral, bulbs, rays,
      motes(260, 28, 12, { size: .07, color: 0xbff8ee, opacity: .6 }, 'transformed.y = mod(position.y + time * .12, 12.); transformed.x += sin(time * .4 + position.y * 2.) * .25; transformed.z += cos(time * .3 + position.x) * .25;'));
    group.userData.animate = (t: number) => {
      world.glowMap!.offset.set(t * .012, Math.sin(t * .3) * .02); rays.rotation.y = Math.sin(t * .05) * .3; rays.material.opacity = .13 + .05 * Math.sin(t * .7);
      bulbs.material.color.setRGB(.16, .82, .75).multiplyScalar(.7 + .3 * Math.sin(t * 1.1));
    };
    return group;
  },
  world => {
    // A real mirror would need a second render pass. The floor is dark glass instead, with the monoliths and the sky repeated upside down beneath it.
    // Salt crust under a film of water: faint polygonal ridges, rougher than the glossy flats, catch the low suns.
    const N = 256, cells = 4, size = N / cells, sites = [...Array(cells * cells)].map((_, i) => [(i % cells + Math.random()) * size, (Math.floor(i / cells) + Math.random()) * size]);
    const salt = bumpMaps(N, .35, ctx => {
      const img = ctx.createImageData(N, N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let near = 1e9, next = 1e9;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const gx = Math.floor(x / size) + i, gy = Math.floor(y / size) + j, [sx, sy] = sites[(gy + cells) % cells * cells + (gx + cells) % cells];
          const d = Math.hypot(sx + Math.floor(gx / cells) * N - x, sy + Math.floor(gy / cells) * N - y);
          if (d < near) { next = near; near = d; } else if (d < next) next = d;
        }
        img.data.fill(48 + (1 - smooth(next - near, 0, 6)) * 45 + noise.noise(x * .06, y * .06, 9) * 12, (y * N + x) * 4, (y * N + x) * 4 + 3); img.data[(y * N + x) * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    });
    Object.values(salt).forEach(map => { map.repeat.setScalar(128); map.anisotropy = ANISOTROPY; });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(395, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c0a14, roughness: 1, roughnessMap: salt.relief, normalMap: salt.normal, transparent: true, opacity: .7 }));
    floor.receiveShadow = true; floor.renderOrder = -1;
    const slots = [...Array(225)].map((_, i) => [(i % 15 - 7) * 10, (Math.floor(i / 15) - 7) * 10]).filter(([x, z]) => x || z).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    const seam = canvasTexture(64, 64, ctx => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 64, 64); ctx.fillStyle = '#fff'; ctx.fillRect(30, 0, 4, 64); });
    // Nearest first and in pairs, so that thinning keeps each monolith with its reflection.
    const slab = new THREE.BoxGeometry(1.4, 1, .4).translate(0, .5, 0), dark = rocky(world, new THREE.MeshStandardMaterial({ color: 0x0a0a10, roughness: .35, metalness: .4, envMap: world.envMap,
      emissive: 0xc8a8ff, emissiveMap: seam, emissiveIntensity: 1.5, side: THREE.DoubleSide }), 4);
    const stand = (from: number, count: number, thin: boolean) => instances(slab, dark, count, (o, i) => {
      const [x, z] = slots[i + from >> 1]; o.position.set(x, 0, z); o.scale.y = (7 + 3 * Math.sin(Math.hypot(x, z) * .12)) * (i & 1 ? -1 : 1);
    }, thin);
    // The 24 nearest always cast a shadow; the others only where the full shadow map is affordable.
    const near = stand(0, 48, false), far = stand(48, slots.length * 2 - 48, true);
    near.castShadow = true; far.castShadow = !sparse; far.userData.fullShadow = true;
    // Mirrored from the world's data rather than from the live sprites: this may be built while another world is on screen.
    const below = [new THREE.Sprite(sun.material), new THREE.Sprite(twin.material), sprite(planetTex, { depthWrite: false, side: THREE.DoubleSide })], sunk = new THREE.Points(stars.geometry, stars.material);
    ([[world.sun.dir, 300, world.sun.size, world.sun.size], [world.twin!.dir, 300, ...world.twin!.size], [world.body!.at, 0, world.body!.size, -world.body!.size]] satisfies [at: THREE.Vector3Tuple, reach: number, wide: number, tall: number][]).forEach(([at, reach, wide, tall], i) => {
      below[i].position.set(...at); if (reach) below[i].position.setLength(reach); below[i].position.y *= -1; below[i].scale.set(wide, tall, 1); below[i].renderOrder = -2;
    });
    sunk.scale.y = -1;
    return new THREE.Group().add(floor, near, far, sunk, ...below);
  },
  world => {
    const plates = new THREE.CircleGeometry(8.6, 64).rotateX(-Math.PI / 2), uv = plates.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 17.2 / world.deck![1], uv.getY(i) * 17.2 / world.deck![1]);
    const deck = new THREE.Mesh(plates, world.deckMat = new THREE.MeshStandardMaterial({ roughness: .75, metalness: .6, envMap: world.envMap, map: grain, normalMap: regolith, roughnessMap: white, metalnessMap: white, aoMap: white }));
    const hazard = new THREE.Mesh(mergeGeometries([...Array(30)].map((_, i) => new THREE.RingGeometry(8.2, 8.5, 3, 1, i * Math.PI / 15, Math.PI / 30))).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd99a1c, roughness: .8 }));
    hazard.position.y = .012; hazard.receiveShadow = true;
    deck.position.y = .005; deck.receiveShadow = true;
    const lattice = canvasTexture(128, 128, ctx => {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.strokeRect(0, 0, 128, 128);
      ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(128, 128); ctx.moveTo(128, 0); ctx.lineTo(0, 128); ctx.stroke();
      // Rust and soot, painted on the girders only.
      ctx.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(${Math.random() < .6 ? '170,80,35' : '25,18,16'},${Math.random() * .6})`; ctx.beginPath(); ctx.arc(Math.random() * 128, Math.random() * 128, randFloat(1, 7), 0, 7); ctx.fill(); }
    });
    lattice.wrapS = lattice.wrapT = THREE.RepeatWrapping; lattice.repeat.set(4, 6);
    const tips: THREE.Vector3[][] = [], lamps: number[] = [], strands: number[] = [], breaks: THREE.Vector3[] = [];
    const pylons = instances(mergeGeometries([new THREE.CylinderGeometry(.25, 1, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, .5, 0), new THREE.BoxGeometry(2.6, .05, .25).translate(0, .78, 0), new THREE.BoxGeometry(1.8, .05, .2).translate(0, .93, 0)]),
      new THREE.MeshStandardMaterial({ map: lattice, alphaTest: .5, side: THREE.DoubleSide, color: 0xa89a90, roughness: .85, metalness: .4 }), 9, (o, i) => {
        const a = i * .7 + .2, r = i % 2 ? 46 : 17, tall = randFloat(28, 40);
        o.position.set(Math.sin(a) * r, -1, Math.cos(a) * r); o.rotation.set(0, a, randFloat(-.12, .12)); o.scale.set(4, tall, 4); o.updateMatrix();
        tips.push([-1.3, 1.3].map(x => new THREE.Vector3(x, .78, 0).applyMatrix4(o.matrix))); lamps.push(...v.set(0, 1, 0).applyMatrix4(o.matrix).toArray());
      }, false);
    // Every third cable has snapped and hangs to the ground.
    tips.forEach(([, from], i) => {
      const to = tips[(i + 1) % tips.length][0], snapped = i % 3 === 2, sag = from.distanceTo(to) * .12;
      if (snapped) breaks.push(from);
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, p = snapped ? [from.x + (to.x - from.x) * t * .3, from.y * (1 - t) ** 2, from.z + (to.z - from.z) * t * .3] : [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - sag * 4 * t * (1 - t), from.z + (to.z - from.z) * t];
        strands.push(...p); if (k % 12) strands.push(...p);
      }
    });
    const cables = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(strands, 3)), new THREE.LineBasicMaterial({ color: 0x0a0a0c }));
    const windows = canvasTexture(64, 128, ctx => {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 64, 128);
      for (let i = 0; i < 26; i++) { ctx.fillStyle = Math.random() < .3 ? '#ff3a20' : '#ffb060'; ctx.fillRect(Math.floor(Math.random() * 64), Math.floor(Math.random() * 128), 1, 1 + Math.floor(Math.random() * 2)); }
    });
    windows.magFilter = THREE.NearestFilter;
    const hulk = rocky(world, new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: .9, emissive: 0xffffff, emissiveMap: windows }), 14);
    const towers = instances(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), hulk, 44, (o, i) => {
      around(o, 75, 170); o.position.y = -5; const s = randFloat(8, 26);
      o.scale.set(s, randFloat(20, 110), s * randFloat(.6, 1.4)); o.rotation.set(randFloat(-.06, .06), Math.random() * 7, randFloat(-.08, .08));
      if (i < 8) lamps.push(o.position.x, o.scale.y - 5, o.position.z);
    });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(130, 7, 5, 40, Math.PI * .72), hulk); arc.position.set(20, -10, -175); arc.rotation.y = .5;
    const beacons = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3)),
      new THREE.PointsMaterial({ map: softDot, color: 0xff2a1a, size: 18, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    beacons.frustumCulled = cables.frustumCulled = false;
    const smoke = billboards(puff, 10, { color: 0x1a1416, opacity: .6 }, o => { around(o, 22, 70); o.position.y = randFloat(8, 22); o.scale.set(randFloat(10, 18), randFloat(24, 44), 1); });
    const group = new THREE.Group().add(deck, hazard, pylons, cables, towers, arc, beacons, smoke);
    group.userData.animate = (t: number, dt: number) => {
      smoke.rotation.y = t * .008; beacons.material.opacity = Math.sin(t * 3) > 0 ? 1 : .15;
      if (Math.random() < dt * 1.2) { const at = breaks[Math.floor(Math.random() * breaks.length)]; for (let i = 0; i < 6; i++) emit(at, { color: 0xffd28a, size: .35, life: 1.2, gravity: GRAVITY, additive: true, spread: 3, lift: 1 }); }
    };
    return group;
  },
];
