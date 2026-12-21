// One progressive underground track per level (deep Detroit, dub techno, acid, ambient, electro, minimal, industrial)
// on a shared engine. Closing the eyes drowns it; only the track's own beat stays clear, played from the target.
import { HITS_PER_LEVEL, LEVELS } from '../config/levels';
import { state } from '../state';
import { targetPosition } from '../render/drones';
import { ac, beaconBus, out, sources } from './engine';
import { ROOT, filter, hz, noiseBuffer, pan, shaper } from './dsp';
import { desk } from './mixer';
import { lean } from '../render/renderer';
import { type Single, bank } from './bank';
import { settings } from '../config/difficulty';

function beatRate() {
  if (!LEVELS[state.level].pitchCue) return 1;
  const y = targetPosition().y;
  return y > 2 ? 1.35 : y < 1 ? .75 : 1;
}
// House rhythm everywhere: four on the floor, closed hats on the sixteenths around an open hat on every off-beat.
const FOUR = [0, 4, 8, 12], HOUSE_HATS = [.15, .3, 0, .35, .15, .3, 0, .35, .15, .3, 0, .35, .15, .3, 0, .45];
// root: MIDI bass note. kick/hat/stab: bank buffers; kicks: kick steps in the bar (the target plays them too).
// seq: mono-synth cell (null rests, octave notes accented), one note every `pulse` sixteenths unless the track sets it.
// voice: mono-synth waveform, env: filter envelope depth (cents), q: resonance scale, drive. ring/air: drone colour (Hz).
// stabSteps/stabEvery: stab rhythm. mix: per-part level scale (1 when absent). stabFloor keeps the stab in sparse sections.
// m1Mix: M1 piano level. tail: mono-synth release (s); metal: how much of it is ring-modulated by the drone's carrier; echoSteps: dub delay time in sixteenths.
// padLine: the choir's note per four-bar phrase (semitones, dark intervals only); padVoicing: its upper voice's interval per phrase.
interface Track {
  name: string; bpm: number; swing: number; root: number; kick: Single; hat: Single; kicks: number[]; hats: number[]; pulse?: number;
  seq: (number | null)[]; voice: OscillatorType; env: number; q: number; drive: number; ring: number; air: number;
  stab: Single; stabSteps: number[]; stabEvery: number; stabFloor?: number; clangSteps?: number[]; mix?: Record<string, number>;
  m1Mix?: number; tail?: number; metal?: number; echoSteps?: number; padLine: number[]; padVoicing: number[];
}
export const TRACKS: Track[] = [
  { name: 'Detroit', tail: .08, metal: .3, padLine: [0, 0, -2, 0, 1, 0, -2, -5], padVoicing: [0, 5, 7, 0], bpm: 118, swing: .16, root: 33, kick: 'kick', hat: 'hat', kicks: FOUR, hats: HOUSE_HATS,
    seq: [0, 0, 12, 0, 1], voice: 'square', env: 1400, q: .6, drive: 1.5, ring: 293, air: 1318, stab: 'stab', stabSteps: [3], stabEvery: 2, mix: { pads: 1.6, sheen: .6, seq: .6, clang: .2 } },
  { name: 'Dub', m1Mix: .6, metal: 0, padLine: [0, -2, 0, -5, 0, -2, 1, 0], padVoicing: [7, 7, 5, 10], bpm: 119, swing: .16, root: 31, kick: 'dubKick', hat: 'hat', kicks: FOUR, hats: HOUSE_HATS,
   
    seq: [0], voice: 'sine', env: 600, q: .3, drive: 1, ring: 211, air: 1175, stab: 'dubChord', stabSteps: [2, 10], stabEvery: 1, stabFloor: .5,
    mix: { ost: 0, braam: .5, seq: 0, pads: 0, drone: .8, echo: 1.5, clang: 0, ride: .6, air: .3, hats: .6, open: .5, clap: .7, snare: .8, rumble: 1.2 } },
  { name: 'Acid', m1Mix: 0, tail: .015, metal: .15, padLine: [0, 1, 0, -2], padVoicing: [0, 0, 6, 0], bpm: 121, swing: .14, root: 29, kick: 'kick', hat: 'hat', kicks: FOUR, hats: HOUSE_HATS, pulse: 1,
    seq: [0, null, 0, 12, null, 0, 1, null, 0, 0, null, 13, 0, null, 12, 0], voice: 'sawtooth', env: 3000, q: 1.1, drive: 3, ring: 367, air: 880,
    stab: 'stab', stabSteps: [3], stabEvery: 4, mix: { ost: .5, braam: .5, seq: 1.6, pads: 0, drone: .3, sheen: 0, stab: 0, clang: .3, echo: .5, clap: 1.2, open: 1.2 } },
  { name: 'Ambient', m1Mix: 1.2, tail: .3, metal: .45, echoSteps: 6, padLine: [0, -2, 0, 1, 0, -5, -2, 0], padVoicing: [7, 7, 5, 6], bpm: 118, swing: .14, root: 35, kick: 'boom', hat: 'hat', kicks: FOUR, hats: HOUSE_HATS,
    seq: [0, null, 7, null, 1, null], pulse: 6, voice: 'triangle', env: 500, q: .2, drive: 1,
    ring: 523, air: 1976, stab: 'bell', stabSteps: [0, 7], stabEvery: 2, stabFloor: .6,
    mix: { ost: .6, kick: .45, snare: .3, clap: .3, hats: .4, open: .3, ride: .5, seq: .8, pads: 1.8, drone: 1.2, air: 1.6, echo: 1.6, clang: 0, rumble: .4, sub: .5 } },
  { name: 'Electro', m1Mix: 0, tail: .03, metal: .3, padLine: [0, 0, 3, -2, 0, 0, 1, -2], padVoicing: [0, 7, 0, 5], bpm: 122, swing: .14, root: 34, kick: 'boom', hat: 'hat', kicks: FOUR, hats: HOUSE_HATS,
    seq: [0, 0, 12, 0, null, 3, 0, 1], pulse: 2, voice: 'sawtooth', env: 2200, q: .8, drive: 2.5,
    ring: 177, air: 1047, stab: 'blip', stabSteps: [7, 15], stabEvery: 2, mix: { ost: .8, braam: .5, pads: 0, drone: .4, sheen: 1.2, seq: 1.3, clap: 1.3, snare: 1.2, open: .4, ride: .6, air: 1.5, clang: .5, rumble: .5 } },
  { name: 'Minimal', m1Mix: 0, tail: .05, metal: .2, echoSteps: 5, padLine: [0, 0, 0, 1, 0, 0, -2, 0], padVoicing: [0, 0, 5, 0], bpm: 122, swing: .16, root: 32, kick: 'kick', hat: 'hat', kicks: FOUR, hats: HOUSE_HATS,
    seq: [0, 1, 0, 12, 1], voice: 'square', env: 900, q: .4, drive: 1.2, ring: 443, air: 1568, stab: 'blip', stabSteps: [3, 6, 11], stabEvery: 1, stabFloor: .5,
    mix: { ost: 0, braam: 0, pads: 0, drone: .3, sheen: 0, air: 0, echo: .5, clang: 0, seq: 1.2, stab: 1.2, hats: 1.2 } },
  { name: 'Industriel', m1Mix: 0, tail: .04, metal: .9, echoSteps: 4, padLine: [0, 1, 0, -6, 0, 1, -2, -1], padVoicing: [6, 0, 6, 1], bpm: 122, swing: .1, root: 33, kick: 'iron', hat: 'hat', kicks: FOUR, hats: HOUSE_HATS, pulse: 3,
    seq: [0, 12, 1, 12, 0, 13], voice: 'sawtooth', env: 2000, q: .8, drive: 4, ring: 619, air: 2093, stab: 'stab', stabSteps: [3], stabEvery: 2,
    clangSteps: [7, 13], mix: { braam: 1.2, pads: .2, drone: 1.2, sheen: 1.8, clang: 2, stab: .6, seq: 1.2, rumble: .25, air: .6, open: .5 } },
];
// Adaptive layer, after Endel: the track reacts to the player rather than only to the clock.
// agitation: how fast the head turns; depth: how long the eyes have been closed; tension: after a miss; night: the local hour.
export const mood = { agitation: 0, depth: 0, tension: 0, night: 0 };
const readClock = () => { const now = new Date(); mood.night = (Math.cos((now.getHours() + now.getMinutes() / 60) / 12 * Math.PI) + 1) / 2; };
readClock(); setInterval(readClock, 60000);
// Per-frame mix targets: re-sending an unchanged target every frame piles events on the audio thread's timeline.
export function glide(param: AudioParam & { aim?: number }, value: number, timeConstant: number) {
  if (Math.abs(value - (param.aim ?? NaN)) <= Math.abs(value) * .005 + 1e-4) return;
  param.aim = value; param.setTargetAtTime(value, ac.currentTime, timeConstant);
}
// The boss level strips the track one layer group per hit, down to the bare beat.
const STRIP = [['pads', 'drone', 'sheen', 'air', 'braam'], ['stab', 'ost', 'm1'], ['seq'], ['sub', 'ride', 'open'], ['clap', 'snare', 'hats', 'clang']];
const stripped = (key: string) => !state.studio && LEVELS[state.level].strip && STRIP.slice(0, state.hits).some(group => group.includes(key));
const track = () => TRACKS[state.level], transpose = () => 2 ** ((track().root - ROOT) / 12), mixOf = (key: string) => stripped(key) ? 0 : (track().mix?.[key] ?? 1) * desk(key);
// Counter-bassline: a discreet four-bar support under the track, long notes on the off-beats, mostly the root.
// Sixteenth step -> [semitones from the root, length in sixteenths, velocity].
const BASS: Record<number, [number, number, number]>[] = [
  { 2: [0, 3, .8], 10: [0, 3, .7] },
  { 2: [0, 3, .8], 10: [-2, 4, .7] },
  { 2: [0, 3, .8], 10: [0, 3, .7] },
  { 2: [0, 3, .8], 7: [0, 2, .6], 10: [-2, 2, .7], 14: [-4, 2, .6] },
];
const OPEN_HAT = [2, 6, 10, 14], CLAP = [4, 12];
// A progressive journey of 64 bars, looping. Levels glide from the previous section over its first `ramp` bars, so parts
// enter and leave gradually. The target's own beat never stops; only the mix around it changes.
// acid: cutoff in Hz, q: resonance in dB, decay: filter envelope time, pulse: sequence note spacing in sixteenths (none: no sequence). padNote: the choir glides A, G, F.
// Kerri Chandler-style DJ structure: drums alone to mix in, then the bass, the chords, the full groove, a breakdown on the
// chords alone, a hard return of the kick, the peak, and drums alone again to mix out.
type Level = typeof LEVELS_OF_MIX[number];
type Section = { bars: number; ramp?: number; pulse?: number; peak?: number; padNote: number } & Partial<Record<Level, number>> & Record<typeof SWEEPS[number], number>;
export type Bar = Section & Record<Level, number>;
export const SECTIONS: Section[] = [
  { bars: 8, clang: 0, tone: 2500, acidMix: 0, echoFb: .2, stabTone: 400, thin: 20, kick: 1, hats: .6, open: .3, pads: 0, air: .2, sheen: .3, acid: 150, q: 8, decay: .1, padNote: 0 },
  { bars: 8, clang: 0, tone: 4000, acidMix: 0, echoFb: .2, stabTone: 400, thin: 20, kick: 1, sub: 1, hats: .7, open: .4, pads: .15, air: .3, sheen: .3, acid: 160, q: 10, decay: .1, padNote: 0 },
  { bars: 8, clang: .3, tone: 6000, acidMix: .5, echoFb: .3, stabTone: 700, thin: 20, kick: 1, sub: 1, hats: .75, ride: .4, open: .5, stab: .6, pads: .4, air: .3, sheen: .3, pulse: 6, acid: 260, q: 12, decay: .12, padNote: 0 },
  { bars: 8, clang: .5, tone: 11000, acidMix: 1, echoFb: .3, stabTone: 1200, thin: 20, kick: 1, sub: 1, hats: .8, ride: .6, open: .6, clap: .6, stab: .7, pads: .5, air: .4, sheen: .3, pulse: 3, acid: 420, q: 14, decay: .14, padNote: 0 },
  { bars: 8, clang: .6, ramp: 2, tone: 4000, acidMix: .6, echoFb: .5, stabTone: 1800, thin: 140, hats: .2, pads: 1, air: 1, sheen: .8, stab: .8, dubAcid: 1, pulse: 6, acid: 220, q: 15, decay: .3, padNote: -2 },
  { bars: 8, clang: .5, ramp: 1, tone: 9000, acidMix: 1, echoFb: .3, stabTone: 1800, thin: 30, kick: 1, sub: 1, hats: .8, ride: .6, open: .6, clap: .7, stab: .7, sheen: .4, pads: .6, air: .5, pulse: 3, acid: 650, q: 15, decay: .2, padNote: -4 },
  { bars: 8, clang: 1, tone: 12000, acidMix: 1, echoFb: .4, stabTone: 2400, thin: 20, kick: 1, sub: 1, hats: .9, ride: .8, open: .7, clap: .8, stab: .8, sheen: .4, pads: .6, air: .6, peak: 1, pulse: 3, acid: 900, q: 17, decay: .16, padNote: 0 },
  { bars: 8, clang: 0, tone: 3000, acidMix: 0, echoFb: .25, stabTone: 600, thin: 40, kick: 1, sub: .3, hats: .7, open: .4, pads: .05, air: .2, sheen: .2, acid: 200, q: 10, decay: .1, padNote: 0 },
];
// Filter cutoffs glide in octaves over the whole section; levels glide linearly over its first `ramp` bars.
const SWEEPS = ['tone', 'thin', 'stabTone'] as const;
const LEVELS_OF_MIX = ['kick', 'sub', 'hats', 'ride', 'open', 'clap', 'stab', 'pads', 'air', 'sheen', 'clang', 'dubAcid', 'acidMix', 'echoFb', 'acid', 'q', 'decay'] as const;
export const ARRANGEMENT: Bar[] = SECTIONS.flatMap((section, k) => {
  const from = SECTIONS[(k + SECTIONS.length - 1) % SECTIONS.length], ramp = Math.min(section.ramp ?? 4, section.bars);
  return Array.from({ length: section.bars }, (_, bar) => {
    const level = (key: Level): [Level, number] => [key, (from[key] ?? 0) + ((section[key] ?? 0) - (from[key] ?? 0)) * Math.min((bar + 1) / ramp, 1)];
    const sweep = (key: typeof SWEEPS[number]): [string, number] => [key, from[key] * (section[key] / from[key]) ** ((bar + 1) / section.bars)];
    // The outgoing sequence keeps playing while its level fades.
    return { ...section, pulse: section.pulse ?? (bar < ramp ? from.pulse : undefined), ...Object.fromEntries([...LEVELS_OF_MIX.map(level), ...SWEEPS.map(sweep)]) as Record<Level, number> };
  });
});

