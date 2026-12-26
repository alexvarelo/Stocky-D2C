import * as THREE from "three";
import candlesUrl from "@/assets/academy/candles.glb?url";
import dieUrl from "@/assets/academy/die.glb?url";
import globeUrl from "@/assets/academy/globe.glb?url";
import pieUrl from "@/assets/academy/pie.glb?url";
import reportUrl from "@/assets/academy/report.glb?url";
import { ease, spring, squash, type IconAnimations } from "./kit";

const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const roll = new THREE.Quaternion();
const settled = new THREE.Quaternion();

/** The die rolls over these edges in turn and comes back to where it started. */
const ROLLS: [THREE.Vector3, number][] = [[Z, -1], [X, 1], [Z, 1], [X, -1]];
const ROLL_TIME = 2.6;
/** Orientation after each roll of the full cycle, which repeats until the die is upright again. */
const DIE_STATES = (() => {
  const states = [new THREE.Quaternion()];
  do {
    const [axis, sign] = ROLLS[(states.length - 1) % ROLLS.length];
    states.push(new THREE.Quaternion().setFromAxisAngle(axis, (sign * Math.PI) / 2).multiply(states[states.length - 1]));
  } while (states.length <= 48 && (states.length % ROLLS.length !== 1 || Math.abs(states[states.length - 1].w) < 0.999));
  return states;
})();

export const ICONS: IconAnimations = {
  // A company cut into shares: one of them comes out.
  "fundamentals-basics": {
    model: pieUrl,
    tilt: [0.12, -0.5],
    frame: [2.9, 2.85],
    still: 2.5,
    animate(part, time) {
      const t = time % 5;
      const out = spring(0.8, t) - ease(3.9, 4.6, t) * spring(0.8, 3.9);
      const slice = part("slice");
      slice.position.set(0.05 + out * 0.2, 0.05 + out * 0.2, 0.02 + out * 0.2);
      squash(slice, 1 + (spring(0.8, t) - ease(0.8, 1.2, t)) * 0.16);
      squash(part("body"), 1 - (spring(0.8, t) - ease(0.8, 1.2, t)) * 0.05);
    },
  },
  // A report read up close.
  "fundamental-analysis": {
    model: reportUrl,
    tilt: [0.06, -0.4],
    frame: [3, 2.95],
    still: 0,
    animate(part, time) {
      const glass = part("glass");
      glass.position.set(0.6 + Math.sin(time * 0.75) * 0.34, -0.22 + Math.sin(time * 1.5) * 0.24, 0.66);
      glass.rotation.set(Math.cos(time * 1.5) * 0.08, Math.cos(time * 0.75) * 0.16, Math.sin(time * 0.75) * -0.08);
    },
  },
  // Candles that stretch and shrink with the price.
  "technical-analysis": {
    model: candlesUrl,
    tilt: [0.12, -0.45],
    frame: [3, 2.6],
    still: 0,
    animate(part, time) {
      [-0.36, -0.06, 0.28].forEach((y, i) => {
        const candle = part(`candle${i}`);
        const phase = time * 1.7 - i * 1.1;
        candle.position.y = y + Math.sin(phase) * 0.13;
        squash(candle, 1 + Math.sin(phase + 0.9) * 0.09);
      });
    },
  },
  // One world economy, always turning.
  "macro-market": {
    model: globeUrl,
    tilt: [0.32, -0.1],
    frame: [2.75, 2.75],
    still: 0,
    animate(part, time) {
      const globe = part("globe");
      globe.rotation.y = time * 0.35 - 0.35;
      squash(globe, 1 + Math.sin(time * 1.6) * 0.012);
    },
  },
  // A die that never stops being chance.
  "risk-psychology": {
    model: dieUrl,
    tilt: [0.5, -0.62],
    frame: [3.3, 3.3],
    still: 0,
    animate(part, time) {
      const die = part("die");
      const step = Math.floor(time / ROLL_TIME);
      const t = time % ROLL_TIME;
      const index = step % (DIE_STATES.length - 1);
      const jump = ease(0.9, 1.6, t);
      const [axis, sign] = ROLLS[index % ROLLS.length];
      roll.setFromAxisAngle(axis, (sign * jump * Math.PI) / 2);
      die.quaternion.copy(settled.copy(roll).multiply(DIE_STATES[index]));
      die.position.y = Math.sin(jump * Math.PI) * 0.42;
      // Uniform, because the squash axis turns with the die.
      die.scale.setScalar(1 + (t > 1.6 ? Math.exp(-6 * (t - 1.6)) * Math.sin(16 * (t - 1.6)) * 0.07 : 0));
    },
  },
};
