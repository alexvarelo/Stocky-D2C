import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COLORS, clamp01, ease, neutral, pop, shadows, solid, type SceneBuilder } from "../kit";

/** Width left at each line of the income statement: revenue, gross, operating and net profit. */
const WIDTHS = [3.4, 2.35, 1.5, 0.8];
const HEIGHT = 0.44;
const DEPTH = 1.15;
const STEP = HEIGHT + 0.12;
const LOOP = 11;
const START = 0.3;
const PER_LINE = 1.5;

/** Fundamental analysis: revenue climbs the income statement and costs break off until profit is left. */
export const buildWaterfall: SceneBuilder = () => {
  const root = new THREE.Group();
  const unit = new RoundedBoxGeometry(1, 1, 1, 4, 0.07);
  const base = neutral("#dfe2ee", "#3b3f4e");
  const mid = neutral("#c3c7f3", "#565bb0");
  const materials = [base.material, mid.material, solid(COLORS.brandLight), solid(COLORS.brand, { emissive: COLORS.brand, emissiveIntensity: 0.25 })];
  const costMaterial = solid(COLORS.orange);
  const left = -WIDTHS[0] / 2;

  const lines = WIDTHS.map((_, i) => shadows(new THREE.Mesh(unit, materials[i])));
  const costs = WIDTHS.slice(1).map(() => shadows(new THREE.Mesh(unit, costMaterial)));
  root.add(...lines, ...costs);

  return {
    root,
    yaw: -0.5,
    pitch: 0.3,
    frame: [5, 3.5],
    centerY: 1.02,
    floorY: 0,
    still: 5.4,
    update({ time, dark }) {
      base.apply(dark);
      mid.apply(dark);
      const t = time % LOOP;
      const leave = ease(LOOP - 1.3, LOOP - 0.2, t);

      lines.forEach((line, i) => {
        const at = START + i * PER_LINE;
        const grow = i === 0 ? pop(at, at + 0.9, t) : ease(at, at + 0.7, t);
        const width = WIDTHS[i];
        line.visible = grow > 0.001 && leave < 0.999;
        const shown = Math.max(0.001, grow * (1 - leave));
        if (i === 0) {
          line.scale.set(width * shown, HEIGHT, DEPTH);
          line.position.set(left + (width * shown) / 2, HEIGHT / 2, 0);
        } else {
          // Each line grows on top of the one below, so their faces never overlap.
          line.scale.set(width * (1 - leave) + 0.001, HEIGHT * grow + 0.001, DEPTH);
          line.position.set(left + (width * (1 - leave)) / 2, i * STEP + (HEIGHT * grow) / 2, 0);
        }
      });

      costs.forEach((cost, i) => {
        const at = START + (i + 1) * PER_LINE;
        const width = WIDTHS[i] - WIDTHS[i + 1];
        const rise = ease(at, at + 0.7, t);
        const slide = ease(at + 0.55, at + 1.35, t);
        const height = HEIGHT * rise * (1 - 0.2 * slide) + 0.001;
        cost.visible = rise > 0.001 && leave < 0.999;
        cost.scale.set(width * (1 - leave) + 0.001, height, DEPTH * (1 - 0.12 * slide));
        cost.position.set(
          left + WIDTHS[i + 1] + width / 2 + slide * 0.24,
          (i + 1) * STEP + height / 2,
          0,
        );
        cost.rotation.z = -slide * 0.07 + Math.sin(time * 1.6 + i) * 0.012 * slide;
      });

      // Net profit gives a small hop once every cost is out.
      const hop = clamp01((t - 5.9) / 0.7);
      lines[3].position.y += Math.sin(hop * Math.PI) * 0.22;
    },
  };
};
