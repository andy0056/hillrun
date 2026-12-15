import { RENDER_SCALE, RENDER_1X_KEY } from '../config';
import { storage } from './SafeStorage';

const WARMUP_MS = 3000;   // skip the start of a run (texture uploads, first spawns)
const WINDOW_MS = 8000;   // then measure this long
const MIN_FPS = 40;       // below this on average, the 2x canvas costs too much
const GAP_MS = 250;       // a longer frame means a pause or a hidden tab: start over

/**
 * Watches the frame rate early in a run. If a 2x canvas cannot hold MIN_FPS, it saves a
 * flag so the next launch renders at 1x (config.ts reads it). Never changes this session.
 */
export class FrameProbe {
  private done = RENDER_SCALE <= 1 || storage.getItem(RENDER_1X_KEY) === '1';
  private start = 0;
  private last = 0;
  private frames = 0;

  /** Call once per update while the run is live; runTimeMs is the run's own clock */
  tick(runTimeMs: number): void {
    if (this.done || runTimeMs < WARMUP_MS) return;
    const now = performance.now();
    if (this.start === 0 || now - this.last > GAP_MS) {
      this.start = now;
      this.frames = 0;
    } else {
      this.frames++;
    }
    this.last = now;
    const elapsed = now - this.start;
    if (elapsed >= WINDOW_MS) {
      this.done = true;
      const fps = this.frames / (elapsed / 1000);
      if (fps < MIN_FPS) storage.setItem(RENDER_1X_KEY, '1');
    }
  }
}
