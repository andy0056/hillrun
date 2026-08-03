import { ChunkDef, DOUBLE_CHUNKS, TRIPLE_CHUNKS } from '../config';

// Pahadi Road Director — replaces the flat single-obstacle metronome with
// escalating waves. Elapsed time is fed via per-frame delta (not Date.now()),
// so it doesn't advance while the revive prompt has the game paused.
const PRESSURE_DURATION = 9000; // ms of active spawning
const BREATHER_DURATION = 3000; // ms with zero obstacles
const TIER1_TIME = 20000;       // ms — doubles unlock
const TIER2_TIME = 45000;       // ms — triples unlock

export type DirectorPhase = 'pressure' | 'breather';

export class RoadDirector {
  private elapsed = 0;
  private phase: DirectorPhase = 'pressure';
  private phaseTimer = PRESSURE_DURATION;

  update(delta: number): void {
    this.elapsed += delta;
    this.phaseTimer -= delta;
    if (this.phaseTimer <= 0) {
      if (this.phase === 'pressure') {
        this.phase = 'breather';
        this.phaseTimer = BREATHER_DURATION;
      } else {
        this.phase = 'pressure';
        this.phaseTimer = PRESSURE_DURATION;
      }
    }
  }

  get isBreather(): boolean {
    return this.phase === 'breather';
  }

  get tier(): number {
    if (this.elapsed < TIER1_TIME) return 0;
    if (this.elapsed < TIER2_TIME) return 1;
    return 2;
  }

  /** Decides what the next pressure-phase spawn should be: a chunk, or null for a single obstacle */
  pickChunk(): ChunkDef | null {
    const tier = this.tier;
    if (tier === 0) return null;
    const roll = Math.random();
    if (tier === 1) {
      return roll < 0.55 ? pick(DOUBLE_CHUNKS) : null;
    }
    // tier 2: triples and doubles both in play
    if (roll < 0.35) return pick(TRIPLE_CHUNKS);
    if (roll < 0.7) return pick(DOUBLE_CHUNKS);
    return null;
  }
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
