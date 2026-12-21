import type * as THREE from 'three';

type Vec3 = [x: number, y: number, z: number];
export type SkyKind = 'cumulus' | 'overcast';
/** A planet seen in the sky. */
export interface Body { at: Vec3; size: number; bands: string[]; rings?: string; clouds?: string; daylit?: boolean }
/** A photo-scanned surface, or the procedural stand-in; gain balances the map's mean colour against the world's palette. */
export interface Surface { map: THREE.Texture; normalMap?: THREE.Texture; arm: THREE.Texture; gain: THREE.Color }
export type Part = 'soil' | 'stone' | 'deck';
export type RockMaterial = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

export interface World {
  land?: false;
  ground: [base: number, dark: number, ejecta: number];
  soil?: [slug: string, tile: number];
  stone: [slug: string, tile: number];
  deck?: [slug: string, tile: number];
  exposure: number;
  roughness: number;
  rock: number;
  rockRoughness: number;
  pad: number;
  dust: number;
  bounce: [color: number, level: number];
  ambient: number;
  relief: number;
  stars: [count: number, size: number, color: number];
  sky: [stop: number, color: string][];
  fog: [color: number, density: number];
  clouds: [kind: SkyKind, color: string, cover: number, turn: number];
  glow?: { map: 'cracks' | 'caustics'; color: number; level: number };
  sun: { color: number; intensity: number; dir: Vec3; size: number };
  twin?: { color: number; dir: Vec3; size: [width: number, height: number]; rotation?: number };
  body?: Body;
  // Filled in at run time: the prefiltered environment, the baked sunlight per ground vertex, the surfaces once
  // fetched, the materials that take the stone surface, and the world's own scenery once built.
  envMap?: THREE.Texture;
  lit?: Uint8Array;
  skin?: Record<Part, Surface>;
  stones?: [RockMaterial, THREE.Color][];
  deckMat?: THREE.MeshStandardMaterial;
  glowMap?: THREE.Texture;
  scenery?: THREE.Object3D;
}

