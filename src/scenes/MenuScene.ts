import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    // Background
    this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0);

    // Kullu border — top edge
    this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85);

    // Mute toggle (top-right)
    const muteBtn = this.add.text(GAME_WIDTH - 10, 14, SoundGenerator.muted ? '🔇' : '🔊', {
      fontSize: '18px',
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setDepth(5);
    muteBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      const muted = SoundGenerator.toggleMute();
      muteBtn.setText(muted ? '🔇' : '🔊');
    });

    // Title
    const title = this.add.text(GAME_WIDTH / 2, 120, 'HILL RUN', {
      fontSize: '44px',
      fontFamily: 'Arial Black, Arial',
      color: '#2B5EA7',
      stroke: '#FFFFFF',
      strokeThickness: 6,
    }).setOrigin(0.5);

    // Title shadow for depth
    this.add.text(GAME_WIDTH / 2 + 2, 122, 'HILL RUN', {
      fontSize: '44px',
      fontFamily: 'Arial Black, Arial',
      color: '#1A3D6E',
      stroke: '#1A3D6E',
      strokeThickness: 6,
    }).setOrigin(0.5).setAlpha(0.3).setDepth(-1);

    // Subtitle
    this.add.text(GAME_WIDTH / 2, 170, 'A Himachal Adventure — Devbhoomi', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#4A7C59',
    }).setOrigin(0.5);

    // Kullu border — divider after title
    this.add.tileSprite(GAME_WIDTH / 2 - 100, 195, 200, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.7);

    // Animated runner sprite (walking in place)
    const runner = this.add.sprite(GAME_WIDTH / 2, 250, 'runner-run-1').setScale(1.4);
    if (this.anims.exists('run')) {
      runner.play('run');
    }

    // Play button — rounded look with shadow
    const btnShadow = this.add.rectangle(GAME_WIDTH / 2 + 2, 332, 160, 50, 0x1A3D6E, 0.4);
    const btn = this.add.rectangle(GAME_WIDTH / 2, 330, 160, 50, 0x2B5EA7, 1)
      .setInteractive({ useHandCursor: true });
    // Button border highlight
    this.add.rectangle(GAME_WIDTH / 2, 330, 162, 52, 0xFFFFFF, 0.2);
    const btnText = this.add.text(GAME_WIDTH / 2, 330, '▶  PLAY', {
      fontSize: '24px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
    }).setOrigin(0.5).setDepth(2);

    // Pulse animation on play button
    this.tweens.add({
      targets: [btn, btnShadow, btnText],
      scaleX: 1.04,
      scaleY: 1.04,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Best score
    const best = ScoreManager.getBestScore();
    if (best > 0) {
      this.add.text(GAME_WIDTH / 2, 390, `🏆 Best: ${best}`, {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#5A5A5A',
      }).setOrigin(0.5);
    }

    // ─── How to Play section ───
    const howY = 440;

    this.add.text(GAME_WIDTH / 2, howY, 'HOW TO PLAY', {
      fontSize: '11px',
      fontFamily: 'Arial Black, Arial',
      color: '#888888',
      letterSpacing: 2,
    }).setOrigin(0.5);

    // Three columns: Jump / Collect / Avoid
    const cols = [
      { x: GAME_WIDTH / 2 - 110, sprite: 'runner-jump', label: 'Tap to Jump', scale: 0.8 },
      { x: GAME_WIDTH / 2, sprite: 'apple', label: 'Collect Items', scale: 1.1 },
      { x: GAME_WIDTH / 2 + 110, sprite: 'cow', label: 'Avoid Obstacles', scale: 0.8 },
    ];

    cols.forEach(col => {
      this.add.sprite(col.x, howY + 30, col.sprite).setScale(col.scale);
      this.add.text(col.x, howY + 55, col.label, {
        fontSize: '10px',
        fontFamily: 'Arial',
        color: '#666666',
      }).setOrigin(0.5);
    });

    // Collectibles guide
    this.add.text(GAME_WIDTH / 2, howY + 80, '🍎 Apple +50    🪶 Feather +75    🍽️ Dham +100    🧣 Shield!', {
      fontSize: '9px',
      fontFamily: 'Arial',
      color: '#888888',
    }).setOrigin(0.5);

    // Kullu border — bottom edge
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85);

    // Start game on tap anywhere or space/enter key
    const startGame = () => {
      SoundGenerator.resume();
      SoundGenerator.playClick();
      this.scene.start('GameScene');
    };
    btn.on('pointerdown', startGame);
    this.input.on('pointerdown', startGame);
    this.input.keyboard?.on('keydown-SPACE', startGame);
    this.input.keyboard?.on('keydown-ENTER', startGame);

    // DOM-level fallback for environments where Phaser input doesn't fire
    const canvas = this.game.canvas;
    const domHandler = () => {
      canvas.removeEventListener('mousedown', domHandler);
      canvas.removeEventListener('touchstart', domHandler);
      startGame();
    };
    canvas.addEventListener('mousedown', domHandler);
    canvas.addEventListener('touchstart', domHandler);

    // Fade in
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }
}
