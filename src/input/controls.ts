import { ac, beaconBus, sources } from '../audio/engine';
import { state } from '../state';
import { LEVELS } from '../config/levels';
import { trigger } from '../audio/music';
import { bank } from '../audio/bank';
import { targetPosition } from '../render/drones';
import { head } from '../render/scratch';
import { $, clamp } from '../util';
import { cam, coarse, renderer, scene } from '../render/renderer';
import { makeWeapon, view } from '../game/weapon';
import { shoot } from '../game/shoot';
import { gyroOn } from './gyro';
import { studioKey } from '../studio';
import { switchLevel } from '../game/game';
import { makeRay, menuOpen, press } from '../xr/menu';

// Sonar: a ping leaves the player (eyes closed, at most once a second); the target answers with an echo delayed by its
// distance (sound slowed fourfold so the delay is audible) and spatialised from where it is.
export function ping() {
  if (!ac || state.finished || !LEVELS[state.level].sonar || !state.eyesWereClosed || ac.currentTime - state.lastPing < 1) return;
  state.lastPing = ac.currentTime;
  trigger(bank.ping, beaconBus, state.lastPing, .4);
  trigger(bank.ping, sources.target, state.lastPing + 2 * targetPosition().distanceTo(head) / 86, 1.4, .97);
}
const energyBar = $('energy'), energyFill = energyBar.firstChild as HTMLElement;
let shownEnergy = '';
export function showEnergy(hidden: boolean, percent: number, low: boolean) {
  const key = `${hidden}${percent}${low}`;
  if (key === shownEnergy) return;
  shownEnergy = key; energyBar.hidden = hidden; energyFill.style.transform = `scaleX(${percent / 100})`; energyBar.classList.toggle('low', low);
}
export let eyesKey = false;
export const hands = [0, 1].map(i => {
  const c = renderer.xr.getController(i); scene.add(c);
  c.userData.weapon = makeWeapon(); c.userData.weapon.group.scale.setScalar(.6); c.add(c.userData.weapon.group, c.userData.ray = makeRay());
  // Launched from the app's icon, the page may not be allowed any sound until a first trigger press.
  c.addEventListener('select', () => { if (!state.paused) ac?.resume(); });
  c.addEventListener('connected', e => c.userData.source = e.data);
  c.addEventListener('selectstart', () => { if (menuOpen()) press(c); else shoot(c); });
  c.addEventListener('squeezestart', () => c.userData.squeeze = true);
  c.addEventListener('squeezeend', () => c.userData.squeeze = false);
  c.addEventListener('disconnected', () => { c.userData.squeeze = false; c.userData.source = undefined; });
  return c;
});
export const weapons = [view, ...hands.map(c => c.userData.weapon)];
const dom = renderer.domElement; let dragged = 0, dragAim = false, lastX = 0, lastY = 0;
// Touch: one finger aims (faster, finer with the gyro on); a short tap fires; a second finger landing mid-aim fires too.
const MOUSE_SENS = .003, touchSens = () => gyroOn ? .004 : .0055;
let aimId: number | null = null, downX = 0, downY = 0, downAt = 0;
function look(dx: number, dy: number, sens: number) { cam.rotation.y -= dx * sens; cam.rotation.x = clamp(cam.rotation.x - dy * sens, -1.2, 1.2); }
dom.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') {
    if (aimId !== null) { if (ac) shoot(cam); return; }
    aimId = e.pointerId; lastX = downX = e.clientX; lastY = downY = e.clientY; downAt = e.timeStamp; return;
  }
  dragged = 0; lastX = e.clientX; lastY = e.clientY; if (!document.pointerLockElement) dom.setPointerCapture(e.pointerId);
});
dom.addEventListener('pointermove', e => {
  if (renderer.xr.isPresenting) return;
  if (e.pointerType === 'touch') {
    if (e.pointerId !== aimId) return;
    look(e.clientX - lastX, e.clientY - lastY, touchSens()); lastX = e.clientX; lastY = e.clientY; return;
  }
  if (document.pointerLockElement !== dom && !dom.hasPointerCapture(e.pointerId)) return;
  // Under pointer lock clientX is frozen, so use movementX; otherwise the client delta.
  const locked = document.pointerLockElement === dom, dx = locked ? e.movementX : e.clientX - lastX, dy = locked ? e.movementY : e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY; dragged += Math.abs(dx) + Math.abs(dy);
  look(dx, dy, MOUSE_SENS);
});
dom.addEventListener('pointerup', e => {
  if (renderer.xr.isPresenting || !ac) return;
  if (e.pointerType === 'touch') {
    if (e.pointerId !== aimId) return;
    aimId = null;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) < 12 && e.timeStamp - downAt < 300) shoot(cam);
    return;
  }
  // Without the pointer lock a click only grabs the mouse, unless the player aims by dragging (lock refused or unavailable).
  const locked = document.pointerLockElement === dom;
  if (locked || (dragAim && dragged < 6)) shoot(cam);
  if (dragged >= 6) dragAim = !locked; else if (!locked && !dragAim) grabMouse();
});
dom.addEventListener('pointercancel', e => { if (e.pointerId === aimId) aimId = null; });
export function grabMouse() { if (coarse) return; dom.requestPointerLock?.()?.catch?.(() => {}); }
// The eyes button toggles, so one thumb is free to aim and fire; sliding the thumb on it aims as well.
export const eyesButton = $('eyes'); let eyesX = 0, eyesY = 0;
eyesButton.addEventListener('pointerdown', e => {
  e.preventDefault(); if (state.finished) return;
  state.eyesLatched = !state.eyesLatched; eyesX = e.clientX; eyesY = e.clientY; eyesButton.setPointerCapture(e.pointerId);
});
eyesButton.addEventListener('pointermove', e => {
  if (!eyesButton.hasPointerCapture(e.pointerId)) return;
  look(e.clientX - eyesX, e.clientY - eyesY, touchSens()); eyesX = e.clientX; eyesY = e.clientY;
});
eyesButton.addEventListener('contextmenu', e => e.preventDefault());
dom.addEventListener('contextmenu', e => { e.preventDefault(); ping(); });
$('ping').addEventListener('pointerdown', e => { e.preventDefault(); ping(); });
addEventListener('keydown', e => {
  if (state.studio) { studioKey(e); return; }
  if (e.code === 'Space' && !state.finished) { e.preventDefault(); eyesKey = true; }
  if (e.repeat) return;
  if (e.code === 'ArrowLeft') switchLevel(-1);
  if (e.code === 'ArrowRight') switchLevel(1);
  if (e.code === 'KeyM') toggleMusic();
  if (e.code === 'KeyS') ping();
});
addEventListener('keyup', e => { if (e.code === 'Space') eyesKey = false; });
addEventListener('blur', () => eyesKey = false);
const musicLabel = () => $('music').textContent = 'Musique ' + (state.musicOn ? 'on' : 'off') + (coarse ? '' : ' (M)');
function toggleMusic() { state.musicOn = !state.musicOn; localStorage.setItem('tir-aveugle.music', state.musicOn ? '1' : '0'); musicLabel(); }
musicLabel();
$('music').onclick = e => { (e.target as HTMLElement).blur(); toggleMusic(); };
