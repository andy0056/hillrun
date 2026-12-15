import Phaser from 'phaser';
import { fitCamera, pointerWorldY } from '../utils/View';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y, TEXT_RESOLUTION, ASSET_SCALE, FONT_DISPLAY, FONT_BODY } from '../config';
import { SoundGenerator } from '../utils/SoundGenerator';
import { Haptic } from '../utils/HapticManager';
import { logEvent } from '../utils/Analytics';
import { storage } from '../utils/SafeStorage';
import { ENDLESS_RUN } from '../utils/Rasta';

const HAS_PLAYED_KEY = 'hillrun-hasPlayed';

// Storage can be blocked (some in-app browsers and private modes). A finished run
// is then remembered for the rest of the visit at least, so the first-run
// treatment is not handed out again on every retry.
let playedThisVisit = false;

/** True until the player's first real run has ended. The tutorial does not count. */
export function isFirstRun(): boolean {
  if (playedThisVisit) return false;
  return !storage.getItem(HAS_PLAYED_KEY);
}

/** Called by GameScene when a run ends. */
export function markPlayed(): void {
  playedThisVisit = true;
  storage.setItem(HAS_PLAYED_KEY, '1');
}

/** What crosses the screen on each step, and how long it takes to cross (ms). */
const STEP_PROPS = [
  { key: 'pothole', y: GROUND_Y - 10, w: 40, h: 20, duration: 4000 },
  { key: 'temple-bell', y: GROUND_Y - 60, w: 24, h: 24, duration: 4500 },
  { key: 'apple', y: GROUND_Y - 40, w: 24, h: 26, duration: 4000 },
];

/** Shown under the prompt after the prop has gone by untouched, one per step. */
const RETRY_LINES = [
  'Koi baat nahi — tap anywhere to jump!',
  'Koi baat nahi — swipe DOWN quickly, like a flick',
  'Koi baat nahi — tap to jump and grab it!',
];

const INSTRUCTION_Y = GROUND_Y - 120;

/**
 * Optional 3-step practice, opened from the menu's Tutorial link. It never
 * decides whether a player is "new": that is GameScene's business.
 * Step 1: "Tap to Jump!" — pothole approaches, player must jump
 * Step 2: "Swipe Down to Slide!" — temple bell approaches, player must slide
 * Step 3: "Collect items!" — apple approaches, player collects it
 * A prop that leaves the screen untouched comes round again, and Skip is always
 * there, so no step can strand anyone.
 */
export class TutorialScene extends Phaser.Scene {
  private step = 0;
  private player!: Phaser.GameObjects.Sprite;
  private obstacle!: Phaser.GameObjects.Sprite | null;
  private instructionText!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private handIcon!: Phaser.GameObjects.Text;
  private skipParts: Array<Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text> = [];
  private stepComplete = true;
  private misses = 0;
  private leaving = false;
  private pointerStartY = 0;
  private pointerStartTime = 0;

  constructor() {
    super({ key: 'TutorialScene' });
  }

  create(): void {
    fitCamera(this);
    const tS = 1 / ASSET_SCALE;

    // The scene object is reused on every visit, so its state is reset by hand.
    // stepComplete starts true: input is ignored until the first step begins.
    this.step = 0;
    this.stepComplete = true;
    this.misses = 0;
    this.leaving = false;
    this.obstacle = null;

    // Background
    this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0);

    // Ground line
    this.add.rectangle(GAME_WIDTH / 2, GROUND_Y, GAME_WIDTH, 4, 0x8B7355).setDepth(1);
    this.add.tileSprite(0, GROUND_Y, GAME_WIDTH, GAME_HEIGHT - GROUND_Y, 'ground')
      .setOrigin(0, 0).setDepth(1).setTileScale(tS, tS);

