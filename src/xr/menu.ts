import * as THREE from 'three';
import { renderer, scene } from '../render/renderer';
import { canvasTexture } from '../render/textures';
import { plate, text } from '../render/overlays';
import { dir, forward, head, origin, q } from '../render/scratch';
import { state } from '../state';
import { LEVELS } from '../config/levels';
import { DIFFICULTIES, type DifficultyKey, bestOf, rankOf } from '../config/difficulty';
import { firstLevel, hintOf, results, resume, setDifficulty, startGame, toMenu } from '../game/game';
import { AMBER, BONE, BRUSH, clock, tirs } from '../util';
import { bank } from '../audio/bank';
import { requestRecenter } from './recenter';
import { pulse } from './haptics';

// The page's menus do not exist inside the headset: this board replaces them, pointed at with either blaster.
interface Button { x: number; y: number; w: number; h: number; label: string; note?: string; on?: boolean; hint?: string; run: () => void }
const W = 1024, H = 768, DISTANCE = 2;
const CONTROLS = 'Gâchette : tirer  ·  Prise maintenue : fermer les yeux  ·  B ou Y : pause';
const map = canvasTexture(W, H), ctx = map.image.getContext('2d')!;
const board = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.35), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, fog: false }));
board.renderOrder = 40; board.visible = false; scene.add(board);
const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), rayMat = new THREE.LineBasicMaterial({ color: AMBER, toneMapped: false, fog: false });

type Page = 'menu' | 'pause' | 'end';
const page = (): Page | undefined => !renderer.xr.isPresenting ? undefined : state.paused ? 'pause' : !state.finished ? undefined : results.length ? 'end' : 'menu';
export const menuOpen = () => page() !== undefined;

const row = (y: number, items: Omit<Button, 'x' | 'y' | 'w' | 'h'>[]): Button[] => {
  const w = (W - 120 - 20 * (items.length - 1)) / items.length;
  return items.map((item, i) => ({ ...item, x: 60 + i * (w + 20), y, w, h: 62 }));
};
const recenterButton = { label: 'Recentrer', run: requestRecenter }, menuButton = { label: 'Menu', run: toMenu };
const PAGES: Record<Page, () => Button[]> = {
  // The app opens straight on this board, before the sounds are rendered: no level starts without them.
  menu: () => !bank.ambience ? [] : [
    ...row(112, (Object.keys(DIFFICULTIES) as DifficultyKey[]).map(key => ({ label: DIFFICULTIES[key].name, hint: DIFFICULTIES[key].hint, on: key === state.difficulty, run: () => setDifficulty(key) }))),
    ...LEVELS.map((level, i) => {
      const best = bestOf(i);
      return { x: 60, y: 190 + i * 60, w: W - 120, h: 54, label: `${i + 1}  ${level.name}`, note: best ? `${best.score} pts  ${rankOf(best.score)[1]}` : 'À jouer', hint: hintOf(i), run: () => startGame(i) };
    }),
    ...row(676, [{ label: 'Quitter la VR', run: () => { renderer.xr.getSession()!.end(); } }, recenterButton]),
  ],
  pause: () => [
    { label: 'Reprendre', run: resume }, { label: 'Recommencer le niveau', run: () => startGame(state.level) }, recenterButton, menuButton,
  ].flatMap((item, i) => row(260 + i * 84, [item])),
  end: () => row(676, [{ label: 'Rejouer', run: () => startGame(firstLevel) }, menuButton]),
};

