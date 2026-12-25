import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COLORS, ease, neutral, shadows, solid, type SceneBuilder } from "../kit";

const NX = 5;
const NY = 4;
const NZ = 5;
const SIZE = 0.4;
const LOOP = 10;
/** The share that leaves the block: top layer, front corner side. */
const PICK = { x: 3, y: 3, z: 4 };

/** Investing fundamentals: a company is a block of 100 shares, and you can hold one of them. */
export const buildShares: SceneBuilder = () => {
  const root = new THREE.Group();
  const geometry = new RoundedBoxGeometry(SIZE, SIZE, SIZE, 3, 0.055);
  const block = neutral("#e4e6f0", "#3a3e4c");
  const cubes = shadows(new THREE.InstancedMesh(geometry, block.material, NX * NY * NZ - 1));
  cubes.frustumCulled = false;
  const share = shadows(new THREE.Mesh(geometry, solid(COLORS.brand, { emissive: COLORS.brand, emissiveIntensity: 0.25 })));
  root.add(cubes, share);

  const matrix = new THREE.Matrix4();
  const place = (x: number, y: number, z: number, gap: number) =>
    [(x - (NX - 1) / 2) * gap, (y - (NY - 1) / 2) * gap, (z - (NZ - 1) / 2) * gap] as const;

  return {
    root,
    yaw: -0.62,
    pitch: 0.42,
    frame: [4.6, 3.9],
    centerY: 0.12,
    floorY: -1.32,
    still: 4.4,
    update({ time, dark }) {
      block.apply(dark);
      const t = time % LOOP;
      const open = ease(0.6, 2.4, t) - ease(7.2, 9, t);
      const out = ease(1.9, 3.6, t) - ease(6.6, 8.2, t);
      let i = 0;
      for (let y = 0; y < NY; y++)
        for (let z = 0; z < NZ; z++)
          for (let x = 0; x < NX; x++) {
            if (x === PICK.x && y === PICK.y && z === PICK.z) continue;
            // A slow wave runs through the open block, so it never looks frozen.
            const wave = Math.sin(time * 1.5 - (x + z) * 0.55) * 0.016 * open;
            const [px, py, pz] = place(x, y, z, SIZE + 0.012 + open * 0.1);
            // Layers rise from the floor instead of pushing through it.
            matrix.makeTranslation(px, py + open * 0.15 + wave * (y + 1), pz);
            cubes.setMatrixAt(i++, matrix);
          }
      cubes.instanceMatrix.needsUpdate = true;

      const [sx, sy, sz] = place(PICK.x, PICK.y, PICK.z, SIZE + 0.012 + open * 0.1);
      share.position.set(sx + out * 0.42, sy + open * 0.15 + out * (0.5 + Math.sin(time * 1.8) * 0.05), sz + out * 0.72);
      share.rotation.set(out * 0.35, out * Math.PI * 1.25, 0);
      share.scale.setScalar(1 + out * 0.3);
    },
  };
};
