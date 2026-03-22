import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, DAY_PHASE_END, GOLDEN_HOUR_END } from '../config';

export class DayCycleManager {
  private scene: Phaser.Scene;
  private tintOverlay: Phaser.GameObjects.Rectangle;
  private starEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private elapsedTime: number = 0;
  private currentPhase: 'day' | 'golden' | 'night' = 'day';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    // Overlay sits between sky and mountains
    this.tintOverlay = scene.add.rectangle(
      GAME_WIDTH / 2, GAME_HEIGHT / 2,
      GAME_WIDTH, GAME_HEIGHT,
      0xFF8C00, 0
    ).setDepth(-4.5);
  }

  update(delta: number): void {
    this.elapsedTime += delta;

    if (this.elapsedTime < DAY_PHASE_END) {
      // Day — no change
      return;
    }

    if (this.elapsedTime < GOLDEN_HOUR_END) {
      // Golden hour transition
      if (this.currentPhase !== 'golden') {
        this.currentPhase = 'golden';
        this.tintOverlay.setFillStyle(0xFF8C00);
        this.scene.tweens.add({
          targets: this.tintOverlay,
          alpha: 0.15,
          duration: (GOLDEN_HOUR_END - DAY_PHASE_END),
          ease: 'Linear',
        });
      }
    } else {
      // Night transition
      if (this.currentPhase !== 'night') {
        this.currentPhase = 'night';
        this.scene.tweens.killTweensOf(this.tintOverlay);
        this.tintOverlay.setFillStyle(0x1A0A3E);
        this.scene.tweens.add({
          targets: this.tintOverlay,
          alpha: 0.3,
          duration: 10000,
          ease: 'Linear',
        });
        this.startStars();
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
