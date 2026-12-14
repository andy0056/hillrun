import { COSTUME_KINNAURI_THRESHOLD, COSTUME_GADDI_THRESHOLD, COSTUME_LAHAULI_THRESHOLD, CHAI_STALL_COSTUME_UNLOCK_COST } from '../config';
import { ScoreManager } from './ScoreManager';
import { allMohrasCollected } from './DailyChallenge';
import { storage } from './SafeStorage';

const COSTUME_KEY = 'hillrun-costume';
const APPLE_UNLOCKS_KEY = 'hillrun-apple-unlocks';

export type CostumeId = 'default' | 'kinnauri' | 'gaddi' | 'lahauli' | 'nati';

export interface CostumeDef {
  id: CostumeId;
  name: string;
  threshold: number;
  description: string;
  /** Alternate unlock path — spend wallet apples instead of hitting the score threshold */
  appleUnlockCost?: number;
}

/** The costume granted for completing the Dev Sabha (all 12 mohras) — never purchasable */
export const DEV_SABHA_COSTUME_ID: CostumeId = 'nati';

export const COSTUMES: CostumeDef[] = [
  { id: 'default', name: 'Himachali', threshold: 0, description: 'Classic kurta & topi' },
  { id: 'kinnauri', name: 'Kinnauri', threshold: COSTUME_KINNAURI_THRESHOLD, description: 'Green-band cap & patterned shawl', appleUnlockCost: CHAI_STALL_COSTUME_UNLOCK_COST },
  { id: 'gaddi', name: 'Gaddi', threshold: COSTUME_GADDI_THRESHOLD, description: 'White chola, black dora & staff', appleUnlockCost: CHAI_STALL_COSTUME_UNLOCK_COST },
  { id: 'lahauli', name: 'Lahauli', threshold: COSTUME_LAHAULI_THRESHOLD, description: 'Maroon woollen gown & fur cap', appleUnlockCost: CHAI_STALL_COSTUME_UNLOCK_COST },
  // Dev Sabha achievement unlock — not purchasable, granted when all 12 mohras are collected
  { id: DEV_SABHA_COSTUME_ID, name: 'Nati Dancer', threshold: Infinity, description: 'Dev Sabha complete: festive Kullvi dress' },
];

// Costume ids that were renamed. Saved data may still hold the old id.
const RENAMED_IDS: ReadonlyMap<string, CostumeId> = new Map<string, CostumeId>([['kullu-raja', 'nati']]);

function currentId(id: string): string {
  return RENAMED_IDS.get(id) ?? id;
}

// Storage can be blocked (private mode, embedded webviews) or full. SafeStorage
// then keeps the value in memory, so a costume bought or picked in this visit is
// still worn for the rest of it, in step with the wallet that paid for it.
function readStored(key: string): string | null {
  return storage.getItem(key);
}

function writeStored(key: string, value: string): void {
  storage.setItem(key, value);
}

// ScoreManager and DailyChallenge read storage as well. If that fails, costumes take the
// safe answer instead of throwing into the scene that asked.
function guarded<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

function getAppleUnlocks(): CostumeId[] {
  const raw = readStored(APPLE_UNLOCKS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string').map(id => currentId(id) as CostumeId);
  } catch {
    return [];
  }
}

/** Rewrites saved data that still uses a renamed costume id, so a selection or purchase is never lost */
function migrateRenamedIds(): void {
  const selected = readStored(COSTUME_KEY);
  if (selected && currentId(selected) !== selected) {
    writeStored(COSTUME_KEY, currentId(selected));
  }
  const rawUnlocks = readStored(APPLE_UNLOCKS_KEY);
  if (rawUnlocks && [...RENAMED_IDS.keys()].some(oldId => rawUnlocks.includes(oldId))) {
    // getAppleUnlocks already maps old ids to new ones
    writeStored(APPLE_UNLOCKS_KEY, JSON.stringify([...new Set(getAppleUnlocks())]));
  }
}
migrateRenamedIds();

export const CostumeManager = {
  getUnlocked(): CostumeId[] {
    const best = guarded(() => ScoreManager.getBestScore(), 0);
    const byScore = COSTUMES.filter(c => best >= c.threshold).map(c => c.id);
    const byApples = getAppleUnlocks();
    const unlocked = new Set([...byScore, ...byApples]);
    if (guarded(allMohrasCollected, false)) unlocked.add(DEV_SABHA_COSTUME_ID);
    return [...unlocked];
  },

  /** Spends wallet apples to unlock a costume that hasn't hit its score threshold yet */
  unlockWithApples(id: CostumeId): boolean {
    const costume = COSTUMES.find(c => c.id === id);
    const cost = costume?.appleUnlockCost;
    if (!cost) return false;
    const alreadyUnlocked = this.getUnlocked().includes(id);
    if (alreadyUnlocked) return true;
    if (!guarded(() => ScoreManager.spendWalletApples(cost), false)) return false;
    const unlocks = getAppleUnlocks();
    unlocks.push(id);
    writeStored(APPLE_UNLOCKS_KEY, JSON.stringify(unlocks));
    return true;
  },

  getSelected(): CostumeId {
    const raw = readStored(COSTUME_KEY);
    const stored = raw ? (currentId(raw) as CostumeId) : null;
    if (stored && this.getUnlocked().includes(stored)) return stored;
    return 'default';
  },

  setSelected(id: CostumeId): void {
    writeStored(COSTUME_KEY, id);
  },

  getTexturePrefix(id?: CostumeId): string {
    const costume = id || this.getSelected();
    return costume === 'default' ? 'runner' : `runner-${costume}`;
  },
};
