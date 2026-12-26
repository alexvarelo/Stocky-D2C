/** Finds what stands in front in a photo, in a worker so the page keeps responding. */

type Reply = { id: number; mask?: Blob | null; error?: string };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (_mask: Blob | null) => void; reject: (_error: Error) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./foreground.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    const request = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve(data.mask ?? null);
  };
  worker.onerror = () => {
    pending.forEach(({ reject }) => reject(new Error("The depth worker could not start")));
    pending.clear();
    worker = null;
  };
  return worker;
}

/** A mask (opaque where the photo is in front), or null when nothing in the photo stands out. */
export function findForeground(photo: Blob): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, photo });
  });
}
