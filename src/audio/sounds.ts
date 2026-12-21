import { type Build, ROOT, comb, crackle, crush, filter, hiss, hz, metal, noiseBuffer, osc, pan, ringMod, shaper } from './dsp';
import { randFloat } from '../util';

export const SOUNDS = {
  // Deep house kick in the Kerri Chandler manner: round and boomy, a soft warm knock, a long saturated sub tail on A1,
  // and a small noise click kept so HRTF can still localise it.
  kick(ctx, o) {
    const warm = shaper(ctx, filter(ctx, o, { f: 2400 }), 2.2);
    osc(ctx, warm, { f: 125, to: 55, glide: .11, peak: 1, attack: .003, decay: .6 });
    osc(ctx, warm, { f: 55, peak: .55, attack: .008, decay: .7 });
    osc(ctx, warm, { f: 210, to: 120, glide: .02, peak: .35, attack: .002, decay: .045 });
    hiss(ctx, o, { type: 'highpass', f: 3200, peak: .16, decay: .006 });
  },
  // 909-style snare: a tuned body under a bright noise burst.
  snare(ctx, o) {
    const d = shaper(ctx, o, 1.8);
    osc(ctx, d, { f: 190, to: 165, glide: .05, peak: .6, attack: .001, decay: .09 });
    osc(ctx, d, { f: 330, to: 290, glide: .04, peak: .3, attack: .001, decay: .06 });
    hiss(ctx, d, { type: 'highpass', f: 1800, peak: .8, decay: .17 });
  },
  clap(ctx, o) {
    const d = shaper(ctx, o, 2);
    [0, .011, .022].forEach(t => hiss(ctx, d, { t, f: 1100, q: 1.8, peak: .7, decay: .012 }));
    hiss(ctx, d, { t: .03, f: 1100, q: 1.2, peak: .6, decay: .16 });
  },
  // Detroit synth stab: one quartal chord (A, D, G, C), neither major nor minor, detuned saws under a closing filter, sampled grit.
  stab(ctx, o) {
    const d = crush(ctx, filter(ctx, o, { f: 2600, to: 450, glide: .14, q: 4 }), 8);
    [12, 17, 22, 27].forEach(n => [-7, 7].forEach(detune => osc(ctx, d, { type: 'sawtooth', f: hz(ROOT + n), detune, peak: .2, attack: .002, decay: .16 })));
  },
  ping(ctx, o) { osc(ctx, o, { f: 1900, to: 1500, glide: .08, peak: .7, attack: .002, decay: .22 }); osc(ctx, o, { f: 3800, peak: .15, attack: .001, decay: .05 }); },
  hat: metal(.05), openHat: metal(.18), ride: metal(.5, 1.25), crash: metal(1.6, .85), tick: metal(.022, 1.3),
  // Dub techno: a soft round kick, a breathy shaker, and a minor-seventh chord whose filter closes slowly for the echo.
  dubKick(ctx, o) {
    osc(ctx, shaper(ctx, o, 1.3), { f: 95, to: 55, glide: .09, peak: 1, attack: .002, decay: .5 });
    hiss(ctx, o, { type: 'lowpass', f: 1200, peak: .2, decay: .01 });
  },
  shaker(ctx, o) { hiss(ctx, o, { type: 'bandpass', f: 6500, q: 1.2, peak: .6, attack: .012, decay: .06 }); },
  dubChord(ctx, o) {
    const d = filter(ctx, o, { f: 1400, to: 280, glide: .35, q: 3 });
    [24, 27, 31, 34].forEach(n => [-6, 6].forEach(detune => osc(ctx, d, { type: 'sawtooth', f: hz(ROOT + n), detune, peak: .18, attack: .004, decay: .5 })));
  },
  // Electro and ambient: a long 808-style boom.
  boom(ctx, o) {
    osc(ctx, shaper(ctx, o, 1.4), { f: 72, to: 55, glide: .06, peak: 1, attack: .002, decay: .6 });
    hiss(ctx, o, { type: 'highpass', f: 2200, peak: .3, decay: .005 });
  },
  // Industrial: a short, hard-driven kick with a little bit-crush grit, and a crushed hat.
  iron(ctx, o) {
    const d = crush(ctx, shaper(ctx, o, 3.5), 9);
    osc(ctx, d, { f: 160, to: 55, glide: .04, peak: 1, attack: .001, decay: .32 });
    hiss(ctx, o, { type: 'highpass', f: 3200, peak: .2, decay: .006 });
  },
  crushHat(ctx, o) { hiss(ctx, crush(ctx, o, 4), { type: 'highpass', f: 6000, peak: .7, decay: .05 }); },
  // M1-style piano, unsettling: A, E and B flat at once (a fifth with a flat ninth), sampled grit, hammer noise.
  // Cinematic brass swell: detuned saws on the root, fifth and octave under a lowpass that opens slowly, over a sub.
  braam(ctx, o) {
    const d = shaper(ctx, filter(ctx, o, { f: 180, to: 2600, glide: 1.4, q: 1.5 }), 1.6);
    [12, 19, 24].forEach(n => [-12, 0, 12].forEach(detune => osc(ctx, d, { type: 'sawtooth', f: hz(ROOT + n), detune, peak: .14, attack: .45, decay: 2.4 })));
    osc(ctx, o, { f: hz(ROOT), peak: .4, attack: .3, decay: 2.2 });
  },
  m1Piano(ctx, o) {
    const d = crush(ctx, filter(ctx, o, { f: 5000 }), 10);
    [24, 31, 37].forEach(n => [[1, .32, 1.4], [2, .16, .7], [3, .1, .35], [4.02, .06, .18]].forEach(([h, peak, decay]) => osc(ctx, d, { f: hz(ROOT + n) * h, peak, attack: .002, decay })));
    hiss(ctx, d, { type: 'bandpass', f: 2500, q: 1, peak: .25, decay: .012 });
  },
  // Ambient: a glassy two-note bell (inharmonic partials). Minimal and electro: a short organ blip.
  bell(ctx, o) {
    [36, 43].forEach(n => [[1, .35, 1.3], [2.76, .12, .5], [5.4, .06, .2]].forEach(([h, peak, decay]) => osc(ctx, o, { f: hz(ROOT + n) * h, peak, attack: .002, decay })));
  },
  blip(ctx, o) {
    const d = filter(ctx, o, { f: 1800 });
    osc(ctx, d, { type: 'square', f: hz(ROOT + 36), peak: .4, attack: .002, decay: .07 }); osc(ctx, d, { f: hz(ROOT + 48), peak: .2, attack: .002, decay: .05 });
  },
  // Industrial hit: struck sheet metal, ring-modulated and resonating in a short tube, bit-crushed.
  clang(ctx, o) {
    const body = comb(ctx, crush(ctx, o, 6), { delay: .0047, feedback: .7 });
    osc(ctx, ringMod(ctx, body, 1130), { type: 'square', f: 187, peak: .6, decay: .25 });
    hiss(ctx, body, { type: 'bandpass', f: 2400, q: 2, peak: .5, decay: .05 });
  },
  // Heavy railgun: short crack, low rail resonance, chest-deep boom and sub drop, long rumble, then a heavy clunk and a low charge.
  shot(ctx, o) {
    const bus = shaper(ctx, o, 2.5);
    hiss(ctx, bus, { peak: .7, decay: .006, type: 'highpass', f: 2500 });
    hiss(ctx, crush(ctx, bus, 4), { type: 'bandpass', f: 1300, q: .8, peak: .55, decay: .06 });
    [-.6, .6].forEach(p => hiss(ctx, comb(ctx, pan(ctx, bus, p), { delay: 1 / randFloat(105, 150), feedback: .86 }), { type: 'bandpass', f: 700, q: .6, peak: .4, decay: .35 }));
    osc(ctx, ringMod(ctx, bus, randFloat(380, 460)), { type: 'sawtooth', f: 800, to: 90, glide: .12, peak: .35, decay: .16 });
    osc(ctx, bus, { type: 'triangle', f: 160, to: 48, glide: .14, peak: .9, decay: .3 });
    osc(ctx, shaper(ctx, bus, 3), { f: 58, to: 22, glide: .45, peak: 1, decay: .75 });
    hiss(ctx, bus, { channels: 2, type: 'lowpass', f: 2500, to: 90, glide: .9, peak: .35, decay: 1.1 });
    [.28, .4].forEach(t => {
      hiss(ctx, o, { t, type: 'bandpass', f: randFloat(1500, 2000), q: 4, peak: .3, decay: .04 });
      osc(ctx, o, { t, f: randFloat(160, 200), to: 90, glide: .06, peak: .25, decay: .09 });
    });
    osc(ctx, filter(ctx, pan(ctx, o, .3), { f: 900 }), { type: 'sawtooth', t: .5, f: 70, to: 190, glide: .55, peak: .06, attack: .25, decay: .35 });
  },
  // Clangorous ring-modulated armour, crushed crunch, shield collapsing in a falling flanger, sparks, sub.
  hitImpact(ctx, o) {
    hiss(ctx, o, { type: 'bandpass', f: 5000, q: 1, peak: .8, decay: .01 });
    hiss(ctx, crush(ctx, o, 3), { type: 'lowpass', f: 4000, peak: .4, decay: .1 });
    const base = randFloat(280, 330), metal = ringMod(ctx, o, randFloat(70, 95));
    [1, 1.59, 2.14, 2.95, 3.61, 4.83].forEach((m, i) => osc(ctx, metal, { f: base * m, peak: .5 / (1 + i * .4), decay: 1.3 / (1 + i * .3) }));
    const flange = comb(ctx, o, { delay: .003, to: .012, glide: 1, feedback: .85 });
    osc(ctx, flange, { type: 'sawtooth', t: .04, f: 700, to: 38, glide: .9, peak: .18, decay: 1 });
    hiss(ctx, flange, { t: .04, type: 'lowpass', f: 5000, to: 300, glide: .9, peak: .2, decay: 1 });
    crackle(ctx, o, { t: .03, dur: .8, rate: 90, peak: .8, f: 4500 });
    osc(ctx, o, { f: 55, to: 28, glide: .4, peak: .6, decay: .45 });
  },
  // A wrong cube's armour stops the slug: heavy clank, shield hum flaring, a ricochet whine and sparks.
  deflect(ctx, o) {
    hiss(ctx, o, { type: 'bandpass', f: 3500, q: 1, peak: .9, decay: .01 });
    const base = randFloat(170, 200);
    [1, 2.3, 3.1, 4.7].forEach((m, i) => osc(ctx, o, { f: base * m, peak: .45 / (1 + i * .5), decay: .55 / (1 + i * .3) }));
    osc(ctx, comb(ctx, filter(ctx, ringMod(ctx, o, 37), { f: 900 }), { delay: .004, feedback: .6 }), { type: 'sawtooth', f: 90, peak: .5, attack: .005, decay: .45 });
    osc(ctx, o, { t: .03, f: randFloat(1500, 1800), to: 560, glide: .4, peak: .1, attack: .01, decay: .42 });
    crackle(ctx, o, { dur: .35, rate: 70, peak: .9, f: 5000 });
  },
  ground(ctx, o) {
    osc(ctx, shaper(ctx, o, 3), { f: 75, to: 38, glide: .16, peak: .8, decay: .28 });
    hiss(ctx, o, { type: 'lowpass', f: 1100, to: 250, peak: .55, decay: .22 });
    crackle(ctx, o, { t: .02, dur: .8, rate: 45, peak: 1.4, f: 1500, q: 1.2 });
  },
  // Low crushed buzz in three gated pulses, like a system rejecting the input.
  denied(ctx, o) {
    const buzz = filter(ctx, crush(ctx, o, 6), { f: 420, q: 2 });
    [0, .08, .16].forEach(t => [41, 43.5].forEach(f => osc(ctx, buzz, { type: 'sawtooth', f, t, peak: .3, attack: .004, decay: .06 })));
    hiss(ctx, o, { type: 'lowpass', f: 700, to: 120, peak: .15, decay: .3 });
  },

  // Riser into a distorted low brass hit with a metallic slam.
  levelUp(ctx, o) {
    hiss(ctx, o, { channels: 2, type: 'bandpass', f: 250, to: 6000, glide: .8, q: 1.5, peak: .3, attack: .75, decay: .12 });
    braam(ctx, o, .85, [55, 82.4, 110, 130.8], 1.9);
  },
  win(ctx, o) {
    hiss(ctx, o, { channels: 2, type: 'bandpass', f: 200, to: 7000, glide: .8, q: 1.5, peak: .3, attack: .75, decay: .12 });
    braam(ctx, o, .85, [55, 82.4, 110, 130.8], 1.2);
    braam(ctx, o, 2.1, [73.4, 110, 146.8, 164.8], 2.6);
    for (let i = 0; i < 14; i++) osc(ctx, pan(ctx, o, randFloat(-.9, .9)), { t: 2.1 + randFloat(0, .4), f: randFloat(2200, 6000), peak: .012, attack: .8, decay: 1.8 });
  },
} satisfies Record<string, Build>;