export type Music = ReturnType<typeof initMusic>;
export function initMusic() {
  const gain = new GainNode(ac, { gain: 0 }), kick = new GainNode(ac, { gain: 0 });
  out(gain, .22); out(kick, .3);
  const eyes = new BiquadFilterNode(ac, { frequency: 11500, Q: .7 }); eyes.connect(filter(ac, gain, { type: 'highpass', f: 30 }));
  // Slow tone filters across the arrangement, ahead of the eyes-closed filter.
  const thin = new BiquadFilterNode(ac, { type: 'highpass', frequency: 20, Q: .8 }), lowpass = new BiquadFilterNode(ac, { frequency: 1200, Q: 1.2 });
  // Mood: the adaptive layer (see `mood` below) closes this filter when the player turns fast.
  const moodFilter = new BiquadFilterNode(ac, { frequency: 18000, Q: .7 });
  lowpass.connect(thin); thin.connect(moodFilter); moodFilter.connect(eyes);
  const drive = shaper(ac, lowpass, 1.8), pump = new GainNode(ac); pump.connect(lowpass);
  const bus = (level: number, dest: AudioNode, x = 0) => { const g = new GainNode(ac, { gain: level }); g.connect(x ? pan(ac, dest, x) : dest); return g; };
  // Dub delay: each repeat is thinner and dirtier. Only stab, clang, clap and the break's acid feed it, never the beat.
  const echo = new DelayNode(ac, { delayTime: .37, maxDelayTime: 1 }), feedback = new GainNode(ac, { gain: .25 });
  const echoTone = filter(ac, shaper(ac, feedback, 1.5), { f: 2200 });
  echo.connect(filter(ac, echoTone, { type: 'highpass', f: 400 })); feedback.connect(echo);
  echo.connect(bus(.25, lowpass, .3));
  const send = (level: number, source: AudioNode) => source.connect(bus(level, echo));
  // Detuned voices share one left and one right panner per destination instead of one each.
  const sides = new Map<AudioNode, StereoPannerNode[]>(), side = (dest: AudioNode, x: number) => { if (!sides.has(dest)) sides.set(dest, [pan(ac, dest, -.6), pan(ac, dest, .6)]); return sides.get(dest)![x > 0 ? 1 : 0]; };
  const oscillators = (type: OscillatorType, notes: number[], dest: AudioNode, detunes: number[]) => notes.flatMap(m => detunes.map(detune => {
    const o = new OscillatorNode(ac, { type, frequency: hz(m), detune });
    o.connect(detunes.length > 1 ? side(dest, detune) : dest); o.start(); return o;
  }));
  // Drone on the root under a slowly drifting resonant filter; the ring-modulated top only in the sparse sections.
  const calm = new GainNode(ac); calm.connect(pump);
  const padHighpass = filter(ac, calm, { type: 'highpass', f: 200 });
  const padFilter = new BiquadFilterNode(ac, { frequency: 420, Q: 5 }), droneLevel = bus(.05, padHighpass); padFilter.connect(droneLevel);
  const sweep = new OscillatorNode(ac, { frequency: .013 }), depth = new GainNode(ac, { gain: 300 });
  sweep.connect(depth); depth.connect(padFilter.frequency); sweep.start();
  const echoDrift = new GainNode(ac, { gain: 900 }); sweep.connect(echoDrift); echoDrift.connect(echoTone.frequency);
  // Slow tape wow on the pads, string-machine age rather than vibrato.
  const wow = (frequency: number, cents: number) => { const o = new OscillatorNode(ac, { frequency }), g = new GainNode(ac, { gain: cents }); o.connect(g); o.start(); return g; };
  const choirWow = wow(.23, 6), droneWow = wow(.31, 4);
  const sheen = new GainNode(ac, { gain: 0 }); sheen.connect(padFilter);
  const drone = oscillators('sawtooth', [ROOT + 12, ROOT + 24], padFilter, [-9, 9]).map(o => (droneWow.connect(o.detune), o));
  const ring = new GainNode(ac, { gain: 0 }), carrier = new OscillatorNode(ac, { frequency: 293 }); carrier.connect(ring.gain); carrier.start(); ring.connect(sheen);
  const strain = new GainNode(ac, { gain: 0 }); ring.connect(strain); strain.connect(padFilter);
  const ringDrift = new GainNode(ac, { gain: 9 }); sweep.connect(ringDrift); ringDrift.connect(carrier.frequency);
  const sheenTop = oscillators('sawtooth', [ROOT + 36], ring, [-5, 5]);
  const pads = new GainNode(ac, { gain: 0 }), padsFilter = new BiquadFilterNode(ac, { frequency: 1600, Q: 3 });
  padsFilter.connect(pads); pads.connect(padHighpass); depth.connect(padsFilter.frequency);
  // String-machine ensemble: two slowly modulated delay taps spread left and right beside the dry choir.
  const ensemble = (ms: number, rate: number, x: number) => {
    const d = new DelayNode(ac, { delayTime: ms / 1000, maxDelayTime: .05 }), l = new OscillatorNode(ac, { frequency: rate }), g = new GainNode(ac, { gain: .002 });
    l.connect(g); g.connect(d.delayTime); l.start(); pads.connect(d); d.connect(pan(ac, padHighpass, x));
  };
  ensemble(9, .6, -.7); ensemble(13, .87, .7);
  // A breathy choir note, a narrow band of noise on E6.
  const wash = new AudioBufferSourceNode(ac, { buffer: noiseBuffer(ac, 4, 2), loop: true }); wash.start();
  const air = new GainNode(ac, { gain: 0 }), airBand = filter(ac, air, { type: 'bandpass', f: 1318, q: 25 }); wash.connect(airBand); air.connect(lowpass);
  // Mono synth, SH-101 manner: a square into two cascaded lowpasses (24 dB), a VCA, then light drive.
  // The note envelope rides on the filters' detune, leaving their frequency to the arrangement.
  const acidOut = new GainNode(ac, { gain: 0 }); acidOut.connect(drive);
  // Its drive is a crossfade between a clean and a hard-driven path, so each track can set it.
  const acidVca = new GainNode(ac, { gain: 0 }), acidHp = filter(ac, acidOut, { type: 'highpass', f: 160, q: .7 });
  const acidClean = new GainNode(ac), acidDirty = new GainNode(ac, { gain: 0 });
  acidVca.connect(acidClean); acidClean.connect(shaper(ac, acidHp, 1.5)); acidVca.connect(acidDirty); acidDirty.connect(shaper(ac, acidHp, 4));
  // Part of the sequence goes through the drone's ring modulator: the metal is inside the melody.
  const seqMetal = new GainNode(ac, { gain: 0 }), seqRing = new GainNode(ac, { gain: 0 });
  carrier.connect(seqRing.gain); acidVca.connect(seqRing); seqRing.connect(seqMetal); seqMetal.connect(acidHp);
  const acidFilters = [0, 15].map(Q => new BiquadFilterNode(ac, { frequency: 180, Q }));
  acidFilters[0].connect(acidFilters[1]); acidFilters[1].connect(acidVca);
  const acidDub = new GainNode(ac, { gain: 0 }); acidOut.connect(acidDub); acidDub.connect(echo);
  const acidOsc = oscillators('square', [ROOT + 24], acidFilters[0], [0])[0];
  // Bass: a round sine body with a little saw through a soft lowpass, kept low in the mix.
  const bassEnv = new GainNode(ac, { gain: 0 }), bassFilter = new BiquadFilterNode(ac, { frequency: 260, Q: 1 });
  bassEnv.connect(lowpass); bassFilter.connect(bassEnv);
  const edge = new GainNode(ac, { gain: .4 }); edge.connect(bassFilter);
  const bass = [...oscillators('sine', [ROOT], bassFilter, [0]), ...oscillators('sawtooth', [ROOT], edge, [0])];
  // Cinematic ostinato (strings meet analog synth): detuned saws and a square an octave down, plucked by a filter envelope.
  const ostEnv = new GainNode(ac, { gain: 0 }), ostFilter = new BiquadFilterNode(ac, { frequency: 700, Q: 2 }), ostLevel = new GainNode(ac, { gain: 0 });
  ostFilter.connect(ostEnv); ostEnv.connect(ostLevel); ostLevel.connect(lowpass);
  const ost = [...oscillators('sawtooth', [ROOT + 24], ostFilter, [-8, 8]), ...oscillators('square', [ROOT + 12], ostFilter, [0])];
  // Rumble: the kick through a dark mono reverb, breathing with the pump.
  const rumble = new GainNode(ac, { gain: .7 }), room = new ConvolverNode(ac, { buffer: noiseBuffer(ac, 1.4, 1, x => Math.pow(1 - x, 2)) });
  rumble.connect(room); room.connect(filter(ac, filter(ac, shaper(ac, pump, 3), { type: 'highpass', f: 70 }), { f: 140, q: .8 }));
  // Drum tops skip the tone sweep: dry DJ-tool drums, the sweeps belong to the music. The stab gets its own opening filter.
  const stabTone = new BiquadFilterNode(ac, { frequency: 400, Q: 1 }); stabTone.connect(drive);
  const parts = {
    braam: bus(.12, lowpass),
    hats: bus(.11, thin, -.25), open: bus(.1, thin, .2), clap: bus(.2, drive), snare: bus(.13, drive, .05), crash: bus(.09, thin, -.3),
    ride: bus(.07, thin, .3), m1: bus(.1, lowpass, .2), stab: bus(.09, stabTone, -.15), clang: bus(.07, lowpass, .35),
  };
  send(1, parts.stab); send(.6, parts.clang); send(.2, parts.clap);
  // One long dark hall for the melodic parts only, inside the tone sweep; the echo dissolves into it. No drums go in.
  const hall = new ConvolverNode(ac, { buffer: noiseBuffer(ac, lean ? 1.8 : 2.5, lean ? 1 : 2, x => (1 - x) ** 3) });
  const hallLevel = bus(.5, lowpass); hall.connect(filter(ac, filter(ac, hallLevel, { type: 'highpass', f: 350 }), { f: 2800 }));
  const toHall = (level: number, source: AudioNode) => source.connect(bus(level, hall));
  toHall(.5, stabTone); toHall(.35, acidOut); toHall(.4, parts.clang); toHall(.3, echo); toHall(.7, parts.m1); send(.5, parts.m1);
  toHall(.25, ostLevel); toHall(.9, parts.braam);
  // Every stab rings a metal tube tuned to the track's root: whatever the chord, one metallic note lingers.
  const tube = new DelayNode(ac, { delayTime: 1 / hz(ROOT + 24), maxDelayTime: .05 }), tubeFb = new GainNode(ac, { gain: .96 });
  parts.stab.connect(tube); tube.connect(tubeFb); tubeFb.connect(tube); tube.connect(bus(.25, stabTone));
  return { eyes, lowpass, thin, moodFilter, calm, strain, hallLevel, gain, kick, pump, echo, feedback, stabTone, sheen, droneLevel, acidClean, acidDirty, drone, sheenTop, carrier, airBand, pads, air, acidOsc, acidVca, acidFilters, acidOut, acidDub, bassEnv, bassFilter, bass, rumble, padsFilter, seqMetal, tube, ost, ostEnv, ostFilter, ostLevel, ...parts,
    choir: oscillators('sawtooth', [ROOT + 24, ROOT + 36], padsFilter, [-15, -6, 6, 15]).map(o => (choirWow.connect(o.detune), o)) };
}

