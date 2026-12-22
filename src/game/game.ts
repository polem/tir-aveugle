import type * as THREE from 'three';
import { startAudio } from '../audio/start';
import { buildCubes, cubes, hullMat } from '../render/drones';
import { state } from '../state';
import { HITS_PER_LEVEL, LEVELS } from '../config/levels';
import { type Best, DIFFICULTIES, bestKey, bestOf, pill, rankOf, settings } from '../config/difficulty';
import { $, AMBER, BONE, BRUSH, MISS, clock, tirs } from '../util';
import { cam, renderer, scene } from '../render/renderer';
import { announce, clockCtx, clockTex, panelCtx, panelTex, plate, text } from '../render/overlays';
import { cap, photosOf } from '../render/surfaces';
import { SUN, sunLight } from '../render/lighting';
import { plantTotems } from '../render/totems';
import { VIEW_LIGHTS, copperMat, darkMat, gunMat, spentMat, viewBounce, viewSun } from './weapon';
import { paintPlanet, planet, stars, sun } from '../render/celestial';
import { backdrop, dress, ground, land, pad, pebbles, rockMat, skin, skyBounce } from '../render/land';
import { paintClouds, paintSky } from '../render/sky';
import { GLOW, SCENERY, noGlow } from '../render/scenery';
import { WORLDS, type World } from '../config/worlds';
import { sfx } from '../audio/bank';
import { ac } from '../audio/engine';
import { enableGyro } from '../input/gyro';

export let firstLevel = 0, decoy = 1, levelStart = 0, results: (Best & { record: boolean })[] = [];
// combo: hits in a row landed on the beat; kickTimes: when the last kicks were scheduled; energy: listening left (0-1).


export function pickTarget() {
  const n = cubes.length;
  let t; do t = Math.floor(Math.random() * n); while (t === state.target);
  state.target = t;
  let d; do d = Math.floor(Math.random() * n); while (d === state.target);
  decoy = d;
}

export function show(state: string) { document.body.dataset.state = state; }

export function refresh() {
  const L = LEVELS[state.level], no = `Niveau ${state.level + 1} sur ${LEVELS.length} · ${settings().name}`;
  $('hudNo').textContent = no; $('hudName').textContent = L.name; $('shots').innerHTML = `${state.score} pts` + (state.combo ? ` <b class="combo">×${1 + .5 * state.combo}</b>` : '');
  [...$('dots').children].forEach((d, i) => d.classList.toggle('on', i < state.hits)); $<HTMLButtonElement>('prev').disabled = !state.level; $<HTMLButtonElement>('next').disabled = state.level === LEVELS.length - 1;
  tick();
  if (!renderer.xr.isPresenting) return;
  plate(panelCtx); text(panelCtx, no, 320, 66, 28); text(panelCtx, L.name, 320, 142, 72, AMBER, 400, BRUSH);
  for (let i = 0; i < HITS_PER_LEVEL; i++) {
    panelCtx.beginPath(); panelCtx.arc(320 + (i - (HITS_PER_LEVEL - 1) / 2) * 56, 204, 15, 0, 7);
    panelCtx.fillStyle = panelCtx.strokeStyle = AMBER; i < state.hits ? panelCtx.fill() : panelCtx.stroke();
  }
  text(panelCtx, `${state.score} pts` + (state.combo ? `  ×${1 + .5 * state.combo}` : ''), 320, 312, 30); text(panelCtx, state.status, 320, 350, 26, state.status === 'Raté' ? MISS : BONE);
  text(panelCtx, 'Joystick gauche ou droite : changer de niveau', 320, 382, 18);
  panelTex.needsUpdate = true;
}

export function tick() {
  $('time').textContent = clock(state.seconds);
  if (!renderer.xr.isPresenting) return;
  clockCtx.clearRect(0, 0, 256, 64); clockCtx.textAlign = 'center'; text(clockCtx, clock(state.seconds), 128, 46, 38); clockTex.needsUpdate = true;
}

export function toast(miss: boolean) {
  const t = $('toast'); t.textContent = state.status; t.className = miss ? 'miss' : '';
  t.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], 900);
}

