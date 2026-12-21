// Studio: the game's tracks on a mixer, in the DJ app's look.
import { startAudio } from './audio/start';
import { state } from './state';
import { ARRANGEMENT, type Music, SECTIONS, TRACKS, bpm, holdLevels } from './audio/music';
import { ac, master } from './audio/engine';
import { CHANNELS, type Channel, MASTER, decibels, desk } from './audio/mixer';
import { $, clamp } from './util';
import { setWorld, show, toMenu } from './game/game';
import { WORLDS } from './config/worlds';
import { HITS_PER_LEVEL } from './config/levels';
import { cubes } from './render/drones';

const SECTION_NAMES = [['Batterie', '#3b82f6'], ['Basse', '#22c55e'], ['Accords', '#22c55e'], ['Groove', '#ec4899'], ['Break', '#a855f7'], ['Retour', '#ec4899'], ['Sommet', '#ec4899'], ['Sortie', '#3b82f6']];
const barNow = () => Math.floor(state.step / 16) % ARRANGEMENT.length;
const remix = () => state.music && holdLevels(ARRANGEMENT[barNow()], ac.currentTime, true);

type Strip = typeof MASTER & Partial<Channel>;
function strip(c: Strip, i: number) {
  const keys = c === MASTER ? '' : `<span class="st-keys"><button class="st-key mute" data-mute="${i}" aria-pressed="false" aria-label="Couper ${c.name}">M</button><button class="st-key solo" data-solo="${i}" aria-pressed="false" aria-label="Solo ${c.name}">S</button></span>`;
  return `<div class="st-strip${c === MASTER ? ' master' : ''}" style="--hue:${c.hue ?? 'var(--text)'}"><span class="st-name">${c.name}</span>
    <div class="st-body"><div class="st-meter"><i class="st-col"></i><i class="st-col"></i></div>
    <div class="st-fader" data-fader="${i}" role="slider" tabindex="0" aria-label="Volume ${c.name}" aria-valuemin="0" aria-valuemax="100"><span class="st-cap"></span></div></div>
    ${keys}<span class="st-db"></span></div>`;
}
const strips = (): Strip[] => [...CHANNELS, MASTER];
$('stStrips').innerHTML = strips().map(strip).join('');
$('stTracks').innerHTML = TRACKS.map((t, i) => `<button class="st-chip" data-track="${i}" aria-pressed="false">${i + 1} ${t.name}</button>`).join('');
$('stLane').innerHTML = SECTIONS.map((s, i) => `<button data-section="${i}" style="--bars:${s.bars};--hue:${SECTION_NAMES[i][1]}">${SECTION_NAMES[i][0]}</button>`).join('') + '<i class="st-head"></i>';
const playIcon = (paused: boolean) => `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${paused ? '<path d="M4 2l10 6-10 6z"/>' : '<path d="M3 2h4v12H3zM9 2h4v12H9z"/>'}</svg>`;

function paintDesk() {
  strips().forEach((c, i) => {
    const el = $('stStrips').children[i] as HTMLElement, quiet = c !== MASTER && desk(c.parts![0]) === 0;
    el.querySelector<HTMLElement>('.st-fader')!.style.setProperty('--p', String(c.fader));
    el.querySelector('.st-fader')!.setAttribute('aria-valuenow', String(Math.round(c.fader * 100)));
    el.querySelector('.st-db')!.textContent = decibels(c.fader);
    el.style.opacity = String(quiet ? .55 : 1);
    if (c !== MASTER) { el.querySelector('.mute')!.setAttribute('aria-pressed', String(c.mute)); el.querySelector('.solo')!.setAttribute('aria-pressed', String(c.solo)); }
  });
  [...$('stTracks').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.level)));
  $('stPlay').innerHTML = playIcon(state.studioPaused); $('stPlay').setAttribute('aria-label', state.studioPaused ? 'Lecture' : 'Pause');
  remix();
}

function studioTrack(i: number) { state.level = i; setWorld(WORLDS[i]); paintDesk(); }
function openStudio(i = 0) {
  if (!ac) startAudio();
  ac.resume(); state.studio = true; state.studioPaused = false; state.finished = true; state.hits = HITS_PER_LEVEL;
  document.body.classList.remove('sonar'); cubes.forEach(c => c.visible = false);
  show('studio'); studioTrack(i); requestAnimationFrame(meters);
}
function closeStudio() { state.studio = false; state.hits = 0; if (state.studioPaused) ac.resume(); cubes.forEach(c => c.visible = true); toMenu(); }
function pauseStudio() { state.studioPaused = !state.studioPaused; state.studioPaused ? ac.suspend() : ac.resume(); paintDesk(); }
function toggleChannel(c: Channel, key: 'mute' | 'solo') { c[key] = !c[key]; paintDesk(); }