export function trigger(buffer: AudioBuffer, dest: AudioNode, t: number, gain = 1, playbackRate = 1) {
  // With the music off only the beacon, decoy and sonar sounds are worth creating.
  if (!state.musicOn && !state.studio && dest !== sources.target && dest !== sources.decoy && dest !== beaconBus) return;
  const s = new AudioBufferSourceNode(ac, { buffer, playbackRate }), g = new GainNode(ac, { gain }); s.connect(g); g.connect(dest); s.start(t);
}

function sequenceStep(n: number, t: number, sixteenth: number, decay: number, pulse: number) {
  const music = state.music!;
  const { root, env, tail = .006 } = track(), accent = n >= 12 ? 1.4 : 1;
  music.acidOsc.frequency.setValueAtTime(hz(root + 24 + n), t);
  music.acidFilters.forEach(fl => { fl.detune.cancelScheduledValues(t); fl.detune.setTargetAtTime(env * accent, t, .003); fl.detune.setTargetAtTime(0, t + .01, decay); });
  music.acidVca.gain.setTargetAtTime(.16, t, .002); music.acidVca.gain.setTargetAtTime(0, t + Math.min(pulse, 4) * sixteenth * .5, tail);
}

// Lookahead scheduler: steps are sixteenth notes, queued a little ahead so timer jitter never reaches the beat.
export let nextStep = 0, playing = 0, bpm = TRACKS[0].bpm;
export function schedule() {
  // A new level starts its track from the intro.
  if (state.level !== playing) { playing = state.level; state.step = 0; }
  // The tempo drifts toward the track's over a few bars instead of jumping.
  bpm += (track().bpm - 2 * mood.night - bpm) * .006;
  const sixteenth = 15 / bpm;
  if (nextStep < ac.currentTime) nextStep = ac.currentTime + .02;
  for (; nextStep < ac.currentTime + .12; nextStep += sixteenth, state.step++) playStep(state.step, nextStep + (state.step % 2) * sixteenth * track().swing, sixteenth);
}