const VERDICTS: Record<string, string> = {
  or: 'Tu n’écoutes plus le monde, Onpa. C’est lui qui te parle.',
  argent: 'Ton oreille est juste. Il te reste à lui faire confiance.',
  bronze: 'Tu as cherché avec les yeux. Recommence, et laisse-toi guider.',
};
function showResults() {
  const total = results.reduce((sum, r) => sum + r.score, 0);
  $('rows').innerHTML = results.map((r, i) => `<tr><th>${LEVELS[firstLevel + i].name}</th><td>${r.score} pts<br><small>${clock(r.time)} · ${tirs(r.shots)}</small></td><td>${pill(r.score)}</td><td>${r.record ? 'Record' : ''}</td></tr>`).join('')
    + `<tr class="total"><th>Total, ${settings().name}</th><td>${total} pts</td><td></td><td></td></tr>`;
  plate(panelCtx); text(panelCtx, 'Initiation terminée', 320, 64, 44, AMBER, 400, BRUSH);
  $('verdict').textContent = VERDICTS[rankOf(total / results.length)[0]];
  results.forEach((r, i) => {
    const y = 112 + i * 32, color = r.record ? AMBER : BONE;
    panelCtx.textAlign = 'left'; text(panelCtx, LEVELS[firstLevel + i].name, 60, y, 24, color);
    panelCtx.textAlign = 'right'; text(panelCtx, r.score + ' pts', 440, y, 24, color); text(panelCtx, rankOf(r.score)[1], 580, y, 24, color);
  });
  panelCtx.textAlign = 'center'; text(panelCtx, `Total ${total} pts`, 320, 346, 30, BONE, 700); text(panelCtx, 'Gâchette pour rejouer', 320, 382, 20);
  panelTex.needsUpdate = true; show('end');
}

export function renderMenu() {
  $('difficulty').innerHTML = Object.entries(DIFFICULTIES).map(([key, d]) => `<button data-difficulty="${key}" aria-pressed="${key === state.difficulty}">${d.name}<small>${d.hint}</small></button>`).join('');
  $('levels').innerHTML = LEVELS.map((L, i) => {
    const best = bestOf(i);
    return `<li><button data-level="${i}"><b class="seal" aria-label="Niveau ${i + 1}">${'一二三四五六七'[i]}</b><span><strong>${L.name}</strong><small>${L.hint}</small></span><em>${best ? best.score + ' pts<br>' + pill(best.score) : 'À jouer'}</em></button></li>`;
  }).join('');
}

export function toMenu() { state.generation++; state.finished = true; state.eyesLatched = false; results = []; state.bannerTime = 0; document.exitPointerLock?.(); renderMenu(); show('menu'); }

