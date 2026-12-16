// The authored obstacle patterns of an endless run.
//
// `dt` is the time (seconds) after the pattern's first obstacle. It becomes a distance
// at the speed the run has when the pattern is laid, so the reaction window stays the
// same in seconds however fast the run has become. tests/patterns.test.ts checks that
// every pattern can be passed, with room to spare, at every speed it can appear at.
// (The daily road has its own frozen copy in sim/course.ts.)

export type PatternObstacle = 'pothole' | 'monkey' | 'cow' | 'yak' | 'landslide' | 'temple-bell';
export interface ChunkObstacleDef { type: PatternObstacle; dt: number; }
export interface ChunkDef { name: string; obstacles: ChunkObstacleDef[]; }

export const DOUBLE_CHUNKS: ChunkDef[] = [
  { name: 'PWD Special', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'pothole', dt: 0.5 }] },
  { name: 'Cattle Jam', obstacles: [{ type: 'cow', dt: 0 }, { type: 'yak', dt: 0.6 }] },
  { name: 'Bandar Bridge', obstacles: [{ type: 'monkey', dt: 0 }, { type: 'temple-bell', dt: 0.5 }] },
  { name: 'Double Landslide', obstacles: [{ type: 'landslide', dt: 0 }, { type: 'landslide', dt: 0.55 }] },
  { name: 'Bell then Beast', obstacles: [{ type: 'temple-bell', dt: 0 }, { type: 'cow', dt: 0.55 }] },
  { name: 'Pothole Pair', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'monkey', dt: 0.45 }] },
];

export const TRIPLE_CHUNKS: ChunkDef[] = [
  { name: 'Convoy', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'pothole', dt: 0.4 }, { type: 'pothole', dt: 0.8 }] },
  { name: 'Full Jam', obstacles: [{ type: 'cow', dt: 0 }, { type: 'pothole', dt: 0.45 }, { type: 'yak', dt: 0.9 }] },
  { name: 'Slide Sandwich', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'temple-bell', dt: 0.4 }, { type: 'pothole', dt: 0.8 }] },
  { name: 'Triple Threat', obstacles: [{ type: 'monkey', dt: 0 }, { type: 'landslide', dt: 0.4 }, { type: 'monkey', dt: 0.8 }] },
  { name: 'Bell Gauntlet', obstacles: [{ type: 'temple-bell', dt: 0 }, { type: 'pothole', dt: 0.45 }, { type: 'temple-bell', dt: 0.9 }] },
  { name: 'Chaos Convoy', obstacles: [{ type: 'landslide', dt: 0 }, { type: 'cow', dt: 0.5 }, { type: 'pothole', dt: 1.0 }] },
];
