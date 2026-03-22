import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_RESOLUTION, ASSET_SCALE } from '../config';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameOverScene' });
  }

  create(data: { score: number }): void {
    const tS = 1 / ASSET_SCALE;

    // Dim background
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.65);

    // Kullu borders — top and bottom
    this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.7).setTileScale(tS, tS);
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.7).setTileScale(tS, tS);

    // Dead runner sprite — display at 1x size
    this.add.sprite(GAME_WIDTH / 2 - 100, 130, 'runner-dead')
      .setDisplaySize(32 * 1.2, 48 * 1.2).setTint(0xFF6666).setAlpha(0.8);

    // Game Over title
    this.add.text(GAME_WIDTH / 2, 120, 'GAME OVER', {
      fontSize: '36px',
      fontFamily: 'Arial Black, Arial',
      color: '#FF4444',
      stroke: '#000000',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Kullu divider
    this.add.tileSprite(GAME_WIDTH / 2 - 80, 170, 160, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.5).setTileScale(tS, tS);

    // Score
    this.add.text(GAME_WIDTH / 2, 230, `Score: ${data.score}`, {
      fontSize: '28px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Best score
    const best = ScoreManager.getBestScore();
    const isNewBest = data.score >= best && data.score > 0;

    if (isNewBest) {
      const newBestText = this.add.text(GAME_WIDTH / 2, 290, '🏆 NEW BEST! 🏆', {
        fontSize: '18px',
        fontFamily: 'Arial Black, Arial',
        color: '#FFD700',
        stroke: '#000000',
        strokeThickness: 2,
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);

      this.tweens.add({
        targets: newBestText,
        scaleX: 1.15,
        scaleY: 1.15,
        duration: 500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.add.text(GAME_WIDTH / 2, 290, `Best: ${best}`, {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#CCCCCC',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // Kullu divider
    this.add.tileSprite(GAME_WIDTH / 2 - 80, 330, 160, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.5).setTileScale(tS, tS);

    // Play Again button with shadow
    this.add.rectangle(GAME_WIDTH / 2 + 2, 412, 180, 54, 0x1A3D6E, 0.4);
    const btn = this.add.rectangle(GAME_WIDTH / 2, 410, 180, 54, 0x2B5EA7, 1)
      .setInteractive({ useHandCursor: true });
    this.add.rectangle(GAME_WIDTH / 2, 410, 182, 56, 0xFFFFFF, 0.2);
    const btnText = this.add.text(GAME_WIDTH / 2, 410, '▶  PLAY AGAIN', {
      fontSize: '20px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    // Pulse
    this.tweens.add({
      targets: [btn, btnText],
      scaleX: 1.04,
      scaleY: 1.04,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Mute toggle
    const muteBtn = this.add.text(GAME_WIDTH - 10, 14, SoundGenerator.muted ? '🔇' : '🔊', {
      fontSize: '18px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    muteBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      const muted = SoundGenerator.toggleMute();
      muteBtn.setText(muted ? '🔇' : '🔊');
    });

    btn.on('pointerdown', () => {
      SoundGenerator.playClick();
      this.scene.start('GameScene');
    });

    // Tips
    this.add.text(GAME_WIDTH / 2, 500, 'Tap to jump over obstacles', {
      fontSize: '11px',
      fontFamily: 'Arial',
      color: '#AAAAAA',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    this.add.text(GAME_WIDTH / 2, 530, 'Collect apples, feathers & dham plates for points', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    this.add.text(GAME_WIDTH / 2, 560, 'Grab the Kullu shawl for a shield!', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Fade in
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }
}
