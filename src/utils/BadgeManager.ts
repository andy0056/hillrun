import { storage } from './SafeStorage';

const STATS_KEY = 'hillrun-stats';
const BADGES_KEY = 'hillrun-badges';

export type BadgeId =
  | 'monal-spotter'
  | 'dham-master'
  | 'spiti-explorer'
  | 'combo-king'
  | 'shawl-weaver'
  | 'speed-demon'
  | 'golden-eye'
  | 'apple-farmer'
  | 'survivor'
  | 'pahari-pro';

export interface GameStats {
  totalFeathers: number;
  totalDhamPlates: number;
  highestZone: number;
  maxCombo: number;
  totalShieldsUsed: number;
  reachedMaxSpeed: boolean;
  caughtGoldenMonal: boolean;
  totalApples: number;
  usedRevive: boolean;
  bestScore: number;
}

interface BadgeDef {
  id: BadgeId;
  name: string;
  icon: string;
  description: string;
  check: (stats: GameStats) => boolean;
}

const BADGES: BadgeDef[] = [
  { id: 'monal-spotter', name: 'Monal Spotter', icon: '🪶', description: 'Collect 50 feathers', check: s => s.totalFeathers >= 50 },
  { id: 'dham-master', name: 'Dham Master', icon: '🍽️', description: 'Collect 20 dham plates', check: s => s.totalDhamPlates >= 20 },
  { id: 'spiti-explorer', name: 'Spiti Explorer', icon: '🏔️', description: 'Reach Spiti Valley', check: s => s.highestZone >= 2 },
  { id: 'combo-king', name: 'Combo King', icon: '🔥', description: 'Hit 5x combo', check: s => s.maxCombo >= 5 },
  { id: 'shawl-weaver', name: 'Shawl Weaver', icon: '🧣', description: 'Use 10 shields', check: s => s.totalShieldsUsed >= 10 },
  { id: 'speed-demon', name: 'Speed Demon', icon: '⚡', description: 'Reach max speed', check: s => s.reachedMaxSpeed },
  { id: 'golden-eye', name: 'Golden Eye', icon: '✨', description: 'Catch a Golden Monal', check: s => s.caughtGoldenMonal },
  { id: 'apple-farmer', name: 'Apple Farmer', icon: '🍎', description: 'Collect 200 apples', check: s => s.totalApples >= 200 },
  { id: 'survivor', name: 'Survivor', icon: '💪', description: 'Use revive', check: s => s.usedRevive },
  { id: 'pahari-pro', name: 'Pahari Pro', icon: '🏆', description: 'Score 5000+', check: s => s.bestScore >= 5000 },
];

function defaultStats(): GameStats {
  return {
    totalFeathers: 0,
    totalDhamPlates: 0,
    highestZone: 0,
    maxCombo: 0,
    totalShieldsUsed: 0,
    reachedMaxSpeed: false,
    caughtGoldenMonal: false,
    totalApples: 0,
    usedRevive: false,
    bestScore: 0,
  };
}

export const BadgeManager = {
  getStats(): GameStats {
    try {
      const raw = storage.getItem(STATS_KEY);
      if (raw) return { ...defaultStats(), ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return defaultStats();
  },

  saveStats(stats: GameStats): void {
    storage.setItem(STATS_KEY, JSON.stringify(stats));
  },

  updateStat<K extends keyof GameStats>(key: K, value: GameStats[K]): void {
    const stats = this.getStats();
    if (typeof value === 'number' && typeof stats[key] === 'number') {
      // For numbers, always take the higher value
      (stats[key] as number) = Math.max(stats[key] as number, value as number);
    } else {
      stats[key] = value;
    }
    this.saveStats(stats);
  },

  incrementStat(key: 'totalFeathers' | 'totalDhamPlates' | 'totalShieldsUsed' | 'totalApples'): void {
    const stats = this.getStats();
    (stats[key] as number)++;
    this.saveStats(stats);
  },

  getUnlocked(): BadgeId[] {
    try {
      const raw = storage.getItem(BADGES_KEY);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return [];
  },

  /** Check all badges and return newly unlocked ones */
  checkAndUnlock(): { newBadges: BadgeDef[]; total: number } {
    const stats = this.getStats();
    const unlocked = new Set(this.getUnlocked());
    const newBadges: BadgeDef[] = [];

    for (const badge of BADGES) {
      if (!unlocked.has(badge.id) && badge.check(stats)) {
        unlocked.add(badge.id);
        newBadges.push(badge);
      }
    }

    if (newBadges.length > 0) {
      storage.setItem(BADGES_KEY, JSON.stringify([...unlocked]));
    }

    return { newBadges, total: BADGES.length };
  },

  getTotalBadges(): number {
    return BADGES.length;
  },

  getBadgeDefs(): BadgeDef[] {
    return BADGES;
  },
};
