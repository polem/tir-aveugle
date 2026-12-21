import { state } from '../state';

// Each channel scales parts the engine reads through mixOf; taps name the nodes its meter listens to.

export const CHANNELS = [
  { name: 'Kick', parts: ['kick', 'rumble'], hue: '#38bdf8' },
  { name: 'Hats', parts: ['hats', 'open'], hue: '#5ee0c8' },
  { name: 'Clap', parts: ['clap', 'snare', 'crash'], hue: '#6f8ff7' },
  { name: 'Ride', parts: ['ride'], hue: '#4ade80' },
  { name: 'Basse', parts: ['sub'], taps: ['bassEnv'], hue: '#a78bfa' },
  { name: 'Acid', parts: ['seq'], taps: ['acidOut'], hue: '#f59e0b' },
  { name: 'Accords', parts: ['stab', 'm1', 'ost', 'braam'], taps: ['stab', 'm1', 'ostLevel', 'braam'], hue: '#34d399' },
  { name: 'Nappes', parts: ['pads', 'drone', 'sheen', 'air'], taps: ['pads', 'droneLevel', 'sheen', 'air'], hue: '#f472b6' },
  { name: 'Effets', parts: ['clang', 'echo'], hue: '#fb7185' },
].map(c => ({ taps: c.parts, ...c, fader: .8, mute: false, solo: false, peak: 0, lag: 0 }));
export const MASTER = { name: 'Master', taps: [], fader: .8, peak: 0, lag: 0 };
// The fader's top fifth is boost: 0.8 of travel is unity gain, the top +3.9 dB.
const faderGain = p => (p / .8) ** 2;
export const studioMaster = () => faderGain(MASTER.fader);
export function desk(key) {
  const channel = state.studio && CHANNELS.find(c => c.parts.includes(key));
  if (!channel) return 1;
  return channel.mute || (CHANNELS.some(c => c.solo) && !channel.solo) ? 0 : faderGain(channel.fader);
}
export const decibels = p => p ? (v => (v > 0 ? '+' : '') + v.toFixed(1))(20 * Math.log10(faderGain(p))) + ' dB' : '−∞';
