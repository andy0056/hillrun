import Phaser from 'phaser';
import {
  GAME_WIDTH,
  GAME_HEIGHT,
  GROUND_Y,
  INITIAL_SPEED,
  SPEED_INCREMENT,
  MAX_SPEED,
  OBSTACLE_SPAWN_MIN,
  OBSTACLE_SPAWN_MAX,
  APPLE_SPAWN_MIN,
  APPLE_SPAWN_MAX,
  MIN_OBSTACLE_GAP_TIME,
  MIN_SPAWN_INTERVAL,
  SPEED_MILESTONE_INTERVAL,
  COMBO_TIMEOUT,
  COMBO_MAX_MULTIPLIER,
  SHIELD_DURATION,
  POWERUP_SPAWN_MIN,
  POWERUP_SPAWN_MAX,
  ZONE_2_THRESHOLD,
  ZONE_3_THRESHOLD,
  TEXT_RESOLUTION,
  ASSET_SCALE,
  SCORE_CELEBRATION_INTERVAL,
} from '../config';
import { Player } from '../objects/Player';
import { Obstacle, ObstacleType } from '../objects/Obstacle';
import { Collectible } from '../objects/Collectible';
import { PowerUp } from '../objects/PowerUp';
import { ParallaxBackground } from '../objects/ParallaxBackground';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { EffectsManager } from '../utils/EffectsManager';

const OBSTACLE_TYPES: ObstacleType[] = ['pothole', 'monkey', 'cow', 'yak', 'landslide', 'temple-bell'];

