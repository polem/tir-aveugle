import * as THREE from 'three';

// Scratch objects, reused so the frame loop allocates nothing.
export const v = new THREE.Vector3(), w = new THREE.Vector3(), normal = new THREE.Vector3(), origin = new THREE.Vector3(), dir = new THREE.Vector3();
export const lastLook = new THREE.Quaternion(), head = new THREE.Vector3(), forward = new THREE.Vector3(), up = new THREE.Vector3(), toTarget = new THREE.Vector3();
export const q = new THREE.Quaternion(), spinStep = new THREE.Quaternion(), matrix = new THREE.Matrix4(), tint = new THREE.Color();
