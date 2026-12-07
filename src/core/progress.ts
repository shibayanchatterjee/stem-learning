import type { ZoneId } from '../content';

const KEY = 'wonder-island-progress-v1';

interface SaveData {
  stars: Record<string, number>;
  introSeen: boolean;
  finaleSeen: boolean;
  crystalsPlaced: ZoneId[];
}

function load(): SaveData {
  const fresh: SaveData = { stars: {}, introSeen: false, finaleSeen: false, crystalsPlaced: [] };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh, ...JSON.parse(raw) };
  } catch {
    /* corrupted save: start fresh */
  }
  return fresh;
}

export const progress = {
  data: load(),

  save(): void {
    localStorage.setItem(KEY, JSON.stringify(this.data));
  },

  stars(activityId: string): number {
    return this.data.stars[activityId] ?? 0;
  },

  /** Keeps the best score ever earned for the activity. */
  setStars(activityId: string, stars: number): void {
    this.data.stars[activityId] = Math.max(this.stars(activityId), stars);
    this.save();
  },

  total(): number {
    return Object.values(this.data.stars).reduce((a, b) => a + b, 0);
  },

  reset(): void {
    this.data = { stars: {}, introSeen: false, finaleSeen: false, crystalsPlaced: [] };
    this.save();
  },
};
