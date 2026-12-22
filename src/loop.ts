import * as THREE from 'three';
import { cam, renderer, scene } from './render/renderer';
import { film, pace, weaponPass } from './render/post';
import { state } from './state';
import { debris, hotMat, popup, ringScale, shield, shieldMat, shock } from './game/effects';
import { clamp, smooth } from './util';
import { lightTotems } from './render/totems';
import { backdrop } from './render/land';
import { eyesButton, eyesKey, hands, ping, showEnergy, weapons } from './input/controls';
import { settings } from './config/difficulty';
import { HITS_PER_LEVEL, LEVELS } from './config/levels';
import { carousel, cubes, targetPosition, underglow } from './render/drones';
import { decoy, levelStart, pause, resume, tick } from './game/game';
import { placeMenu, updateMenu } from './xr/menu';
import { recenter } from './xr/recenter';
import { pulse } from './xr/haptics';
import { banner, clockFace, ear, guide, panel, veil } from './render/overlays';
import { forward, head, lastLook, matrix, q, tint, toTarget, up, w } from './render/scratch';
import { type Bit, VIEW_LIGHTS, animateWeapon, casings, flashLight, holder, scorches, slugs, tumble, view, viewFlash, viewScene, weaponMetals } from './game/weapon';
import { time } from './render/scenery';
import { SLUG_SPEED, particles, sparkAt, sparkTint, sparks } from './render/particles';
import { ac, aimFilter, ambience, beaconBus, occlusion, setPannerPosition, sources } from './audio/engine';
import { glide, mood } from './audio/music';
import { studioMaster } from './audio/mixer';

