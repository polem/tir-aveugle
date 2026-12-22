import { ac, ambience, initAudio } from './engine';
import { bank, bankReady } from './bank';
import { initMusic, schedule, tracksReady } from './music';
import { liveSynth } from './faust';
import { state } from '../state';

export function startAudio() {
  if (!ac) {
    initAudio();
    Promise.all([liveSynth(ac, 'acid'), bankReady, tracksReady]).then(([acid]) => {
      const loop = new AudioBufferSourceNode(ac, { buffer: bank.ambience, loop: true }); loop.connect(ambience); loop.start();
      state.music = initMusic(acid); setInterval(schedule, 25);
    });
  }
  ac.resume();
}
