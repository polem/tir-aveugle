// One progressive underground track per level (deep Detroit, dub techno, acid, ambient, electro, minimal, industrial)
// on a shared engine. Closing the eyes drowns it; only the track's own beat stays clear, played from the target.
import { HITS_PER_LEVEL, LEVELS } from '../config/levels';
import { state } from '../state';
import { targetPosition } from '../render/drones';
import { ac, beaconBus, out, sources } from './engine';
import { ROOT, filter, hz, noiseBuffer, pan, shaper } from './dsp';
import { desk } from './mixer';
import { lean } from '../render/renderer';
import { type Single, bank, bankReady, faustKick } from './bank';
import { type Hit, type Part, type Score, loadScore } from './score';
import { type Settings, type Synth, loadSettings } from './faust';
import { settings } from '../config/difficulty';

function beatRate() {
  if (!LEVELS[state.level].pitchCue) return 1;
  const y = targetPosition().y;
  return y > 2 ? 1.35 : y < 1 ? .75 : 1;
}
// The notes, their dynamics, the swing and the tempo of each track live in public/tracks/<name>.mid, one MIDI track per part (see PARTS).
// Here is only how they sound. root: MIDI note the drones, the tube and the kick are tuned to. kick/stab: bank buffers.
// The acid synth's settings are in <name>.acid.json, exported by its plugin (faust/plugin); its cutoff, resonance and filter decay are not read, the arrangement drives them. A track without `kick` plays the Faust kick, set by <name>.kick.json.
// q: acid resonance scale. ring/air: drone colour (Hz).
// mix: per-part level scale (1 when absent). echoSteps: dub delay time in sixteenths.
interface Track {
  name: string; root: number; kick?: Single; stab: Single; q: number; ring: number; air: number;
  mix: Record<string, number>; echoSteps?: number;
}
export const TRACKS: Track[] = [
  { name: 'Detroit', root: 33, stab: 'stab', q: .6, ring: 293, air: 1318,
    mix: { pads: 1.6, sheen: .6, seq: .6, clang: .2 } },
  { name: 'Dub', root: 31, kick: 'dubKick', stab: 'dubChord', q: .3, ring: 211, air: 1175,
    mix: { m1: .6, braam: .5, pads: 0, drone: .8, echo: 1.5, ride: .6, air: .3, hats: .6, open: .5, clap: .7, snare: .8, rumble: 1.2 } },
  { name: 'Acid', root: 29, stab: 'stab', q: 1.1, ring: 367, air: 880,
    mix: { ost: .5, braam: .5, seq: 1.6, pads: 0, drone: .3, sheen: 0, clang: .3, echo: .5, clap: 1.2, open: 1.2 } },
  { name: 'Ambient', root: 35, kick: 'boom', stab: 'bell', q: .2, echoSteps: 6, ring: 523, air: 1976,
    mix: { m1: 1.2, ost: .6, kick: .45, snare: .3, clap: .3, hats: .4, open: .3, ride: .5, seq: .8, pads: 1.8, drone: 1.2, air: 1.6, echo: 1.6, rumble: .4, sub: .5 } },
  { name: 'Electro', root: 34, kick: 'boom', stab: 'blip', q: .8, ring: 177, air: 1047,
    mix: { ost: .8, braam: .5, pads: 0, drone: .4, sheen: 1.2, seq: 1.3, clap: 1.3, snare: 1.2, open: .4, ride: .6, air: 1.5, clang: .5, rumble: .5 } },
  { name: 'Minimal', root: 32, stab: 'blip', q: .4, echoSteps: 5, ring: 443, air: 1568,
    mix: { pads: 0, drone: .3, sheen: 0, air: 0, echo: .5, seq: 1.2, stab: 1.2, hats: 1.2 } },
  { name: 'Industriel', root: 33, kick: 'iron', stab: 'stab', q: .8, echoSteps: 4, ring: 619, air: 2093,
    mix: { braam: 1.2, pads: .2, drone: 1.2, sheen: 1.8, clang: 2, stab: .6, seq: 1.2, rumble: .25, air: .6, open: .5 } },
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
const track = () => TRACKS[state.level], transpose = () => 2 ** ((track().root - ROOT) / 12), mixOf = (key: string) => stripped(key) ? 0 : (track().mix[key] ?? 1) * desk(key);
// The mix of a 64-bar loop, under the notes of the MIDI file. Levels glide from the previous section over its first `ramp` bars.
// Only the parts that hold a sound are levelled here; the drums and the samples take theirs from their notes' velocity.
// acid: cutoff in Hz, q: resonance in dB, decay: filter envelope time.
// Kerri Chandler-style DJ structure: drums alone to mix in, then the bass, the chords, the full groove, a breakdown on the
// chords alone, a hard return of the kick, the peak, and drums alone again to mix out.
type Level = typeof LEVELS_OF_MIX[number];
type Section = { bars: number; ramp?: number } & Partial<Record<Level, number>> & Record<typeof SWEEPS[number], number>;
export type Bar = Section & Record<Level, number>;
export const SECTIONS: Section[] = [
  { bars: 8, tone: 2500, acidMix: 0, echoFb: .2, stabTone: 400, thin: 20, pads: 0, air: .2, sheen: .3, acid: 150, q: 8, decay: .1 },
  { bars: 8, tone: 4000, acidMix: 0, echoFb: .2, stabTone: 400, thin: 20, sub: 1, pads: .15, air: .3, sheen: .3, acid: 160, q: 10, decay: .1 },
  { bars: 8, tone: 6000, acidMix: .5, echoFb: .3, stabTone: 700, thin: 20, sub: 1, ost: .6, pads: .4, air: .3, sheen: .3, acid: 260, q: 12, decay: .12 },
  { bars: 8, tone: 11000, acidMix: 1, echoFb: .3, stabTone: 1200, thin: 20, sub: 1, ost: .7, pads: .5, air: .4, sheen: .3, acid: 420, q: 14, decay: .14 },
  { bars: 8, ramp: 2, tone: 4000, acidMix: .6, echoFb: .5, stabTone: 1800, thin: 140, pads: 1, air: 1, sheen: .8, ost: .8, dubAcid: 1, acid: 220, q: 15, decay: .3 },
  { bars: 8, ramp: 1, tone: 9000, acidMix: 1, echoFb: .3, stabTone: 1800, thin: 30, sub: 1, ost: .7, sheen: .4, pads: .6, air: .5, acid: 650, q: 15, decay: .2 },
  { bars: 8, tone: 12000, acidMix: 1, echoFb: .4, stabTone: 2400, thin: 20, sub: 1, ost: .8, sheen: .4, pads: .6, air: .6, acid: 900, q: 17, decay: .16 },
  { bars: 8, tone: 3000, acidMix: 0, echoFb: .25, stabTone: 600, thin: 40, sub: .3, pads: .05, air: .2, sheen: .2, acid: 200, q: 10, decay: .1 },
];
// Filter cutoffs glide in octaves over the whole section; levels glide linearly over its first `ramp` bars.
const SWEEPS = ['tone', 'thin', 'stabTone'] as const;
const LEVELS_OF_MIX = ['sub', 'ost', 'pads', 'air', 'sheen', 'dubAcid', 'acidMix', 'echoFb', 'acid', 'q', 'decay'] as const;
export const ARRANGEMENT: Bar[] = SECTIONS.flatMap((section, k) => {
  const from = SECTIONS[(k + SECTIONS.length - 1) % SECTIONS.length], ramp = Math.min(section.ramp ?? 4, section.bars);
  return Array.from({ length: section.bars }, (_, bar) => {
    const level = (key: Level): [Level, number] => [key, (from[key] ?? 0) + ((section[key] ?? 0) - (from[key] ?? 0)) * Math.min((bar + 1) / ramp, 1)];
    const sweep = (key: typeof SWEEPS[number]): [string, number] => [key, from[key] * (section[key] / from[key]) ** ((bar + 1) / section.bars)];
    return { ...section, ...Object.fromEntries([...LEVELS_OF_MIX.map(level), ...SWEEPS.map(sweep)]) as Record<Level, number> };
  });
});

export type Music = ReturnType<typeof initMusic>;
export function initMusic(acid: Synth) {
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
  // The mono synth is a Faust sound (faust/acid.dsp); its cutoff and resonance follow the arrangement.
  const acidOut = new GainNode(ac, { gain: 0 }); acid.node.connect(acidOut); acidOut.connect(drive);
  const acidDub = new GainNode(ac, { gain: 0 }); acidOut.connect(acidDub); acidDub.connect(echo);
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
    ride: bus(.07, thin, .3), m1: bus(.1, lowpass, .2), stab: bus(.09, stabTone, -.15), clang: bus(.105, lowpass, .35),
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
  return { eyes, lowpass, thin, moodFilter, calm, strain, hallLevel, gain, kick, pump, echo, feedback, stabTone, sheen, droneLevel, drone, sheenTop, carrier, airBand, pads, air, acid, acidOut, acidDub, bassEnv, bassFilter, bass, rumble, padsFilter, tube, ost, ostEnv, ostFilter, ostLevel, ...parts,
    choir: oscillators('sawtooth', [ROOT + 24, ROOT + 36], padsFilter, [-15, -6, 6, 15]).map(o => (choirWow.connect(o.detune), o)) };
}

export function trigger(buffer: AudioBuffer, dest: AudioNode, t: number, gain = 1, playbackRate = 1) {
  // With the music off only the beacon, decoy and sonar sounds are worth creating.
  if (!state.musicOn && !state.studio && dest !== sources.target && dest !== sources.decoy && dest !== beaconBus) return;
  if (!gain) return;
  const s = new AudioBufferSourceNode(ac, { buffer, playbackRate }), g = new GainNode(ac, { gain }); s.connect(g); g.connect(dest); s.start(t);
}

type Play = (hit: Hit, t: number, sixteenth: number, section: Bar) => void;
// The bank's chords are rendered on A3.
const CHORD_NOTE = ROOT + 24;
const drum = (key: 'hats' | 'open' | 'clap' | 'snare' | 'crash' | 'ride' | 'clang', buffer: Single): Play =>
  ({ velocity }, t) => trigger(bank[buffer], state.music![key], t, velocity * mixOf(key));
const chord = (key: 'stab' | 'm1' | 'braam', buffer: () => Single, level = () => 1): Play =>
  ({ note, velocity }, t) => trigger(bank[buffer()], state.music![key], t, velocity * mixOf(key) * level(), 2 ** ((note - CHORD_NOTE) / 12));
const choir = (voice: number): Play => ({ note }, t) =>
  state.music!.choir.slice(voice * 4, voice * 4 + 4).forEach(o => o.frequency.setTargetAtTime(hz(note), t, 2.5));
const TARGET_KICK = 36;
// One entry per MIDI track name.
const PARTS: Record<Part, Play> = {
  hats: drum('hats', 'hat'), open: drum('open', 'openHat'), clap: drum('clap', 'clap'), snare: drum('snare', 'snare'),
  crash: drum('crash', 'crash'), ride: drum('ride', 'ride'), clang: drum('clang', 'clang'),
  stab: chord('stab', () => track().stab, () => .6 + .4 * state.hits / HITS_PER_LEVEL), m1: chord('m1', () => 'm1Piano'), braam: chord('braam', () => 'braam'),
  choirLow: choir(0), choirHigh: choir(1),
  kick({ velocity }, t, sixteenth) {
    const { kick, rumble, pump } = state.music!, buffer = kickSample();
    for (const dest of [kick, rumble]) trigger(buffer, dest, t, velocity * mixOf('kick'), transpose());
    pump.gain.setValueAtTime(1 - .45 * velocity, t); pump.gain.linearRampToValueAtTime(1, t + sixteenth * 3);
  },
  // The drone's own beat: it goes on through the fills and the break, where the track's kick drops out.
  target({ note, velocity }, t) {
    const isKick = note === TARGET_KICK;
    if (isKick) { kickTimes.push(t); if (kickTimes.length > 8) kickTimes.shift(); }
    if (!state.finished && !LEVELS[state.level].sonar) trigger(isKick ? kickSample() : bank.hat, sources.target, t, velocity, beatRate() * (isKick ? transpose() : 1));
  },
  seq({ note, velocity, length }, t, sixteenth) {
    const { param } = state.music!.acid;
    param('freq').setValueAtTime(hz(note), t); param('gain').setValueAtTime(velocity, t);
    // The synth reads its gate once per 128 samples: a note that touches the previous one needs that long a gap to strike again.
    param('gate').setValueAtTime(0, t - .003); param('gate').setValueAtTime(1, t); param('gate').setValueAtTime(0, t + length * sixteenth);
  },
  ost({ note, velocity, length }, t, sixteenth) {
    const { ost, ostEnv, ostFilter } = state.music!, g = ostEnv.gain, f = ostFilter.detune;
    ost.forEach((o, k) => o.frequency.setValueAtTime(hz(note - (k < 2 ? 0 : 12)), t));
    g.cancelScheduledValues(t); g.setTargetAtTime(velocity, t, .004); g.setTargetAtTime(0, t + length * sixteenth, .05);
    f.cancelScheduledValues(t); f.setTargetAtTime(2400, t, .003); f.setTargetAtTime(0, t + .01, .09);
  },
  sub({ note, velocity, length }, t, sixteenth, section) {
    const { bass, bassEnv, bassFilter } = state.music!, g = bassEnv.gain, cutoff = bassFilter.frequency;
    bass.forEach(o => o.frequency.setValueAtTime(hz(note), t));
    g.cancelScheduledValues(t); g.setTargetAtTime(.18 * velocity * section.sub * mixOf('sub'), t, .01); g.setTargetAtTime(0, t + length * sixteenth, .08);
    cutoff.cancelScheduledValues(t); cutoff.setTargetAtTime(300 + 300 * velocity, t, .005); cutoff.setTargetAtTime(220, t + .01, .15);
  },
};
interface Loaded { score: Score; acid: Settings; kick: AudioBuffer }
let loaded: Loaded[];
export const tracksReady = Promise.all(TRACKS.map(async ({ name, kick }): Promise<Loaded> => {
  const file = `tracks/${name.toLowerCase()}`;
  const [score, acid, sample] = await Promise.all([
    loadScore(`${file}.mid`), loadSettings(`${file}.acid.json`),
    kick ? bankReady.then(() => bank[kick]) : loadSettings(`${file}.kick.json`).then(faustKick),
  ]);
  return { score, acid, kick: sample };
})).then(tracks => { loaded = tracks; bpm = tracks[0].score.bpm; });
const kickSample = () => loaded[state.level].kick;

// Lookahead scheduler: steps are sixteenth notes, queued a little ahead so timer jitter never reaches the beat.
export let nextStep = 0, playing = 0, bpm = 0;
export function schedule() {
  // A new level starts its track from the intro.
  if (state.level !== playing) { playing = state.level; state.step = 0; }
  // The tempo drifts toward the track's over a few bars instead of jumping.
  bpm += (loaded[state.level].score.bpm - 2 * mood.night - bpm) * .006;
  const sixteenth = 15 / bpm;
  if (nextStep < ac.currentTime) nextStep = ac.currentTime + .02;
  for (; nextStep < ac.currentTime + .12; nextStep += sixteenth, state.step++) playStep(state.step, nextStep, sixteenth);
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
  music.ostLevel.gain.setTargetAtTime(.07 * section.ost * mixOf('ost'), t, tc(2));
}
function playStep(i: number, t: number, sixteenth: number) {
  const music = state.music!;
  const bar = i % 16, beat = i % 4, barIndex = Math.floor(i / 16) % ARRANGEMENT.length;
  const section = ARRANGEMENT[barIndex], tr = track();
  if (bar === 0) {
    const { param } = music.acid;
    param('cutoff').setTargetAtTime(section.acid, t, 32 * sixteenth);
    // Each bar's value is the end-of-bar target, so the ramps chain into one continuous sweep.
    const end = t + 16 * sixteenth;
    music.lowpass.frequency.exponentialRampToValueAtTime(section.tone, end); music.thin.frequency.exponentialRampToValueAtTime(section.thin, end);
    music.stabTone.frequency.exponentialRampToValueAtTime(section.stabTone, end);
    // The arrangement drives the cutoff, the resonance and the filter's decay; the rest is the track's own setting.
    const { acid } = loaded[state.level];
    for (const name of ['wave', 'filter_depth', 'release', 'drive']) param(name).setValueAtTime(acid[name], t);
    param('metal').setTargetAtTime(acid.metal, t, 1); param('metal_pitch').setTargetAtTime(acid.metal_pitch, t, 6);
    param('filter_decay').setValueAtTime(section.decay, t);
    music.tube.delayTime.setTargetAtTime(1 / hz(tr.root + 24), t, 3);
    holdLevels(section, t);
    param('resonance').setTargetAtTime(section.q * tr.q, t, 16 * sixteenth);
    music.acidDub.gain.setTargetAtTime(section.dubAcid * .3, t, .5);
    music.echo.delayTime.setValueAtTime(sixteenth * (tr.echoSteps ?? 3), t);
    // Each four-bar phrase opens the choir's filter to a new height.
    const phrase = Math.floor(barIndex / 4);
    if (barIndex % 4 === 0) {
      music.padsFilter.frequency.cancelScheduledValues(t);
      music.padsFilter.frequency.setTargetAtTime(700, t, .3); music.padsFilter.frequency.setTargetAtTime([1300, 2200, 1000, 1800][phrase % 4], t + .6, 16 * sixteenth);
    }
    music.drone.forEach((o, k) => o.frequency.setTargetAtTime(hz(tr.root + 12 + 12 * (k >> 1)), t, 5));
    music.sheenTop.forEach(o => o.frequency.setTargetAtTime(hz(tr.root + 36), t, 5));
    music.carrier.frequency.setTargetAtTime(tr.ring, t, 6); music.airBand.frequency.setTargetAtTime(tr.air, t, 6);
  }
  loaded[state.level].score.steps[i % (ARRANGEMENT.length * 16)]?.forEach(hit => PARTS[hit.part](hit, t + hit.offset * sixteenth, sixteenth, section));
  if (beat === 2 && !state.finished) {
    if (settings().eighths && !LEVELS[state.level].sonar) trigger(kickSample(), sources.target, t, .5, beatRate() * transpose());
    if (LEVELS[state.level].decoy) trigger(bank.ride, sources.decoy, t, .8);
  }
}
export const kickTimes: number[] = [];
