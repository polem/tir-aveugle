import * as THREE from 'three';

export const coarse = matchMedia('(pointer: coarse)').matches;
// Phones and the Quest get half-size photo maps and no normal map on the rocks.
export const lean = coarse || /OculusBrowser/.test(navigator.userAgent);
// Desktop draws through the composer, whose SMAA pass smooths edges: a multisampled canvas would only add a resolve.
export const renderer = new THREE.WebGLRenderer({ antialias: lean });
// Dynamic resolution: the pixel ratio drops while frames run late and climbs back once they are comfortably on time.
export const maxRatio = Math.min(devicePixelRatio, coarse ? 2 : 1.5);
renderer.setPixelRatio(maxRatio); renderer.setSize(innerWidth, innerHeight); renderer.xr.enabled = true;
// The Quest's mobile GPU renders 28% fewer pixels. Only read when a session starts.
if (/OculusBrowser/.test(navigator.userAgent)) renderer.xr.setFramebufferScaleFactor(.85);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = lean ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; document.body.appendChild(renderer.domElement);
export const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .05, 400);
cam.position.y = 1.6; cam.rotation.order = 'YXZ'; scene.add(cam);