let last = 0;
let frame = 0;
renderer.setAnimationLoop((ms, xrFrame?: XRFrame) => {
  // Clamped both ways: a timestamp going backwards would otherwise push NaN into the audio params and stop the loop.
  let dt = Math.min(Math.max((ms - last) / 1000, 0), .05); last = ms;
  if (!state.intro) pace(dt);
  // Hit stop: the world nearly freezes for a beat on impact.
  if (state.hitStop > 0) { state.hitStop -= dt; dt *= .05; }
  if (state.paused) dt = 0;
  state.popupAge += dt; popup.visible = state.popupAge < 1.2; popup.material.opacity = 1 - smooth(state.popupAge, .7, 1.2); popup.position.y += dt * .6;
  // The sun never moves and the drones move slowly: the shadow map only needs every other frame, and none behind the veil.
  renderer.shadowMap.needsUpdate = backdrop.visible && ++frame % 2 === 0;
  // Listening energy: closing the eyes drains it, open eyes refill it; once empty they reopen until it is a quarter full.
  const wantClosed = !state.finished && (eyesKey || state.eyesLatched || hands.some(c => c.userData.squeeze));
  const span = settings().listen;
  state.energy = wantClosed && !state.exhausted ? Math.max(state.energy - dt / span, 0) : Math.min(state.energy + dt / 5, 1);
  if (state.energy === 0) { state.exhausted = true; state.eyesLatched = false; } else if (state.exhausted && state.energy > .25) state.exhausted = false;
  const closed = wantClosed && !state.exhausted && !state.paused;
  showEnergy(span === Infinity || state.finished, Math.round(state.energy * 100), state.exhausted);
  // Drift: while listened to, the target slides up to 20 degrees either way along its ring, between its neighbours.
  if (closed && LEVELS[state.level].drift && cubes[state.target]) { state.listened += dt; const u = cubes[state.target].userData; u.home.copy(u.base).applyAxisAngle(THREE.Object3D.DEFAULT_UP, .35 * Math.sin(state.listened * .8)); }
  if (closed !== state.eyesWereClosed) { document.body.classList.toggle('listening', closed); eyesButton.textContent = closed ? 'Rouvrir les yeux' : 'Fermer les yeux'; navigator.vibrate?.(8); hands.forEach(hand => pulse(hand, .25, 20)); }
  state.eyesWereClosed = closed;
  let pinged = false, pausing = false;
  for (const source of renderer.xr.getSession()?.inputSources ?? []) { pinged ||= !!source.gamepad?.buttons[4]?.pressed; pausing ||= !!source.gamepad?.buttons[5]?.pressed; }
  if (pinged && !state.pingHeld) ping();
  state.pingHeld = pinged;
  if (pausing && !state.pauseHeld) { if (state.paused) resume(); else pause(); }
  state.pauseHeld = pausing;
  state.veilAmount = closed ? Math.min(state.veilAmount + dt * 6, 1) : Math.max(state.veilAmount - dt * 2, 0); veil.material.opacity = state.veilAmount; veil.visible = ear.visible = guide.visible = state.veilAmount > 0; guide.children.forEach(layer => (layer as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = state.veilAmount * .55);
  // Behind the opaque veil the world is not drawn at all; the shadow map is refreshed on the frame it returns.
  if (state.veilAmount < 1 && !backdrop.visible) renderer.shadowMap.needsUpdate = true;
  backdrop.visible = state.veilAmount < 1;
  cam.getWorldPosition(head); veil.position.copy(head); cam.getWorldQuaternion(q);
  updateMenu(hands);
  if (recenter(xrFrame)) placeMenu(w.set(0, 1.6, 0), 0);
  state.bannerTime = Math.max(state.bannerTime - dt, 0); banner.visible = state.bannerTime > 0 && !state.paused; banner.material.opacity = Math.min(state.bannerTime, 1);
  banner.position.set(0, .35, -2).applyQuaternion(q).add(head);
  ear.position.set(0, 0, -2).applyQuaternion(q).add(head); ear.material.opacity = state.veilAmount * .8; ear.scale.setScalar(.34 + Math.sin(ms / 240) * .03);
  shield.visible = (shieldMat.uniforms.age.value += dt) < 1;
  state.blastAge += dt; shock.visible = state.blastAge < .45; shock.material.opacity = 1 - state.blastAge / .45; shock.scale.setScalar((.5 + state.blastAge * 11) * ringScale); hotMat.emissiveIntensity = 4 * Math.exp(-state.blastAge * 1.2);
  const shrink = 1 - smooth(state.blastAge, 3.5, 4.5);
  debris.forEach(set => {
    if (!(set.visible = shrink > 0)) return;
    set.userData.bits.forEach((bit: Bit, i: number) => {
      tumble(bit, dt); set.setMatrixAt(i, matrix.compose(bit.position, bit.quaternion, w.setScalar(bit.size * shrink)));
    });
    set.instanceMatrix.needsUpdate = true;
  });
  const t = ms / 1000;
  cubes.forEach((c, i) => {
    const u = c.userData, back = smooth(u.gone += dt, 1.6, 2);
    u.jolt += dt; c.position.copy(u.home).addScaledVector(u.push, .06 * Math.exp(-u.jolt * 8) * Math.cos(u.jolt * 25)).y += .012 * Math.sin(t * .5 + i * 1.9);
    c.lookAt(0, 1.6, 0);
    (c.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.color.setRGB(2.2 - back * .8, 1.3 - back * 1.2, 1.1 - back * 1.05).multiplyScalar(u.jolt < .35 && Math.sin(u.jolt * 90) > 0 ? .25 : 1);
    c.visible = back > 0; c.scale.setScalar(back * (1 + .25 * Math.sin(back * Math.PI)));
    c.getWorldPosition(w); underglow.setMatrixAt(i, matrix.makeScale(1.1 + w.y * .3, 1, 1.1 + w.y * .3).setPosition(w.x, 0, w.z));
    underglow.setColorAt(i, tint.setRGB(1, .28, .14).multiplyScalar(.22 * back / (1 + w.y)));
  });
  lightTotems(dt);
  underglow.count = cubes.length; underglow.instanceMatrix.needsUpdate = underglow.instanceColor!.needsUpdate = true;
  panel.visible = clockFace.visible = renderer.xr.isPresenting && !state.finished && !state.paused && !banner.visible;
  const dim = 1 - state.veilAmount;
  state.flashAge += dt; flashLight.intensity = 25 * Math.max(1 - state.flashAge / .08, 0);
  viewFlash.intensity = flashLight.intensity * .1;
  VIEW_LIGHTS.forEach(([light, intensity]) => light.intensity = intensity * dim); weaponMetals.forEach(metal => metal.envMapIntensity = dim);
  state.lagYaw = (state.lagYaw + cam.rotation.y - state.lastYaw) * Math.exp(-dt * 9); state.lagPitch = (state.lagPitch + cam.rotation.x - state.lastPitch) * Math.exp(-dt * 9);
  state.lastYaw = cam.rotation.y; state.lastPitch = cam.rotation.x;
  holder.position.copy(head); holder.quaternion.copy(q);
  view.group.position.set(.15 + Math.sin(ms / 1100) * .004, -.15 + Math.sin(ms / 550) * .004, -.42);
  view.group.rotation.set(clamp(-state.lagPitch, -.12, .12), .05 + clamp(-state.lagYaw, -.15, .15), 0);
  weapons.forEach(weapon => animateWeapon(weapon, dt, dim));
  time.value = ms / 1000; state.world.scenery!.userData.animate?.(time.value);
  sparks.visible = false;
  particles.forEach((p, i) => {
    const alive = (p.age += dt) < p.life, fade = alive ? p.opacity * (1 - p.age / p.life) : 0;
    if (alive) { sparks.visible = true; p.velocity.y -= p.gravity * dt; p.position.addScaledVector(p.velocity, dt); }
    sparkAt.setXYZW(i, p.position.x, p.position.y, p.position.z, alive ? p.size * (1 + p.grow * p.age) : 0);
    sparkTint.setXYZW(i, p.color.r * fade, p.color.g * fade, p.color.b * fade, p.additive ? 0 : fade);
  });
  sparkAt.needsUpdate = sparkTint.needsUpdate = true;
  slugs.forEach(slug => {
    if (!slug.visible) return;
    const u = slug.userData, step = Math.min(SLUG_SPEED * dt, u.left);
    slug.translateZ(step); u.left -= step; u.flown += step; slug.scale.z = Math.min(u.flown, 5) + .01;
    if (u.left <= 0) { slug.visible = false; if (u.generation === state.generation) u.onArrive?.(); }
  });
  casings.forEach(casing => casing.visible && tumble(casing.userData as Bit, dt));
  scorches.forEach(mark => { mark.material.opacity = Math.max(mark.material.opacity - dt / 8, 0); mark.visible = mark.material.opacity > 0; });
  const spin = state.finished ? .05 : LEVELS[state.level].spin;
  if (spin) carousel.rotation.y += dt * spin;
  if (!state.finished && !state.paused && state.hits < HITS_PER_LEVEL) { const s = Math.floor((performance.now() - levelStart) / 1000); if (s !== state.seconds) { state.seconds = s; tick(); } }
  if (ac) {
    // Closing the eyes pulls the beat out of the mix: it leaves the middle of the head and glides to the target.
    // On reopening it glides back rather than jumping: a sudden HRTF position change clicks.
    state.focus = closed ? Math.min(state.focus + dt * 2, 1) : Math.max(state.focus - dt * 2, 0);
    cam.getWorldDirection(forward); up.set(0, 1, 0).applyQuaternion(q);
    setPannerPosition(sources.target, w.copy(forward).multiplyScalar(.3).add(head).lerp(targetPosition(), smooth(state.focus, 0, 1)));
    setPannerPosition(sources.decoy, cubes[decoy].getWorldPosition(w));
    glide(beaconBus.gain, closed && !state.finished ? settings().beacon : 0, .1);
    // Hot-cold: the target's beat is darker the further it is from the line of sight.
    const facing = Math.max(0, forward.dot(toTarget.copy(targetPosition()).sub(head).normalize())), cold = (1 - facing ** 6) * settings().cue;
    glide(aimFilter.frequency, 20000 * (900 / 20000) ** cold, .05);
    // Another drone between the head and the target muffles it.
    toTarget.copy(targetPosition()).sub(head); const reach = toTarget.lengthSq();
    const hidden = cubes.some((c, i) => i !== state.target && c.visible && (c.getWorldPosition(w).sub(head), (k => k > 0 && k < 1 && w.addScaledVector(toTarget, -k).lengthSq() < .2)(w.dot(toTarget) / reach)));
    glide(occlusion.frequency, hidden ? 650 : 20000, .12);
    glide(ambience.gain, closed ? .03 : state.musicOn ? .05 : .12, .3);
    if (state.music) {
      glide(state.music.gain.gain, state.studio ? .6 * studioMaster() : state.musicOn ? closed ? settings().music : .6 : 0, .15);
      glide(state.music.eyes.frequency, closed ? 280 : 11500, closed ? .15 : .45);
      // Turning fast tightens the music around the beat; stillness and long listening open space; a miss strains it with metal.
      const turn = q.angleTo(lastLook) / Math.max(dt, 1e-3); lastLook.copy(q);
      mood.agitation += (Math.min(turn / 2.5, 1) - mood.agitation) * Math.min(dt * (turn / 2.5 > mood.agitation ? 6 : .7), 1);
      mood.depth = closed ? Math.min(mood.depth + dt / 8, 1) : Math.max(mood.depth - dt / 2, 0);
      mood.tension = Math.max(mood.tension - dt / 6, 0);
      glide(state.music.moodFilter.frequency, 18000 * (1 - .4 * mood.night) * (1 / 18) ** (.75 * mood.agitation), .15);
      glide(state.music.calm.gain, (1 - .6 * mood.agitation) * (1 - .35 * mood.depth), .3);
      glide(state.music.hallLevel.gain, .5 + .4 * mood.depth + .2 * mood.night, .5);
      glide(state.music.strain.gain, .6 * mood.tension, .2);
      glide(state.music.kick.gain, state.studio ? .7 * studioMaster() : state.musicOn && !closed ? .7 : 0, .1);
    }
    const l = ac.listener;
    if (l.positionX) {
      [l.positionX.value, l.positionY.value, l.positionZ.value] = head.toArray();
      [l.forwardX.value, l.forwardY.value, l.forwardZ.value] = forward.toArray();
      [l.upX.value, l.upY.value, l.upZ.value] = up.toArray();
    } else { l.setPosition(...head.toArray()); l.setOrientation(...forward.toArray(), ...up.toArray()); }
  }
  // The intro covers the whole screen.
  if (state.intro) return;
  // Behind the closed veil the unlit weapon would cut a black hole in the grid.
  const armed = !state.finished && state.veilAmount < 1;
  if (film && !renderer.xr.isPresenting) { weaponPass.enabled = armed; film.render(); return; }
  renderer.render(scene, cam);
  if (armed && !renderer.xr.isPresenting) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(viewScene, cam); renderer.autoClear = true; }
});
