import type { TrackId } from "@/content/learn";

/** What each scene shows, in the words of its course. */
export const TRACK_SCENE_CAPTIONS: Record<TrackId, string> = {
  "fundamentals-basics": "A company split into 100 equal pieces. The blue cube is one share.",
  "fundamental-analysis": "Revenue climbs the income statement. Costs break off, and the blue bar is the profit that remains.",
  "technical-analysis": "Candles show each period's prices. The blue line is their moving average, always a step behind.",
  "macro-market": "Financial centers around the world, with money and news moving between them.",
  "risk-psychology": "150 random paths. Most end near the middle, and a few always reach the orange extremes.",
};
