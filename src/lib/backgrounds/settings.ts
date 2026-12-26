import { getPreset, type BackgroundPresetId } from "./presets";

export type BackgroundSource = { type: "preset"; id: BackgroundPresetId } | { type: "photo"; id: string };

export interface BackgroundSetting {
  source: BackgroundSource;
  /** How much the photo is darkened, 0-90 (%). */
  dim: number;
  /** Blur in px, 0-20. */
  blur: number;
  /** Puts the main figure behind the foreground of the photo, when the photo has one. */
  depth: boolean;
}

/** What a background belongs to: the Dashboard or one portfolio. */
export type BackgroundScope = "dashboard" | `portfolio:${string}`;
type Settings = Partial<Record<BackgroundScope, BackgroundSetting>>;

export const MAX_DIM = 90;
export const MAX_BLUR = 20;

const storageKey = (userId: string) => `stocky-backgrounds:${userId}`;
const EMPTY: Settings = {};
const cache = new Map<string, Settings>();
const listeners = new Set<() => void>();

const clamp = (value: unknown, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;

/** Drops anything malformed, and presets that no longer exist, instead of breaking the page. */
function parse(raw: string | null): Settings {
  if (!raw) return EMPTY;
  try {
    const result: Settings = {};
    for (const [scope, value] of Object.entries(JSON.parse(raw) as Record<string, BackgroundSetting>)) {
      const source = value?.source;
      const valid = source?.type === "preset" ? !!getPreset(source.id) : source?.type === "photo" && !!source.id;
      if (!valid) continue;
      result[scope as BackgroundScope] = {
        source,
        dim: clamp(value.dim, MAX_DIM),
        blur: clamp(value.blur, MAX_BLUR),
        depth: value.depth !== false,
      };
    }
    return result;
  } catch {
    return EMPTY;
  }
}

export function readSettings(userId?: string): Settings {
  if (!userId) return EMPTY;
  let settings = cache.get(userId);
  if (!settings) {
    try {
      settings = parse(localStorage.getItem(storageKey(userId)));
    } catch {
      settings = EMPTY; // Storage is blocked.
    }
    cache.set(userId, settings);
  }
  return settings;
}

function write(userId: string, settings: Settings) {
  cache.set(userId, settings);
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(settings));
  } catch {
    // Private mode or blocked storage: the choice still applies to this tab.
  }
  listeners.forEach((notify) => notify());
}

export function saveSetting(userId: string, scope: BackgroundScope, setting: BackgroundSetting | null) {
  const next = { ...readSettings(userId) };
  if (setting) next[scope] = setting;
  else delete next[scope];
  write(userId, next);
}

/** Clears a deleted photo from every place that used it. */
export function forgetPhoto(userId: string, photoId: string) {
  const entries = Object.entries(readSettings(userId)).filter(
    ([, s]) => !(s.source.type === "photo" && s.source.id === photoId),
  );
  write(userId, Object.fromEntries(entries) as Settings);
}

export function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    // Another tab changed something; key is null when storage was cleared.
    if (e.key === null || e.key.startsWith("stocky-backgrounds:")) {
      cache.clear();
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
