import Phaser from 'phaser';
import { GAME_WIDTH, GROUND_Y, TEXT_RESOLUTION, ASSET_SCALE } from '../config';
import { SoundGenerator } from './SoundGenerator';

export class EffectsManager {
  private scene: Phaser.Scene;
  private dustEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private windStreakTimer: number = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.setupDustEmitter();
  }

  private setupDustEmitter(): void {
    const S = ASSET_SCALE;
    this.dustEmitter = this.scene.add.particles(0, 0, 'particle-dust', {
      speed: { min: 10, max: 30 },
      angle: { min: 160, max: 200 },
      lifespan: 200,
      scale: { start: 1 / S, end: 0.3 / S },
      alpha: { start: 0.6, end: 0 },
      frequency: -1,
    });
    this.dustEmitter.setDepth(5);
  }

  emitRunningDust(x: number, speed: number = 200): void {
    // More dust at higher speeds (30% at 200, 60% at 500)
    const chance = 0.3 + Math.min((speed - 200) / 300, 1) * 0.3;
    if (this.dustEmitter && Math.random() < chance) {
      this.dustEmitter.emitParticleAt(x, GROUND_Y - 2, speed > 400 ? 2 : 1);
    }
  }

  emitJumpBurst(x: number): void {
    if (this.dustEmitter) {
      this.dustEmitter.emitParticleAt(x, GROUND_Y - 2, 10);
    }
  }

  emitCollectSparkle(x: number, y: number): void {
    const S = ASSET_SCALE;
    const emitter = this.scene.add.particles(0, 0, 'particle-sparkle', {
      speed: { min: 30, max: 80 },
      angle: { min: 0, max: 360 },
      lifespan: 400,
      scale: { start: 1.2 / S, end: 0 },
      alpha: { start: 1, end: 0 },
      quantity: 10,
      emitting: false,
    });
    emitter.setDepth(8);
    emitter.emitParticleAt(x, y, 10);
    this.scene.time.delayedCall(500, () => emitter.destroy());
  }

  showFloatingScore(x: number, y: number, value: number): void {
    // A cost (the revive) arrives as a negative value and already carries its sign
    const text = this.scene.add.text(x, y, `${value >= 0 ? '+' : ''}${value}`, {
      fontSize: '14px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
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
        resolution: TEXT_RESOLUTION,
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
        resolution: TEXT_RESOLUTION,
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

  /** 500-point score celebration — gold flash, score text, sparkle ring, optional Nati dancers */
  showScoreCelebration(score: number): void {
    const cx = this.scene.cameras.main.centerX;
    const cy = this.scene.cameras.main.centerY;

    // Large gold score text
    const scoreText = this.scene.add.text(cx, cy, `${score}!`, {
      fontSize: '32px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFD700',
      stroke: '#8B0000',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(16).setScale(0.3).setAlpha(0);

    this.scene.tweens.add({
      targets: scoreText,
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 1,
      duration: 400,
      ease: 'Back.easeOut',
      yoyo: true,
      hold: 600,
      onComplete: () => scoreText.destroy(),
    });

    // Ring of sparkle particles expanding from center
    const S = ASSET_SCALE;
    const sparkleEmitter = this.scene.add.particles(0, 0, 'particle-sparkle', {
      speed: { min: 60, max: 120 },
      angle: { min: 0, max: 360 },
      lifespan: 600,
      scale: { start: 1.5 / S, end: 0 },
      alpha: { start: 1, end: 0 },
      quantity: 16,
      emitting: false,
    });
    sparkleEmitter.setDepth(15);
    sparkleEmitter.emitParticleAt(cx, cy, 16);
    this.scene.time.delayedCall(700, () => sparkleEmitter.destroy());

    // Gold camera flash
    this.scene.cameras.main.flash(400, 255, 215, 0, false);

    // At 1000-point multiples: show Nati dancers (shorter celebration)
    if (score % 1000 === 0) {
      this.showNatiCelebration(1500);
    }
  }

  /** Nati dance celebration — dancers bob at bottom of screen */
  showNatiCelebration(duration: number = 2500): void {
    SoundGenerator.playDhol();

    const S = ASSET_SCALE;
    const dancers: Phaser.GameObjects.Sprite[] = [];
    const count = 4;
    const spacing = 50;
    const startX = (GAME_WIDTH - (count - 1) * spacing) / 2;

    for (let i = 0; i < count; i++) {
      const dancer = this.scene.add.sprite(
        startX + i * spacing,
        GROUND_Y + 20,
        'nati-dancer-0'
      ).setDepth(6).setAlpha(0).setDisplaySize(16, 24);
      dancers.push(dancer);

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

    this.scene.time.delayedCall(duration, () => {
      this.scene.tweens.add({
        targets: dancers,
        alpha: 0,
        duration: 400,
        onComplete: () => dancers.forEach(d => d.destroy()),
      });
    });
  }

  /** Golden Monal catch effect — large gold burst + floating text */
  showGoldenMonalEffect(x: number, y: number): void {
    const S = ASSET_SCALE;
    // Large gold sparkle burst
    const sparkleEmitter = this.scene.add.particles(0, 0, 'particle-sparkle', {
      speed: { min: 80, max: 160 },
      angle: { min: 0, max: 360 },
      lifespan: 800,
      scale: { start: 2 / S, end: 0 },
      alpha: { start: 1, end: 0 },
      quantity: 30,
      emitting: false,
    });
    sparkleEmitter.setDepth(15);
    sparkleEmitter.emitParticleAt(x, y, 30);
    this.scene.time.delayedCall(900, () => sparkleEmitter.destroy());

    // Large floating text
    const text = this.scene.add.text(x, y, 'GOLDEN MONAL! +500', {
      fontSize: '16px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFD700',
      stroke: '#8B0000',
      strokeThickness: 3,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(16);

    this.scene.tweens.add({
      targets: text,
      y: y - 50,
      alpha: 0,
      scaleX: 1.3,
      scaleY: 1.3,
      duration: 1200,
      ease: 'Power2',
      onComplete: () => text.destroy(),
    });

    // Gold camera flash
    this.scene.cameras.main.flash(500, 255, 215, 0, false);
  }

  /** Power-up announcement text */
  showPowerUpText(name: string, color: string): void {
    const text = this.scene.add.text(
      this.scene.cameras.main.centerX,
      this.scene.cameras.main.centerY - 30,
      name,
      {
        fontSize: '18px',
        fontFamily: 'Arial Black, Arial',
        color: color,
        stroke: '#000000',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      }
    ).setOrigin(0.5).setDepth(15);

    this.scene.tweens.add({
      targets: text,
      alpha: 0,
      y: this.scene.cameras.main.centerY - 50,
      duration: 1000,
      onComplete: () => text.destroy(),
    });
  }

  /** Lightning crackle effect at obstacle position */
  emitLightningCrackle(x: number, y: number): void {
    const S = ASSET_SCALE;
    const emitter = this.scene.add.particles(0, 0, 'particle-sparkle', {
      speed: { min: 50, max: 120 },
      angle: { min: 0, max: 360 },
      lifespan: 300,
      scale: { start: 1.5 / S, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: 0xFFDD00,
      quantity: 8,
      emitting: false,
    });
    emitter.setDepth(8);
    emitter.emitParticleAt(x, y, 8);
    this.scene.time.delayedCall(400, () => emitter.destroy());

    this.scene.cameras.main.flash(100, 255, 255, 0, false);
  }

  /** Badge unlock toast notification */
  showBadgeToast(name: string, icon: string): void {
    const cx = this.scene.cameras.main.centerX;
    // Gold background strip
    const bg = this.scene.add.rectangle(cx, -30, 200, 28, 0xFFD700, 0.9)
      .setDepth(20);
    const text = this.scene.add.text(cx, -30, `${icon} ${name}`, {
      fontSize: '12px',
      fontFamily: 'Arial Black, Arial',
      color: '#333333',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(21);

    // Slide down
    this.scene.tweens.add({
      targets: [bg, text],
      y: 20,
      duration: 400,
      ease: 'Back.easeOut',
    });
    // Slide back up after 2s
    this.scene.time.delayedCall(2500, () => {
      this.scene.tweens.add({
        targets: [bg, text],
        y: -30,
        duration: 300,
        ease: 'Power2',
        onComplete: () => { bg.destroy(); text.destroy(); },
      });
    });
  }

  /** Combo break puff — shows when combo resets */
  showComboBreak(x: number, y: number): void {
    const puff = this.scene.add.text(x, y, '\u{1F4A8}', {
      fontSize: '16px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(12).setAlpha(0.8);

    this.scene.tweens.add({
      targets: puff,
      y: y - 20,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 500,
      ease: 'Power2',
      onComplete: () => puff.destroy(),
    });
  }

  /** Milestone encouragement text — brief, center-screen, fades out */
  showMilestoneText(message: string): void {
    const text = this.scene.add.text(
      this.scene.cameras.main.centerX,
      this.scene.cameras.main.centerY - 60,
      message,
      {
        fontSize: '18px',
        fontFamily: 'Arial Black, Arial',
        color: '#FFFFFF',
        stroke: '#2B5EA7',
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      }
    ).setOrigin(0.5).setDepth(15).setScale(0.5).setAlpha(0);

    this.scene.tweens.add({
      targets: text,
      scaleX: 1.2,
      scaleY: 1.2,
      alpha: 1,
      duration: 400,
      ease: 'Back.easeOut',
      yoyo: true,
      hold: 800,
      onComplete: () => text.destroy(),
    });
  }

  /** Wind streaks — horizontal white lines at high speed */
  updateWindStreaks(speed: number, delta: number): void {
    if (speed < 300) return;
    this.windStreakTimer -= delta;
    if (this.windStreakTimer > 0) return;

    const freq = 1000 - ((speed - 300) / 200) * 666;
    this.windStreakTimer = Math.max(freq, 333);

    const y = 50 + Math.random() * (GROUND_Y - 100);
    const length = 20 + Math.random() * 20;
    const streak = this.scene.add.rectangle(
      GAME_WIDTH + 10, y, length, 2, 0xFFFFFF, 0.4
    ).setDepth(11).setOrigin(0, 0.5);

    this.scene.tweens.add({
      targets: streak,
      x: -50,
      alpha: 0,
      duration: 300 + Math.random() * 200,
      ease: 'Linear',
      onComplete: () => streak.destroy(),
    });
  }

  /** Death impact — colored debris flying outward */
  emitDeathDebris(x: number, y: number): void {
    const colors = [0xFF4444, 0xFF8800, 0xFFDD00, 0xFFFFFF];
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10;
      const speed = 80 + Math.random() * 100;
      const size = 3 + Math.random() * 4;
      const color = colors[Math.floor(Math.random() * colors.length)];
      const debris = this.scene.add.rectangle(x, y, size, size, color, 1).setDepth(8);
      this.scene.tweens.add({
        targets: debris,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        scaleX: 0.3,
        scaleY: 0.3,
        duration: 400 + Math.random() * 200,
        ease: 'Power2',
        onComplete: () => debris.destroy(),
      });
    }
  }

  /** Sparkle trail from collectible to score text */
  emitSparkleTrail(fromX: number, fromY: number, toX: number, toY: number): void {
    const S = ASSET_SCALE;
    const count = 5;
    for (let i = 0; i < count; i++) {
      this.scene.time.delayedCall(i * 40, () => {
        const progress = i / count;
        const px = fromX + (toX - fromX) * progress;
        const py = fromY + (toY - fromY) * progress;
        const sparkle = this.scene.add.particles(0, 0, 'particle-sparkle', {
          speed: 0,
          lifespan: 300,
          scale: { start: 0.8 / S, end: 0 },
          alpha: { start: 0.8, end: 0 },
          quantity: 1,
          emitting: false,
        });
        sparkle.setDepth(12);
        sparkle.emitParticleAt(px, py, 1);
        this.scene.time.delayedCall(400, () => sparkle.destroy());
      });
    }
  }

  /** Speech bubble — small rounded box with text that floats up and fades */
  showSpeechBubble(x: number, y: number, message: string, color: string = '#FFFFFF'): void {
    // Text first to measure width
    const text = this.scene.add.text(x, y, message, {
      fontSize: '11px',
      fontFamily: 'Arial Black, Arial',
      color: color,
      resolution: TEXT_RESOLUTION,
      padding: { x: 2, y: 1 },
    }).setOrigin(0.5).setDepth(14).setAlpha(0);

    // Rounded background bubble
    const tw = text.width + 12;
    const th = text.height + 8;
    const bg = this.scene.add.rectangle(x, y, tw, th, 0x000000, 0.65)
      .setDepth(13).setAlpha(0);

    // Tiny tail triangle pointing down-left
    const tail = this.scene.add.triangle(
      x - tw / 4, y + th / 2,
      0, 0, 8, 0, 4, 6,
      0x000000, 0.65
    ).setDepth(13).setAlpha(0);

    // Pop in
    this.scene.tweens.add({
      targets: [bg, tail, text],
      alpha: 1,
      scaleX: { from: 0.5, to: 1 },
      scaleY: { from: 0.5, to: 1 },
      duration: 200,
      ease: 'Back.easeOut',
    });

    // Float up and fade out
    this.scene.tweens.add({
      targets: [bg, tail, text],
      y: y - 25,
      alpha: 0,
      delay: 1200,
      duration: 500,
      ease: 'Power2',
      onComplete: () => {
        bg.destroy();
        tail.destroy();
        text.destroy();
      },
    });
  }

  /** Freeze-frame death caption — large text with dark bg at collision point */
  showDeathCaption(x: number, y: number, caption: string): { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text } {
    const captionText = this.scene.add.text(x, y - 40, caption, {
      fontSize: '14px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 3,
      resolution: TEXT_RESOLUTION,
      align: 'center',
      wordWrap: { width: 200 },
    }).setOrigin(0.5).setDepth(25).setAlpha(0);

    const tw = captionText.width + 20;
    const th = captionText.height + 12;
    const captionBg = this.scene.add.rectangle(x, y - 40, tw, th, 0x000000, 0.8)
      .setDepth(24).setAlpha(0);

    // Dramatic pop-in
    this.scene.tweens.add({
      targets: [captionBg, captionText],
      alpha: 1,
      scaleX: { from: 0.3, to: 1 },
      scaleY: { from: 0.3, to: 1 },
      duration: 300,
      ease: 'Back.easeOut',
    });

    return { bg: captionBg, text: captionText };
  }

  /** Large death explosion burst — bigger than regular debris */
  emitDeathExplosion(x: number, y: number): void {
    const S = ASSET_SCALE;
    const colors = [0xFF4444, 0xFF8800, 0xFFDD00, 0xFFFFFF, 0xFF6666];
    const emitter = this.scene.add.particles(0, 0, 'particle-sparkle', {
      speed: { min: 100, max: 200 },
      angle: { min: 0, max: 360 },
      lifespan: 800,
      scale: { start: 2 / S, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: colors,
      quantity: 25,
      emitting: false,
    });
    emitter.setDepth(20);
    emitter.emitParticleAt(x, y, 25);
    this.scene.time.delayedCall(900, () => emitter.destroy());
  }

  /** Daily challenge completion toast */
  showChallengeComplete(devta: string): void {
    const cx = this.scene.cameras.main.centerX;
    const cy = this.scene.cameras.main.centerY - 80;

    const bg = this.scene.add.rectangle(cx, cy, 260, 40, 0xFFD700, 0.9).setDepth(22);
    const text = this.scene.add.text(cx, cy, `\u{1F64F} ${devta}'s Blessing! \u2728`, {
      fontSize: '14px',
      fontFamily: 'Arial Black, Arial',
      color: '#333333',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(23);

    // Golden burst
    this.scene.cameras.main.flash(400, 255, 215, 0, false);

    // Scale pulse
    this.scene.tweens.add({
      targets: [bg, text],
      scaleX: 1.1,
      scaleY: 1.1,
      duration: 300,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
    });

    // Fade away
    this.scene.time.delayedCall(3000, () => {
      this.scene.tweens.add({
        targets: [bg, text],
        alpha: 0,
        duration: 400,
        onComplete: () => { bg.destroy(); text.destroy(); },
      });
    });
  }

  shakeScreen(): void {
    this.scene.cameras.main.shake(200, 0.01);
  }

  /**
   * Dev Sabha: all 12 aashirwad received. A mela celebration and nothing more:
   * dhol, nati dancers and a sparkle shower, with no rath, palanquin or other
   * deity imagery and no festival named, because the Sabha's devtas come from
   * several districts and traditions. (The method name predates that decision.)
   */
  showRathParade(layout?: { bannerY: number; dancersY: number }): void {
    // Defaults suit a run in progress: dancers on the road, banner above centre
    const dancersY = layout?.dancersY ?? GROUND_Y + 8;
    const bannerY = layout?.bannerY ?? this.scene.cameras.main.centerY - 60;
    this.shakeScreen();
    this.scene.cameras.main.flash(500, 255, 215, 0, false);

    const dholTimer = this.scene.time.addEvent({
      delay: 300,
      repeat: 7,
      callback: () => SoundGenerator.playDhol(),
    });

    const S = ASSET_SCALE;
    const dancers: Phaser.GameObjects.Sprite[] = [];
    const count = 6;
    const spacing = 44;
    const startX = (GAME_WIDTH - (count - 1) * spacing) / 2;
    for (let i = 0; i < count; i++) {
      const dancer = this.scene.add.sprite(startX + i * spacing, dancersY + 12, 'nati-dancer-0')
        .setDepth(24).setAlpha(0).setDisplaySize(18, 26);
      dancers.push(dancer);
      if (!this.scene.anims.exists('nati-dance')) {
        this.scene.anims.create({
          key: 'nati-dance',
          frames: [{ key: 'nati-dancer-0' }, { key: 'nati-dancer-1' }],
          frameRate: 4,
          repeat: -1,
        });
      }
      this.scene.tweens.add({
        targets: dancer,
        alpha: 1,
        y: dancersY,
        delay: i * 80,
        duration: 300,
        ease: 'Back.easeOut',
        onStart: () => dancer.play('nati-dance'),
      });
    }

    const sparkleEmitter = this.scene.add.particles(0, 0, 'particle-sparkle', {
      x: { min: 0, max: GAME_WIDTH },
      y: -10,
      speedY: { min: 40, max: 90 },
      speedX: { min: -20, max: 20 },
      lifespan: 2000,
      scale: { start: 1.5 / S, end: 0 },
      alpha: { start: 1, end: 0 },
      quantity: 2,
      frequency: 80,
      emitting: true,
    }).setDepth(23);

    const cx = this.scene.cameras.main.centerX;
    const cy = bannerY;
    const bg = this.scene.add.rectangle(cx, cy, 300, 56, 0xFFD700, 0.92).setDepth(25);
    const text = this.scene.add.text(cx, cy, '\u{1F389} DEV SABHA UTSAV!\nSabka aashirwad mila! \u{1F64F}', {
      fontSize: '15px',
      fontFamily: 'Arial Black, Arial',
      color: '#333333',
      align: 'center',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(26);

    this.scene.tweens.add({
      targets: [bg, text],
      scaleX: 1.08,
      scaleY: 1.08,
      duration: 400,
      yoyo: true,
      repeat: 4,
      ease: 'Sine.easeInOut',
    });

    this.scene.time.delayedCall(3200, () => {
      dholTimer.destroy();
      sparkleEmitter.destroy();
      this.scene.tweens.add({
        targets: [...dancers, bg, text],
        alpha: 0,
        duration: 500,
        onComplete: () => { dancers.forEach(d => d.destroy()); bg.destroy(); text.destroy(); },
      });
    });
  }

  destroy(): void {
    this.dustEmitter?.destroy();
  }
}
