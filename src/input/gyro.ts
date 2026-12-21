import * as THREE from 'three';
import { cam, coarse, renderer } from '../render/renderer';
import { state } from '../state';
import { $, DEG2RAD, clamp } from '../util';

// Gyro aiming on phones: orientation deltas are added to the camera, so dragging still offsets it.
export let gyroOn = coarse && localStorage.getItem('tir-aveugle.gyro') !== '0', gyroYaw: number | null = null, gyroPitch = 0;
const gq = new THREE.Quaternion(), ge = new THREE.Euler(), gs = new THREE.Quaternion(), gFix = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), gZ = new THREE.Vector3(0, 0, 1);
type OrientationEventStatic = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> };
function onGyro(e: DeviceOrientationEvent) {
  if (!gyroOn || e.alpha == null || state.finished || renderer.xr.isPresenting) { gyroYaw = null; return; }
  ge.set(e.beta! * DEG2RAD, e.alpha * DEG2RAD, -e.gamma! * DEG2RAD, 'YXZ');
  gq.setFromEuler(ge).multiply(gFix).multiply(gs.setFromAxisAngle(gZ, -(screen.orientation?.angle ?? 0) * DEG2RAD));
  ge.setFromQuaternion(gq, 'YXZ');
  if (gyroYaw !== null) {
    cam.rotation.y += Math.atan2(Math.sin(ge.y - gyroYaw), Math.cos(ge.y - gyroYaw));
    cam.rotation.x = clamp(cam.rotation.x + ge.x - gyroPitch, -1.2, 1.2);
  }
  gyroYaw = ge.y; gyroPitch = ge.x;
}
let gyroListening = false;
// iOS only grants motion access from a user gesture.
export function enableGyro() {
  if (!gyroOn || gyroListening || !window.DeviceOrientationEvent) return;
  ((DeviceOrientationEvent as OrientationEventStatic).requestPermission?.() ?? Promise.resolve('granted')).then(state => {
    if (state === 'granted' && !gyroListening) { gyroListening = true; addEventListener('deviceorientation', onGyro); }
  }).catch(() => {});
}
const gyroLabel = () => $('gyro').textContent = 'Gyroscope ' + (gyroOn ? 'on' : 'off');
$('gyro').onclick = e => { (e.target as HTMLElement).blur(); gyroOn = !gyroOn; gyroYaw = null; localStorage.setItem('tir-aveugle.gyro', gyroOn ? '1' : '0'); gyroLabel(); enableGyro(); };
gyroLabel();
