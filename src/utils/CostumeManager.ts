import { COSTUME_KINNAURI_THRESHOLD, COSTUME_GADDI_THRESHOLD, COSTUME_LAHAULI_THRESHOLD } from '../config';
import { ScoreManager } from './ScoreManager';

const COSTUME_KEY = 'hillrun-costume';

export type CostumeId = 'default' | 'kinnauri' | 'gaddi' | 'lahauli';

export interface CostumeDef {
  id: CostumeId;
  name: string;
  threshold: number;
  description: string;
}

export const COSTUMES: CostumeDef[] = [
  { id: 'default', name: 'Himachali', threshold: 0, description: 'Classic kurta & topi' },
  { id: 'kinnauri', name: 'Kinnauri', threshold: COSTUME_KINNAURI_THRESHOLD, description: 'Green cap & white shawl' },
  { id: 'gaddi', name: 'Gaddi', threshold: COSTUME_GADDI_THRESHOLD, description: 'Shepherd cloak & staff' },
  { id: 'lahauli', name: 'Lahauli', threshold: COSTUME_LAHAULI_THRESHOLD, description: 'Goatskin jacket' },
];

export const CostumeManager = {
  getUnlocked(): CostumeId[] {
    const best = ScoreManager.getBestScore();
    return COSTUMES.filter(c => best >= c.threshold).map(c => c.id);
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
