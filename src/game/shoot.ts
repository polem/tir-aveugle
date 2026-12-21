import * as THREE from 'three';
import { ac } from '../audio/engine';
import { bank, sfx } from '../audio/bank';
import { state } from '../state';
import { finishLevel, firstLevel, pickTarget, refresh, results, startGame, toast } from './game';
import { HITS_PER_LEVEL, LEVELS } from '../config/levels';
import { dir, origin, q, w } from '../render/scratch';
import { flashLight, impact, launch } from './weapon';
import { emit } from '../render/particles';
import { cubes, targetPosition } from '../render/drones';
import { settings } from '../config/difficulty';
import { DEG2RAD } from '../util';
import { kickTimes, mood } from '../audio/music';
import { deflect, explode } from './effects';
import { height } from '../render/terrain';

export function shoot(obj: THREE.Object3D) {
  if (!ac || !bank.ambience) return;
  if (state.finished) { if (state.bannerTime > 0 || !results.length) return; startGame(firstLevel); return; }
  if (state.hits === HITS_PER_LEVEL) return;
  obj.getWorldPosition(origin); obj.getWorldQuaternion(q); dir.set(0, 0, -1).applyQuaternion(q);
  state.shots++; sfx.shot();
  const weapon = obj.userData.weapon, muzzle = weapon.muzzle.getWorldPosition(new THREE.Vector3());
  weapon.age = state.flashAge = 0; weapon.ejected = false; flashLight.position.copy(muzzle);
  emit(muzzle, { color: 0xffe2b0, size: .5, life: .07, additive: true });
  emit(muzzle, { color: 0xff9a40, size: .2, life: .14, grow: 8, additive: true, push: w.copy(dir).multiplyScalar(5) });

  // The closest cube to the aim line wins, so neighbours never both count.
  let best = -1, bestAngle = Infinity;
  cubes.forEach((c, i) => { const a = dir.angleTo(c.getWorldPosition(w).sub(origin)); if (a < bestAngle) { bestAngle = a; best = i; } });
  const tolerance = LEVELS[state.level].tol * settings().tol * DEG2RAD, pos = targetPosition().clone(), hit = best === state.target && bestAngle < tolerance;
  // On the beat: within 70 ms of a kick as heard (output latency included); hits on the beat in a row build the combo.
  const heard = ac.currentTime - (ac.outputLatency || ac.baseLatency || 0), onBeat = kickTimes.some(k => Math.abs(k - heard) < .07);
  state.combo = hit && onBeat ? state.combo + 1 : 0;
  // 100 per hit plus up to 50 for precision, times the combo multiplier (x1.5, x2...); a miss costs 25.
  const points = hit ? Math.round((100 + 50 * (1 - bestAngle / tolerance)) * (1 + .5 * state.combo)) : -25;
  state.score = Math.max(state.score + points, 0);

  if (hit) {
    const cube = cubes[state.target], count = ++state.hits, orientation = cube.getWorldQuaternion(new THREE.Quaternion());
    const streak = state.combo;
    launch(muzzle, pos, () => { explode(pos, orientation, points, streak); cube.userData.gone = 0; sfx.hit(pos, count, streak); if (count === HITS_PER_LEVEL) finishLevel(); });
  } else {
    const blocker = cubes[best], center = blocker.getWorldPosition(new THREE.Vector3());
    if (best !== state.target && blocker.visible && bestAngle < Math.atan2(.55, center.distanceTo(origin))) {
      const incoming = center.clone().sub(muzzle).normalize(), point = center.addScaledVector(incoming, -.64);
      launch(muzzle, point, () => deflect(blocker, point, incoming));
    } else {
      const reach = -origin.y / dir.y, ground = dir.y < -.02 && reach < 40 ? origin.clone().addScaledVector(dir, reach) : null;
      if (ground) ground.y = height(ground.x, ground.z);
      launch(muzzle, ground ?? origin.clone().addScaledVector(dir, 80), ground && (() => { sfx.ground(ground); impact(ground); }));
    }
    sfx.miss();
  }
  if (!hit) mood.tension = 1;
  state.status = hit ? state.combo ? `Dans le temps ×${1 + .5 * state.combo}` : 'Touché' : 'Raté'; refresh(); toast(!hit); navigator.vibrate?.(hit ? [12, 40, 25] : 90);
  // A miss keeps the same target: listen again and retry.
  if (hit) pickTarget();
}
