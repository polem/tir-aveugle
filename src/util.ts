import * as THREE from 'three';

export const { DEG2RAD, clamp, randFloat, smoothstep: smooth } = THREE.MathUtils;

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const clock = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
export const tirs = (n: number) => n + (n > 1 ? ' tirs' : ' tir');
export const AMBER = '#ff9f38', BONE = '#f4ede0', MISS = '#ff6b5e', SEAL = '#e0483c', BRUSH = '"Protest Revolution", "Bricolage Grotesque", system-ui, sans-serif', FONT = '"Bricolage Grotesque", system-ui, sans-serif';