function braam(ctx: BaseAudioContext, o: AudioNode, t: number, chord: number[], decay: number) {
  osc(ctx, shaper(ctx, o, 2.5), { t, f: 50, to: 27, glide: .6, peak: 1, decay: decay * .7 });
  const body = filter(ctx, shaper(ctx, o, 3), { f: 180, to: 1600, t, glide: .25, q: 3 });
  chord.forEach(f => [-14, 14].forEach(d => osc(ctx, pan(ctx, body, d / 20), { type: 'sawtooth', t, f, detune: d, peak: .1, attack: .02, decay })));
  hiss(ctx, comb(ctx, o, { delay: 1 / 310, feedback: .8 }), { t, type: 'bandpass', f: 3000, q: .7, peak: .4, decay: .35 });
}

// "Target neutralised": a burst of data blips and a filtered low swell that both get brighter with every hit.
export function reward(step: number): Build {
  return (ctx, o) => {
    const data = filter(ctx, ringMod(ctx, o, 730), { f: 7000 });
    for (let i = 0; i < 4 + step * 2; i++) osc(ctx, pan(ctx, data, i % 2 ? .7 : -.7), { type: 'square', t: i * .028, f: randFloat(1400, 3800), peak: .12, decay: .02 });
    const swell = filter(ctx, o, { f: 250, to: 1400 + step * 700, glide: .25, q: 4 });
    [110, 164.8].forEach(f => [-8, 8].forEach(d => osc(ctx, pan(ctx, swell, d / 10), { type: 'sawtooth', f: f * 2 ** (step / 12), detune: d, peak: .07, attack: .08, decay: .7 })));
  };
}

