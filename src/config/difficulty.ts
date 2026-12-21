import { state } from '../state';

// Difficulty: how far the track steps aside while listening, how loud the target is, how forgiving the aim is,
// and how strongly the target's sound brightens as you face it (hot-cold). Difficile is the original game.
export const DIFFICULTIES = {
  easy: { name: 'Facile', hint: 'repère chaud-froid', music: .04, beacon: 1.6, tol: 1.6, cue: 1, eighths: true, listen: Infinity },
  normal: { name: 'Normal', hint: 'repère léger', music: .15, beacon: 1.25, tol: 1.25, cue: .5, listen: 10 },
  hard: { name: 'Difficile', hint: "à l'oreille seule", music: .3, beacon: 1, tol: 1, cue: 0, listen: 6 },
};
export const settings = () => DIFFICULTIES[state.difficulty];
// Records are kept per difficulty; Difficile keeps the original keys.
// Records hold the best score; the old time records are not comparable and are left behind.
export const bestKey = i => `tir-aveugle.score.${state.difficulty}.${i}`;
const RANKS = [['or', 'Or', 1300], ['argent', 'Argent', 900], ['bronze', 'Bronze', 0]];
export const rankOf = points => RANKS.find(([, , min]) => points >= min);
export const pill = points => { const [key, name] = rankOf(points); return `<span class="rank ${key}">${name}</span>`; };
export const bestOf = i => JSON.parse(localStorage.getItem(bestKey(i)) || 'null');
