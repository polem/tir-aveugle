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
  glow?: { map: 'cracks'; color: number; level: number };
  sun: { color: number; intensity: number; dir: Vec3; size: number };
  body?: Body;
  /** What settles on the upward faces of the stone: moss, snow or fallen leaves. */
  cap?: [color: number, amount: number];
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

// One place per level, on Onpa's way from Hibouto's clearing to the sanctuary. ground: [base, dark patches, crater ejecta]; relief scales the terrain height, rocks included; land: false drops the terrain.
// sky: gradient stops from the zenith (0) through the horizon (.5) to the nadir (1). fog: [colour, exp² density]. ambient: light falling from the sky. glow: emissive map of the ground.
// clouds: [photographed sky, colour, cover, turn]; a world without land sees them mirrored below the horizon.
// soil, stone and deck name a photo-scanned surface and the metres one tile covers. exposure is the tone mapping exposure.
// sun.size is a sprite size at 300 m; by night the sun is the moon. body.at is the position of a second moon.
export const WORLDS: World[] = [
  // Hibouto's clearing under the moon.
  { ground: [0x3c5a44, 0x20382e, 0x5a7a62], soil: ['damp_sand', 3], stone: ['cliff_side', 5], exposure: 1.5, roughness: 1, rock: 0x6a7480, rockRoughness: .95, pad: 0x9fc0ff, dust: 0x6a7c70, bounce: [0x4c6c80, 3.6], ambient: 0x86a4f0, relief: .6, cap: [0x3c5c34, .8], stars: [1100, 1.6, 0xdfe8ff],
    sky: [[0, '#070c26'], [.3, '#152863'], [.46, '#3a5a9c'], [.5, '#7390c4'], [.51, '#1a2a44'], [1, '#0a1220']], fog: [0x2f4878, .011], clouds: ['cumulus', '#8fa8dc', .3, .1],
    sun: { color: 0xb4ccff, intensity: 6, dir: [.3, .5, -.8], size: 110 } },
  // Wooded canyon in the morning.
  { ground: [0xa08c58, 0x6c7a3c, 0xc8a878], soil: ['gravelly_sand', 2.5], stone: ['cliff_side', 6], exposure: 1, roughness: 1, rock: 0xc08c62, rockRoughness: .95, pad: 0xf0e2b8, dust: 0xc8ac80, bounce: [0x8c7c4c, 2.6], ambient: 0x86acd0, relief: .8, cap: [0x62802c, .9], stars: [0, 1.5, 0xffffff],
    sky: [[0, '#2766b8'], [.3, '#5c9edc'], [.47, '#b4d6ea'], [.5, '#dcebee'], [.51, '#8c8a60'], [1, '#5a5a3c']], fog: [0xb4ccd4, .0055], clouds: ['cumulus', '#ffffff', .85, .3],
    sun: { color: 0xffedc8, intensity: 7.5, dir: [.62, .56, -.5], size: 40 } },
  // Bamboo grove in the mist.
  { ground: [0x74703c, 0x4c5628, 0x968c50], soil: ['damp_sand', 3], stone: ['dark_rock_02', 4], exposure: 1.05, roughness: 1, rock: 0x6c7464, rockRoughness: .9, pad: 0xf0f0c0, dust: 0xa8a070, bounce: [0x7c8440, 2.4], ambient: 0xa8c490, relief: .4, cap: [0x5c8030, .9], stars: [0, 1.5, 0xffffff],
    sky: [[0, '#7ea884'], [.35, '#b4cc9c'], [.5, '#dfe8bc'], [1, '#c4d09c']], fog: [0xccdaa8, .026], clouds: ['overcast', '#eef2d0', .5, 0],
    sun: { color: 0xfff0c0, intensity: 6, dir: [-.45, .7, -.55], size: 90 } },
  // Mountain pass in the snow.
  { ground: [0xe6eef8, 0xa8bcd4, 0xffffff], soil: ['snow_02', 4], stone: ['dark_rock_02', 5], exposure: .85, roughness: .8, rock: 0x84868c, rockRoughness: .8, pad: 0x3c5a80, dust: 0xe8f0fa, bounce: [0xa8c0e0, 2.2], ambient: 0x7ca8e0, relief: .8, cap: [0xf2f7ff, 1], stars: [0, 1.5, 0xffffff],
    sky: [[0, '#1b58ac'], [.3, '#4c90d8'], [.47, '#a8d0f0'], [.5, '#dcecf8'], [1, '#c4d8ec']], fog: [0xc0d8f0, .004], clouds: ['cumulus', '#ffffff', .8, .55],
    sun: { color: 0xfff0d8, intensity: 6, dir: [-.6, .5, -.6], size: 40 } },
  // Overgrown ruins at a violet dusk.
  { ground: [0x7c6c5c, 0x545c3c, 0xa88c80], soil: ['damp_sand', 3], stone: ['damaged_concrete_floor', 4], exposure: 1.15, roughness: 1, rock: 0xa8948c, rockRoughness: .95, pad: 0xffd0b0, dust: 0xc09c98, bounce: [0x8c5c70, 2.6], ambient: 0x7860c0, relief: .5, cap: [0x6c7c34, .85], stars: [350, 1.6, 0xffe8f0],
    sky: [[0, '#231f6c'], [.26, '#5c44ac'], [.42, '#c070c0'], [.5, '#ffb890'], [.51, '#7c5470'], [1, '#3c2c4c']], fog: [0xb880ac, .0075], clouds: ['cumulus', '#ffb0b8', .7, .15],
    sun: { color: 0xffb070, intensity: 7.5, dir: [-.7, .3, -.62], size: 60 } },
  // Mirror lake: gates and lanterns standing on still water.
  { land: false, ground: [0, 0, 0], stone: ['dark_rock_02', 6], exposure: 1.3, roughness: 1, rock: 0x3c4468, rockRoughness: 1, pad: 0xffc890, dust: 0xa8bce0, bounce: [0x6c6ca0, 2], ambient: 0x4c5ca8, relief: 0, stars: [1400, 1.5, 0xe8ecff],
    sky: [[0, '#060a22'], [.34, '#1c2a62'], [.46, '#6c5c9c'], [.498, '#f0a890'], [.502, '#f0a890'], [.54, '#6c5c9c'], [.66, '#1c2a62'], [1, '#060a22']], fog: [0x54508c, .004], clouds: ['cumulus', '#d898b0', .5, .7],
    sun: { color: 0xffb890, intensity: 5.5, dir: [.3, .32, .9], size: 0 },
    body: { at: [-60, 95, -230], size: 110, bands: ['#eef0f8', '#dfe4f0', '#f4f5fa', '#d4daea', '#e8ecf5', '#dae0ee', '#f0f2f8', '#e0e5f0'] } },
  // The sanctuary in autumn, under a burning sky.
  { ground: [0x74482c, 0x4a2c22, 0xa8602c], soil: ['gravelly_sand', 3], stone: ['dark_rock_02', 4], deck: ['damaged_concrete_floor', 3], exposure: 1.2, roughness: 1, rock: 0x6c5c58, rockRoughness: .9, pad: 0xff9f38, dust: 0xa86c48, bounce: [0x8c3c20, 2.8], ambient: 0x70406c, relief: .5, cap: [0xa8481c, .7], stars: [300, 1.5, 0xffd8c0],
    sky: [[0, '#160818'], [.28, '#4c1430'], [.43, '#b83424'], [.5, '#ff9440'], [.51, '#5c2418'], [1, '#2a100c']], fog: [0x8c3c24, .008], clouds: ['overcast', '#5c1c24', .6, .3], glow: { map: 'cracks', color: 0xff7a1c, level: .7 },
    sun: { color: 0xff9050, intensity: 8, dir: [.2, .3, -.9], size: 80 } },
];
