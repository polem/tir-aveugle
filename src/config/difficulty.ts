import { state } from '../state';

// Difficulty: how far the track steps aside while listening, how loud the target is, how forgiving the aim is,
// and how strongly the target's sound brightens as you face it (hot-cold). Difficile is the original game.
export interface Difficulty {
  name: string;
  hint: string;
  music: number;
  beacon: number;
  tol: number;
  cue: number;
  listen: number;
  eighths?: boolean;
}
export type DifficultyKey = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: Record<DifficultyKey, Difficulty> = {
  easy: { name: 'Facile', hint: 'repère chaud-froid', music: .04, beacon: 1.6, tol: 1.6, cue: 1, eighths: true, listen: Infinity },
  normal: { name: 'Normal', hint: 'repère léger', music: .15, beacon: 1.25, tol: 1.25, cue: .5, listen: 10 },
  hard: { name: 'Difficile', hint: "à l'oreille seule", music: .3, beacon: 1, tol: 1, cue: 0, listen: 6 },
};
export const settings = () => DIFFICULTIES[state.difficulty];
// Records are kept per difficulty; Difficile keeps the original keys.
// Records hold the best score; the old time records are not comparable and are left behind.
export const bestKey = (i: number) => `tir-aveugle.score.${state.difficulty}.${i}`;
const RANKS: [key: string, name: string, min: number][] = [['or', 'Or', 1300], ['argent', 'Argent', 900], ['bronze', 'Bronze', 0]];
export const rankOf = (points: number) => RANKS.find(([, , min]) => points >= min)!;
export const pill = (points: number) => { const [key, name] = rankOf(points); return `<span class="rank ${key}">${name}</span>`; };
export interface Best { score: number; time: number; shots: number }
export const bestOf = (i: number): Best | null => JSON.parse(localStorage.getItem(bestKey(i)) || 'null');
