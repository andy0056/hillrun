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
  REVIVE_COST,
  REVIVE_INVINCIBILITY,
  GOLDEN_MONAL_CHANCE,
  SPRINT_DURATION,
  LIGHTNING_CHARGES,
  HEALING_DURATION,
  HEALING_SPEED_MULT,
  FIRST_OBSTACLE_DELAY,
  FIRST_RUN_APPLES,
  MILESTONES,
  NEAR_MISS_COOLDOWN,
  NEAR_MISS_THRESHOLD,
  BUBBLE_POOLS,
  DAILY_CHALLENGE_REWARD,
  DEATH_CAPTIONS,
} from '../config';
import { Player } from '../objects/Player';
import { Obstacle, ObstacleType } from '../objects/Obstacle';
import { Collectible } from '../objects/Collectible';
import { PowerUp } from '../objects/PowerUp';
import { ParallaxBackground } from '../objects/ParallaxBackground';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { EffectsManager } from '../utils/EffectsManager';
import { WeatherManager } from '../utils/WeatherManager';
import { DayCycleManager } from '../utils/DayCycleManager';
import { BadgeManager } from '../utils/BadgeManager';
import { CostumeManager } from '../utils/CostumeManager';
import { isFirstRun, markPlayed } from './TutorialScene';
import { Haptic } from '../utils/HapticManager';
import { DailyChallengeTracker, isDailyChallengeCompleted } from '../utils/DailyChallenge';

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
  private appleText!: Phaser.GameObjects.Text;
  private kulluBorder!: Phaser.GameObjects.TileSprite;
  private isGameOver!: boolean;
  private obstacleTimer!: Phaser.Time.TimerEvent | null;
  private collectibleTimer!: Phaser.Time.TimerEvent | null;
  private powerupTimer!: Phaser.Time.TimerEvent | null;
  private lastObstacleX!: number;
  private wasAirborne!: boolean;
  private lastMilestone!: number;
  private effects!: EffectsManager;
  private weather!: WeatherManager;
  private dayCycle!: DayCycleManager;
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

  // Revive state
  private hasRevived!: boolean;
  private showingRevivePrompt!: boolean;

  // Swipe detection
  private pointerStartY!: number;
  private pointerStartTime!: number;

  // Devta Blessings state
  private isSprintActive!: boolean;
  private sprintTimer!: number;
  private sprintOverlay!: Phaser.GameObjects.Rectangle | null;
  private lightningCharges!: number;
  private lightningOverlay!: Phaser.GameObjects.Rectangle | null;
  private isHealingActive!: boolean;
  private healingTimer!: number;
  private healingOverlay!: Phaser.GameObjects.Rectangle | null;
  private preHealingSpeed!: number;

  // Death cause tracking
  private lastHitObstacleType!: ObstacleType | null;

  // First-run state
  private isFirstRun!: boolean;
  private obstaclesSpawned!: number;
  private hasJumped!: boolean;
  private hintText!: Phaser.GameObjects.Text | null;
  private lastMilestoneIdx!: number;
  private comboGlow!: Phaser.GameObjects.Rectangle | null;

  // Visual polish state
  private vignetteFX: any = null;
  private colorMatrixFX: any = null;
  private trailTimer: number = 0;
  private speedLineTimer: number = 0;

  // Daily challenge
  private challengeTracker!: DailyChallengeTracker;
  private challengeHud!: Phaser.GameObjects.Text;
  private challengeJustCompleted!: boolean;

  // Killer obstacle ref for freeze-frame
  private killerObstacle!: Obstacle | null;

  // Speech bubble state
  private lastNearMissTime!: number;
  private lastBubbleText!: string;
  private passedObstacles!: Set<number>;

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
    this.hasRevived = false;
    this.showingRevivePrompt = false;
    this.pointerStartY = 0;
    this.pointerStartTime = 0;

    // First-run state
    this.isFirstRun = isFirstRun();
    this.lastHitObstacleType = null;
    this.obstaclesSpawned = 0;
    this.hasJumped = false;
    this.hintText = null;
    this.lastMilestoneIdx = -1;
    this.comboGlow = null;
    this.lastNearMissTime = 0;
    this.lastBubbleText = '';
    this.passedObstacles = new Set();
    this.killerObstacle = null;
    this.challengeJustCompleted = false;

    // Daily challenge tracker
    this.challengeTracker = new DailyChallengeTracker();

    // Devta Blessings reset
    this.isSprintActive = false;
    this.sprintTimer = 0;
    this.sprintOverlay = null;
    this.lightningCharges = 0;
    this.lightningOverlay = null;
    this.isHealingActive = false;
    this.healingTimer = 0;
    this.healingOverlay = null;
    this.preHealingSpeed = 0;

    ScoreManager.resetScore();

    // Set world bounds so player lands on ground
    this.physics.world.setBounds(0, 0, GAME_WIDTH, GROUND_Y);

    // Background
    this.background = new ParallaxBackground(this);

    // Effects manager (particles, visual feedback)
    this.effects = new EffectsManager(this);

    // Weather & day cycle
    this.weather = new WeatherManager(this);
    this.weather.setZoneWeather(0);
    this.dayCycle = new DayCycleManager(this);

    // Kullu border at top
    const tS = 1 / ASSET_SCALE;
    this.kulluBorder = this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border')
      .setOrigin(0, 0).setDepth(9).setAlpha(0.8).setTileScale(tS, tS);

    // Player (with selected costume)
    const texturePrefix = CostumeManager.getTexturePrefix();
    this.player = new Player(this, 80, texturePrefix);

    // Groups (gravity must be disabled so items don't fall through the road)
    this.obstacles = this.physics.add.group({ allowGravity: false });
    this.collectibles = this.physics.add.group({ allowGravity: false });
    this.powerups = this.physics.add.group({ allowGravity: false });

    // Collisions
    this.physics.add.overlap(this.player, this.obstacles, this.handleObstacleHit, undefined, this);
    this.physics.add.overlap(this.player, this.collectibles, this.handleCollectibleCollect, undefined, this);
    this.physics.add.overlap(this.player, this.powerups, this.handlePowerUpCollect, undefined, this);

    // Input — jump on tap (immediate), slide on swipe-down
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isGameOver || this.showingRevivePrompt) return;
      this.pointerStartY = pointer.y;
      this.pointerStartTime = Date.now();
      this.player.jump(); // Jump immediately on touch
      this.player.squashJump();
      Haptic.light(15);
      // Dismiss jump hint on first jump
      if (!this.hasJumped) {
        this.hasJumped = true;
        if (this.hintText) {
          this.tweens.add({
            targets: this.hintText,
            alpha: 0,
            duration: 300,
            onComplete: () => { this.hintText?.destroy(); this.hintText = null; },
          });
        }
      }
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.isGameOver || this.showingRevivePrompt) return;
      const dy = pointer.y - this.pointerStartY;
      const dt = Date.now() - this.pointerStartTime;
      if (dy > 40 && dt < 300) {
        // Swipe down → slide (only triggers if on ground)
        this.player.slide();
      }
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (!this.isGameOver && !this.showingRevivePrompt) {
        this.player.jump();
        Haptic.light(15);
      }
    });
    this.input.keyboard?.on('keydown-DOWN', () => {
      if (!this.isGameOver && !this.showingRevivePrompt) this.player.slide();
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

    // Apple count HUD
    this.appleText = this.add.text(10, 50, '🍎 0', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#FF6666',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setDepth(10);

    // Shield indicator (hidden until shielded)
    this.shieldText = this.add.text(GAME_WIDTH / 2, 12, '🛡️ SHAWL SHIELD', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#66CCFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5, 0).setDepth(10).setAlpha(0);

    // Challenge HUD (small progress indicator below shield text)
    const ch = this.challengeTracker.challengeInfo;
    if (!this.challengeTracker.isAlreadyDone) {
      const prog = this.challengeTracker.getProgress();
      this.challengeHud = this.add.text(GAME_WIDTH / 2, 28, `\u{1F3AF} ${prog.current}/${prog.target}`, {
        fontSize: '10px',
        fontFamily: 'Arial',
        color: '#FFD700',
        stroke: '#000000',
        strokeThickness: 2,
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5, 0).setDepth(10).setAlpha(0.8);
    } else {
      // Already done today — no HUD needed
      this.challengeHud = this.add.text(0, 0, '').setAlpha(0);
    }

    // Spawn timers — first run gets a delayed start + early collectibles
    if (this.isFirstRun) {
      // Welcome gift: 10 free apples
      ScoreManager.addApples(FIRST_RUN_APPLES);
      this.appleText.setText(`\u{1F34E} ${ScoreManager.getApples()}`);
      this.effects.showPowerUpText(`Welcome! \u{1F34E}\u00D7${FIRST_RUN_APPLES}`, '#FF6666');

      // Delay first obstacle so player can orient
      this.time.delayedCall(FIRST_OBSTACLE_DELAY, () => {
        if (!this.isGameOver) {
          this.scheduleObstacle();
        }
      });

      // Spawn 2 early collectibles (apples) for immediate reward
      this.time.delayedCall(1500, () => {
        if (!this.isGameOver) this.spawnCollectible();
      });
      this.time.delayedCall(2500, () => {
        if (!this.isGameOver) this.spawnCollectible();
      });
      this.scheduleCollectible();

      // Show hint text
      this.hintText = this.add.text(GAME_WIDTH / 2, GROUND_Y - 100, 'Tap to jump!', {
        fontSize: '16px',
        fontFamily: 'Arial Black, Arial',
        color: '#FFFFFF',
        stroke: '#000000',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5).setDepth(10).setAlpha(0.9);

      // Pulse the hint
      this.tweens.add({
        targets: this.hintText,
        scaleX: 1.1,
        scaleY: 1.1,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      // Mark as played
      markPlayed();
    } else {
      this.scheduleObstacle();
      this.scheduleCollectible();
    }

    this.schedulePowerUp();

    // Start background music
    SoundGenerator.startMusic();

    // Fade in
    this.cameras.main.fadeIn(400, 0, 0, 0);

    // PostFX pipeline (WebGL only — postFX is undefined on Canvas)
    if (this.cameras.main.postFX) {
      this.vignetteFX = this.cameras.main.postFX.addVignette(0.5, 0.5, 0.9, 0.15);
      this.colorMatrixFX = this.cameras.main.postFX.addColorMatrix();
      this.colorMatrixFX.contrast(0.08);
    }

    // Game start speech bubble + vocal yell (delayed so player sees it after fade)
    this.time.delayedCall(1200, () => {
      if (!this.isGameOver) {
        this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.gameStart);
        SoundGenerator.playVocalStartYell();
      }
    });
  }

  /** Pick a random text from a pool, avoiding immediate repeats */
  private pickRandom(pool: string[]): string {
    let pick = Phaser.Utils.Array.GetRandom(pool);
    if (pool.length > 1 && pick === this.lastBubbleText) {
      pick = Phaser.Utils.Array.GetRandom(pool.filter(t => t !== pick));
    }
    this.lastBubbleText = pick;
    return pick;
  }

  /** Show a speech bubble near the player with a random text from pool */
  private showBubble(x: number, y: number, pool: string[], color: string = '#FFFFFF'): void {
    this.effects.showSpeechBubble(x, y, this.pickRandom(pool), color);
  }

  update(_time: number, delta: number): void {
    if (this.isGameOver) return;

    // Speed ramp (respect healing slow-mo)
    const effectiveSpeedMult = this.isHealingActive ? HEALING_SPEED_MULT : (this.isSprintActive ? 2 : 1);
    this.currentSpeed = Math.min(this.currentSpeed + SPEED_INCREMENT * (delta / 16.67), MAX_SPEED);
    const effectiveSpeed = this.currentSpeed * effectiveSpeedMult;

    // Speed milestone check
    const currentMilestone = Math.floor(this.currentSpeed / SPEED_MILESTONE_INTERVAL);
    if (currentMilestone > this.lastMilestone) {
      this.lastMilestone = currentMilestone;
      SoundGenerator.playMilestone();
      this.effects.showSpeedUp();
      // Badge: speed demon + daily challenge
      if (this.currentSpeed >= MAX_SPEED) {
        BadgeManager.updateStat('reachedMaxSpeed', true);
      }
      this.challengeTracker.trackSpeed(this.currentSpeed);
      this.updateChallengeHud();
    }

    // Background scroll
    this.background.update(effectiveSpeed, delta);

    // Day cycle + sky tinting + fog
    this.dayCycle.update(delta);
    this.background.updateSkyTint(this.dayCycle.getSkyTint());
    this.background.updateFogTint(this.dayCycle.currentPhase);

    // Speed-reactive weather (wind angle adjusts with speed)
    this.weather.updateWindAngle(this.currentSpeed);

    // Speed-reactive camera micro-sway at high speeds
    if (this.currentSpeed > 350) {
      const swayAmount = ((this.currentSpeed - 350) / 150) * 1.5; // 0-1.5px
      const sway = Math.sin(Date.now() / 400) * swayAmount;
      this.cameras.main.setScroll(0, sway);
    }

    // Speed-reactive far mountain opacity (motion blur hint)
    if (this.currentSpeed > 400) {
      const blur = 1 - ((this.currentSpeed - 400) / 100) * 0.12; // 1.0 → 0.88
      this.background.getMountainsFar().setAlpha(Math.max(blur, 0.88));
    }

    // Kullu border scroll (subtle, slower)
    this.kulluBorder.tilePositionX += effectiveSpeed * 0.2 * (delta / 1000);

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
      this.weather.setZoneWeather(targetZone);
      this.effects.showZoneName(ZONE_NAMES[targetZone]);
      this.effects.showNatiCelebration();
      SoundGenerator.playMilestone();
      Haptic.medium(60);

      // Cinematic zone transition effects
      this.cameras.main.flash(200, 255, 255, 255, false); // white flash
      // Camera zoom pulse
      this.cameras.main.zoomTo(1.02, 300, 'Sine.easeOut', false, (_cam: any, progress: number) => {
        if (progress >= 1) {
          this.cameras.main.zoomTo(1, 400, 'Sine.easeIn');
        }
      });
      // Zone color grading
      if (this.colorMatrixFX) {
        this.colorMatrixFX.reset();
        this.colorMatrixFX.contrast(0.08);
        if (targetZone === 1) {
          this.colorMatrixFX.desaturate();
          this.colorMatrixFX.brightness(0.95);
        } else if (targetZone === 2) {
          this.colorMatrixFX.sepia();
          this.colorMatrixFX.brightness(1.05);
        } else {
          this.colorMatrixFX.saturate(0.1);
        }
      }
      // Camera zoom pulse for "wow" moment
      this.cameras.main.zoomTo(1.02, 300, 'Sine.easeOut', false, (_cam: any, progress: number) => {
        if (progress >= 1) this.cameras.main.zoomTo(1, 300, 'Sine.easeIn');
      });

      // Himachali zone bubble + vocal whoop
      const zoneBubblePool = targetZone === 1 ? BUBBLE_POOLS.zoneShimla : BUBBLE_POOLS.zoneSpiti;
      this.time.delayedCall(600, () => {
        this.showBubble(this.player.x + 20, this.player.y - 65, zoneBubblePool, '#66CCFF');
        SoundGenerator.playVocalWhoop();
      });
      this.lastScoreCelebration = Math.floor(score / SCORE_CELEBRATION_INTERVAL);
      // Badge: Spiti Explorer + daily challenge
      BadgeManager.updateStat('highestZone', targetZone);
      this.challengeTracker.trackZone(targetZone);
      this.updateChallengeHud();
    }

    // 500-point score celebrations
    const celebrationMilestone = Math.floor(score / SCORE_CELEBRATION_INTERVAL);
    if (celebrationMilestone > this.lastScoreCelebration) {
      this.lastScoreCelebration = celebrationMilestone;
      this.effects.showScoreCelebration(celebrationMilestone * SCORE_CELEBRATION_INTERVAL);
      SoundGenerator.playCelebration();
    }

    // Milestone encouragement messages
    for (let i = MILESTONES.length - 1; i >= 0; i--) {
      if (score >= MILESTONES[i].score && i > this.lastMilestoneIdx) {
        this.lastMilestoneIdx = i;
        this.effects.showMilestoneText(MILESTONES[i].text);
        SoundGenerator.playVocalWhoop();
        Haptic.medium(50);
        break;
      }
    }

    // Player slide update
    this.player.updateSlide(delta);

    // Landing detection
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const isOnGround = body.blocked.down || body.touching.down;
    if (this.wasAirborne && isOnGround) {
      this.player.land();
      this.player.squashLand();
      this.effects.emitJumpBurst(this.player.x);
      Haptic.light(25);
    }
    this.wasAirborne = !isOnGround;

    // Running dust particles (only when grounded, more dust at high speed)
    if (isOnGround) {
      this.effects.emitRunningDust(this.player.x, this.currentSpeed);
    }

    // Wind streaks at high speed
    this.effects.updateWindStreaks(this.currentSpeed, delta);

    // Update run animation speed
    this.player.updateRunSpeed(effectiveSpeed);

    // Combo timer countdown
    if (this.comboCount > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        // Combo break — show visual puff if combo was significant
        if (this.comboCount >= 2) {
          this.effects.showComboBreak(this.comboText.x + 30, this.comboText.y);
        }
        this.comboCount = 0;
        this.comboText.setAlpha(0);
        // Remove combo glow if active
        if (this.comboGlow) {
          this.comboGlow.destroy();
          this.comboGlow = null;
        }
      }
    }

    // Shield timer countdown
    if (this.isShielded) {
      this.shieldTimer -= delta;
      if (this.shieldTimer <= 0) {
        this.removeShield();
      } else if (this.shieldOverlay) {
        this.shieldOverlay.setPosition(this.player.x, this.player.y);
        if (this.shieldTimer < 2000) {
          this.shieldOverlay.setAlpha(Math.sin(Date.now() / 100) * 0.15 + 0.15);
        }
      }
    }

    // Sprint timer
    if (this.isSprintActive) {
      this.sprintTimer -= delta;
      if (this.sprintOverlay) this.sprintOverlay.setPosition(this.player.x, this.player.y);
      if (this.sprintTimer <= 0) {
        this.endSprint();
      }
    }

    // Healing timer
    if (this.isHealingActive) {
      this.healingTimer -= delta;
      if (this.healingOverlay) this.healingOverlay.setPosition(this.player.x, this.player.y);
      if (this.healingTimer <= 0) {
        this.endHealing();
      }
    }

    // Lightning overlay follows player
    if (this.lightningCharges > 0 && this.lightningOverlay) {
      this.lightningOverlay.setPosition(this.player.x, this.player.y);
      this.lightningOverlay.setAlpha(Math.sin(Date.now() / 80) * 0.1 + 0.15);
    }

    // Update obstacle speeds, cleanup & near-miss detection
    const now = Date.now();
    this.obstacles.getChildren().forEach((obj) => {
      const obs = obj as Obstacle;
      obs.setSpeed(effectiveSpeed);
      // Near-miss detection: obstacle just passed player
      const obsId = obs.x * 1000 + obs.y; // rough unique id
      if (obs.x < this.player.x - 10 && !this.passedObstacles.has(obsId)) {
        this.passedObstacles.add(obsId);
        // Track obstacle passed for daily challenge
        this.challengeTracker.trackObstaclePassed();
        this.updateChallengeHud();
        // Check if it was a close call (vertical proximity)
        const playerBody = this.player.body as Phaser.Physics.Arcade.Body;
        const obsBody = obs.body as Phaser.Physics.Arcade.Body;
        const vertGap = Math.abs(playerBody.bottom - obsBody.top);
        const horizGap = Math.abs(obs.x - this.player.x);
        if (vertGap < NEAR_MISS_THRESHOLD + 30 && horizGap < 40 && now - this.lastNearMissTime > NEAR_MISS_COOLDOWN) {
          this.lastNearMissTime = now;
          this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.nearMiss, '#FFD700');
          SoundGenerator.playVocalGasp();
          Haptic.light(25);
          this.challengeTracker.trackNearMiss();
          this.updateChallengeHud();
        }
      }
      if (obs.x < -70) {
        this.passedObstacles.delete(obsId);
        obs.destroy();
      }
    });

    this.collectibles.getChildren().forEach((obj) => {
      const c = obj as Collectible;
      c.setSpeed(effectiveSpeed);
      if (c.x < -30) c.destroy();
    });

    this.powerups.getChildren().forEach((obj) => {
      const p = obj as PowerUp;
      p.setSpeed(effectiveSpeed);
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

    // First 3 obstacles on first run are easy (pothole only)
    this.obstaclesSpawned++;
    const type = (this.isFirstRun && this.obstaclesSpawned <= 3)
      ? 'pothole' as ObstacleType
      : Phaser.Utils.Array.GetRandom(OBSTACLE_TYPES);
    const obstacle = new Obstacle(this, spawnX, type);
    this.obstacles.add(obstacle);
    (obstacle.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    obstacle.setSpeed(this.currentSpeed);
  }

  private spawnCollectible(): void {
    // Golden Monal rare spawn
    if (Math.random() < GOLDEN_MONAL_CHANCE) {
      const monal = new Collectible(this, GAME_WIDTH + 30, 'golden-monal');
      this.collectibles.add(monal);
      (monal.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
      monal.setSpeed(this.currentSpeed);
      // Flying sine-wave motion
      this.tweens.add({
        targets: monal,
        y: monal.y - 30,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      return;
    }

    const collectible = new Collectible(this, GAME_WIDTH + 30);
    this.collectibles.add(collectible);
    (collectible.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    collectible.setSpeed(this.currentSpeed);
  }

  private spawnPowerUp(): void {
    // Don't spawn if any power-up effect is active
    if (this.isShielded || this.isSprintActive || this.lightningCharges > 0 || this.isHealingActive) return;
    const powerup = new PowerUp(this, GAME_WIDTH + 30);
    this.powerups.add(powerup);
    (powerup.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    powerup.setSpeed(this.currentSpeed);
  }

  private handleObstacleHit(_player: any, obstacle: any): void {
    if (this.isGameOver || this.showingRevivePrompt) return;
    // Track what killed us for contextual tips
    if (obstacle && (obstacle as Obstacle).obstacleType) {
      this.lastHitObstacleType = (obstacle as Obstacle).obstacleType;
    }

    // Lightning charges auto-destroy obstacles
    if (this.lightningCharges > 0) {
      this.lightningCharges--;
      SoundGenerator.playLightning();
      Haptic.pattern([30, 20, 30, 20, 30]);
      const children = this.obstacles.getChildren() as Obstacle[];
      const closest = children.reduce((min, o) =>
        Math.abs(o.x - this.player.x) < Math.abs(min.x - this.player.x) ? o : min,
        children[0]
      );
      if (closest && Math.abs(closest.x - this.player.x) < 60) {
        this.effects.emitLightningCrackle(closest.x, closest.y);
        closest.destroy();
      }
      if (this.lightningCharges <= 0) {
        this.removeLightning();
      }
      return;
    }

    // Sprint invincibility
    if (this.isSprintActive) {
      this.effects.shakeScreen();
      Haptic.medium(40);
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

    // If shielded, absorb the hit
    if (this.isShielded) {
      this.removeShield();
      BadgeManager.incrementStat('totalShieldsUsed');
      this.effects.shakeScreen();
      Haptic.medium(70);
      this.cameras.main.flash(150, 100, 180, 255, false); // blue flash for shield absorb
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

    // Revive check
    if (!this.hasRevived && ScoreManager.getApples() >= REVIVE_COST) {
      this.showRevivePrompt();
      return;
    }

    // Save killer obstacle reference for freeze-frame death
    const children = this.obstacles.getChildren() as Obstacle[];
    if (children.length > 0) {
      this.killerObstacle = children.reduce((min, o) =>
        Math.abs(o.x - this.player.x) < Math.abs(min.x - this.player.x) ? o : min,
        children[0]
      );
    }

    this.gameOver();
  }

  private showRevivePrompt(): void {
    this.showingRevivePrompt = true;

    // Pause game momentarily
    this.physics.pause();

    // Dim overlay
    const dimBg = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.4).setDepth(18);

    // Revive button
    const reviveBtn = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 10, 200, 50, 0x27AE60, 1)
      .setInteractive({ useHandCursor: true }).setDepth(19);
    const reviveText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 10, `Revive? (${REVIVE_COST} 🍎)`, {
      fontSize: '16px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(20);

    // Countdown text
    let countdown = 3;
    const countdownText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 30, `${countdown}`, {
      fontSize: '20px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(20);

    const cleanup = () => {
      dimBg.destroy();
      reviveBtn.destroy();
      reviveText.destroy();
      countdownText.destroy();
      if (countdownTimer) countdownTimer.destroy();
    };

    // Revive on tap
    reviveBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      cleanup();
      this.executeRevive();
    });

    // Countdown timer
    const countdownTimer = this.time.addEvent({
      delay: 1000,
      repeat: 2,
      callback: () => {
        countdown--;
        if (countdown <= 0) {
          cleanup();
          this.showingRevivePrompt = false;
          this.physics.resume();
          this.gameOver();
        } else {
          countdownText.setText(`${countdown}`);
        }
      },
    });
  }

  private executeRevive(): void {
    ScoreManager.spendApples(REVIVE_COST);
    this.hasRevived = true;
    this.showingRevivePrompt = false;
    this.appleText.setText(`🍎 ${ScoreManager.getApples()}`);

    // Resume physics
    this.physics.resume();

    // Grant temporary invincibility
    this.isShielded = true;
    this.shieldTimer = REVIVE_INVINCIBILITY;
    this.shieldOverlay = this.add.rectangle(
      this.player.x, this.player.y,
      36, 52, 0x44FF44, 0.3
    ).setDepth(4);
    this.shieldText.setText('💚 REVIVED!').setAlpha(1);

    // Destroy nearest obstacle
    const children = this.obstacles.getChildren() as Obstacle[];
    if (children.length > 0) {
      const closest = children.reduce((min, o) =>
        Math.abs(o.x - this.player.x) < Math.abs(min.x - this.player.x) ? o : min,
        children[0]
      );
      if (closest && Math.abs(closest.x - this.player.x) < 80) {
        closest.destroy();
      }
    }

    SoundGenerator.playRevive();
    SoundGenerator.playVocalTriumph();
    Haptic.pattern([80, 40, 80]);
    this.effects.showFloatingScore(this.player.x, this.player.y - 20, -REVIVE_COST);
    this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.revive, '#44FF44');

    // Badge: Survivor + daily challenge
    BadgeManager.updateStat('usedRevive', true);
    this.challengeTracker.trackRevive();
  }

  private gameOver(): void {
    this.isGameOver = true;

    // End active power-ups
    if (this.isSprintActive) this.endSprint();
    if (this.isHealingActive) this.endHealing();
    if (this.lightningCharges > 0) this.removeLightning();

    // ─── FREEZE-FRAME CINEMATIC DEATH ───
    // T+0: Initial impact
    SoundGenerator.playDeath();
    SoundGenerator.stopMusic();
    this.effects.shakeScreen();
    Haptic.strong(200);
    this.cameras.main.flash(200, 255, 50, 50, false);
    SoundGenerator.playVocalGrunt();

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

    // T+50ms: Camera begins slow zoom toward player
    const deathCause = this.lastHitObstacleType || 'pothole';
    this.cameras.main.zoomTo(1.4, 600, 'Sine.easeInOut');
    // Scroll camera to center on player
    this.cameras.main.pan(this.player.x, this.player.y, 600, 'Sine.easeInOut');

    // T+200ms: Highlight killer obstacle with white tint pulse
    if (this.killerObstacle && this.killerObstacle.active) {
      this.killerObstacle.setTint(0xFFFFFF);
      this.tweens.add({
        targets: this.killerObstacle,
        alpha: 0.5,
        duration: 200,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeInOut',
      });
    }

    // T+300ms: Funny Himachali death caption
    const captions = DEATH_CAPTIONS[deathCause] || DEATH_CAPTIONS['pothole'];
    const caption = Phaser.Utils.Array.GetRandom(captions);
    let captionElements: { bg: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text } | null = null;
    this.time.delayedCall(300, () => {
      captionElements = this.effects.showDeathCaption(this.player.x, this.player.y, caption);
    });

    // T+700ms: Explosion burst + sad sigh
    this.time.delayedCall(700, () => {
      this.effects.emitDeathExplosion(this.player.x, this.player.y);
      SoundGenerator.playVocalSadSigh();
      Haptic.medium(60);
    });

    // Save best score & update badge stats
    ScoreManager.saveBestScore();
    BadgeManager.updateStat('bestScore', ScoreManager.getScore());

    // Check badges
    const { newBadges } = BadgeManager.checkAndUnlock();

    // Finalize daily challenge
    const challengeCompleted = this.challengeTracker.finalizeRun();

    // Cleanup effects
    if (this.comboGlow) {
      this.comboGlow.destroy();
      this.comboGlow = null;
    }

    // T+1000ms: Begin fade-out + zoom reset
    this.time.delayedCall(1000, () => {
      this.weather.destroy();
      this.dayCycle.destroy();

      // Clean up caption elements
      if (captionElements) {
        captionElements.bg.destroy();
        captionElements.text.destroy();
      }

      // Reset camera zoom before transition
      this.cameras.main.setZoom(1);
      this.cameras.main.resetFX();

      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.scene.start('GameOverScene', {
          score: ScoreManager.getScore(),
          newBadges: newBadges.map(b => ({ name: b.name, icon: b.icon })),
          deathCause: deathCause,
          challengeComplete: challengeCompleted,
          challengeProgress: this.challengeTracker.getProgress(),
          challengeInfo: this.challengeTracker.challengeInfo,
        });
      });
    });
  }

  /** Update the challenge HUD progress text */
  private updateChallengeHud(): void {
    if (this.challengeTracker.isAlreadyDone || this.challengeJustCompleted) return;
    const prog = this.challengeTracker.getProgress();
    this.challengeHud.setText(`\u{1F3AF} ${prog.current}/${prog.target}`);

    // Check for mid-run completion
    if (this.challengeTracker.isComplete && !this.challengeJustCompleted) {
      this.challengeJustCompleted = true;
      this.challengeHud.setText('\u{1F3AF} \u2705 COMPLETE!');
      this.challengeHud.setColor('#44FF44');

      // Reward: bonus apples + celebration
      ScoreManager.addApples(DAILY_CHALLENGE_REWARD);
      this.appleText.setText(`\u{1F34E} ${ScoreManager.getApples()}`);
      this.effects.showChallengeComplete(this.challengeTracker.challengeInfo.devta);
      SoundGenerator.playVocalTriumph();
      Haptic.pattern([50, 30, 100, 30, 50]);
    }
  }

  private handleCollectibleCollect(_player: any, collectible: any): void {
    const c = collectible as Collectible;
    const cx = c.x;
    const cy = c.y;
    const basePoints = c.pointValue;
    const isGolden = c.isGolden;
    const collectibleType = c.collectibleType;
    c.destroy();

    // Golden Monal — special handling (no combo multiplier)
    if (isGolden) {
      ScoreManager.addScore(basePoints);
      SoundGenerator.playGoldenMonal();
      Haptic.pattern([50, 30, 100]);
      this.effects.showGoldenMonalEffect(cx, cy);
      // Always show Himachali celebration bubble + triumph vocal
      this.time.delayedCall(300, () => {
        this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.goldenMonal, '#FFD700');
        SoundGenerator.playVocalTriumph();
      });
      BadgeManager.updateStat('caughtGoldenMonal', true);
      return;
    }

    // Track apple collection for revive system + badges + daily challenge
    if (collectibleType === 'apple') {
      ScoreManager.addApples(1);
      this.appleText.setText(`\u{1F34E} ${ScoreManager.getApples()}`);
      BadgeManager.incrementStat('totalApples');
    } else if (collectibleType === 'monal-feather') {
      BadgeManager.incrementStat('totalFeathers');
    } else if (collectibleType === 'dham-plate') {
      BadgeManager.incrementStat('totalDhamPlates');
    }
    this.challengeTracker.trackCollectible(collectibleType);
    this.updateChallengeHud();

    // Combo system
    this.comboCount++;
    this.comboTimer = COMBO_TIMEOUT;
    const multiplier = Math.min(this.comboCount, COMBO_MAX_MULTIPLIER);
    const score = basePoints * multiplier;
    ScoreManager.addScore(score);

    // Badge: Combo King + daily challenge
    BadgeManager.updateStat('maxCombo', multiplier);
    this.challengeTracker.trackCombo(multiplier);

    // Sound (pitch rises with combo)
    const pitchMultiplier = Math.pow(2, (multiplier - 1) / 12);
    SoundGenerator.playCoin(pitchMultiplier);

    // Haptic — scales with combo
    if (multiplier >= 3) {
      Haptic.medium(60);
    } else {
      Haptic.medium(40);
    }

    // Green flash on collect
    this.cameras.main.flash(80, 100, 255, 100, false);

    // Effects + visual polish
    this.effects.emitCollectSparkle(cx, cy);
    this.effects.showFloatingScore(cx, cy, score);
    this.effects.emitSparkleTrail(cx, cy, this.scoreText.x + 30, this.scoreText.y);
    this.player.popCollect();

    // Combo HUD — bouncy scale on each increment
    if (multiplier > 1) {
      this.comboText.setText(`x${multiplier}`).setAlpha(1);
      // Bouncy scale effect on combo text
      this.comboText.setScale(1.5);
      this.tweens.add({
        targets: this.comboText,
        scaleX: 1,
        scaleY: 1,
        duration: 250,
        ease: 'Back.easeOut',
      });
    }

    // Himachali speech bubbles + vocal effects on collectibles + combos
    if (multiplier === 5) {
      // Max combo — triumph vocal
      this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.comboMax, '#FFD700');
      SoundGenerator.playVocalTriumph();
    } else if (multiplier >= 3) {
      // High combo — whoop vocal
      this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.comboHigh, '#FF8C00');
      SoundGenerator.playVocalWhoop();
    } else if (Math.random() < 0.3) {
      // Regular collectible — 30% chance cheer
      const pool = collectibleType === 'apple' ? BUBBLE_POOLS.apple
        : collectibleType === 'monal-feather' ? BUBBLE_POOLS.feather
        : BUBBLE_POOLS.dham;
      this.showBubble(this.player.x + 20, this.player.y - 65, pool);
      SoundGenerator.playVocalCheer();
    }

    // Combo glow border at x4+
    if (multiplier >= 4 && !this.comboGlow) {
      this.comboGlow = this.add.rectangle(
        GAME_WIDTH / 2, GAME_HEIGHT / 2,
        GAME_WIDTH - 4, GAME_HEIGHT - 4,
        0xFFD700, 0
      ).setDepth(14).setStrokeStyle(3, 0xFFD700, 0.4);
      this.tweens.add({
        targets: this.comboGlow,
        alpha: 0.15,
        duration: 400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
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
    const type = p.powerUpType;
    p.destroy();

    // Sound & effects + daily challenge tracking
    this.effects.emitCollectSparkle(px, py);
    this.challengeTracker.trackPowerUp(type);

    switch (type) {
      case 'shawl':
        this.activateShawl();
        break;
      case 'hadimba-sprint':
        this.activateSprint();
        break;
      case 'bijli-lightning':
        this.activateLightning();
        break;
      case 'beas-healing':
        this.activateHealing();
        break;
    }
  }

  private activateShawl(): void {
    this.isShielded = true;
    this.shieldTimer = SHIELD_DURATION;
    this.shieldText.setText('🛡️ SHAWL SHIELD').setAlpha(1);
    this.shieldOverlay = this.add.rectangle(
      this.player.x, this.player.y,
      36, 52, 0x66CCFF, 0.25
    ).setDepth(4);
    SoundGenerator.playPowerUp();
    SoundGenerator.playVocalHmm();
    Haptic.medium(50);
    this.effects.showPowerUpText('🧣 Kullu Shawl!', '#FF6666');
    this.time.delayedCall(400, () => this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.shawl, '#66CCFF'));
  }

  private activateSprint(): void {
    this.isSprintActive = true;
    this.sprintTimer = SPRINT_DURATION;
    this.sprintOverlay = this.add.rectangle(
      this.player.x, this.player.y,
      36, 52, 0xFF4444, 0.25
    ).setDepth(4);
    SoundGenerator.playSprint();
    SoundGenerator.playVocalHmm();
    Haptic.strong(100);
    this.effects.showPowerUpText('🔥 Hadimba\'s Sprint!', '#FF4444');
    this.time.delayedCall(400, () => this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.sprint, '#FF4444'));
  }

  private endSprint(): void {
    this.isSprintActive = false;
    this.sprintTimer = 0;
    if (this.sprintOverlay) {
      this.sprintOverlay.destroy();
      this.sprintOverlay = null;
    }
  }

  private activateLightning(): void {
    this.lightningCharges = LIGHTNING_CHARGES;
    this.lightningOverlay = this.add.rectangle(
      this.player.x, this.player.y,
      36, 52, 0xFFDD00, 0.2
    ).setDepth(4);
    SoundGenerator.playLightning();
    SoundGenerator.playVocalHmm();
    Haptic.medium(60);
    this.effects.showPowerUpText('⚡ Bijli Mahadev!', '#FFDD00');
    this.time.delayedCall(400, () => this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.lightning, '#FFDD00'));
  }

  private removeLightning(): void {
    this.lightningCharges = 0;
    if (this.lightningOverlay) {
      this.lightningOverlay.destroy();
      this.lightningOverlay = null;
    }
  }

  private activateHealing(): void {
    this.isHealingActive = true;
    this.healingTimer = HEALING_DURATION;
    this.preHealingSpeed = this.currentSpeed;
    this.healingOverlay = this.add.rectangle(
      this.player.x, this.player.y,
      36, 52, 0x3498DB, 0.25
    ).setDepth(4);
    SoundGenerator.playHealing();
    SoundGenerator.playVocalHmm();
    Haptic.medium(50);
    this.effects.showPowerUpText('💧 Beas Kund Healing!', '#3498DB');
    this.time.delayedCall(400, () => this.showBubble(this.player.x + 20, this.player.y - 65, BUBBLE_POOLS.healing, '#3498DB'));
  }

  private endHealing(): void {
    this.isHealingActive = false;
    this.healingTimer = 0;
    if (this.healingOverlay) {
      this.healingOverlay.destroy();
      this.healingOverlay = null;
    }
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
