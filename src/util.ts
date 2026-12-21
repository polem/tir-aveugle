import * as THREE from 'three';

export const { DEG2RAD, clamp, randFloat, smoothstep: smooth } = THREE.MathUtils;

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const clock = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
export const tirs = (n: number) => n + (n > 1 ? ' tirs' : ' tir');
export const AMBER = '#ffb547', BONE = '#efe6d3', MISS = '#ff6b5e', FONT = '"Bricolage Grotesque", system-ui, sans-serif';