const ZONE_NAMES = ['Kullu Valley', 'Shimla Ridge', 'Spiti Valley'];

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private obstacles!: Phaser.Physics.Arcade.Group;
  private collectibles!: Phaser.Physics.Arcade.Group;
  private powerups!: Phaser.Physics.Arcade.Group;
  private background!: ParallaxBackground;
  private currentSpeed!: number;
  private scoreText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private muteBtn!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private shieldText!: Phaser.GameObjects.Text;
  private kulluBorder!: Phaser.GameObjects.TileSprite;
  private isGameOver!: boolean;
  private obstacleTimer!: Phaser.Time.TimerEvent | null;
  private collectibleTimer!: Phaser.Time.TimerEvent | null;
  private powerupTimer!: Phaser.Time.TimerEvent | null;
  private lastObstacleX!: number;
  private wasAirborne!: boolean;
  private lastMilestone!: number;
  private effects!: EffectsManager;
  private currentZone!: number;

  // Combo state
  private comboCount!: number;
  private comboTimer!: number;

  // Shield state
  private isShielded!: boolean;
  private shieldTimer!: number;
  private shieldOverlay!: Phaser.GameObjects.Rectangle | null;

  // Score celebration
  private lastScoreCelebration!: number;

  // Music tempo modulation timer
  private musicTempoTimer: number = 0;

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    this.isGameOver = false;
    this.currentSpeed = INITIAL_SPEED;
    this.lastObstacleX = GAME_WIDTH + 200;
    this.wasAirborne = false;
    this.lastMilestone = Math.floor(INITIAL_SPEED / SPEED_MILESTONE_INTERVAL);
    this.comboCount = 0;
    this.comboTimer = 0;
    this.isShielded = false;
    this.shieldTimer = 0;
    this.shieldOverlay = null;
    this.currentZone = 0;
    this.lastScoreCelebration = 0;
    ScoreManager.resetScore();

    // Set world bounds so player lands on ground
    this.physics.world.setBounds(0, 0, GAME_WIDTH, GROUND_Y);

    // Background
    this.background = new ParallaxBackground(this);

    // Effects manager (particles, visual feedback)
    this.effects = new EffectsManager(this);

    // Kullu border at top
    const tS = 1 / ASSET_SCALE;
    this.kulluBorder = this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border')
      .setOrigin(0, 0).setDepth(9).setAlpha(0.8).setTileScale(tS, tS);

    // Player
    this.player = new Player(this, 80);

    // Groups (gravity must be disabled so items don't fall through the road)
    this.obstacles = this.physics.add.group({ allowGravity: false });
    this.collectibles = this.physics.add.group({ allowGravity: false });
    this.powerups = this.physics.add.group({ allowGravity: false });

    // Collisions
    this.physics.add.overlap(this.player, this.obstacles, this.handleObstacleHit, undefined, this);
    this.physics.add.overlap(this.player, this.collectibles, this.handleCollectibleCollect, undefined, this);
    this.physics.add.overlap(this.player, this.powerups, this.handlePowerUpCollect, undefined, this);

    // Input
    this.input.on('pointerdown', () => {
      if (!this.isGameOver) this.player.jump();
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (!this.isGameOver) this.player.jump();
    });

    // HUD
    this.scoreText = this.add.text(10, 12, 'Score: 0', {
      fontSize: '16px',
      fontFamily: 'Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 3,
      resolution: TEXT_RESOLUTION,
    }).setDepth(10);

    this.bestText = this.add.text(GAME_WIDTH - 40, 12, `Best: ${ScoreManager.getBestScore()}`, {
      fontSize: '14px',
      fontFamily: 'Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 3,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(1, 0).setDepth(10);

    // Mute button
    this.muteBtn = this.add.text(GAME_WIDTH - 8, 12, SoundGenerator.muted ? '🔇' : '🔊', {
      fontSize: '18px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(1, 0).setDepth(10).setInteractive({ useHandCursor: true });
    this.muteBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      const muted = SoundGenerator.toggleMute();
      this.muteBtn.setText(muted ? '🔇' : '🔊');
    });

    // Combo text (hidden until combo > 1)
    this.comboText = this.add.text(10, 32, '', {
      fontSize: '14px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setDepth(10).setAlpha(0);

    // Shield indicator (hidden until shielded)
    this.shieldText = this.add.text(GAME_WIDTH / 2, 12, '🛡️ SHAWL SHIELD', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#66CCFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5, 0).setDepth(10).setAlpha(0);

    // Spawn timers
    this.scheduleObstacle();
    this.scheduleCollectible();
    this.schedulePowerUp();

    // Start background music
    SoundGenerator.startMusic();

    // Fade in
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  update(_time: number, delta: number): void {
    if (this.isGameOver) return;

    // Speed ramp
    this.currentSpeed = Math.min(this.currentSpeed + SPEED_INCREMENT * (delta / 16.67), MAX_SPEED);

    // Music tempo modulation — update every ~2 seconds (Sirmouri Nati accelerates)
    this.musicTempoTimer += delta;
    if (this.musicTempoTimer > 2000) {
      this.musicTempoTimer = 0;
      SoundGenerator.setMusicTempo(this.currentSpeed);
    }

    // Speed milestone check
    const currentMilestone = Math.floor(this.currentSpeed / SPEED_MILESTONE_INTERVAL);
    if (currentMilestone > this.lastMilestone) {
      this.lastMilestone = currentMilestone;
      SoundGenerator.playMilestone();
      this.effects.showSpeedUp();
    }

    // Background scroll
    this.background.update(this.currentSpeed, delta);

    // Kullu border scroll (subtle, slower)
    this.kulluBorder.tilePositionX += this.currentSpeed * 0.2 * (delta / 1000);

    // Distance score
    ScoreManager.addScore(delta / 100);
    this.scoreText.setText(`Score: ${ScoreManager.getScore()}`);

    // Zone system
    const score = ScoreManager.getScore();
    let targetZone = 0;
    if (score >= ZONE_3_THRESHOLD) targetZone = 2;
    else if (score >= ZONE_2_THRESHOLD) targetZone = 1;

    if (targetZone !== this.currentZone) {
      this.currentZone = targetZone;
      this.background.setZone(targetZone);
      this.effects.showZoneName(ZONE_NAMES[targetZone]);
      this.effects.showNatiCelebration();
      SoundGenerator.playMilestone();
      // Update celebration tracker so we don't double-celebrate at zone thresholds
      this.lastScoreCelebration = Math.floor(score / SCORE_CELEBRATION_INTERVAL);
    }

    // 500-point score celebrations
    const celebrationMilestone = Math.floor(score / SCORE_CELEBRATION_INTERVAL);
    if (celebrationMilestone > this.lastScoreCelebration) {
      this.lastScoreCelebration = celebrationMilestone;
      this.effects.showScoreCelebration(celebrationMilestone * SCORE_CELEBRATION_INTERVAL);
      SoundGenerator.playCelebration();
    }

    // Landing detection
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const isOnGround = body.blocked.down || body.touching.down;
    if (this.wasAirborne && isOnGround) {
      this.player.land();
      this.effects.emitJumpBurst(this.player.x);
    }
    this.wasAirborne = !isOnGround;

    // Running dust particles (only when grounded)
    if (isOnGround) {
      this.effects.emitRunningDust(this.player.x);
    }

    // Update run animation speed
    this.player.updateRunSpeed(this.currentSpeed);

    // Combo timer countdown
    if (this.comboCount > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.comboText.setAlpha(0);
      }
    }

    // Shield timer countdown
    if (this.isShielded) {
      this.shieldTimer -= delta;
      if (this.shieldTimer <= 0) {
        this.removeShield();
      } else if (this.shieldOverlay) {
        // Pulse the shield overlay
        this.shieldOverlay.setPosition(this.player.x, this.player.y);
        // Flash when about to expire (< 2 seconds)
        if (this.shieldTimer < 2000) {
          this.shieldOverlay.setAlpha(Math.sin(Date.now() / 100) * 0.15 + 0.15);
        }
      }
    }

    // Update obstacle speeds & cleanup
    this.obstacles.getChildren().forEach((obj) => {
      const obs = obj as Obstacle;
      obs.setSpeed(this.currentSpeed);
      if (obs.x < -70) obs.destroy();
    });

    this.collectibles.getChildren().forEach((obj) => {
      const c = obj as Collectible;
      c.setSpeed(this.currentSpeed);
      if (c.x < -30) c.destroy();
    });

    this.powerups.getChildren().forEach((obj) => {
      const p = obj as PowerUp;
      p.setSpeed(this.currentSpeed);
      if (p.x < -30) p.destroy();
    });
  }

  private scheduleObstacle(): void {
    const speedFactor = INITIAL_SPEED / this.currentSpeed;
    const rawDelay = Phaser.Math.Between(OBSTACLE_SPAWN_MIN, OBSTACLE_SPAWN_MAX) * speedFactor;
    const delay = Math.max(rawDelay, MIN_SPAWN_INTERVAL);
    this.obstacleTimer = this.time.delayedCall(delay, () => {
      if (!this.isGameOver) {
        this.spawnObstacle();
        this.scheduleObstacle();
      }
    });
  }

  private scheduleCollectible(): void {
    const delay = Phaser.Math.Between(APPLE_SPAWN_MIN, APPLE_SPAWN_MAX);
    this.collectibleTimer = this.time.delayedCall(delay, () => {
      if (!this.isGameOver) {
        this.spawnCollectible();
        this.scheduleCollectible();
      }
    });
  }

  private schedulePowerUp(): void {
    const delay = Phaser.Math.Between(POWERUP_SPAWN_MIN, POWERUP_SPAWN_MAX);
    this.powerupTimer = this.time.delayedCall(delay, () => {
      if (!this.isGameOver) {
        this.spawnPowerUp();
        this.schedulePowerUp();
      }
    });
  }

  private getMinGap(): number {
    return Math.max(250, this.currentSpeed * MIN_OBSTACLE_GAP_TIME + 56);
  }

  private spawnObstacle(): void {
    const spawnX = GAME_WIDTH + 50;

    // Enforce minimum gap from rightmost existing obstacle
    const children = this.obstacles.getChildren() as Obstacle[];
    if (children.length > 0) {
      const rightmost = children.reduce((max, o) => o.x > max.x ? o : max, children[0]);
      const gap = spawnX - rightmost.x;
      if (gap < this.getMinGap()) {
        return;
      }
    }

    const type = Phaser.Utils.Array.GetRandom(OBSTACLE_TYPES);
    const obstacle = new Obstacle(this, spawnX, type);
    this.obstacles.add(obstacle);
    (obstacle.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    obstacle.setSpeed(this.currentSpeed);
  }

  private spawnCollectible(): void {
    const collectible = new Collectible(this, GAME_WIDTH + 30);
    this.collectibles.add(collectible);
    (collectible.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    collectible.setSpeed(this.currentSpeed);
  }

  private spawnPowerUp(): void {
    if (this.isShielded) return; // Don't spawn if already shielded
    const powerup = new PowerUp(this, GAME_WIDTH + 30);
    this.powerups.add(powerup);
    (powerup.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    powerup.setSpeed(this.currentSpeed);
  }

  private handleObstacleHit(): void {
    if (this.isGameOver) return;

    // If shielded, absorb the hit
    if (this.isShielded) {
      this.removeShield();
      this.effects.shakeScreen();
      // Destroy the obstacle that was hit
      const children = this.obstacles.getChildren() as Obstacle[];
      const closest = children.reduce((min, o) =>
        Math.abs(o.x - this.player.x) < Math.abs(min.x - this.player.x) ? o : min,
        children[0]
      );
      if (closest && Math.abs(closest.x - this.player.x) < 60) {
        this.effects.emitCollectSparkle(closest.x, closest.y);
        closest.destroy();
      }
      return;
    }

    this.isGameOver = true;

    // Sound & effects
    SoundGenerator.playDeath();
    SoundGenerator.stopMusic();
    this.effects.shakeScreen();

    // Stop timers
    this.obstacleTimer?.destroy();
    this.collectibleTimer?.destroy();
    this.powerupTimer?.destroy();

    // Player death animation
    this.player.die();
    (this.player.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    (this.player.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);

    // Stop all moving objects
    this.obstacles.getChildren().forEach((obj) => {
      (obj as Obstacle).setSpeed(0);
    });
    this.collectibles.getChildren().forEach((obj) => {
      (obj as Collectible).setSpeed(0);
    });
    this.powerups.getChildren().forEach((obj) => {
      (obj as PowerUp).setSpeed(0);
    });

    // Save best score
    ScoreManager.saveBestScore();

    // Fade out then transition
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('GameOverScene', { score: ScoreManager.getScore() });
    });
  }

  private handleCollectibleCollect(_player: any, collectible: any): void {
    const c = collectible as Collectible;
    const cx = c.x;
    const cy = c.y;
    const basePoints = c.pointValue;
    c.destroy();

    // Combo system
    this.comboCount++;
    this.comboTimer = COMBO_TIMEOUT;
    const multiplier = Math.min(this.comboCount, COMBO_MAX_MULTIPLIER);
    const score = basePoints * multiplier;
    ScoreManager.addScore(score);

    // Sound (pitch rises with combo)
    const pitchMultiplier = Math.pow(2, (multiplier - 1) / 12);
    SoundGenerator.playCoin(pitchMultiplier);

    // Effects
    this.effects.emitCollectSparkle(cx, cy);
    this.effects.showFloatingScore(cx, cy, score);

    // Combo HUD
    if (multiplier > 1) {
      this.comboText.setText(`x${multiplier}`).setAlpha(1);
    }

    // Score pop effect
    this.scoreText.setScale(1.3);
    this.tweens.add({
      targets: this.scoreText,
      scaleX: 1,
      scaleY: 1,
      duration: 200,
      ease: 'Back.easeOut',
    });
  }

  private handlePowerUpCollect(_player: any, powerup: any): void {
    const p = powerup as PowerUp;
    const px = p.x;
    const py = p.y;
    p.destroy();

    // Activate shield
    this.isShielded = true;
    this.shieldTimer = SHIELD_DURATION;
    this.shieldText.setAlpha(1);

    // Visual overlay (blue tint rectangle around player)
    this.shieldOverlay = this.add.rectangle(
      this.player.x, this.player.y,
      36, 52, 0x66CCFF, 0.25
    ).setDepth(4);

    // Sound & effects
    SoundGenerator.playPowerUp();
    this.effects.emitCollectSparkle(px, py);
    this.effects.showFloatingScore(px, py, 0);

    // Flash text
    const shawlText = this.add.text(
      this.cameras.main.centerX,
      this.cameras.main.centerY - 30,
      '🧣 Kullu Shawl!',
      {
        fontSize: '18px',
        fontFamily: 'Arial Black, Arial',
        color: '#FF6666',
        stroke: '#000000',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      }
    ).setOrigin(0.5).setDepth(15);

    this.tweens.add({
      targets: shawlText,
      alpha: 0,
      y: this.cameras.main.centerY - 50,
      duration: 1000,
      onComplete: () => shawlText.destroy(),
    });
  }

  private removeShield(): void {
    this.isShielded = false;
    this.shieldTimer = 0;
    this.shieldText.setAlpha(0);
    if (this.shieldOverlay) {
      this.shieldOverlay.destroy();
      this.shieldOverlay = null;
    }
  }
}
