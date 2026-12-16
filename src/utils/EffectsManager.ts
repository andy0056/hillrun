import Phaser from 'phaser';
import { RENDER_SCALE, GAME_WIDTH, GAME_HEIGHT, GROUND_Y, TEXT_RESOLUTION, ASSET_SCALE, FONT_DISPLAY } from '../config';
import type { Obstacle } from '../objects/Obstacle';
import { SoundGenerator } from './SoundGenerator';
import { screenWash, prefersReducedMotion } from './ScreenWash';

// ─── Messages ───
// Only one thing to read is ever on screen. Announcements share one place near the top;
// a more important one takes it over, a less important one is simply left out. Teaching
// hints (GameScene) outrank them all, and speech bubbles only fill the quiet moments.

export type AnnounceKind = 'cheer' | 'name' | 'valley' | 'record' | 'blessing';

interface AnnounceStyle { rank: number; size: number; color: string; stroke: string; strokeWidth: number; holdMs: number }

const ANNOUNCE: Record<AnnounceKind, AnnounceStyle> = {
  cheer: { rank: 1, size: 22, color: '#FFFFFF', stroke: '#2B5EA7', strokeWidth: 4, holdMs: 800 },
  name: { rank: 2, size: 22, color: '#FFFFFF', stroke: '#1B2A41', strokeWidth: 4, holdMs: 1000 },
  // Entered once a run, so it waits for its turn where a power-up's name does not
  valley: { rank: 3, size: 22, color: '#FFFFFF', stroke: '#1B2A41', strokeWidth: 4, holdMs: 1000 },
  record: { rank: 3, size: 22, color: '#FFD700', stroke: '#6B1A1A', strokeWidth: 4, holdMs: 1200 },
  blessing: { rank: 4, size: 15, color: '#333333', stroke: '#333333', strokeWidth: 0, holdMs: 2200 },
};
// Good news of this rank waits for its turn instead of being left out: long enough for
// the longest message (the blessing, 2.7 s) and one more to go first
const WAITS_FROM_RANK = 3;
const WAIT_MS = 4500;
// Taken off the screen sooner than this, it has not been read: it gets another turn
const READ_MS = 700;

// Above the highest point a double jump reaches (the runner's head at y 316), so
// nothing to read ever covers the runner or the road
const MESSAGE_Y = 232;
const BUBBLE_Y = 296;
const BUBBLE_SHOW_MS = 1700;
const BUBBLE_GAP_MS = 2500;

// Where the celebration dancers stand: the front of the picture, off the road
const DANCERS_Y = 600;

interface Message { text: string; kind: AnnounceKind; color?: string }

export class EffectsManager {
  private scene: Phaser.Scene;
  private dustEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private windStreakTimer: number = 0;

