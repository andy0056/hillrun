import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, DAY_PHASE_END, GOLDEN_HOUR_END } from '../config';
import { SoundGenerator } from './SoundGenerator';

export type DayPhase = 'day' | 'golden' | 'night';

export class DayCycleManager {
  private scene: Phaser.Scene;
  private tintOverlay: Phaser.GameObjects.Rectangle;
  private starEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private elapsedTime: number = 0;
  private _currentPhase: DayPhase = 'day';
  private _progress: number = 0; // 0-1 within current phase

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    // Overlay sits between sky and mountains
    this.tintOverlay = scene.add.rectangle(
      GAME_WIDTH / 2, GAME_HEIGHT / 2,
      GAME_WIDTH, GAME_HEIGHT,
      0xFF8C00, 0
    ).setDepth(-4.5);
  }

  get currentPhase(): DayPhase { return this._currentPhase; }
  get progress(): number { return this._progress; }

  update(delta: number): void {
    this.elapsedTime += delta;

    if (this.elapsedTime < DAY_PHASE_END) {
      // Day — no change
      this._currentPhase = 'day';
      this._progress = this.elapsedTime / DAY_PHASE_END;
      return;
    }

    if (this.elapsedTime < GOLDEN_HOUR_END) {
      // Golden hour transition
      this._progress = (this.elapsedTime - DAY_PHASE_END) / (GOLDEN_HOUR_END - DAY_PHASE_END);
      if (this._currentPhase !== 'golden') {
        this._currentPhase = 'golden';
        this.tintOverlay.setFillStyle(0xFF8C00);
        this.scene.tweens.add({
          targets: this.tintOverlay,
          alpha: 0.15,
          duration: (GOLDEN_HOUR_END - DAY_PHASE_END),
          ease: 'Linear',
        });
        SoundGenerator.updateAmbiencePhase('golden');
      }
    } else {
      // Night transition
      this._progress = Math.min(1, (this.elapsedTime - GOLDEN_HOUR_END) / 10000);
      if (this._currentPhase !== 'night') {
        this._currentPhase = 'night';
        this.scene.tweens.killTweensOf(this.tintOverlay);
        this.tintOverlay.setFillStyle(0x1A0A3E);
        this.scene.tweens.add({
          targets: this.tintOverlay,
          alpha: 0.3,
          duration: 10000,
          ease: 'Linear',
        });
        this.startStars();
        SoundGenerator.updateAmbiencePhase('night');
      }
    }
  }

  /** Get sky tint color for current phase (used by ParallaxBackground) */
  getSkyTint(): number {
    switch (this._currentPhase) {
      case 'day': return 0xFFFFFF; // no tint
      case 'golden': {
        // Interpolate from white to warm amber
        const r = Math.round(255 + (255 - 255) * this._progress);
        const g = Math.round(255 + (180 - 255) * this._progress);
        const b = Math.round(255 + (120 - 255) * this._progress);
        return (r << 16) | (g << 8) | b;
      }
      case 'night': {
        // Interpolate from current to deep blue
        const r = Math.round(255 - 200 * this._progress);
        const g = Math.round(255 - 220 * this._progress);
        const b = Math.round(255 - 150 * this._progress);
        return (r << 16) | (g << 8) | b;
      }
    }
  }

  private startStars(): void {
    this.starEmitter = this.scene.add.particles(0, 0, 'particle-star', {
      x: { min: 0, max: GAME_WIDTH },
      y: { min: 0, max: GAME_HEIGHT * 0.4 },
      lifespan: 8000,
      scale: { start: 0.5, end: 0.5 },
      alpha: { start: 0.2, end: 0.8, ease: 'Sine.easeInOut' },
      frequency: 500,
      quantity: 1,
      speed: 0,
    });
    this.starEmitter.setDepth(-4.4);
  }

  destroy(): void {
    this.tintOverlay?.destroy();
    this.starEmitter?.destroy();
  }
}
