export type Build = (ctx: BaseAudioContext, o: AudioNode) => void;

export function noiseBuffer(ctx: BaseAudioContext, seconds: number, channels = 1, shape: (x: number) => number = () => 1) {
  const b = ctx.createBuffer(channels, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let ch = 0; ch < channels; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
  }
  return b;
}

export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
// Buffers are rendered on A and transposed to each track's key.
export const ROOT = 33;

function envGain(ctx: BaseAudioContext, dest: AudioNode, t: number, peak: number, attack: number, decay: number) {
  const g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(1e-4, t + attack + decay);
  g.connect(dest); return g;
}

interface OscOptions { type?: OscillatorType; f: number; to?: number; glide?: number; t?: number; peak?: number; attack?: number; decay?: number; detune?: number }
export function osc(ctx: BaseAudioContext, dest: AudioNode, { type = 'sine', f, to, glide = .1, t = 0, peak = .5, attack = .002, decay = .3, detune = 0 }: OscOptions) {
  const o = new OscillatorNode(ctx, { type, frequency: f, detune });
  if (to) { o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + glide); }
  o.connect(envGain(ctx, dest, t, peak, attack, decay)); o.start(t); o.stop(t + attack + decay + .02);
}

interface HissOptions { t?: number; peak?: number; attack?: number; decay?: number; type?: BiquadFilterType; f?: number; to?: number; glide?: number; q?: number; channels?: number }
export function hiss(ctx: BaseAudioContext, dest: AudioNode, { t = 0, peak = .5, attack = .001, decay = .2, type = 'bandpass', f = 3000, to, glide, q = .7, channels = 1 }: HissOptions) {
  const s = new AudioBufferSourceNode(ctx, { buffer: noiseBuffer(ctx, attack + decay + .02, channels) });
  s.connect(filter(ctx, envGain(ctx, dest, t, peak, attack, decay), { type, f, to, t, glide: glide ?? decay, q })); s.start(t);
}

// Sparse grains: debris, electrical crackle.
interface CrackleOptions { t?: number; dur: number; rate: number; peak: number; f: number; q?: number }
export function crackle(ctx: BaseAudioContext, dest: AudioNode, { t = 0, dur, rate, peak, f, q = 2 }: CrackleOptions) {
  const len = Math.ceil(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len - 60; i++) if (Math.random() < rate / ctx.sampleRate) {
    const a = (Math.random() * .7 + .3) * Math.pow(1 - i / len, 1.5);
    for (let j = 0; j < 60; j++) d[i + j] += (Math.random() * 2 - 1) * a * (1 - j / 60);
  }
  const s = new AudioBufferSourceNode(ctx, { buffer: b }), g = new GainNode(ctx, { gain: peak });
  s.connect(filter(ctx, g, { type: 'bandpass', f, q })); g.connect(dest); s.start(t);
}

function waveshaper(ctx: BaseAudioContext, dest: AudioNode, transfer: (x: number) => number, oversample: OverSampleType = 'none') {
  const w = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 4096 }, (_, i) => transfer(i / 4095 * 2 - 1)), oversample }); w.connect(dest); return w;
}
export function shaper(ctx: BaseAudioContext, dest: AudioNode, drive: number) { return waveshaper(ctx, dest, x => Math.tanh(drive * x) / Math.tanh(drive), '2x'); }
export function crush(ctx: BaseAudioContext, dest: AudioNode, bits: number) { const steps = 2 ** (bits - 1); return waveshaper(ctx, dest, x => Math.round(x * steps) / steps); }

export function pan(ctx: BaseAudioContext, dest: AudioNode, x: number) { const p = new StereoPannerNode(ctx, { pan: x }); p.connect(dest); return p; }

interface FilterOptions { type?: BiquadFilterType; f: number; to?: number; t?: number; glide?: number; q?: number }
export function filter(ctx: BaseAudioContext, dest: AudioNode, { type = 'lowpass', f, to, t = 0, glide, q = 1 }: FilterOptions) {
  const fl = new BiquadFilterNode(ctx, { type, frequency: f, Q: q });
  if (to) { fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(to, t + glide!); }
  fl.connect(dest); return fl;
}

// Signal times a carrier: clangorous, non-harmonic sidebands.
export function ringMod(ctx: BaseAudioContext, dest: AudioNode, f: number) {
  const g = new GainNode(ctx, { gain: 0 }), o = new OscillatorNode(ctx, { frequency: f });
  o.connect(g.gain); o.start(); g.connect(dest); return g;
}

// Short feedback delay: metallic tube resonance; sweeping the delay gives a flanger.
// A delay inside a feedback loop cannot go below one render quantum (128 frames, ~2.7 ms).
interface CombOptions { delay: number; to?: number; glide?: number; feedback?: number }
export function comb(ctx: BaseAudioContext, dest: AudioNode, { delay, to, glide = 1, feedback = .8 }: CombOptions) {
  const input = new GainNode(ctx), d = new DelayNode(ctx, { delayTime: delay, maxDelayTime: .05 }), fb = new GainNode(ctx, { gain: feedback });
  if (to) d.delayTime.exponentialRampToValueAtTime(to, glide);
  input.connect(d); d.connect(fb); fb.connect(d); d.connect(dest); input.connect(dest);
  return input;
}

// Inharmonic square cluster, the metallic core of drum-machine cymbals.
export function metal(decay: number, pitch = 1): Build {
  return (ctx, o) => {
    const band = filter(ctx, filter(ctx, envGain(ctx, crush(ctx, o, 8), 0, .9, .001, decay), { type: 'highpass', f: 7000 }), { type: 'bandpass', f: 8500, q: .8 });
    [205.3, 304.4, 369.6, 522.7, 540, 800].forEach(f => osc(ctx, band, { type: 'square', f: f * 1.6 * pitch, peak: .15, attack: .0005, decay: decay * 2 }));
    hiss(ctx, band, { type: 'highpass', f: 8000, peak: .6, decay });
  };
}
