/** Built-in photos for the Dashboard and portfolio backgrounds. Files live in public/backgrounds. */
export const BACKGROUND_PRESETS = [
  { id: "alpine", base: "#3b3250", dim: 35 },
  { id: "dunes", base: "#10131b", dim: 20 },
  { id: "aurora", base: "#08231f", dim: 40 },
  { id: "sea", base: "#5b3130", dim: 45 },
  { id: "mist", base: "#4f646f", dim: 50 },
  { id: "sahara", base: "#5a3a2c", dim: 45 },
] as const;

export type BackgroundPresetId = (typeof BACKGROUND_PRESETS)[number]["id"];

export const getPreset = (id: string) => BACKGROUND_PRESETS.find((p) => p.id === id);
export const presetUrl = (id: BackgroundPresetId) => `/backgrounds/${id}.webp`;
export const presetThumbUrl = (id: BackgroundPresetId) => `/backgrounds/${id}-thumb.webp`;
