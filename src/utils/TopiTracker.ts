import { storage } from './SafeStorage';

// Tracks the topi (cap) dropped at the player's last death spot, so it can be
// reclaimed on a later run. Keyed by accumulated run distance rather than score,
// since distance is what the topi's world-position actually represents — the
// player's screen x is fixed, only "how far the world has scrolled" carries
// meaning across runs.

const DROPPED_TOPI_KEY = 'hillrun-dropped-topi';

export interface DroppedTopi {
  distance: number;
  obstacle: string;
}

export function saveDroppedTopi(distance: number, obstacle: string): void {
  storage.setItem(DROPPED_TOPI_KEY, JSON.stringify({ distance, obstacle }));
}

export function getDroppedTopi(): DroppedTopi | null {
  const raw = storage.getItem(DROPPED_TOPI_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed.distance === 'number' && typeof parsed.obstacle === 'string') {
      return parsed;
    }
  } catch {
    // corrupt/old value — ignore
  }
  return null;
}

export function clearDroppedTopi(): void {
  storage.removeItem(DROPPED_TOPI_KEY);
}
