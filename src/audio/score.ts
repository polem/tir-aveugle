import { parseMidi } from 'midi-file';

/** The MIDI track names the engine plays (see PARTS in music.ts). */
export const PART_NAMES = ['target', 'kick', 'hats', 'open', 'clap', 'snare', 'crash', 'ride', 'clang', 'sub', 'seq', 'ost', 'stab', 'm1', 'braam', 'choirLow', 'choirHigh'] as const;
export type Part = typeof PART_NAMES[number];
/** Offset and length are in sixteenths; the offset is counted from the step the note falls in. */
export interface Hit { part: Part; note: number; velocity: number; offset: number; length: number }
export interface Score { bpm: number; steps: Hit[][] }

const isPart = (name: string): name is Part => (PART_NAMES as readonly string[]).includes(name);

export function readScore(bytes: Uint8Array): Score {
  const { header, tracks } = parseMidi(bytes), sixteenth = header.ticksPerBeat! / 4, steps: Hit[][] = [];
  let bpm: number | undefined;
  for (const events of tracks) {
    let name = '', ticks = 0;
    const held = new Map<number, { hit: Hit; since: number }>();
    for (const event of events) {
      ticks += event.deltaTime;
      if (event.type === 'trackName') name = event.text;
      if (event.type === 'setTempo') bpm ??= 6e7 / event.microsecondsPerBeat;
      if (event.type === 'noteOn') {
        if (!isPart(name)) throw new Error(`Unknown MIDI track "${name}", expected one of: ${PART_NAMES.join(', ')}`);
        const at = ticks / sixteenth, step = Math.floor(at), hit = { part: name, note: event.noteNumber, velocity: event.velocity / 127, offset: at - step, length: 0 };
        (steps[step] ??= []).push(hit); held.set(event.noteNumber, { hit, since: ticks });
      }
      if (event.type === 'noteOff') {
        const note = held.get(event.noteNumber);
        if (note) { note.hit.length = (ticks - note.since) / sixteenth; held.delete(event.noteNumber); }
      }
    }
  }
  // 120 is the MIDI standard's tempo when a file sets none.
  return { bpm: bpm ?? 120, steps };
}
export const loadScore = async (url: string) => readScore(new Uint8Array(await (await fetch(url)).arrayBuffer()));
