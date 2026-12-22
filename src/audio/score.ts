import { Midi } from '@tonejs/midi';

/** Offset and length are in sixteenths; the offset is counted from the step the note falls in. */
export interface Hit { part: string; note: number; velocity: number; offset: number; length: number }
export interface Score { bpm: number; steps: Hit[][] }

export async function loadScore(url: string, parts: object): Promise<Score> {
  const midi = await Midi.fromUrl(url), sixteenth = midi.header.ppq / 4, steps: Hit[][] = [];
  for (const { name, notes } of midi.tracks) {
    if (notes.length && !(name in parts)) throw new Error(`${url}: unknown track "${name}"`);
    for (const { midi: note, velocity, ticks, durationTicks } of notes) {
      const step = Math.floor(ticks / sixteenth);
      (steps[step] ??= []).push({ part: name, note, velocity, offset: ticks / sixteenth - step, length: durationTicks / sixteenth });
    }
  }
  return { bpm: midi.header.tempos[0].bpm, steps };
}
