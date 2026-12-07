import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y, TEXT_RESOLUTION, ASSET_SCALE } from '../config';
import { SoundGenerator } from '../utils/SoundGenerator';
import { Haptic } from '../utils/HapticManager';

const HAS_PLAYED_KEY = 'hillrun-hasPlayed';

export function isFirstRun(): boolean {
  return !localStorage.getItem(HAS_PLAYED_KEY);
}

export function markPlayed(): void {
  localStorage.setItem(HAS_PLAYED_KEY, '1');
}

/**
 * Interactive 3-step tutorial for first-time players.
 * Step 1: "Tap to Jump!" — pothole approaches, player must jump
 * Step 2: "Swipe Down to Slide!" — temple bell approaches, player must slide
 * Step 3: "Collect items!" — apple approaches, player collects it
 */
export class TutorialScene extends Phaser.Scene {
  private step = 0;
  private player!: Phaser.GameObjects.Sprite;
  private obstacle!: Phaser.GameObjects.Sprite | null;
  private instructionText!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private handIcon!: Phaser.GameObjects.Text;
  private stepComplete = false;
  private pointerStartY = 0;
  private pointerStartTime = 0;

  constructor() {
    super({ key: 'TutorialScene' });
  }

  create(): void {
    const tS = 1 / ASSET_SCALE;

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
      fontFamily: 'Arial Black, Arial',
      color: '#2B5EA7',
      stroke: '#FFFFFF',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Player sprite
    this.player = this.add.sprite(80, GROUND_Y - 24, 'runner-run-1')
      .setDisplaySize(32, 48).setDepth(5);
    if (this.anims.exists('run')) {
      this.player.play('run');
    }

    // Instruction text (center screen)
    this.instructionText = this.add.text(GAME_WIDTH / 2, GROUND_Y - 120, '', {
      fontSize: '22px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Sub-instruction text
    this.subText = this.add.text(GAME_WIDTH / 2, GROUND_Y - 88, '', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Hand/arrow icon (animated)
    this.handIcon = this.add.text(GAME_WIDTH / 2, GROUND_Y - 55, '', {
      fontSize: '28px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10);

    // Step counter dots
    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 30, '\u25CF  \u25CB  \u25CB', {
      fontSize: '14px',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(10).setName('dots');

    // Input
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.pointerStartY = pointer.y;
      this.pointerStartTime = Date.now();
      this.handleTap();
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const dy = pointer.y - this.pointerStartY;
      const dt = Date.now() - this.pointerStartTime;
      if (dy > 40 && dt < 300) {
        this.handleSwipeDown();
      }
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.handleTap());
    this.input.keyboard?.on('keydown-DOWN', () => this.handleSwipeDown());

    // Start step 1
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.time.delayedCall(500, () => this.startStep(0));
  }

  private startStep(step: number): void {
    this.step = step;
    this.stepComplete = false;
    this.obstacle = null;

    // Update dots
    const dots = this.children.getByName('dots') as Phaser.GameObjects.Text;
    if (dots) {
      const d = ['\u25CB', '\u25CB', '\u25CB'];
      d[step] = '\u25CF';
      dots.setText(d.join('  '));
    }

    // Reset player position
    this.player.setPosition(80, GROUND_Y - 24);
    if (this.anims.exists('run')) {
      this.player.play('run');
    }

    switch (step) {
      case 0:
        this.instructionText.setText('Tap to Jump!');
        this.subText.setText('Jump over obstacles');
        this.handIcon.setText('\u{1F446}');
        this.tweens.add({
          targets: this.handIcon,
          y: GROUND_Y - 65,
          duration: 500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        // Spawn pothole approaching slowly
        this.time.delayedCall(800, () => {
          if (this.step !== 0) return;
          this.obstacle = this.add.sprite(GAME_WIDTH + 30, GROUND_Y - 10, 'pothole')
            .setDisplaySize(40, 20).setDepth(5);
          this.tweens.add({
            targets: this.obstacle,
            x: -50,
            duration: 4000,
            ease: 'Linear',
          });
        });
        break;

      case 1:
        this.instructionText.setText('Swipe Down to Slide!');
        this.subText.setText('Slide under high obstacles');
        this.handIcon.setText('\u{1F447}');
        this.handIcon.setPosition(GAME_WIDTH / 2, GROUND_Y - 65);
        this.tweens.killTweensOf(this.handIcon);
        this.tweens.add({
          targets: this.handIcon,
          y: GROUND_Y - 45,
          duration: 500,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        // Spawn temple bell
        this.time.delayedCall(800, () => {
          if (this.step !== 1) return;
          this.obstacle = this.add.sprite(GAME_WIDTH + 30, GROUND_Y - 60, 'temple-bell')
            .setDisplaySize(24, 24).setDepth(5);
          this.tweens.add({
            targets: this.obstacle,
            x: -50,
            duration: 4500,
            ease: 'Linear',
          });
        });
        break;

      case 2:
        this.instructionText.setText('Collect Items!');
        this.subText.setText('\u{1F34E} Apples let you revive \u00B7 Double-tap for double jump!');
        this.handIcon.setText('\u{1F34E}');
        this.handIcon.setPosition(GAME_WIDTH / 2, GROUND_Y - 65);
        this.tweens.killTweensOf(this.handIcon);
        this.tweens.add({
          targets: this.handIcon,
          scaleX: 1.3,
          scaleY: 1.3,
          duration: 400,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        // Spawn apple at player height
        this.time.delayedCall(800, () => {
          if (this.step !== 2) return;
          this.obstacle = this.add.sprite(GAME_WIDTH + 30, GROUND_Y - 40, 'apple')
            .setDisplaySize(24, 26).setDepth(5);
          this.tweens.add({
            targets: this.obstacle,
            x: -50,
            duration: 4000,
            ease: 'Linear',
          });
        });
        break;
    }
  }

  private handleTap(): void {
    if (this.stepComplete) return;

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
    if (this.stepComplete) return;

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
    // Kill obstacle if still alive
    if (this.obstacle) {
      this.tweens.killTweensOf(this.obstacle);
      this.obstacle.destroy();
      this.obstacle = null;
    }
    this.tweens.killTweensOf(this.handIcon);

    // Green checkmark
    const check = this.add.text(GAME_WIDTH / 2, GROUND_Y - 120, '\u2705', {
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
      if (this.step < 2) {
        this.startStep(this.step + 1);
      } else {
        this.finishTutorial();
      }
    });
  }

  private finishTutorial(): void {
    markPlayed();

    // "You're ready!" message
    this.instructionText.setText('You\'re ready! \u{1F3D4}\uFE0F');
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
        this.scene.start('GameScene');
      });
    });
  }
}
