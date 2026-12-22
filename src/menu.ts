import { $ } from './util';
import { state } from './state';
import { firstLevel, refresh, renderMenu, setWorld, startGame, switchLevel, toMenu } from './game/game';
import { grabMouse } from './input/controls';
import { cam, coarse, renderer } from './render/renderer';
import { setQuality } from './render/land';
import { HITS_PER_LEVEL, LEVELS } from './config/levels';
import { buildCubes } from './render/drones';
import { WORLDS } from './config/worlds';
import { introSeen, loadIntro, playIntro } from './intro/intro';
import type { DifficultyKey } from './config/difficulty';

// Checked up front so requestSession runs inside the click's user activation.
let xrSupported = false;
// Android Chrome reports immersive-vr too, which would throw a phone into Cardboard instead of touch play.
const phone = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) && !/OculusBrowser|Quest/.test(navigator.userAgent);
navigator.xr?.isSessionSupported('immersive-vr').then(s => xrSupported = s);
$('difficulty').onclick = e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button');
  if (!b) return;
  state.difficulty = b.dataset.difficulty as DifficultyKey; localStorage.setItem('tir-aveugle.difficulty', state.difficulty); renderMenu();
};
$('levels').onclick = e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button');
  if (!b) return;
  const level = +b.dataset.level!;
  if (introSeen()) launch(level); else playIntro('Jouer', () => launch(level));
};
$('introOpen').onclick = () => playIntro('Menu', toMenu);
function launch(level: number) {
  startGame(level);
  grabMouse();
  if (xrSupported && !phone) navigator.xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }).then(s => renderer.xr.setSession(s)).catch(() => {});
}
$('prev').onclick = $('next').onclick = e => { (e.target as HTMLElement).blur(); switchLevel((e.target as HTMLElement).id === 'prev' ? -1 : 1); grabMouse(); };
$('again').onclick = () => { startGame(firstLevel); grabMouse(); };
$('back').onclick = $('quit').onclick = toMenu;

renderer.xr.addEventListener('sessionstart', () => { setQuality(true); renderer.xr.getSession()!.updateTargetFrameRate?.(72)?.catch(() => {}); refresh(); });
renderer.xr.addEventListener('sessionend', () => { setQuality(coarse); cam.position.set(0, 1.6, 0); cam.rotation.set(0, 0, 0); toMenu(); });

$<HTMLImageElement>('title').src = 'intro/logo.webp';
document.querySelectorAll<HTMLImageElement>('.master img').forEach(img => img.src = `intro/${img.dataset.src}.webp`);
$('dots').innerHTML = '<i></i>'.repeat(HITS_PER_LEVEL);
buildCubes(LEVELS[0].layout); setWorld(WORLDS[0]);
toMenu();
if (!introSeen()) loadIntro();
