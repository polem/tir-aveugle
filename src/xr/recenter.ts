import * as THREE from 'three';
import { renderer } from '../render/renderer';

// The levels are laid out around a head at 1.6 m facing -z. Wherever the player sits or stands, the reference space is moved so
// that their head is there: only the yaw is corrected, the horizon stays level.
const EYE_HEIGHT = 1.6, turn = new THREE.Quaternion(), heading = new THREE.Euler();
let base: XRReferenceSpace | null = null, pending = false;
export const requestRecenter = () => { pending = true; };
renderer.xr.addEventListener('sessionstart', () => {
  base = renderer.xr.getReferenceSpace()!; pending = true;
  base.addEventListener('reset', requestRecenter);
});
/** True on the frame the player is recentred. */
export function recenter(frame: XRFrame | undefined) {
  const pose = pending && frame?.getViewerPose(base!);
  if (!pose) return false;
  const { position: { x, y, z }, orientation: o } = pose.transform;
  turn.setFromEuler(heading.set(0, heading.setFromQuaternion(turn.set(o.x, o.y, o.z, o.w), 'YXZ').y, 0));
  renderer.xr.setReferenceSpace(base!.getOffsetReferenceSpace(new XRRigidTransform({ x, y: y - EYE_HEIGHT, z }, { x: turn.x, y: turn.y, z: turn.z, w: turn.w })));
  pending = false;
  return true;
}