// Parts that hold a level between hits follow the arrangement each bar, and the studio's faders at once.
export function holdLevels(section: Bar, t: number, now = false) {
  const music = state.music!;
  const tc = (slow: number) => now ? .04 : slow;
  music.acidOut.gain.setTargetAtTime(.1 * section.acidMix * mixOf('seq') * (.5 + .5 * state.hits / HITS_PER_LEVEL), t, tc(1));
  music.feedback.gain.setTargetAtTime(Math.min(section.echoFb * mixOf('echo'), .5), t, tc(1));
  music.pads.gain.setTargetAtTime(section.pads * .025 * mixOf('pads'), t, tc(1.5));
  music.droneLevel.gain.setTargetAtTime(.034 * mixOf('drone'), t, tc(2));
  music.rumble.gain.setTargetAtTime(.7 * mixOf('rumble'), t, tc(1));
  music.sheen.gain.setTargetAtTime(section.sheen * .75 * mixOf('sheen'), t, tc(2));
  music.air.gain.setTargetAtTime(section.air * .09 * mixOf('air'), t, tc(2.5));
  music.ostLevel.gain.setTargetAtTime(.07 * section.stab * mixOf('ost'), t, tc(2));
}
function playStep(i: number, t: number, sixteenth: number) {
  const music = state.music!;
  const bar = i % 16, beat = i % 4, barIndex = Math.floor(i / 16) % ARRANGEMENT.length;
  const section = ARRANGEMENT[barIndex], previous = ARRANGEMENT[(barIndex + ARRANGEMENT.length - 1) % ARRANGEMENT.length];
  const fill = barIndex % 8 === 7 && bar >= 12, tr = track(), rate = transpose();
  if (bar === 0) {
    music.acidFilters.forEach(fl => fl.frequency.setTargetAtTime(section.acid, t, 32 * sixteenth));
    // Each bar's value is the end-of-bar target, so the ramps chain into one continuous sweep.
    const end = t + 16 * sixteenth;
    music.lowpass.frequency.exponentialRampToValueAtTime(section.tone, end); music.thin.frequency.exponentialRampToValueAtTime(section.thin, end);
    music.stabTone.frequency.exponentialRampToValueAtTime(section.stabTone, end);
    music.acidOsc.type = tr.voice;
    music.seqMetal.gain.setTargetAtTime(tr.metal ?? .3, t, 1); music.tube.delayTime.setTargetAtTime(1 / hz(tr.root + 24), t, 3);
    holdLevels(section, t);
    music.acidClean.gain.setTargetAtTime(tr.drive < 2 ? 1 : 0, t, .5); music.acidDirty.gain.setTargetAtTime(tr.drive < 2 ? 0 : tr.drive / 4, t, .5);
    music.acidFilters[1].Q.setTargetAtTime(section.q * tr.q, t, 16 * sixteenth);
    music.acidDub.gain.setTargetAtTime(section.dubAcid * .3, t, .5);
    music.echo.delayTime.setValueAtTime(sixteenth * (tr.echoSteps ?? 3), t);
    // The choir moves one note per four-bar phrase and re-voices its top; each phrase opens its filter to a new height.
    const phrase = Math.floor(barIndex / 4), note = tr.padLine[phrase % tr.padLine.length];
    const top = tr.padVoicing[phrase % tr.padVoicing.length];
    music.choir.forEach((o, k) => o.frequency.setTargetAtTime(hz(tr.root + 24 + 12 * (k >> 2) + note + (k >> 2 ? top : 0)), t, 2.5));
    if (barIndex % 4 === 0) {
      music.padsFilter.frequency.cancelScheduledValues(t);
      music.padsFilter.frequency.setTargetAtTime(700, t, .3); music.padsFilter.frequency.setTargetAtTime([1300, 2200, 1000, 1800][phrase % 4], t + .6, 16 * sixteenth);
    }
    music.drone.forEach((o, k) => o.frequency.setTargetAtTime(hz(tr.root + 12 + 12 * (k >> 1)), t, 5));
    music.sheenTop.forEach(o => o.frequency.setTargetAtTime(hz(tr.root + 36), t, 5));
    music.carrier.frequency.setTargetAtTime(tr.ring, t, 6); music.airBand.frequency.setTargetAtTime(tr.air, t, 6);
    if (previous.padNote && !section.padNote && mixOf('clang')) trigger(bank.clang, music.clang, t, 1.5 * mixOf('clang'));
  }
  const kicker = bank[tr.kick];
  if (tr.kicks.includes(bar)) {
    if (section.kick > .05 && !(fill && bar === 12)) {
      trigger(kicker, music.kick, t, section.kick * mixOf('kick'), rate); trigger(kicker, music.rumble, t, section.kick * mixOf('kick'), rate);
      music.pump.gain.setValueAtTime(1 - .45 * section.kick, t); music.pump.gain.linearRampToValueAtTime(1, t + sixteenth * 3);
    }
    kickTimes.push(t); if (kickTimes.length > 8) kickTimes.shift();
    if (!state.finished && !LEVELS[state.level].sonar) trigger(kicker, sources.target, t, .8, beatRate() * rate);
  }
  const hat = tr.hats[bar];
  if (hat) {
    if (!(fill && bar > 12)) trigger(bank[tr.hat], music.hats, t, hat * section.hats * mixOf('hats'));
    if (!state.finished && !LEVELS[state.level].sonar) trigger(bank[tr.hat], sources.target, t, hat, beatRate());
  }
  if (beat === 2) {
    if (!state.finished && settings().eighths && !LEVELS[state.level].sonar) trigger(kicker, sources.target, t, .5, beatRate() * rate);
    if (!state.finished && LEVELS[state.level].decoy) trigger(bank.ride, sources.decoy, t, .8);
  }
  const pulse = section.pulse && (tr.pulse ?? section.pulse);
  if (pulse && i % pulse === 0) {
    const n = tr.seq[(i / pulse) % tr.seq.length];
    if (n !== null) sequenceStep(n, t, sixteenth, section.decay, pulse);
  }
  // Ostinato on the eighths, rising in with the stab; the flat sixth gives it menace. It follows the choir's phrase note.
  const ostinato = section.stab * mixOf('ost');
  if (ostinato > .05 && bar % 2 === 0) {
    const n = [0, 0, 12, 0, 0, 8, 0, 7][bar >> 1] + tr.padLine[Math.floor(barIndex / 4) % tr.padLine.length];
    music.ost.forEach((o, k) => o.frequency.setValueAtTime(hz(tr.root + (k < 2 ? 24 : 12) + n), t));
    const g = music.ostEnv.gain, f = music.ostFilter.detune;
    g.cancelScheduledValues(t); g.setTargetAtTime(1, t, .004); g.setTargetAtTime(0, t + sixteenth * 1.4, .05);
    f.cancelScheduledValues(t); f.setTargetAtTime(2400, t, .003); f.setTargetAtTime(0, t + .01, .09);
  }
  // A brass swell (braam) opens the chords, the full groove, the breakdown and the peak.
  if (bar === 0 && section !== previous && (section.stab > .05 || section.dubAcid) && mixOf('braam')) trigger(bank.braam, music.braam, t, mixOf('braam'), rate);
  const bassLine = BASS[barIndex % BASS.length], sub = section.sub * mixOf('sub');
  if (sub > .05 && bar in bassLine) {
    const [n, length, velocity] = bassLine[bar], g = music.bassEnv.gain, cutoff = music.bassFilter.frequency;
    music.bass.forEach(o => o.frequency.setValueAtTime(hz(tr.root + n), t));
    g.cancelScheduledValues(t); g.setTargetAtTime(.18 * velocity * sub, t, .01); g.setTargetAtTime(0, t + length * sixteenth * .85, .08);
    cutoff.cancelScheduledValues(t); cutoff.setTargetAtTime(300 + 300 * velocity, t, .005); cutoff.setTargetAtTime(220, t + .01, .15);
  }
  // Open hat, clap and snare follow the kick, so they leave with it in the breaks.
  const open = Math.max(section.open, section.kick * .75) * mixOf('open'), clap = Math.max(section.clap, section.kick * .8) * mixOf('clap');
  const snare = section.kick * .8 * mixOf('snare'), clang = mixOf('clang');
  if (open > .05 && OPEN_HAT.includes(bar)) trigger(bank.openHat, music.open, t, open);
  if (clap > .05 && CLAP.includes(bar)) trigger(bank.clap, music.clap, t, clap);
  // A pickup clap leads into every phrase; a crash marks each section that arrives with a kick, the return after the break above all.
  if (clap > .05 && bar === 15 && barIndex % 4 === 3) trigger(bank.clap, music.clap, t, clap * .6);
  if (bar === 0 && section.kick > .05 && (barIndex % 8 === 0 || !previous.kick)) trigger(bank.crash, music.crash, t, mixOf('crash'));
  // 909 ride on the eighths, the off-beats louder; it follows the kick.
  const ride = Math.max(section.ride, section.kick * .6) * mixOf('ride');
  if (ride > .05 && bar % 2 === 0) trigger(bank.ride, music.ride, t, ride * (beat === 2 ? 1 : .55));
  if (snare > .05 && (bar === 4 || bar === 12)) trigger(bank.snare, music.snare, t, snare);
  // The stab rhythm is the track's; it rings in the dub delay.
  // The floor keeps a track's stab once the music has started, not in the drums-only intro and outro.
  const floor = section.sub > .05 || section.stab > .05 ? tr.stabFloor ?? 0 : 0, stab = Math.max(section.stab, floor) * mixOf('stab');
  if (stab > .05 && tr.stabSteps.includes(bar) && barIndex % tr.stabEvery === 0) trigger(bank[tr.stab], music.stab, t, stab * (.6 + .4 * state.hits / HITS_PER_LEVEL), rate);
  // A sparse M1 piano chord on an off-beat every four bars, left to ring in the hall and the echo.
  const piano = section.stab * (stripped('m1') ? 0 : (tr.m1Mix ?? 1) * desk('m1'));
  if (piano > .05 && barIndex % 4 === 1 && bar === 2) trigger(bank.m1Piano, music.m1, t, piano, rate);
  if (piano > .05 && barIndex % 8 === 6 && bar === 10) trigger(bank.m1Piano, music.m1, t, piano * .6, rate * 2 ** (1 / 12));
  const metalHit = section.clang * clang;
  if (metalHit > .05 && (tr.clangSteps ?? [13]).includes(bar) && (tr.clangSteps || barIndex % 4 === 3)) trigger(bank.clang, music.clang, t, metalHit);
}
export const kickTimes: number[] = [];
