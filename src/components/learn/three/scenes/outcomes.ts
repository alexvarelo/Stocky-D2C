import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COLORS, clamp01, ease, neutral, seeded, shadows, solid, type SceneBuilder } from "../kit";

const ROWS = 8;
const BINS = ROWS + 1;
const BALLS = 150;
const PITCH = 0.36; // distance between bins
const ROW_HEIGHT = 0.2;
const PIN_TOP = 3.15;
const RADIUS = 0.082;
const PER_LAYER = 4; // each bin holds two balls across and two deep
const LAUNCH = 0.055; // seconds between balls
const ROW_TIME = 0.17;
const LOOP = BALLS * LAUNCH + ROWS * ROW_TIME + 4.6;

interface Ball {
  /** Bin position after each row, in steps from the left. */
  path: number[];
  bin: number;
  slot: number;
  depth: number;
}

/** Drops every ball once, with a fixed seed, and works out where it rests. */
function dropBalls(): Ball[] {
  const random = seeded(29);
  const filled = Array<number>(BINS).fill(0);
  return Array.from({ length: BALLS }, () => {
    const path = [0];
    for (let r = 0; r < ROWS; r++) path.push(path[r] + (random() < 0.5 ? 0 : 1));
    const bin = path[ROWS];
    return { path, bin, slot: filled[bin]++, depth: (random() - 0.5) * 0.12 };
  });
}

/** Risk and psychology: each path is luck, the shape is not, and the rare ends always exist. */
export const buildOutcomes: SceneBuilder = () => {
  const root = new THREE.Group();
  const balls = dropBalls();
  const frame = neutral("#dcdfec", "#3a3e4d");

  const pins: THREE.Vector3[] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c <= r; c++) pins.push(new THREE.Vector3((c - r / 2) * PITCH, PIN_TOP - r * ROW_HEIGHT, 0));
  const pinMesh = shadows(
    new THREE.InstancedMesh(new THREE.CylinderGeometry(0.034, 0.034, 0.4, 14).rotateX(Math.PI / 2), frame.material, pins.length),
  );
  const matrix = new THREE.Matrix4();
  pins.forEach((p, i) => pinMesh.setMatrixAt(i, matrix.makeTranslation(p.x, p.y, p.z)));
  root.add(pinMesh);

  const wall = new RoundedBoxGeometry(0.028, 1.32, 0.42, 2, 0.012);
  for (let b = 0; b <= BINS; b++) {
    const divider = shadows(new THREE.Mesh(wall, frame.material));
    divider.position.set((b - BINS / 2) * PITCH, 0.66, 0);
    root.add(divider);
  }
  const tray = shadows(new THREE.Mesh(new RoundedBoxGeometry(BINS * PITCH + 0.12, 0.09, 0.56, 3, 0.03), frame.material));
  tray.position.y = -0.045;
  root.add(tray);

  const mesh = shadows(
    new THREE.InstancedMesh(new THREE.SphereGeometry(RADIUS, 20, 14), solid("#ffffff", { roughness: 0.22 }), BALLS),
  );
  mesh.frustumCulled = false;
  const [common, less, rare] = [COLORS.brand, COLORS.brandLight, COLORS.orange].map((c) => new THREE.Color(c));
  balls.forEach((ball, i) => {
    const distance = Math.abs(ball.bin - ROWS / 2);
    mesh.setColorAt(i, distance >= 3 ? rare : distance >= 2 ? less : common);
  });
  root.add(mesh);

  const xAt = (step: number, row: number) => (step - row / 2) * PITCH;

  return {
    root,
    yaw: -0.36,
    pitch: 0.2,
    frame: [3.9, 3.75],
    centerY: 1.68,
    floorY: -0.09,
    still: LOOP - 2.6,
    update({ time, dark }) {
      frame.apply(dark);
      const t = time % LOOP;
      const clear = ease(LOOP - 1.1, LOOP - 0.15, t);
      balls.forEach((ball, i) => {
        const local = (t - 0.3 - i * LAUNCH) / ROW_TIME;
        let [x, y, z] = [0, PIN_TOP + 0.5, ball.depth];
        let scale = clamp01(local + 1.6);
        const layer = Math.floor(ball.slot / PER_LAYER);
        const cell = ball.slot % PER_LAYER;
        const restX = xAt(ball.bin, ROWS) + (cell % 2 ? 0.083 : -0.083);
        const restY = RADIUS + layer * RADIUS * 1.86;
        const restZ = cell > 1 ? 0.09 : -0.09;
        if (local < 0) {
          y = PIN_TOP + 0.14 + Math.min(1.6, -local) * 0.22;
        } else if (local < ROWS) {
          const row = Math.floor(local);
          const f = local - row;
          x = xAt(ball.path[row], row) + (xAt(ball.path[row + 1], row + 1) - xAt(ball.path[row], row)) * f;
          // A small bounce on each pin, then the fall to the next row.
          y = PIN_TOP + 0.12 - (row + f * f) * ROW_HEIGHT + Math.sin(f * Math.PI) * 0.045;
        } else {
          const from = PIN_TOP + 0.12 - ROWS * ROW_HEIGHT;
          const f = (local - ROWS) / 1.7;
          const settle = clamp01(f);
          x = xAt(ball.bin, ROWS) + (restX - xAt(ball.bin, ROWS)) * settle;
          z = ball.depth + (restZ - ball.depth) * settle;
          y = Math.max(restY, from - (from - restY) * f * f);
        }
        scale *= 1 - clear;
        matrix.makeScale(scale, scale, scale).setPosition(x, y - clear * 0.12, z);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
};
