/** Turns a depth map into a soft mask of the foreground: 1 in front, 0 behind. */

const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Splits values into two groups where they differ the most (Otsu's method). */
function splitPoint(values: Float32Array, max: number): number {
  const bins = new Float64Array(64);
  for (const v of values) bins[Math.min(63, Math.floor((v / max) * 64))]++;
  let total = 0;
  bins.forEach((n, i) => (total += n * i));
  let [weight, sum, best, split] = [0, 0, -1, 32];
  for (let i = 0; i < 63; i++) {
    weight += bins[i];
    sum += bins[i] * i;
    const rest = values.length - weight;
    if (!weight || !rest) continue;
    const gap = sum / weight - (total - sum) / rest;
    const score = weight * rest * gap * gap;
    if (score > best) [best, split] = [score, i + 1];
  }
  return (split / 64) * max;
}

/**
 * `depth` is higher for things that are closer and 0 at infinity. With open sky, everything on the
 * ground counts as foreground; without it (indoors, portraits) only the closest group does.
 * Returns null when nothing stands out.
 */
export function depthToAlpha(depth: Float32Array): Float32Array | null {
  let max = 0;
  let far = 0;
  for (const d of depth) {
    if (d > max) max = d;
    if (d < 0.02) far++;
  }
  if (max < 0.3) return null;
  const hasSky = far / depth.length > 0.08;
  const split = hasSky ? 0.05 : splitPoint(depth, max);
  const soft = hasSky ? 0.03 : max * 0.04;
  const alpha = depth.map((d) => smoothstep(split - soft, split + soft, d));
  const share = alpha.reduce((sum, a) => sum + a, 0) / alpha.length;
  return share > 0.03 && share < 0.95 ? alpha : null;
}

/** Mean of the square of side 2r+1 around each pixel. */
function boxMean(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (input: Float32Array, length: number, lines: number, step: number, lineStep: number) => {
    const out = new Float32Array(input.length);
    for (let line = 0; line < lines; line++) {
      const at = (i: number) => line * lineStep + i * step;
      let sum = 0;
      for (let i = 0; i < Math.min(r, length); i++) sum += input[at(i)];
      for (let i = 0; i < length; i++) {
        if (i + r < length) sum += input[at(i + r)];
        if (i - r - 1 >= 0) sum -= input[at(i - r - 1)];
        out[at(i)] = sum / (Math.min(length - 1, i + r) - Math.max(0, i - r) + 1);
      }
    }
    return out;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

/** Enlarges the mask and snaps its edge to the edges of the photo (guided filter). */
export function sharpenAlpha(
  alpha: Float32Array,
  w: number,
  h: number,
  rgba: Uint8ClampedArray,
  outW: number,
  outH: number,
): Float32Array {
  const n = outW * outH;
  const guide = new Float32Array(n);
  const large = new Float32Array(n);
  for (let y = 0; y < outH; y++) {
    const sy = Math.min(h - 1, Math.max(0, ((y + 0.5) / outH) * h - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(h - 1, y0 + 1);
    for (let x = 0; x < outW; x++) {
      const i = y * outW + x;
      guide[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
      const sx = Math.min(w - 1, Math.max(0, ((x + 0.5) / outW) * w - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(w - 1, x0 + 1);
      const top = alpha[y0 * w + x0] * (1 - sx + x0) + alpha[y0 * w + x1] * (sx - x0);
      const bottom = alpha[y1 * w + x0] * (1 - sx + x0) + alpha[y1 * w + x1] * (sx - x0);
      large[i] = top * (1 - sy + y0) + bottom * (sy - y0);
    }
  }

  const r = Math.max(2, Math.round(Math.max(outW, outH) / 200));
  const mean = (f: (_i: number) => number) => boxMean(Float32Array.from({ length: n }, (_, i) => f(i)), outW, outH, r);
  const g = boxMean(guide, outW, outH, r);
  const a = boxMean(large, outW, outH, r);
  const gg = mean((i) => guide[i] * guide[i]);
  const ga = mean((i) => guide[i] * large[i]);
  const slope = new Float32Array(n);
  const offset = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    slope[i] = (ga[i] - g[i] * a[i]) / (gg[i] - g[i] * g[i] + 1e-4);
    offset[i] = a[i] - slope[i] * g[i];
  }
  const s = boxMean(slope, outW, outH, r);
  const o = boxMean(offset, outW, outH, r);
  // Pulls the ends to 0 and 1, so no haze of the photo is left over the text.
  return Float32Array.from({ length: n }, (_, i) => smoothstep(0.25, 0.75, s[i] * guide[i] + o[i]));
}
