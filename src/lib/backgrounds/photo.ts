/** Turns a picked file into something light enough to keep in the browser and use as a background. */

const MAX_SIDE = 2560;
const THUMB_WIDTH = 480;

export interface PreparedPhoto {
  full: Blob;
  thumb: Blob;
  /** Darkness (0-90) that keeps white text readable over this photo. */
  dim: number;
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  return encode("image/webp").then(async (webp) => {
    // Browsers that can't write WebP silently return a (huge) PNG instead.
    const blob = webp?.type === "image/webp" ? webp : await encode("image/jpeg");
    if (!blob) throw new Error("The image could not be encoded");
    return blob;
  });
}

function draw(source: ImageBitmap, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Maps the brightness of the lighter part of the photo to a starting darkness. */
function suggestDim(source: ImageBitmap): number {
  const sample = draw(source, 32, 32);
  const { data } = sample.getContext("2d")!.getImageData(0, 0, 32, 32);
  const luma: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    luma.push((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255);
  }
  luma.sort((a, b) => a - b);
  const bright = luma[Math.floor(luma.length * 0.8)];
  return Math.round(Math.min(65, 15 + bright * 55) / 5) * 5;
}

/** Throws when the file is not an image this browser can read. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const thumbScale = Math.min(1, THUMB_WIDTH / bitmap.width);
    const [full, thumb] = await Promise.all([
      toBlob(draw(bitmap, bitmap.width * scale, bitmap.height * scale), 0.85),
      toBlob(draw(bitmap, bitmap.width * thumbScale, bitmap.height * thumbScale), 0.8),
    ]);
    return { full, thumb, dim: suggestDim(bitmap) };
  } finally {
    bitmap.close();
  }
}
