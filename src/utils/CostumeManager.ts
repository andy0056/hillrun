import { COSTUME_KINNAURI_THRESHOLD, COSTUME_GADDI_THRESHOLD, COSTUME_LAHAULI_THRESHOLD, CHAI_STALL_COSTUME_UNLOCK_COST } from '../config';
import { ScoreManager } from './ScoreManager';
import { allMohrasCollected } from './DailyChallenge';

const COSTUME_KEY = 'hillrun-costume';
const APPLE_UNLOCKS_KEY = 'hillrun-apple-unlocks';

export type CostumeId = 'default' | 'kinnauri' | 'gaddi' | 'lahauli' | 'kullu-raja';

export interface CostumeDef {
  id: CostumeId;
  name: string;
  threshold: number;
  description: string;
  /** Alternate unlock path — spend wallet apples instead of hitting the score threshold */
  appleUnlockCost?: number;
}

export const COSTUMES: CostumeDef[] = [
  { id: 'default', name: 'Himachali', threshold: 0, description: 'Classic kurta & topi' },
  { id: 'kinnauri', name: 'Kinnauri', threshold: COSTUME_KINNAURI_THRESHOLD, description: 'Green cap & white shawl', appleUnlockCost: CHAI_STALL_COSTUME_UNLOCK_COST },
  { id: 'gaddi', name: 'Gaddi', threshold: COSTUME_GADDI_THRESHOLD, description: 'Shepherd cloak & staff', appleUnlockCost: CHAI_STALL_COSTUME_UNLOCK_COST },
  { id: 'lahauli', name: 'Lahauli', threshold: COSTUME_LAHAULI_THRESHOLD, description: 'Goatskin jacket', appleUnlockCost: CHAI_STALL_COSTUME_UNLOCK_COST },
  // Dev Sabha achievement unlock — not purchasable, granted when all 12 mohras are collected
  { id: 'kullu-raja', name: 'Kullu Raja', threshold: Infinity, description: 'All 12 devtas blessed you' },
];

function getAppleUnlocks(): CostumeId[] {
  const raw = localStorage.getItem(APPLE_UNLOCKS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const CostumeManager = {
  getUnlocked(): CostumeId[] {
    const best = ScoreManager.getBestScore();
    const byScore = COSTUMES.filter(c => best >= c.threshold).map(c => c.id);
    const byApples = getAppleUnlocks();
    const unlocked = new Set([...byScore, ...byApples]);
    if (allMohrasCollected()) unlocked.add('kullu-raja');
    return [...unlocked];
  },

  /** Spends wallet apples to unlock a costume that hasn't hit its score threshold yet */
  unlockWithApples(id: CostumeId): boolean {
    const costume = COSTUMES.find(c => c.id === id);
    if (!costume?.appleUnlockCost) return false;
    const alreadyUnlocked = this.getUnlocked().includes(id);
    if (alreadyUnlocked) return true;
    if (!ScoreManager.spendWalletApples(costume.appleUnlockCost)) return false;
    const unlocks = getAppleUnlocks();
    unlocks.push(id);
    localStorage.setItem(APPLE_UNLOCKS_KEY, JSON.stringify(unlocks));
    return true;
  },

  getSelected(): CostumeId {
    const stored = localStorage.getItem(COSTUME_KEY) as CostumeId | null;
    if (stored && this.getUnlocked().includes(stored)) return stored;
    return 'default';
  },

  setSelected(id: CostumeId): void {
    localStorage.setItem(COSTUME_KEY, id);
  },

  getTexturePrefix(id?: CostumeId): string {
    const costume = id || this.getSelected();
    return costume === 'default' ? 'runner' : `runner-${costume}`;
  },
};
