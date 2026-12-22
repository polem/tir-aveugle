import { ac, ambience, initAudio } from './engine';
import { bank, bankReady } from './bank';
import { initMusic, schedule } from './music';
import { state } from '../state';

export function startAudio() {
  if (!ac) {
    initAudio();
    bankReady.then(() => {
      const loop = new AudioBufferSourceNode(ac, { buffer: bank.ambience, loop: true }); loop.connect(ambience); loop.start();
      state.music = initMusic(); setInterval(schedule, 25);
    });
  }
  ac.resume();
}
