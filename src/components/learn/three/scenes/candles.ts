import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COLORS, clamp01, seeded, shadows, solid, type SceneBuilder } from "../kit";

const SERIES = 48;
const SHOWN = 13;
const SPACING = 0.36;
const SPEED = 0.75; // candles per second
const AVERAGE = 6;
const SEGMENTS = 90;
const SIDES = 10;
const RADIUS = 0.05;

const mod = (n: number, m: number) => ((n % m) + m) % m;

interface Candle {
  open: number;
  close: number;
  high: number;
  low: number;
}

/** A made-up price that ends where it started, so the scene can scroll forever. */
function buildSeries(): Candle[] {
  const random = seeded(11);
  const level = (i: number) => {
    const a = (i / SERIES) * Math.PI * 2;
    return 1.25 + 0.5 * Math.sin(a) + 0.42 * Math.sin(a * 3 + 1) + 0.24 * Math.sin(a * 7 + 2);
  };
  const noise = Array.from({ length: SERIES }, () => (random() - 0.5) * 0.5);
  return Array.from({ length: SERIES }, (_, i) => {
    const open = level(i) + noise[i];
    const close = level(i + 1) + noise[(i + 1) % SERIES];
    return {
      open,
      close,
      high: Math.max(open, close) + 0.08 + random() * 0.24,
      low: Math.min(open, close) - 0.08 - random() * 0.24,
    };
  });
}

/** Technical analysis: candles keep arriving while a moving average threads through them. */
export const buildCandles: SceneBuilder = () => {
  const root = new THREE.Group();
  const series = buildSeries();
  const averages = series.map((_, i) => {
    let sum = 0;
    for (let k = 0; k < AVERAGE; k++) sum += series[mod(i - k, SERIES)].close;
    return sum / AVERAGE;
  });
  const averageAt = (x: number) => {
    const i = Math.floor(x);
    const f = x - i;
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => averages[mod(i + k, SERIES)]);
    return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
  };

  const up = solid(COLORS.teal);
  const down = solid(COLORS.red);
  const bodyGeometry = new RoundedBoxGeometry(1, 1, 1, 3, 0.09);
  const wickGeometry = new THREE.CylinderGeometry(0.022, 0.022, 1, 8);
  const candles = Array.from({ length: SHOWN + 1 }, () => {
    const body = shadows(new THREE.Mesh(bodyGeometry, up));
    const wick = shadows(new THREE.Mesh(wickGeometry, up));
    root.add(body, wick);
    return { body, wick };
  });

  // The average is a tube whose vertices move each frame; it lies on a plane in front of the candles.
  const positions = new Float32Array((SEGMENTS + 1) * SIDES * 3);
  const normals = new Float32Array(positions.length);
  const index: number[] = [];
  for (let i = 0; i < SEGMENTS; i++)
    for (let j = 0; j < SIDES; j++) {
      const a = i * SIDES + j;
      const b = i * SIDES + ((j + 1) % SIDES);
      index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  const tubeGeometry = new THREE.BufferGeometry();
  tubeGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  tubeGeometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  tubeGeometry.setIndex(index);
  const tube = shadows(
    new THREE.Mesh(tubeGeometry, solid(COLORS.brand, { emissive: COLORS.brand, emissiveIntensity: 0.35, side: THREE.DoubleSide })),
  );
  tube.frustumCulled = false;
  const head = shadows(new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 16), tube.material));
  root.add(tube, head);

  const width = (SHOWN - 1) * SPACING;

  return {
    root,
    yaw: -0.46,
    pitch: 0.24,
    frame: [4.8, 3.1],
    centerY: 1.15,
    floorY: -0.35,
    still: 6,
    update({ time }) {
      const scroll = time * SPEED;
      const first = Math.floor(scroll);
      const offset = scroll - first;

      candles.forEach(({ body, wick }, slot) => {
        const data = series[mod(first + slot, SERIES)];
        const place = slot - offset; // 0 at the left edge, SHOWN - 1 at the right
        const shown = clamp01(place + 1) * clamp01(SHOWN - place);
        const x = place * SPACING - width / 2;
        const material = data.close >= data.open ? up : down;
        body.material = material;
        wick.material = material;
        const height = Math.max(0.05, Math.abs(data.close - data.open));
        body.visible = wick.visible = shown > 0.01;
        body.position.set(x, (data.open + data.close) / 2, 0);
        body.scale.set(0.26 * shown, height * shown, 0.26 * shown);
        wick.position.set(x, (data.high + data.low) / 2, 0);
        wick.scale.set(shown, (data.high - data.low) * shown, shown);
      });

      const at = (s: number) => {
        const place = s * (SHOWN - 1);
        return [place * SPACING - width / 2, averageAt(scroll + place)] as const;
      };
      for (let i = 0; i <= SEGMENTS; i++) {
        const s = i / SEGMENTS;
        const [x, y] = at(s);
        const [x2, y2] = at(s + 0.004);
        const length = Math.hypot(x2 - x, y2 - y) || 1;
        const [nx, ny] = [-(y2 - y) / length, (x2 - x) / length];
        const radius = RADIUS * Math.min(1, s * 9); // Tapers off where the candles leave.
        for (let j = 0; j < SIDES; j++) {
          const angle = (j / SIDES) * Math.PI * 2;
          const k = (i * SIDES + j) * 3;
          normals[k] = nx * Math.cos(angle);
          normals[k + 1] = ny * Math.cos(angle);
          normals[k + 2] = Math.sin(angle);
          positions[k] = x + normals[k] * radius;
          positions[k + 1] = y + normals[k + 1] * radius;
          positions[k + 2] = 0.3 + normals[k + 2] * radius;
        }
      }
      tubeGeometry.attributes.position.needsUpdate = true;
      tubeGeometry.attributes.normal.needsUpdate = true;
      const [hx, hy] = at(1);
      head.position.set(hx, hy, 0.3);
    },
  };
};
