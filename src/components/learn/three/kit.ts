import * as THREE from "three";
import type { TrackId } from "@/content/learn";

/** Stocky palette, same values as DESIGN.md. */
export const COLORS = {
  brand: "#494fdf",
  brandLight: "#8a90ff",
  teal: "#00a87e",
  red: "#e23b4a",
  orange: "#ec7e00",
} as const;

export interface SceneFrame {
  /** Seconds since the scene started. */
  time: number;
  dark: boolean;
}

export interface TrackSceneModel {
  /** Everything the learner sees. The stage turns it when the pointer moves or drags. */
  root: THREE.Object3D;
  /** Resting turn of the root, in radians. */
  yaw: number;
  /** Camera height angle, in radians. */
  pitch: number;
  /** Width and height the camera has to fit, in scene units. */
  frame: [number, number];
  /** Height the camera looks at. */
  centerY: number;
  /** Height of the floor that catches the shadow; omit for floating objects. */
  floorY?: number;
  /** Second shown to people who prefer reduced motion: the moment that explains the scene best. */
  still: number;
  update: (_frame: SceneFrame) => void;
}

export type SceneBuilder = () => TrackSceneModel;
export type SceneBuilders = Record<TrackId, SceneBuilder>;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Eased 0→1 as `t` goes from `from` to `to`. */
export const ease = (from: number, to: number, t: number) => {
  const x = clamp01((t - from) / (to - from));
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Overshoots a little before settling, for things that land. */
export const pop = (from: number, to: number, t: number) => {
  const x = clamp01((t - from) / (to - from)) - 1;
  return 1 + 2.4 * x * x * x + 1.4 * x * x;
};

/** Deterministic randomness, so every visit shows the same scene. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export const solid = (color: THREE.ColorRepresentation, options: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25, ...options });

/** Neutral surface that follows the app theme. Call `apply` once per frame. */
export function neutral(light: string, dark: string, options: THREE.MeshPhysicalMaterialParameters = {}) {
  const material = solid(light, options);
  let current: boolean | undefined;
  return {
    material,
    apply(isDark: boolean) {
      if (isDark === current) return;
      current = isDark;
      material.color.set(isDark ? dark : light);
    },
  };
}

export function shadows<T extends THREE.Object3D>(object: T): T {
  object.traverse((o) => {
    o.castShadow = true;
    o.receiveShadow = true;
  });
  return object;
}
