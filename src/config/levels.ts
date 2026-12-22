import * as THREE from 'three';

export interface Level {
  name: string;
  hint: string;
  /** Replaces the hint in the headset, where the controls differ. */
  vrHint?: string;
  /** Aim tolerance, in degrees. */
  tol: number;
  layout: THREE.Vector3[];
  pitchCue?: boolean;
  drift?: boolean;
  sonar?: boolean;
  strip?: boolean;
  spin?: number;
  decoy?: boolean;
}

const MIXED_HEIGHTS = [1.6, 3.9, .35, 1.6, .35, 3.9, 1.6, .35];

function ring(count: number, radii: number[], heights: number[]) {
  return [...Array(count)].map((_, i) => {
    const a = i * 2 * Math.PI / count, r = radii[i % radii.length];
    return new THREE.Vector3(Math.sin(a) * r, heights[i % heights.length], -Math.cos(a) * r);
  });
}

// pitchCue: the target's beat is pitched higher for high targets and lower for low ones (HRTF elevation cues are weak).
// drift: the target slides along its ring while listened to. sonar: the target is silent, only the echo of a sonar ping
// locates it. strip: each hit removes a layer of the track. spin: rad/s the cube ring turns around the player. decoy: a second cube plays a similar sound.
export const LEVELS: Level[] = [
  { name: 'Horizon', hint: 'Tout est à hauteur de tête', tol: 21, layout: ring(8, [5], [1.6]) },
  { name: 'Hauteurs', hint: 'En haut, au milieu, en bas. Aigu = en haut', tol: 18, pitchCue: true, layout: ring(8, [3.5], MIXED_HEIGHTS) },
  { name: 'Fuyante', hint: 'La cible se déplace pendant que tu écoutes', tol: 18, drift: true, layout: ring(8, [3.5], MIXED_HEIGHTS) },
  { name: 'Sonar', hint: 'Yeux fermés, envoie un ping (S, clic droit, bouton) : l’écho vient du drone', vrHint: 'Yeux fermés, envoie un ping (A ou X) : l’écho vient du drone', tol: 16, sonar: true, layout: ring(10, [2.5, 6.5], [1.6, 1, 2.2]) },
  { name: 'Carrousel', hint: 'Les drones tournent autour de toi', tol: 18, spin: .25, layout: ring(8, [4.5], [1.6]) },
  { name: 'Leurre', hint: 'Un faux drone joue la cymbale à contretemps', tol: 18, decoy: true, layout: ring(8, [4], [1.6]) },
  { name: 'Déconstruction', hint: 'Chaque drone touché retire une couche du morceau', tol: 15, strip: true, spin: .15, decoy: true, layout: ring(12, [3, 5.5], MIXED_HEIGHTS) },
];
export const HITS_PER_LEVEL = 5;
// Where the totem of the nth hit stands around the player; halves fall between two totems.
export const bearing = (n: number) => (n - (HITS_PER_LEVEL - 1) / 2) * 2 * Math.PI / HITS_PER_LEVEL + .32;