export function setWorld(next: World) {
  if (state.world === next) return;
  const stale = photosOf(state.world);
  state.world = next; build(state.world); renderer.toneMappingExposure = state.world.exposure;
  // Only the world on screen keeps its photos on the GPU; a disposed one is uploaded again when its world returns.
  stale.forEach(map => photosOf(state.world).includes(map) || map?.dispose());
  const { sun: star, bounce: [bounceColor, bounceLevel], stars: [starCount, starSize, starColor] } = state.world, shadow = sunLight.shadow.camera;
  SUN.set(...star.dir).normalize(); sunLight.position.copy(SUN).multiplyScalar(60); viewSun.position.copy(SUN);
  shadow.top = 18 * SUN.y + 5; shadow.bottom = -18 * SUN.y - 1; shadow.updateProjectionMatrix();
  [sunLight, viewSun, sun.material].forEach(lit => lit.color.set(star.color)); sunLight.intensity = VIEW_LIGHTS[0][1] = star.intensity;
  [skyBounce, viewBounce].forEach(light => { light.groundColor.set(bounceColor); light.color.set(state.world.ambient); }); skyBounce.intensity = VIEW_LIGHTS[2][1] = bounceLevel;
  sun.position.copy(SUN).multiplyScalar(300); sun.scale.setScalar(star.size);
  if (planet.visible = !!state.world.body) { planet.position.set(...state.world.body.at); planet.scale.setScalar(state.world.body.size); paintPlanet(state.world.body); }
  stars.geometry.setDrawRange(0, starCount); stars.material.size = starSize; stars.material.color.set(starColor);
  land.scale.y = state.world.relief; ground.material.roughness = state.world.roughness;
  pebbles.material.color.set(state.world.rock); rockMat.roughness = state.world.rockRoughness; pad.material.color.set(state.world.pad);
  [hullMat, gunMat, darkMat, copperMat, spentMat].forEach(metal => metal.envMap = state.world.envMap!);
  paintSky(state.world.sky); paintClouds(state.world.clouds); (scene.fog as THREE.FogExp2).color.set(state.world.fog[0]); (scene.fog as THREE.FogExp2).density = state.world.fog[1]; land.visible = state.world.land !== false;
  const { color = 0, level = 0 } = state.world.glow ?? {};
  ground.material.emissiveMap = state.world.glowMap ?? noGlow; ground.material.emissive.set(color); ground.material.emissiveIntensity = level;
  WORLDS.forEach(other => { if (other.scenery) other.scenery.visible = other === state.world; });
  const [capColor, capAmount] = state.world.cap ?? [0, 0]; cap.color.value.set(capColor); cap.amount.value = capAmount;
  dress(state.world); plantTotems();
}
function build(of: World) {
  skin(of);
  if (of.scenery) return;
  if (of.glow) of.glowMap = GLOW[of.glow.map]();
  backdrop.add(of.scenery = SCENERY[WORLDS.indexOf(of)](of)); of.scenery.visible = false;
}
// The next world is built and its shaders linked while this level is played, so that reaching it compiles nothing.
const idle = window.requestIdleCallback ?? (run => setTimeout(run, 1000));
function warm(next: World | undefined) {
  if (next && !next.scenery) idle(() => { if (next.scenery) return; build(next); dress(next); renderer.compileAsync(next.scenery!, cam, scene); }, { timeout: 3000 });
}

function startLevel(i: number) {
  document.body.classList.toggle('sonar', !!LEVELS[i].sonar);
  setWorld(WORLDS[i]); state.generation++; state.level = i; state.hits = state.shots = state.seconds = state.combo = state.score = 0; state.energy = 1; state.exhausted = false; state.listened = 0; levelStart = performance.now(); state.status = LEVELS[i].hint;
  buildCubes(LEVELS[i].layout); cubes.forEach(c => c.userData.base = c.userData.home.clone()); state.target = -1; pickTarget();
  announce('Niveau ' + (i + 1), LEVELS[i].name, LEVELS[i].hint); refresh(); warm(WORLDS[i + 1]);
}

export function finishLevel() {
  const time = Math.round((performance.now() - levelStart) / 1000);
  state.score += Math.max(0, 60 - time) * 5;
  const best = bestOf(state.level), record = !best || state.score > best.score;
  if (record) localStorage.setItem(bestKey(state.level), JSON.stringify({ score: state.score, time, shots: state.shots }));
  results.push({ score: state.score, time, shots: state.shots, record });
  navigator.vibrate?.([30, 60, 30, 60, 80]);
  // A beat to see the fifth totem light up. Leaving meanwhile keeps the record and cancels the next step.
  const { generation } = state;
  setTimeout(() => {
    if (generation !== state.generation) return;
    if (state.level + 1 < LEVELS.length) { sfx.levelUp(); startLevel(state.level + 1); return; }
    state.finished = true; sfx.win(); document.exitPointerLock?.(); showResults();
    if (renderer.xr.isPresenting) announce('Initiation terminée', 'Onpa Blaster', 'Gâchette pour rejouer');
  }, 1100);
}

export function switchLevel(step: number) { if (!state.finished && LEVELS[state.level + step]) startGame(state.level + step); }
export function startGame(i: number) {
  if (!ac) startAudio();
  ac.resume(); results = []; firstLevel = i; state.finished = false; state.eyesLatched = false; show('play'); startLevel(i);
  enableGyro(); navigator.wakeLock?.request('screen').catch(() => {});
}
