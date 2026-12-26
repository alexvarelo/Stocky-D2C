/*
 * Places a photo so its foreground covers just the foot of the main figure. The figure is money, so
 * it has to stay readable: when no placement leaves every digit recognisable, it goes in front.
 */

export interface MaskGrid {
  width: number;
  height: number;
  /** 0-255, opaque where the photo is in front. */
  alpha: Uint8Array;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Framing {
  photo: Rect;
  /** Whether the figure can go behind the foreground. */
  behind: boolean;
}

/** One character of the figure. */
export interface Glyph {
  x: number;
  width: number;
  /** Decimal and thousands separators: hiding one would change the amount. */
  separator: boolean;
  digit: boolean;
}

export interface Figure extends Rect {
  glyphs: Glyph[];
}

const ROWS = 12;
const SAMPLES_PER_GLYPH = 4;
const ZOOMS = [1, 1.08, 1.16, 1.25, 1.35, 1.45, 1.55, 1.65, 1.8];
/** Average height of the figure that gets covered: enough to notice, not to get in the way. */
const TARGET = 0.13;
const MIN_COVER = 0.03;
const MAX_COVER = 0.24;
/** The most a digit can lose from its foot, and the most the currency can. */
const MAX_DIGIT = 0.26;
const MAX_SYMBOL = 0.42;
/** Share of the figure where the mask may be half transparent. More than an edge looks like a smudge. */
const MAX_HAZE = 0.05;
/** Room kept clear on each side of a separator, as a share of its width. */
const SEPARATOR_MARGIN = 0.25;

const cover = (ratio: number, frame: { width: number; height: number }, zoom = 1): Rect => {
  const width = Math.max(frame.width, frame.height * ratio) * zoom;
  const height = width / ratio;
  return { width, height, x: (frame.width - width) / 2, y: (frame.height - height) / 2 };
};

interface Column {
  x: number;
  separator: boolean;
  limit: number;
}

const columnsOf = (figure: Figure): Column[] =>
  figure.glyphs.flatMap(({ x, width, separator, digit }) => {
    const margin = separator ? width * SEPARATOR_MARGIN : 0;
    return Array.from({ length: SAMPLES_PER_GLYPH }, (_, i) => ({
      x: x - margin + ((i + 0.5) / SAMPLES_PER_GLYPH) * (width + margin * 2),
      separator,
      limit: digit ? MAX_DIGIT : MAX_SYMBOL,
    }));
  });

/** How much of the figure the foreground hides, or null if it hides something that matters. */
function coverage(mask: MaskGrid, photo: Rect, figure: Rect, columns: Column[]): number | null {
  let total = 0;
  let haze = 0;
  for (const { x, separator, limit } of columns) {
    const u = (x - photo.x) / photo.width;
    const mx = Math.min(mask.width - 1, Math.max(0, Math.floor(u * mask.width)));
    let hidden = 0;
    // Down to a little under the baseline, where commas end.
    for (let r = 0; r < ROWS + 2; r++) {
      const v = (figure.y + ((r + 0.5) / ROWS) * figure.height - photo.y) / photo.height;
      const my = Math.min(mask.height - 1, Math.max(0, Math.floor(v * mask.height)));
      const alpha = mask.alpha[my * mask.width + mx];
      if (alpha > 30 && alpha < 225) haze++;
      if (alpha < 100) continue;
      if (separator || r < ROWS / 2) return null; // The upper half is what tells digits apart.
      if (r < ROWS) hidden++;
    }
    if (hidden / ROWS > limit) return null;
    total += hidden / ROWS;
  }
  if (haze > columns.length * ROWS * MAX_HAZE) return null;
  const mean = total / columns.length;
  return mean >= MIN_COVER && mean <= MAX_COVER ? mean : null;
}

export function framePhoto(
  ratio: number,
  frame: { width: number; height: number },
  mask?: MaskGrid | null,
  figure?: Figure | null,
): Framing {
  const centered = cover(ratio, frame);
  if (!mask || !figure?.glyphs.length) return { photo: centered, behind: false };

  const columns = columnsOf(figure);
  let best: Framing = { photo: centered, behind: false };
  let bestCost = Infinity;
  for (const zoom of ZOOMS) {
    const base = cover(ratio, frame, zoom);
    const slackX = base.width - frame.width;
    const slackY = base.height - frame.height;
    const stepsX = slackX > 4 ? Math.min(32, Math.ceil(slackX / 16)) : 0;
    const stepsY = slackY > 4 ? Math.min(60, Math.ceil(slackY / 6)) : 0;
    for (let i = 0; i <= stepsX; i++)
      for (let j = 0; j <= stepsY; j++) {
        const fx = stepsX ? i / stepsX : 0.5;
        const fy = stepsY ? j / stepsY : 0.5;
        const photo = { ...base, x: -slackX * fx, y: -slackY * fy };
        const hidden = coverage(mask, photo, figure, columns);
        if (hidden === null) continue;
        const cost = Math.abs(hidden - TARGET) * 4 + (zoom - 1) + Math.abs(fx - 0.5) * 0.25 + Math.abs(fy - 0.5) * 0.1;
        if (cost < bestCost) [best, bestCost] = [{ photo, behind: true }, cost];
      }
  }
  return best;
}