  // Counts only while the run is moving (see updateMessages)
  private messageClock = 0;
  private hintUp = false;
  private messagesClosed = false;
  private showing: { message: Message; since: number; parts: Phaser.GameObjects.Components.Transform[] } | null = null;
  // In the order they are to be shown
  private waiting: Array<Message & { until: number }> = [];
  private bubble: Phaser.GameObjects.GameObject[] | null = null;
  private nextBubbleAt = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.setupDustEmitter();
  }

  /** Every frame of a run. `hintUp`: a teaching hint is on screen. */
  updateMessages(delta: number, hintUp: boolean): void {
    this.messageClock += delta;
    this.hintUp = hintUp;
    if (hintUp) {
      this.clearAnnouncement();
      this.clearBubble();
    }
    if (!this.waiting.length) return;
    this.waiting = this.waiting.filter(m => this.messageClock <= m.until);
    if (hintUp || this.showing) return;
    const next = this.waiting.shift();
    if (next) this.showAnnouncement(next.text, next.kind, next.color);
  }

  announce(text: string, kind: AnnounceKind, color?: string): void {
    if (this.messagesClosed) return;
    const { rank } = ANNOUNCE[kind];
    const cut = this.showing;
    if (!this.hintUp && (!cut || rank > ANNOUNCE[cut.message.kind].rank)) {
      this.showAnnouncement(text, kind, color);
      if (cut && this.messageClock - cut.since < READ_MS) this.wait(cut.message);
    } else {
      this.wait({ text, kind, color });
    }
  }

  private wait(message: Message): void {
    const { rank } = ANNOUNCE[message.kind];
    if (rank < WAITS_FROM_RANK) return;
    this.waiting.push({ ...message, until: this.messageClock + WAIT_MS });
    // sort() keeps messages of the same rank in the order they came
    this.waiting.sort((a, b) => ANNOUNCE[b.kind].rank - ANNOUNCE[a.kind].rank);
  }

  private showAnnouncement(message: string, kind: AnnounceKind, color?: string): void {
    this.clearAnnouncement();
    this.clearBubble();
    const style = ANNOUNCE[kind];
    const text = this.scene.add.text(GAME_WIDTH / 2, MESSAGE_Y, message, {
      fontSize: `${style.size}px`,
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: color ?? style.color,
      stroke: style.stroke,
      strokeThickness: style.strokeWidth,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(16);
    const fit = Math.min(1, (GAME_WIDTH - 24) / text.width);
    const parts: Array<Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle> = [text];
    if (kind === 'blessing') {
      parts.push(this.scene.add.rectangle(GAME_WIDTH / 2, MESSAGE_Y, text.width + 28, 40, 0xFFD700, 0.92).setDepth(15));
    }

    const shown = { message: { text: message, kind, color }, since: this.messageClock, parts };
    this.showing = shown;
    parts.forEach(part => part.setAlpha(0).setScale(fit * 0.6));
    this.scene.tweens.add({ targets: parts, alpha: 1, scale: fit, duration: 250, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: parts,
      alpha: 0,
      delay: 250 + style.holdMs,
      duration: 250,
      onComplete: () => { if (this.showing === shown) this.clearAnnouncement(); },
    });
  }

  private clearAnnouncement(): void {
    const parts = this.showing?.parts as Phaser.GameObjects.GameObject[] | undefined;
    this.showing = null;
    if (!parts) return;
    this.scene.tweens.killTweensOf(parts);
    parts.forEach(part => part.destroy());
  }

  private clearBubble(): void {
    const parts = this.bubble;
    this.bubble = null;
    if (!parts) return;
    this.scene.tweens.killTweensOf(parts);
    parts.forEach(part => part.destroy());
  }

  /** The run is over: takes every message down and shows no more. */
  closeMessages(): void {
    this.messagesClosed = true;
    this.clearMessages();
  }

  /** Takes every message down; the run goes on. */
  clearMessages(): void {
    this.waiting = [];
    this.clearAnnouncement();
    this.clearBubble();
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
      fontFamily: FONT_DISPLAY, fontStyle: '900',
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

  /** A sparkle ring and a soft glow for every 500 points, with dancers at every 1000.
   *  The words that go with it are an announcement. */
  celebrateScore(score: number): void {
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
    sparkleEmitter.emitParticleAt(GAME_WIDTH / 2, MESSAGE_Y, 16);
    this.scene.time.delayedCall(700, () => sparkleEmitter.destroy());

    screenWash(this.scene, 0xFFE08A, 'soft', 500);

    if (score % 1000 === 0) {
      this.showNatiCelebration(1500);
    }
  }

  /** Nati dance celebration — dancers in the front of the picture, well below the road:
   *  standing on it they look like something to jump over. */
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
        DANCERS_Y + 10,
        'nati-dancer-0'
      ).setDepth(6).setAlpha(0).setDisplaySize(24, 36);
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
        y: DANCERS_Y,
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

  /** Golden Monal catch effect — large gold burst and its announcement */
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

    this.announce('GOLDEN MONAL! +500', 'record');

    // Gold glow
    screenWash(this.scene, 0xFFE08A, 'soft', 550);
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

    screenWash(this.scene, 0xFFF3A0, 'faint', 250);
  }

  /** Badge unlock toast notification */
  showBadgeToast(name: string, icon: string): void {
    const cx = GAME_WIDTH / 2;
    // Gold background strip
    const bg = this.scene.add.rectangle(cx, -30, 200, 28, 0xFFD700, 0.9)
      .setDepth(20);
    const text = this.scene.add.text(cx, -30, `${icon} ${name}`, {
      fontSize: '12px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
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

  /** A bubble may come up: nothing else to read, and the last one was a while ago */
  get canShowBubble(): boolean {
    return !this.messagesClosed && !this.hintUp && !this.showing && !this.waiting.length && !this.bubble
      && this.messageClock >= this.nextBubbleAt;
  }

  /** Speech bubble above the runner, over the top of their highest jump. */
  showSpeechBubble(runnerX: number, message: string, color: string = '#FFFFFF'): void {
    this.clearBubble();
    this.nextBubbleAt = this.messageClock + BUBBLE_SHOW_MS + BUBBLE_GAP_MS;

    // Text first to measure width
    const text = this.scene.add.text(0, BUBBLE_Y, message, {
      fontSize: '12px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: color,
      resolution: TEXT_RESOLUTION,
      padding: { x: 2, y: 1 },
    }).setOrigin(0.5).setDepth(14);

    const tw = text.width + 14;
    const th = text.height + 8;
    // As near the runner as it can be with all of it on screen
    const x = Math.max(runnerX + 20, 8 + tw / 2);
    text.setX(x);
    const bg = this.scene.add.graphics({ x, y: BUBBLE_Y }).setDepth(13);
    bg.fillStyle(0x000000, 0.65);
    bg.fillRoundedRect(-tw / 2, -th / 2, tw, th, 7);
    // The tail points down at the runner
    const tailX = Phaser.Math.Clamp(runnerX + 8 - x, -tw / 2 + 12, tw / 2 - 12);
    bg.fillTriangle(tailX - 4, th / 2, tailX + 5, th / 2, tailX - 3, th / 2 + 7);

    const parts = [bg, text];
    this.bubble = parts;
    parts.forEach(part => part.setAlpha(0).setScale(0.6));
    this.scene.tweens.add({ targets: parts, alpha: 1, scale: 1, duration: 200, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: parts,
      alpha: 0,
      delay: BUBBLE_SHOW_MS - 300,
      duration: 300,
      onComplete: () => { if (this.bubble === parts) this.clearBubble(); },
    });
  }

  /** The crash: a ring around what was hit, and in a few words what went wrong. */
  showCrashMark(obstacle: Obstacle, label: string): void {
    const radius = Math.max(24, Math.max(obstacle.displayWidth, obstacle.displayHeight) / 2 + 8);
    const ring = this.scene.add.graphics({ x: obstacle.x, y: obstacle.y }).setDepth(21);
    ring.lineStyle(5, 0x000000, 0.45);
    ring.strokeCircle(0, 0, radius);
    ring.lineStyle(3, 0xFFE14D, 1);
    ring.strokeCircle(0, 0, radius);

    const text = this.scene.add.text(0, obstacle.y + radius + 14, label, {
      fontSize: '17px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFE14D',
      stroke: '#000000',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(22);
    text.setX(Math.max(obstacle.x, 10 + text.width / 2));

    ring.setAlpha(0).setScale(1.8);
    text.setAlpha(0);
    this.scene.tweens.add({ targets: ring, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: text, alpha: 1, delay: 160, duration: 160 });
  }

  /** Freeze-frame death caption: the joke about what was hit, on a dark strip */
  showDeathCaption(x: number, y: number, caption: string): void {
    const captionText = this.scene.add.text(x, y, caption, {
      fontSize: '14px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 3,
      resolution: TEXT_RESOLUTION,
      align: 'center',
      wordWrap: { width: 200 },
    }).setOrigin(0.5).setDepth(25).setAlpha(0);
    const captionBg = this.scene.add.rectangle(x, y, captionText.width + 20, captionText.height + 12, 0x000000, 0.8)
      .setDepth(24).setAlpha(0);

    this.scene.tweens.add({
      targets: [captionBg, captionText],
      alpha: 1,
      scaleX: { from: 0.3, to: 1 },
      scaleY: { from: 0.3, to: 1 },
      duration: 300,
      ease: 'Back.easeOut',
    });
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

  /** Daily challenge done */
  showChallengeComplete(devta: string): void {
    this.announce(`\u{1F64F} ${devta}'s Blessing! \u2728`, 'blessing');
    screenWash(this.scene, 0xFFE08A, 'soft', 500);
  }

  shakeScreen(): void {
    if (prefersReducedMotion()) return;
    // Phaser scales shake by camera size and zoom, both RENDER_SCALE times larger now
    this.scene.cameras.main.shake(200, 0.01 / RENDER_SCALE);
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
    const bannerY = layout?.bannerY ?? GAME_HEIGHT / 2 - 60;
    this.shakeScreen();
    screenWash(this.scene, 0xFFE08A, 'medium', 700);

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

    const cx = GAME_WIDTH / 2;
    const cy = bannerY;
    const bg = this.scene.add.rectangle(cx, cy, 300, 56, 0xFFD700, 0.92).setDepth(25);
    const text = this.scene.add.text(cx, cy, '\u{1F389} DEV SABHA UTSAV!\nSabka aashirwad mila! \u{1F64F}', {
      fontSize: '15px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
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
