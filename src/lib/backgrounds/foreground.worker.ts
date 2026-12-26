/// <reference lib="webworker" />
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { depthToAlpha, sharpenAlpha } from "./foregroundMask";

/*
 * Estimates how far each part of a photo is (Depth Anything V2 Small, Apache-2.0) and returns a
 * mask of what stands in front of the backdrop. The photo never leaves the device: only the model
 * is downloaded, once, and kept in the browser cache.
 */

const MODEL_URL =
  "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_int8.onnx";
const MODEL_CACHE = "stocky-depth-model-v1";
const MODEL_SIDE = 518; // The model works in 14 px patches.
const MASK_SIDE = 1280;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

ort.env.wasm.wasmPaths = { wasm: wasmUrl };
ort.env.wasm.numThreads = 1; // Threads need cross-origin isolation, which would break other embeds.

async function downloadModel(): Promise<ArrayBuffer> {
  const cache = await caches.open(MODEL_CACHE).catch(() => null);
  const cached = await cache?.match(MODEL_URL);
  if (cached) return cached.arrayBuffer();
  const response = await fetch(MODEL_URL);
  if (!response.ok) throw new Error(`Depth model: HTTP ${response.status}`);
  // Without room to cache it the model still works; it just downloads again next time.
  await cache?.put(MODEL_URL, response.clone()).catch(() => undefined);
  return response.arrayBuffer();
}

let session: Promise<ort.InferenceSession> | null = null;
const getSession = () =>
  (session ??= downloadModel()
    .then((model) => ort.InferenceSession.create(model, { executionProviders: ["wasm"] }))
    .catch((error) => {
      session = null;
      throw error;
    }));

function pixels(source: ImageBitmap, width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

async function findForeground(photo: Blob): Promise<Blob | null> {
  const bitmap = await createImageBitmap(photo);
  const { width, height } = bitmap;
  const long = Math.max(width, height);
  const patch = (side: number) => Math.max(1, Math.round((side / long) * (MODEL_SIDE / 14))) * 14;
  const [w, h] = [patch(width), patch(height)];

  const rgba = pixels(bitmap, w, h);
  const input = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++)
    for (let c = 0; c < 3; c++) input[c * w * h + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c];

  const model = await getSession();
  const output = await model.run({ [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, h, w]) });
  const alpha = depthToAlpha(output[model.outputNames[0]].data as Float32Array);
  if (!alpha) return null;

  const scale = Math.min(1, MASK_SIDE / long);
  const [mw, mh] = [Math.round(width * scale), Math.round(height * scale)];
  const guide = pixels(bitmap, mw, mh);
  bitmap.close();
  const mask = sharpenAlpha(alpha, w, h, guide, mw, mh);

  const canvas = new OffscreenCanvas(mw, mh);
  const image = new ImageData(mw, mh);
  for (let i = 0; i < mask.length; i++) image.data[i * 4 + 3] = Math.round(mask[i] * 255);
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  // Browsers that can't write WebP return a PNG, which works just as well as a mask.
  return canvas.convertToBlob({ type: "image/webp", quality: 0.8 });
}

self.onmessage = async ({ data }: MessageEvent<{ id: number; photo: Blob }>) => {
  try {
    self.postMessage({ id: data.id, mask: await findForeground(data.photo) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
