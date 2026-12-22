// Sound bank: layered effects pre-rendered offline, several variants each.
import type { Vector3 } from 'three';
import type { Build } from './dsp';
import { AMBIENCE_LOOP, SOUNDS, reward, seamless, suitAmbience } from './sounds';
import { $, randFloat } from '../util';
import { ac, out, spatial } from './engine';
import { type Settings, renderHit } from './faust';

const RATE = 48000;
async function render(seconds: number, channels: number, build: Build) {
  const ctx = new OfflineAudioContext(channels, Math.ceil(seconds * RATE), RATE);
  build(ctx, ctx.destination);
  return normalised(await ctx.startRendering());
}
function normalised(b: AudioBuffer) {
  const channels = b.numberOfChannels;
  let peak = 0;
  for (let c = 0; c < channels; c++) for (const x of b.getChannelData(c)) peak = Math.max(peak, Math.abs(x));
  for (let c = 0; c < channels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= .9 / peak; }
  return b;
}
const variants = (n: number, seconds: number, channels: number, build: Build) => Promise.all([...Array(n)].map(() => render(seconds, channels, build)));

const SINGLES = { hat: .2, ride: .8, crash: 2, openHat: .3, clap: .3, stab: .5, clang: .6, tick: .1, dubKick: .7, shaker: .15, dubChord: .9,
  boom: 1.2, iron: .5, crushHat: .1, bell: 1.6, blip: .2, snare: .3, m1Piano: 2, braam: 3.2, ping: .35 };
export type Single = keyof typeof SINGLES;
type Variants = 'shot' | 'hitImpact' | 'ground' | 'deflect' | 'denied' | 'levelUp' | 'win' | 'reward';
export const bank = {} as Record<Single | 'ambience', AudioBuffer> & Record<Variants, AudioBuffer[]>;
// Every render starts at once (the 16 s ambience first, it is the longest); nothing waits on another.
const one = (seconds: number, build: Build) => variants(1, seconds, 1, build).then(([buffer]) => buffer);
export const bankReady = (async () => {
  const ambience = render(AMBIENCE_LOOP + 2, 2, suitAmbience);
  const sets = Promise.all([
    variants(4, 1.3, 2, SOUNDS.shot), variants(3, 1.6, 1, SOUNDS.hitImpact), variants(3, 1, 1, SOUNDS.ground), variants(3, 1, 1, SOUNDS.deflect),
    variants(1, .5, 2, SOUNDS.denied), variants(1, 3, 2, SOUNDS.levelUp), variants(1, 5, 2, SOUNDS.win),
    Promise.all([0, 1, 2, 3, 4].map(s => render(1, 2, reward(s)))),
  ]);
  const singles = (Object.entries(SINGLES) as [Single, number][]).map(([name, seconds]) => one(seconds, SOUNDS[name]).then(buffer => bank[name] = buffer));
  [bank.shot, bank.hitImpact, bank.ground, bank.deflect, bank.denied, bank.levelUp, bank.win, bank.reward] = await sets;
  await Promise.all(singles);
  bank.ambience = seamless(await ambience, AMBIENCE_LOOP, 2);
  document.body.classList.add('ready'); $('pick').textContent = 'Choisis ton épreuve';
})();

export const faustKick = async (settings: Settings) => normalised(await renderHit('kick', settings, .9, RATE));

interface PlayOptions { position?: Vector3; gain?: number; wet?: number; delay?: number; rate?: number }
function play(buffers: AudioBuffer[], { position, gain = 1, wet = .2, delay = 0, rate = 1 }: PlayOptions) {
  const s = new AudioBufferSourceNode(ac, { buffer: buffers[Math.floor(Math.random() * buffers.length)], playbackRate: rate }), g = new GainNode(ac, { gain });
  s.connect(g);
  if (position) { const p = spatial(position, 3); g.connect(p); out(p, wet); } else out(g, wet);
  s.start(ac.currentTime + delay);
}

export const sfx = {
  shot() { play(bank.shot, { gain: .55, wet: .3, rate: randFloat(.96, 1.04) }); },
  hit(position: Vector3, count: number, streak: number) {
    play(bank.hitImpact, { position, wet: .5, rate: randFloat(.95, 1.05) });
    play([bank.reward[count - 1]], { gain: .55, wet: .35, delay: .12 });
    // A combo stacks a brighter reward on top, a step higher each time.
    if (streak) play([bank.reward[Math.min(streak, 5) - 1]], { gain: .35 + .05 * streak, wet: .5, delay: .2, rate: 2 ** (Math.min(streak, 6) * 2 / 12) });
  },
  ground(position: Vector3) { play(bank.ground, { position, gain: 1.2, wet: .4, rate: randFloat(.9, 1.1) }); },
  deflect(position: Vector3) { play(bank.deflect, { position, gain: .9, wet: .45, rate: randFloat(.92, 1.08) }); },
  miss() { play(bank.denied, { gain: .45, wet: .15, delay: .1 }); },
  levelUp() { play(bank.levelUp, { gain: .7, wet: .4, delay: .3 }); },
  win() { play(bank.win, { gain: .75, wet: .5, delay: .3 }); },
};