let shown: Page | undefined, drawn = '', buttons: Button[] = [];
function draw(open: Page, hovered: Button[]) {
  plate(ctx);
  text(ctx, open === 'menu' ? 'Onpa Blaster' : open === 'pause' ? 'Pause' : 'Initiation terminée', W / 2, 80, 64, AMBER, 400, BRUSH);
  if (open === 'menu') text(ctx, bank.ambience ? hovered.find(b => b.hint)?.hint ?? CONTROLS : 'Préparation des sons…', W / 2, 648, 26);
  if (open === 'pause') { text(ctx, LEVELS[state.level].name, W / 2, 150, 36); text(ctx, hintOf(state.level), W / 2, 196, 26); text(ctx, CONTROLS, W / 2, 660, 26); }
  if (open === 'end') {
    results.forEach((r, i) => {
      const y = 160 + i * 58, color = r.record ? AMBER : BONE;
      ctx.textAlign = 'left'; text(ctx, LEVELS[firstLevel + i].name, 60, y, 32, color);
      ctx.textAlign = 'right'; text(ctx, `${clock(r.time)} · ${tirs(r.shots)}`, 600, y, 26, color); text(ctx, `${r.score} pts`, 790, y, 32, color); text(ctx, rankOf(r.score)[1], W - 60, y, 32, color);
    });
    ctx.textAlign = 'center'; text(ctx, `Total ${results.reduce((sum, r) => sum + r.score, 0)} pts`, W / 2, 620, 40, BONE, 700);
  }
  for (const b of buttons) {
    ctx.fillStyle = hovered.includes(b) ? 'rgba(255,159,56,.35)' : 'rgba(255,255,255,.06)'; ctx.fillRect(b.x, b.y, b.w, b.h);
    if (b.on) { ctx.strokeStyle = AMBER; ctx.lineWidth = 3; ctx.strokeRect(b.x, b.y, b.w, b.h); }
    const y = b.y + b.h / 2 + 11;
    if (b.note === undefined) { text(ctx, b.label, b.x + b.w / 2, y, 32); continue; }
    ctx.textAlign = 'left'; text(ctx, b.label, b.x + 20, y, 32); ctx.textAlign = 'right'; text(ctx, b.note, b.x + b.w - 20, y, 26); ctx.textAlign = 'center';
  }
  map.needsUpdate = true;
}

const caster = new THREE.Raycaster();
function aim(hand: THREE.Object3D) {
  caster.set(hand.getWorldPosition(origin), dir.set(0, 0, -1).transformDirection(hand.matrixWorld));
  const hit = caster.intersectObject(board)[0], x = hit ? hit.uv!.x * W : -1, y = hit ? (1 - hit.uv!.y) * H : -1;
  return { reach: hit?.distance ?? 3, button: buttons.find(b => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) };
}

export function makeRay() { const ray = new THREE.Line(rayGeo, rayMat); ray.visible = false; return ray; }
export function press(hand: THREE.Object3D) {
  const { button } = aim(hand);
  if (button) { pulse(hand, .5, 30); button.run(); }
}
export function placeMenu(from: THREE.Vector3, yaw: number) {
  board.rotation.y = yaw; board.position.set(-Math.sin(yaw) * DISTANCE, 0, -Math.cos(yaw) * DISTANCE).add(from); board.position.y -= .1; board.updateMatrixWorld();
}
/** Once per frame, after the head pose is known. */
export function updateMenu(hands: THREE.Object3D[]) {
  const open = page();
  board.visible = !!open;
  hands.forEach(hand => hand.userData.ray.visible = !!open);
  if (open !== shown) {
    shown = open; drawn = '';
    if (open) { forward.set(0, 0, -1).applyQuaternion(q); placeMenu(head, Math.atan2(-forward.x, -forward.z)); }
  }
  if (!open) return;
  // Rebuilt only when what it shows has changed: uploading the texture every frame would cost the headset frames.
  const fresh = `${open}${state.difficulty}${!!bank.ambience}`;
  if (!drawn.startsWith(fresh)) buttons = PAGES[open]();
  const hovered = hands.flatMap(hand => {
    const { reach, button } = aim(hand); hand.userData.ray.scale.z = reach;
    if (button && hand.userData.hover !== button.label) pulse(hand, .15, 10);
    hand.userData.hover = button?.label;
    return button ?? [];
  });
  const key = fresh + hovered.map(b => b.label);
  if (key !== drawn) { drawn = key; draw(open, hovered); }
}