// One place per level. ground: [base, dark patches, crater ejecta]; relief scales the terrain height, rocks included; land: false drops the terrain.
// sky: gradient stops from the zenith (0) through the horizon (.5) to the nadir (1). fog: [colour, exp² density]. ambient: light falling from the sky. glow: emissive map of the ground.
// clouds: [photographed sky, colour, cover, turn]; a world without land sees them mirrored below the horizon.
// soil, stone and deck name a photo-scanned surface and the metres one tile covers. exposure is the tone mapping exposure.
// sun.size and twin.size are sprite sizes at 300 m; twin is a second disc sharing the sun's light. body.at is the planet's position, body.rings a ring colour, body.daylit a planet seen through a lit sky.
export const WORLDS: World[] = [
  // Desert at dusk.
  { ground: [0xd9a066, 0xa8683a, 0xf0d2a4], soil: ['gravelly_sand', 2.5], stone: ['cliff_side', 5], exposure: 1.1, roughness: 1, rock: 0xb07c54, rockRoughness: .95, pad: 0xe6c79c, dust: 0xc9955c, bounce: [0xb98250, 2.2], ambient: 0x3a2a5c, relief: 1, stars: [500, 1.5, 0xc8b8e0],
    sky: [[0, '#0b0a24'], [.28, '#3b1d52'], [.42, '#b5475a'], [.5, '#ffac5e'], [.515, '#5a2c22'], [1, '#2a1410']], fog: [0xd98a5a, .0035], clouds: ['cumulus', '#f0a080', .6, 0],
    sun: { color: 0xffb070, intensity: 8, dir: [.78, .26, -.5], size: 46 },
    body: { at: [-150, 95, -200], size: 120, daylit: true, bands: ['#c9d3e6', '#8fa3c7', '#dfe3ea', '#6f86b3', '#aebbd6', '#8296c0', '#d3d9e6', '#7289b5'], rings: '#b9ae9c' } },
  // Basalt plateau in the fog.
  { ground: [0x4c5056, 0x2b2d32, 0x74787c], soil: ['dark_rock_02', 4], stone: ['dark_rock_02', 4], exposure: 1.05, roughness: .85, rock: 0x3a3c42, rockRoughness: .8, pad: 0xc8d2d4, dust: 0x8a9092, bounce: [0x6a7074, 2.4], ambient: 0x8a9498, relief: .3, stars: [0, 1.5, 0xffffff],
    sky: [[0, '#565e64'], [.35, '#7a8386'], [.5, '#8f989a'], [1, '#8f989a']], fog: [0x8f989a, .02], clouds: ['overcast', '#c4cacc', .55, 0],
    sun: { color: 0xe8eef0, intensity: 4.5, dir: [-.55, .6, .5], size: 30 } },
  // Lava field under a red giant.
  { ground: [0x2b2629, 0x0e0c10, 0x6a3524], soil: ['mud_cracked_dry_03', 3], stone: ['dark_rock_02', 4], exposure: 1.1, roughness: .5, rock: 0x17151a, rockRoughness: .3, pad: 0xff8a4a, dust: 0x4a3a38, bounce: [0x8a3018, 2.6], ambient: 0x3a0c06, relief: 1.35, stars: [250, 1.5, 0xffc9a8],
    sky: [[0, '#0c0304'], [.3, '#2c0906'], [.46, '#8a2a10'], [.5, '#d05a1c'], [.51, '#3a1008'], [1, '#1a0604']], fog: [0x7a2810, .005], clouds: ['overcast', '#140606', .75, .3], glow: { map: 'cracks', color: 0xff5a14, level: 1.8 },
    sun: { color: 0xff6a3a, intensity: 12, dir: [-.62, .34, -.7], size: 300 } },
  // Ice cavern, open on a ringed planet.
  { ground: [0x9cc4e6, 0x5f8fc4, 0xeaf6ff], soil: ['snow_02', 4], stone: ['snow_02', 5], exposure: 1.1, roughness: .3, rock: 0x9cc3e2, rockRoughness: .25, pad: 0x16324f, dust: 0xdcecf8, bounce: [0x6f9fd8, 2.6], ambient: 0x284a78, relief: .3, stars: [1100, 1.5, 0xdfeaff],
    sky: [[0, '#000'], [1, '#000']], fog: [0x0c2038, .005], clouds: ['overcast', '#3e62a8', .7, .6],
    sun: { color: 0xeaf3ff, intensity: 6, dir: [.05, .62, -.78], size: 22 },
    body: { at: [70, 120, -220], size: 300, bands: ['#e6cf9f', '#c99a5e', '#efe0b8', '#b9824a', '#dcc08a', '#c08c52', '#ead6a6', '#a9743e'], rings: '#d8c9a4' } },
  // Alien sea floor.
  { ground: [0x3e6e78, 0x1e4450, 0x9ad0c0], soil: ['damp_sand', 3], stone: ['coral_ground_02', 3], exposure: 1.15, roughness: 1, rock: 0x24505a, rockRoughness: .9, pad: 0x9af0e0, dust: 0x9ad0c0, bounce: [0x1c6a70, 2.6], ambient: 0x2a8a90, relief: .9, stars: [0, 1.5, 0xffffff],
    sky: [[0, '#2aa6a8'], [.2, '#0c5a6c'], [.5, '#04283a'], [1, '#04283a']], fog: [0x04283a, .035], clouds: ['cumulus', '#8ff4ea', .2, .5], glow: { map: 'caustics', color: 0x7fffe6, level: .9 },
    sun: { color: 0x9ff0e4, intensity: 5, dir: [.12, .96, .2], size: 120 } },
  // Mirror salt flat and its grid of monoliths.
  { land: false, ground: [0, 0, 0], stone: ['dark_rock_02', 4], exposure: 1.15, roughness: 1, rock: 0, rockRoughness: 1, pad: 0xd8c8ff, dust: 0xd8caee, bounce: [0x8e78bc, 1.6], ambient: 0, relief: 0, stars: [1400, 1.5, 0xf0e4ff],
    sky: [[0, '#04030a'], [.44, '#1a1030'], [.497, '#b88ae0'], [.503, '#b88ae0'], [.56, '#1a1030'], [1, '#04030a']], fog: [0, 0], clouds: ['overcast', '#5a3a8a', .45, .15],
    sun: { color: 0xffe9d8, intensity: 8.5, dir: [-.5, .22, -.78], size: 56 }, twin: { color: 0xff8a5a, dir: [-.4, .16, -.86], size: [34, 34] },
    body: { at: [190, 130, -60], size: 70, bands: ['#f0b8d8', '#c878b8', '#f6d0e6', '#a85aa0', '#e0a0cc', '#b868ac', '#f2c4de', '#9a5096'] } },
  // Derelict machine city.
  { ground: [0x2c2c30, 0x131316, 0x5c3a28], soil: ['damaged_concrete_floor', 6], stone: ['damaged_concrete_floor', 5], deck: ['metal_plate', 1.2], exposure: 1.25, roughness: .7, rock: 0x1c1c20, rockRoughness: .5, pad: 0xffb020, dust: 0x5a5050, bounce: [0x5a2a20, 2.4], ambient: 0x181c26, relief: .5, stars: [250, 1.5, 0xb8c0d0],
    sky: [[0, '#040507'], [.3, '#120c0e'], [.47, '#4a1a12'], [.5, '#7a2a16'], [.51, '#140a0a'], [1, '#0a0606']], fog: [0x24100e, .0045], clouds: ['overcast', '#4a2018', .7, .8],
    sun: { color: 0xb8c8e0, intensity: 6, dir: [.2, .62, -.76], size: 14 } },
];
