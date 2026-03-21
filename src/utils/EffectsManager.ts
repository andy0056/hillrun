import Phaser from 'phaser';
import { GAME_WIDTH, GROUND_Y } from '../config';
import { SoundGenerator } from './SoundGenerator';

export class EffectsManager {
  private scene: Phaser.Scene;
  private dustEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.setupDustEmitter();
  }

  private setupDustEmitter(): void {
    this.dustEmitter = this.scene.add.particles(0, 0, 'particle-dust', {
      speed: { min: 10, max: 30 },
      angle: { min: 160, max: 200 },
      lifespan: 200,
      scale: { start: 1, end: 0.3 },
      alpha: { start: 0.6, end: 0 },
      frequency: -1, // manual emission only
    });
    this.dustEmitter.setDepth(5);
  }

  /** Emit running dust at player's feet — call each frame when grounded */
  emitRunningDust(x: number): void {
    if (this.dustEmitter && Math.random() < 0.3) {
      this.dustEmitter.emitParticleAt(x, GROUND_Y - 2, 1);
    }
  }

  /** Burst of dust on jump */
  emitJumpBurst(x: number): void {
    if (this.dustEmitter) {
      this.dustEmitter.emitParticleAt(x, GROUND_Y - 2, 6);
    }
  }

  /** Sparkle burst at collectible position */
  emitCollectSparkle(x: number, y: number): void {
    const emitter = this.scene.add.particles(0, 0, 'particle-sparkle', {
      speed: { min: 30, max: 80 },
      angle: { min: 0, max: 360 },
      lifespan: 400,
      scale: { start: 1.2, end: 0 },
      alpha: { start: 1, end: 0 },
      quantity: 10,
      emitting: false,
    });
    emitter.setDepth(8);
    emitter.emitParticleAt(x, y, 10);
    this.scene.time.delayedCall(500, () => emitter.destroy());
  }

  /** Floating "+N" text at a position */
  showFloatingScore(x: number, y: number, value: number): void {
    const text = this.scene.add.text(x, y, `+${value}`, {
      fontSize: '14px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 2,
    }).setOrigin(0.5).setDepth(12);

    this.scene.tweens.add({
      targets: text,
      y: y - 30,
      alpha: 0,
      duration: 600,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });
  }

  /** "SPEED UP!" flash at screen center */
  showSpeedUp(): void {
    const text = this.scene.add.text(
      this.scene.cameras.main.centerX,
      this.scene.cameras.main.centerY - 20,
      'SPEED UP!',
      {
        fontSize: '22px',
        fontFamily: 'Arial Black, Arial',
        color: '#FF8C00',
        stroke: '#000000',
        strokeThickness: 3,
      }
    ).setOrigin(0.5).setDepth(15).setScale(0.5);

    this.scene.tweens.add({
      targets: text,
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0,
      duration: 800,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });

    this.scene.cameras.main.flash(300, 255, 165, 0, false);
  }

  /** Show zone name with dramatic entrance */
  showZoneName(name: string): void {
    const text = this.scene.add.text(
      this.scene.cameras.main.centerX,
      this.scene.cameras.main.centerY - 40,
      name,
      {
        fontSize: '20px',
        fontFamily: 'Arial Black, Arial',
        color: '#FFFFFF',
        stroke: '#2B5EA7',
        strokeThickness: 4,
      }
    ).setOrigin(0.5).setDepth(15).setScale(0.3).setAlpha(0);

    this.scene.tweens.add({
      targets: text,
      scaleX: 1.2,
      scaleY: 1.2,
      alpha: 1,
      duration: 500,
      ease: 'Back.easeOut',
      yoyo: true,
      hold: 1000,
      onComplete: () => text.destroy(),
    });
  }

  /** Nati dance celebration — dancers bob at bottom of screen */
  showNatiCelebration(): void {
    SoundGenerator.playDhol();

    const dancers: Phaser.GameObjects.Sprite[] = [];
    const count = 4;
    const spacing = 50;
    const startX = (GAME_WIDTH - (count - 1) * spacing) / 2;

    for (let i = 0; i < count; i++) {
      const dancer = this.scene.add.sprite(
        startX + i * spacing,
        GROUND_Y + 20,
        'nati-dancer-0'
      ).setDepth(6).setAlpha(0).setScale(0.8);
      dancers.push(dancer);

      // Create bobbing animation if not exists
      if (!this.scene.anims.exists('nati-dance')) {
        this.scene.anims.create({
          key: 'nati-dance',
          frames: [
            { key: 'nati-dancer-0' },
            { key: 'nati-dancer-1' },
          ],
          frameRate: 4,
          repeat: -1,
        });
      }

      // Stagger entrance
      this.scene.tweens.add({
        targets: dancer,
        alpha: 1,
        y: GROUND_Y + 10,
        delay: i * 100,
        duration: 300,
        ease: 'Back.easeOut',
        onStart: () => dancer.play('nati-dance'),
      });
    }

    // Fade out and destroy after 2.5 seconds
    this.scene.time.delayedCall(2500, () => {
      this.scene.tweens.add({
        targets: dancers,
        alpha: 0,
        duration: 400,
        onComplete: () => dancers.forEach(d => d.destroy()),
      });
    });
  }

  /** Screen shake on death */
  shakeScreen(): void {
    this.scene.cameras.main.shake(200, 0.01);
  }

  destroy(): void {
    this.dustEmitter?.destroy();
  }
}
