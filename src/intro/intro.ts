import './intro.css';
import { $ } from '../util';
import { state } from '../state';
import { ac } from '../audio/engine';
import { startAudio } from '../audio/start';
import { cam } from '../render/renderer';
import { show } from '../game/game';

// Two takes of the same scene, told in turn. Both end on the muzzle flash, behind which the title takes over while the sound rings out.
const TAKES = ['clearing-1', 'clearing-2'], FLASH = 28.1;
const SEEN = 'tir-aveugle.intro';
export const introSeen = () => localStorage.getItem(SEEN) !== null;

const stage = $('intro'), film = $<HTMLVideoElement>('introFilm'), captions = $<HTMLTrackElement>('introCaptions');
let take = introSeen() ? 1 : 0, done = () => {};

// Fetched only by players who will see it.
export function loadIntro() {
  const src = `intro/${TAKES[take]}.mp4`;
  if (film.getAttribute('src') === src) return;
  film.src = src; captions.src = `intro/${TAKES[take]}.vtt`; captions.track.mode = 'showing';
}
function title() {
  if (!state.intro || stage.dataset.beat === 'title') return;
  stage.dataset.beat = 'title'; $('introGo').focus();
}
film.ontimeupdate = () => { if (film.currentTime >= FLASH) title(); };
film.onended = film.onerror = title;

// `then` runs inside the click that ends the intro, so it may lock the pointer, ask for the gyroscope or enter VR.
export function playIntro(prompt: string, then: () => void) {
  // The film brings its own sound: the game's falls silent until the end.
  startAudio(); ac.suspend(); state.intro = true; cam.rotation.set(0, 0, 0); done = then;
  $('introGo').textContent = prompt; stage.dataset.beat = 'film'; show('intro');
  loadIntro(); film.currentTime = 0;
  film.play().catch(title);
}
function leave() {
  if (!state.intro) return;
  state.intro = false; state.step = 0; film.pause(); take = (take + 1) % TAKES.length; localStorage.setItem(SEEN, '1'); ac.resume(); done();
}
$('introSkip').onclick = leave;
stage.onclick = () => { if (stage.dataset.beat === 'title') leave(); };
addEventListener('keydown', e => { if (e.code === 'Escape') leave(); });