// Inside the suit: life-support hum, a soft steady airflow, a far seismic rumble and sparse electronics.
export const AMBIENCE_LOOP = 14;
export function suitAmbience(ctx: BaseAudioContext, o: AudioNode) {
  const seconds = AMBIENCE_LOOP + 2, hum = filter(ctx, o, { f: 280 });
  [[48, -.4, .5], [48.4, .4, .5], [96, -.2, .2], [96.6, .2, .2], [144.3, 0, .08]].forEach(([frequency, p, gain]) => {
    const drone = new OscillatorNode(ctx, { frequency }), g = new GainNode(ctx, { gain });
    drone.connect(g); g.connect(pan(ctx, hum, p)); drone.start(); drone.stop(seconds);
  });
  const air = new GainNode(ctx, { gain: .06 }), airflow = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx, seconds, 2) });
  air.connect(o); airflow.connect(filter(ctx, air, { f: 500, q: .5 })); airflow.start();
  hiss(ctx, filter(ctx, o, { f: 70 }), { channels: 2, t: 5, type: 'lowpass', f: 120, peak: 1.2, attack: 3, decay: 5 });
  crackle(ctx, pan(ctx, o, .6), { dur: seconds, rate: 3, peak: .25, f: 5000, q: 6 });
  crackle(ctx, pan(ctx, o, -.6), { dur: seconds, rate: 2, peak: .2, f: 3500, q: 6 });
}

// Crossfades the rendered tail over the head so the loop has no seam.
export function seamless(b: AudioBuffer, seconds: number, fade: number) {
  const len = Math.round(seconds * b.sampleRate), f = Math.round(fade * b.sampleRate), outB = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: len, sampleRate: b.sampleRate });
  for (let c = 0; c < b.numberOfChannels; c++) {
    const src = b.getChannelData(c), dst = outB.getChannelData(c);
    for (let i = 0; i < len; i++) dst[i] = i < f ? src[i] * (i / f) + src[i + len] * (1 - i / f) : src[i];
  }
  return outB;
}