    // Kullu borders
    this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS).setDepth(9);
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS).setDepth(9);

    // "TUTORIAL" header
    this.add.text(GAME_WIDTH / 2, 40, 'LEARN TO PLAY', {
      fontSize: '20px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#2B5EA7',
      stroke: '#FFFFFF',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Skip — the way out at any moment. Top-right, clear of where thumbs swipe;
    // 64x44 keeps it a comfortable touch target.
    const skipBtn = this.add.rectangle(GAME_WIDTH - 42, 38, 64, 44, 0x000000, 0.35)
      .setStrokeStyle(1, 0xFFFFFF, 0.7).setDepth(11).setInteractive({ useHandCursor: true });
    const skipText = this.add.text(GAME_WIDTH - 42, 38, 'Skip »', {
      fontSize: '14px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(12);
    this.skipParts = [skipBtn, skipText];
    skipBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      this.skipTutorial();
    });

    // Player sprite
    this.player = this.add.sprite(80, GROUND_Y - 24, 'runner-run-1')
      .setDisplaySize(32, 48).setDepth(5);
    if (this.anims.exists('run')) {
      this.player.play('run');
    }

    // Instruction text (center screen)
    this.instructionText = this.add.text(GAME_WIDTH / 2, INSTRUCTION_Y, '', {
      fontSize: '22px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Sub-instruction text
    this.subText = this.add.text(GAME_WIDTH / 2, GROUND_Y - 88, '', {
      fontSize: '12px',
      fontFamily: FONT_BODY,
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 2,
      align: 'center',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Hand/arrow icon (animated)
    this.handIcon = this.add.text(GAME_WIDTH / 2, GROUND_Y - 55, '', {
      fontSize: '28px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Step counter dots
    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 30, '●  ○  ○', {
      fontSize: '14px',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10).setName('dots');

    // Input
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.pointerStartY = pointerWorldY(pointer);
      this.pointerStartTime = Date.now();
      this.handleTap();
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const dy = pointerWorldY(pointer) - this.pointerStartY;
      const dt = Date.now() - this.pointerStartTime;
      if (dy > 40 && dt < 300) {
        this.handleSwipeDown();
      }
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.handleTap());
    this.input.keyboard?.on('keydown-DOWN', () => this.handleSwipeDown());
    this.input.keyboard?.on('keydown-ESC', () => this.skipTutorial());

    logEvent('tutorial_start');

    // Start step 1
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.time.delayedCall(500, () => this.startStep(0));
  }

  /** Leaves for the game at once, whatever the tutorial was in the middle of. */
  private skipTutorial(): void {
    if (this.leaving) return;
    this.leaving = true;
    logEvent('tutorial_skip', { step: this.step + 1 });
    SoundGenerator.playClick();
    this.scene.start('GameScene', ENDLESS_RUN);
  }

  private startStep(step: number): void {
    if (this.leaving) return;
    this.step = step;
    this.stepComplete = false;
    this.misses = 0;
    this.obstacle = null;

    // Update dots
    const dots = this.children.getByName('dots') as Phaser.GameObjects.Text;
    if (dots) {
      const d = ['○', '○', '○'];
      d[step] = '●';
      dots.setText(d.join('  '));
    }

    // Reset player position
    this.player.setPosition(80, GROUND_Y - 24);
    if (this.anims.exists('run')) {
      this.player.play('run');
    }

    // Undo whatever the previous step (or its louder swipe hint) did to the prompt
    this.tweens.killTweensOf(this.handIcon);
    this.instructionText.setScale(1).setY(INSTRUCTION_Y);
    this.subText.setScale(1);
    this.handIcon.setScale(1).setAlpha(1);

    switch (step) {
      case 0:
        this.instructionText.setText('Tap to Jump!');
        this.subText.setText('Jump over obstacles');
        this.handIcon.setText('\u{1F446}');
        this.handIcon.setPosition(GAME_WIDTH / 2, GROUND_Y - 55);
        this.tweens.add({
          targets: this.handIcon,
          y: GROUND_Y - 65,
          duration: 500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;

      case 1:
        this.instructionText.setText('Swipe Down to Slide!');
        this.subText.setText('Slide under high obstacles');
        this.handIcon.setText('\u{1F447}');
        this.handIcon.setPosition(GAME_WIDTH / 2, GROUND_Y - 65);
        this.tweens.add({
          targets: this.handIcon,
          y: GROUND_Y - 45,
          duration: 500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;

      case 2:
        this.instructionText.setText('Collect Items!');
        this.subText.setText('\u{1F34E} Apples let you revive · Double-tap for double jump!');
        this.handIcon.setText('\u{1F34E}');
        this.handIcon.setPosition(GAME_WIDTH / 2, GROUND_Y - 65);
        this.tweens.add({
          targets: this.handIcon,
          scaleX: 1.3,
          scaleY: 1.3,
          duration: 400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        break;
    }

    // The pothole, bell or apple for this step comes in shortly after the prompt
    this.time.delayedCall(800, () => this.spawnStepObstacle(step));
  }

  /** Sends this step's prop across the screen. If it gets all the way across
   *  untouched, handleMiss() brings it round again. */
  private spawnStepObstacle(step: number): void {
    // A timer left over from an earlier step, or the step was done before anything spawned
    if (this.leaving || this.step !== step || this.stepComplete) return;

    const prop = STEP_PROPS[step];
    const sprite = this.add.sprite(GAME_WIDTH + 30, prop.y, prop.key)
      .setDisplaySize(prop.w, prop.h).setDepth(5);
    this.obstacle = sprite;
    this.tweens.add({
      targets: sprite,
      x: -50,
      duration: prop.duration,
      ease: 'Linear',
      onComplete: () => this.handleMiss(step, sprite),
    });
  }

  /** The prop left the screen without the player doing the step: repeat the step
   *  instead of leaving them looking at an empty road. */
  private handleMiss(step: number, sprite: Phaser.GameObjects.Sprite): void {
    sprite.destroy();
    if (this.obstacle === sprite) this.obstacle = null;
    // Not a miss if the step was completed while the prop was on its way out
    if (this.leaving || this.step !== step || this.stepComplete) return;

    this.misses++;
    if (step === 1 && this.misses >= 2) {
      this.showExplicitSwipeHint();
    } else {
      this.subText.setText(RETRY_LINES[step]);
    }
    this.time.delayedCall(500, () => this.spawnStepObstacle(step));
  }

  /** Two bells have gone by without a slide: spell the gesture out, and bigger.
   *  The swipe itself is judged exactly as before, the same way the game judges it. */
  private showExplicitSwipeHint(): void {
    this.instructionText.setText('SWIPE DOWN!').setScale(1.3).setY(INSTRUCTION_Y - 14);
    this.subText.setText('Finger on the screen, then flick it DOWN fast\nUngli rakho, jaldi se neeche kheencho!');
    this.tweens.killTweensOf(this.handIcon);
    this.handIcon.setText('\u{1F447}').setScale(1.5).setAlpha(1);
    this.handIcon.setPosition(GAME_WIDTH / 2, GROUND_Y - 40);
    // A one-way stroke, repeated: it shows the direction and the speed of the
    // flick, which a hand bobbing up and down does not.
    this.tweens.add({
      targets: this.handIcon,
      y: GROUND_Y + 15,
      alpha: 0.3,
      duration: 380,
      ease: 'Cubic.easeIn',
      repeat: -1,
      repeatDelay: 450,
    });
  }

  private handleTap(): void {
    if (this.stepComplete || this.leaving) return;

    if (this.step === 0) {
      // Jump animation
      this.stepComplete = true;
      SoundGenerator.playJump();
      Haptic.light(15);
      if (this.anims.exists('jump')) {
        this.player.play('jump');
      }
      this.tweens.add({
        targets: this.player,
        y: GROUND_Y - 70,
        duration: 300,
        yoyo: true,
        ease: 'Sine.easeOut',
        onComplete: () => {
          if (this.anims.exists('run')) this.player.play('run');
          this.player.y = GROUND_Y - 24;
          this.showStepSuccess();
        },
      });
    } else if (this.step === 2) {
      // Collect — just jump to intercept the apple
      this.stepComplete = true;
      SoundGenerator.playCoin(1);
      if (this.obstacle) {
        this.tweens.killTweensOf(this.obstacle);
        this.obstacle.destroy();
        this.obstacle = null;
      }
      this.showStepSuccess();
    }
  }

  private handleSwipeDown(): void {
    if (this.stepComplete || this.leaving) return;

    if (this.step === 1) {
      // Slide animation
      this.stepComplete = true;
      // The runner animations are registered by GameScene's Player, which a
      // first-time player hasn't reached yet — fall back to the crouched frame
      // itself so the slide is actually shown.
      if (this.anims.exists('slide')) {
        this.player.play('slide');
      } else {
        this.player.setTexture('runner-slide');
      }
      this.tweens.add({
        targets: this.player,
        y: GROUND_Y - 16,
        duration: 400,
        onComplete: () => {
          this.player.y = GROUND_Y - 24;
          if (this.anims.exists('run')) {
            this.player.play('run');
          } else {
            this.player.setTexture('runner-run-1');
          }
          this.showStepSuccess();
        },
      });
    }
  }

  private showStepSuccess(): void {
    if (this.leaving) return;

    // Kill obstacle if still alive
    if (this.obstacle) {
      this.tweens.killTweensOf(this.obstacle);
      this.obstacle.destroy();
      this.obstacle = null;
    }
    this.tweens.killTweensOf(this.handIcon);

    // Green checkmark
    const check = this.add.text(GAME_WIDTH / 2, GROUND_Y - 120, '✅', {
      fontSize: '36px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(15).setScale(0);

    this.tweens.add({
      targets: check,
      scaleX: 1,
      scaleY: 1,
      duration: 300,
      ease: 'Back.easeOut',
    });

    SoundGenerator.playClick();
    Haptic.medium(40);

    this.time.delayedCall(1000, () => {
      check.destroy();
      if (this.leaving) return;
      if (this.step < 2) {
        this.startStep(this.step + 1);
      } else {
        this.finishTutorial();
      }
    });
  }

  private finishTutorial(): void {
    // From here the scene is on its way out; Skip has nothing left to skip
    this.leaving = true;
    this.skipParts.forEach(part => part.setVisible(false));
    logEvent('tutorial_complete');

    // "You're ready!" message
    this.instructionText.setText('You\'re ready! \u{1F3D4}️').setScale(1).setY(INSTRUCTION_Y);
    this.subText.setText('');
    this.handIcon.setText('');

    this.tweens.add({
      targets: this.instructionText,
      scaleX: 1.2,
      scaleY: 1.2,
      duration: 400,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });

    this.time.delayedCall(1500, () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.scene.start('GameScene', ENDLESS_RUN);
      });
    });
  }
}
