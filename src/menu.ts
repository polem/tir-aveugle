import { $ } from './util';
import { ac } from './audio/engine';
import { startAudio } from './audio/start';
import { state } from './state';
import { firstLevel, pause, refresh, setDifficulty, setWorld, startGame, switchLevel, toMenu } from './game/game';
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
navigator.xr?.isSessionSupported('immersive-vr').then(s => { xrSupported = s && !phone; document.body.classList.toggle('xr', xrSupported); });
$('difficulty').onclick = e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button');
  if (!b) return;
  setDifficulty(b.dataset.difficulty as DifficultyKey);
};
$('levels').onclick = e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button');
  if (!b) return;
  const level = +b.dataset.level!;
  if (introSeen()) launch(level); else playIntro('Jouer', () => launch(level));
};
$('introOpen').onclick = () => playIntro('Menu', toMenu);
$('vrOpen').onclick = () => introSeen() ? enterVr() : playIntro('Entrer en VR', enterVr);
function launch(level: number) {
  if (xrSupported) { enterVr(level); return; }
  startGame(level); grabMouse();
}
// The level starts once the headset shows it, so its clock and its banner do not run during the transition. Without one, the board in the headset offers the choice.
async function enterVr(level?: number) {
  startAudio(); toMenu(); $('pick').textContent = 'Choisis ton épreuve';
  try {
    await renderer.xr.setSession(await navigator.xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }));
  } catch (error) {
    console.error(error);
    // A PC can announce VR with no headset plugged in: the level is still played on the screen.
    if (level === undefined) $('pick').textContent = 'Le casque n’a pas pu démarrer la VR. Réessaie.'; else { startGame(level); grabMouse(); }
    return;
  }
  if (level !== undefined) startGame(level);
}
$('prev').onclick = $('next').onclick = e => { (e.target as HTMLElement).blur(); switchLevel((e.target as HTMLElement).id === 'prev' ? -1 : 1); grabMouse(); };
$('again').onclick = () => { startGame(firstLevel); grabMouse(); };
$('back').onclick = $('quit').onclick = toMenu;

renderer.xr.addEventListener('sessionstart', () => { 
  const session = renderer.xr.getSession()!;
  setQuality(true); session.updateTargetFrameRate?.(72)?.catch(() => {}); refresh();
  // Headset taken off, or the Quest's own menu on top: the level waits behind the pause board.
  session.addEventListener('visibilitychange', () => {
    if (session.visibilityState !== 'visible') { pause(); ac.suspend(); } else if (!state.paused) ac.resume();
  });
});
renderer.xr.addEventListener('sessionend', () => { setQuality(coarse); cam.position.set(0, 1.6, 0); cam.rotation.set(0, 0, 0); toMenu(); });

$('dots').innerHTML = '<i></i>'.repeat(HITS_PER_LEVEL);
buildCubes(LEVELS[0].layout); setWorld(WORLDS[0]);
toMenu();
// The Quest app opens this address: tapping its icon counts as the gesture that VR asks for, as long as nothing is awaited first.
if (new URLSearchParams(location.search).has('quest')) enterVr(); else if (!introSeen()) loadIntro();
