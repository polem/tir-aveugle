import type { Vector3 } from 'three';
import { noiseBuffer } from './dsp';
import { lean } from '../render/renderer';

declare global { interface Navigator { audioSession?: { type: string } } }

export let ac: AudioContext, master: DynamicsCompressorNode, reverbSend: GainNode, beaconBus: GainNode, aimFilter: BiquadFilterNode, occlusion: BiquadFilterNode, ambience: GainNode;

export function out(node: AudioNode, wet = 0) {
  node.connect(master);
  if (wet) { const g = new GainNode(ac, { gain: wet }); node.connect(g); g.connect(reverbSend); }
}

export function spatial(position?: Vector3, refDistance = 1.5) {
  const p = new PannerNode(ac, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance, rolloffFactor: 1.2 });
  if (position) setPannerPosition(p, position);
  return p;
}
export function setPannerPosition(p: PannerNode, v: Vector3) { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; }

export function initAudio() {
  // iOS: play through the silent switch, like a media app.
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  // The reverbs compute in bursts: a slow processor needs a deeper buffer than the default to ride them out without crackling.
  ac = new AudioContext({ latencyHint: lean ? .03 : 'interactive' });
  master = new DynamicsCompressorNode(ac, { threshold: -14, knee: 8, ratio: 4, attack: .003, release: .2 });
  master.connect(ac.destination);

  // A short room tail helps front/back localisation, which bare HRTF does poorly.
  const reverb = new ConvolverNode(ac, { buffer: noiseBuffer(ac, lean ? 1.1 : 1.6, 2, x => Math.pow(1 - x, 4)) });
  reverbSend = new GainNode(ac, { gain: .35 }); reverbSend.connect(reverb); reverb.connect(master);

  beaconBus = new GainNode(ac, { gain: 0 }); out(beaconBus, .25);
  aimFilter = new BiquadFilterNode(ac, { frequency: 20000, Q: .7 });

  ambience = new GainNode(ac, { gain: 0 }); ambience.connect(master);
  occlusion = new BiquadFilterNode(ac, { frequency: 20000, Q: .5 });
  sources.target = spatial(); sources.target.connect(aimFilter); aimFilter.connect(occlusion); occlusion.connect(beaconBus);
  sources.decoy = spatial(); sources.decoy.connect(beaconBus);




}

export const sources = {} as { target: PannerNode; decoy: PannerNode };