// Meters: two columns of 22 segments over 40 dB, the right one a step behind; readings fall back by half every 0.15 s.
const wave = new Float32Array(2048);
declare namespace meters { let last: number | undefined; }
function meters(ms: number) {
  if (!state.studio) return;
  if (state.music && !state.studioTaps) state.studioTaps = strips().map(c => {
    const a = new AnalyserNode(ac, { fftSize: 2048 });
    (c === MASTER ? [master] : c.taps.map(name => state.music![name as keyof Music] as AudioNode)).forEach(node => node.connect(a));
    return a;
  });
  const dt = Math.min((ms - (meters.last ?? ms)) / 1000, .1); meters.last = ms;
  strips().forEach((c, i) => {
    let peak = 0;
    if (state.studioTaps && !state.studioPaused) { state.studioTaps[i].getFloatTimeDomainData(wave); for (const v of wave) peak = Math.max(peak, Math.abs(v)); }
    c.peak = Math.max(peak, c.peak * .5 ** (dt / .15)); c.lag += (c.peak - c.lag) * Math.min(dt * 8, 1);
    // Parts run on quiet buses ahead of the master's compressor: channels read 12 dB hotter so a full part fills the meter.
    const lit = (level: number) => Math.round(Math.min(Math.max((20 * Math.log10(level || 1e-6) + (c === MASTER ? 0 : 12) + 40) / 40, 0), 1) * 22);
    const cols = $('stStrips').children[i].querySelectorAll<HTMLElement>('.st-col');
    cols[0].style.setProperty('--unlit', `calc(${22 - lit(c.peak)} * var(--seg))`); cols[1].style.setProperty('--unlit', `calc(${22 - lit(c.lag)} * var(--seg))`);
  });
  const position = (state.step / 16 % ARRANGEMENT.length) / ARRANGEMENT.length;
  ($('stLane').lastChild as HTMLElement).style.left = position * 100 + '%';
  let bars = barNow(), k = 0; while (bars >= SECTIONS[k].bars) bars -= SECTIONS[k++].bars;
  $('stSection').textContent = SECTION_NAMES[k][0]; $('stBpm').textContent = bpm.toFixed(1);
  requestAnimationFrame(meters);
}

$('studioOpen').onclick = () => openStudio(0);
$('stQuit').onclick = closeStudio;
$('stPlay').onclick = pauseStudio;
$('stReset').onclick = () => { strips().forEach(c => Object.assign(c, { fader: .8, mute: false, solo: false })); paintDesk(); };
$('stTracks').onclick = e => { const b = (e.target as Element).closest<HTMLButtonElement>('button'); if (b) studioTrack(+b.dataset.track!); };
$('stLane').onclick = e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button');
  if (b) state.step = SECTIONS.slice(0, +b.dataset.section!).reduce((sum, s) => sum + s.bars, 0) * 16 + Math.floor(state.step / 16 / ARRANGEMENT.length) * ARRANGEMENT.length * 16;
};
$('stStrips').onclick = e => {
  const mute = (e.target as Element).closest<HTMLElement>('[data-mute]'), solo = (e.target as Element).closest<HTMLElement>('[data-solo]');
  if (mute) toggleChannel(CHANNELS[+mute.dataset.mute!], 'mute');
  if (solo) toggleChannel(CHANNELS[+solo.dataset.solo!], 'solo');
};
const faderOf = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-fader]'), channelOf = (el: HTMLElement) => strips()[+el.dataset.fader!];
function drag(e: PointerEvent) {
  const el = faderOf(e)!, box = el.getBoundingClientRect();
  channelOf(el).fader = clamp(1 - (e.clientY - box.top - 7) / (box.height - 14), 0, 1); paintDesk();
}
$('stStrips').addEventListener('pointerdown', e => { if (faderOf(e)) { (e.target as Element).setPointerCapture(e.pointerId); drag(e); } });
$('stStrips').addEventListener('pointermove', e => { if (faderOf(e) && (e.target as Element).hasPointerCapture(e.pointerId)) drag(e); });
$('stStrips').addEventListener('dblclick', e => { if (faderOf(e)) { channelOf(faderOf(e)!).fader = .8; paintDesk(); } });
$('stStrips').addEventListener('keydown', e => {
  const el = faderOf(e), nudge = { ArrowUp: .02, ArrowDown: -.02 }[e.key];
  if (!el || !nudge) return;
  e.preventDefault(); e.stopPropagation(); const c = channelOf(el); c.fader = clamp(c.fader + nudge, 0, 1); paintDesk();
});
export function studioKey(e: KeyboardEvent) {
  if (e.repeat || (e.target as Element).closest?.('[data-fader]')) return;
  const n = +e.key;
  if (n >= 1 && n <= CHANNELS.length) toggleChannel(CHANNELS[n - 1], 'mute');
  if (e.code === 'Space') { e.preventDefault(); pauseStudio(); }
  if (e.code === 'Escape') closeStudio();
}
