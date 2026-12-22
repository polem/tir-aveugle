import type * as THREE from 'three';

type Actuator = { pulse(intensity: number, ms: number): Promise<boolean> };
/** Shakes the controller held as `obj`; does nothing for the camera or a bare hand. */
export function pulse(obj: THREE.Object3D, intensity: number, ms: number) {
  const pad = (obj.userData.source as XRInputSource | undefined)?.gamepad as { hapticActuators?: readonly Actuator[] } | undefined;
  pad?.hapticActuators?.[0]?.pulse(intensity, ms);
}
