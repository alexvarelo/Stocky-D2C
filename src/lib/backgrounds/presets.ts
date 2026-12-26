/**
 * Built-in photos for the Dashboard and portfolio backgrounds. Files live in public/backgrounds,
 * each with a thumbnail and a mask of its foreground (made with the same code as uploaded photos).
 * All come from Unsplash (https://unsplash.com/license); `source` is the id of the original.
 */
export const BACKGROUND_PRESETS = [
  { id: "starry", base: "#2a2547", dim: 10, source: "1519681393784-d120267933ba" },
  { id: "sunset", base: "#b49883", dim: 15, source: "1500964757637-c85e8a162699" },
  { id: "city", base: "#2f6fae", dim: 10, source: "1514565131-fce0801e5785" },
  { id: "teal", base: "#25484b", dim: 10, source: "1483728642387-6c3bdd6c93e5" },
  { id: "sierra", base: "#727069", dim: 20, source: "1486870591958-9b9d0d1dda99" },
  { id: "alaska", base: "#58686e", dim: 20, source: "1464822759023-fed622ff2c3b" },
  { id: "waves", base: "#6f8a90", dim: 25, source: "1518837695005-2083093ee35b" },
  { id: "matterhorn", base: "#8a8580", dim: 25, source: "1491555103944-7c647fd857e6" },
] as const;

export type BackgroundPresetId = (typeof BACKGROUND_PRESETS)[number]["id"];

export const getPreset = (id: string) => BACKGROUND_PRESETS.find((p) => p.id === id);
export const presetUrl = (id: BackgroundPresetId) => `/backgrounds/${id}.webp`;
export const presetThumbUrl = (id: BackgroundPresetId) => `/backgrounds/${id}-thumb.webp`;
export const presetMaskUrl = (id: BackgroundPresetId) => `/backgrounds/${id}-mask.webp`;
