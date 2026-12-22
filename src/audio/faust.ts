// The sounds written in Faust (faust/*.dsp), compiled to public/faust by `bun run faust`. The same sources make the DAW plugins.
import { FaustMonoDspGenerator } from '@grame/faustwasm';

/** A sound's settings as its plugin exports them: the names in the .dsp file, with underscores for spaces. */
export type Settings = Record<string, number>;
export const loadSettings = (url: string): Promise<Settings> => fetch(url).then(r => r.json());

async function load(sound: string) {
  const [json, module] = await Promise.all([
    fetch(`faust/${sound}/dsp-meta.json`).then(r => r.text()),
    fetch(`faust/${sound}/dsp-module.wasm`).then(r => r.arrayBuffer()).then(bytes => WebAssembly.compile(bytes)),
  ]);
  return { json, module, soundfiles: {} };
}

/** One hit of a drum. */
export async function renderHit(sound: string, settings: Settings, seconds: number, sampleRate: number) {
  const processor = await new FaustMonoDspGenerator().createOfflineProcessor(sampleRate, 128, await load(sound));
  for (const [name, value] of Object.entries({ ...settings, gate: 1 })) processor.setParamValue(processor.getParams().find(path => path.endsWith(`/${name}`))!, value);
  const [samples] = processor.render([], Math.ceil(seconds * sampleRate));
  const buffer = new AudioBuffer({ length: samples.length, sampleRate });
  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  return buffer;
}

/** A synth that plays live; `param` finds a setting by its name in the .dsp file. */
export async function liveSynth(ctx: BaseAudioContext, sound: string) {
  const node = (await new FaustMonoDspGenerator().createNode(ctx, sound, await load(sound)))!;
  const params = new Map([...node.parameters].map(([path, param]) => [path.split('/').at(-1)!, param]));
  return { node, param: (name: string) => params.get(name)! };
}
export type Synth = Awaited<ReturnType<typeof liveSynth>>;
