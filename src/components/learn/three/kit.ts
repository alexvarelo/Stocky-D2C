import type * as THREE from "three";
import type { TrackId } from "@/content/learn";

export interface IconAnimation {
  /** Path of the model, one inflatable icon per course. */
  model: string;
  /** Resting turn of the icon, in radians: up/down, left/right. */
  tilt: [number, number];
  /** Width and height the camera has to fit, in scene units. */
  frame: [number, number];
  /** Second shown to people who prefer reduced motion. */
  still: number;
  /** Moves the named parts of the model. Called once per frame. */
  animate: (_part: (_name: string) => THREE.Object3D, _time: number) => void;
}

export type IconAnimations = Record<TrackId, IconAnimation>;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Eased 0→1 as `t` goes from `from` to `to`. */
export const ease = (from: number, to: number, t: number) => {
  const x = clamp01((t - from) / (to - from));
  return x * x * (3 - 2 * x);
};
/** 0→1 with the wobble of something full of air. */
export const spring = (from: number, t: number) => {
  const x = t - from;
  return x <= 0 ? 0 : 1 - Math.exp(-5.5 * x) * Math.cos(11 * x);
};
/** Squashes or stretches while keeping the volume, like a balloon. */
export const squash = (part: THREE.Object3D, height: number) => {
  const side = 1 / Math.sqrt(height);
  part.scale.set(side, height, side);
};
