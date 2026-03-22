import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_RESOLUTION, ASSET_SCALE, getChallengeScore, ZONE_2_THRESHOLD, ZONE_3_THRESHOLD } from '../config';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { generateScoreCard } from '../utils/ScoreCardGenerator';
import { BadgeManager } from '../utils/BadgeManager';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameOverScene' });
  }

  create(data: { score: number; newBadges?: Array<{ name: string; icon: string }> }): void {
    const tS = 1 / ASSET_SCALE;
    const score = data.score;
    const challenge = getChallengeScore();

    // Determine current zone name for score card
    const zoneName = score >= ZONE_3_THRESHOLD ? 'Spiti Valley' : score >= ZONE_2_THRESHOLD ? 'Shimla Ridge' : 'Kullu Valley';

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

    // Challenge result (if applicable)
    if (challenge !== null) {
      if (score >= challenge) {
        const challengeText = this.add.text(GAME_WIDTH / 2, 165, '🎉 CHALLENGE BEATEN!', {
          fontSize: '16px',
          fontFamily: 'Arial Black, Arial',
          color: '#44FF44',
          stroke: '#000000',
          strokeThickness: 2,
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
        this.tweens.add({
          targets: challengeText,
          scaleX: 1.1,
          scaleY: 1.1,
          duration: 600,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      } else {
        this.add.text(GAME_WIDTH / 2, 165, `😤 So close! Beat ${challenge} next time!`, {
          fontSize: '12px',
          fontFamily: 'Arial',
          color: '#FFA500',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
      }
    }

    // Kullu divider
    this.add.tileSprite(GAME_WIDTH / 2 - 80, challenge !== null ? 185 : 170, 160, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.5).setTileScale(tS, tS);

    // Score
    this.add.text(GAME_WIDTH / 2, 230, `Score: ${score}`, {
      fontSize: '28px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Best score
    const best = ScoreManager.getBestScore();
    const isNewBest = score >= best && score > 0;

    if (isNewBest) {
      const newBestText = this.add.text(GAME_WIDTH / 2, 275, '🏆 NEW BEST! 🏆', {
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
      this.add.text(GAME_WIDTH / 2, 275, `Best: ${best}`, {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#CCCCCC',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // Kullu divider
    this.add.tileSprite(GAME_WIDTH / 2 - 80, 310, 160, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.5).setTileScale(tS, tS);

    // Play Again button with shadow
    this.add.rectangle(GAME_WIDTH / 2 + 2, 362, 180, 48, 0x1A3D6E, 0.4);
    const btn = this.add.rectangle(GAME_WIDTH / 2, 360, 180, 48, 0x2B5EA7, 1)
      .setInteractive({ useHandCursor: true });
    this.add.rectangle(GAME_WIDTH / 2, 360, 182, 50, 0xFFFFFF, 0.2);
    const btnText = this.add.text(GAME_WIDTH / 2, 360, '▶  PLAY AGAIN', {
      fontSize: '18px',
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

    // ─── Share Buttons ───
    const shareY = 420;
    const shareUrl = `https://hillrun.fun?challenge=${score}`;

    // Build share message
    let shareMessage: string;
    if (challenge !== null && score >= challenge) {
      shareMessage = `I beat the ${challenge}-point challenge with ${score} in Hill Run! 🏔️\nCan you beat me? 👇\n${shareUrl}`;
    } else {
      shareMessage = `I scored ${score} in Hill Run 🏔️ — a Himachali endless runner!\nCan you beat me? 👇\n${shareUrl}`;
    }

    // WhatsApp button
    const waBtn = this.add.rectangle(GAME_WIDTH / 2 - 100, shareY, 86, 34, 0x25D366, 1)
      .setInteractive({ useHandCursor: true });
    this.add.text(GAME_WIDTH / 2 - 100, shareY, '💬 Share', {
      fontSize: '12px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    waBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      window.open('https://wa.me/?text=' + encodeURIComponent(shareMessage), '_blank');
    });

    // Twitter/X button
    const twBtn = this.add.rectangle(GAME_WIDTH / 2, shareY, 86, 34, 0x000000, 1)
      .setInteractive({ useHandCursor: true });
    this.add.text(GAME_WIDTH / 2, shareY, '𝕏 Tweet', {
      fontSize: '12px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    twBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareMessage), '_blank');
    });

    // Copy Link button
    const copyBtn = this.add.rectangle(GAME_WIDTH / 2 + 100, shareY, 86, 34, 0x666666, 1)
      .setInteractive({ useHandCursor: true });
    const copyText = this.add.text(GAME_WIDTH / 2 + 100, shareY, '🔗 Copy', {
      fontSize: '12px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    copyBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      navigator.clipboard.writeText(shareUrl).then(() => {
        copyText.setText('✓ Copied!');
        this.time.delayedCall(2000, () => {
          copyText.setText('🔗 Copy');
        });
      }).catch(() => {
        // Fallback: select+copy via textarea
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copyText.setText('✓ Copied!');
        this.time.delayedCall(2000, () => {
          copyText.setText('🔗 Copy');
        });
      });
    });

    // ─── Save Card Button ───
    const cardBtn = this.add.rectangle(GAME_WIDTH / 2, shareY + 42, 130, 32, 0x8B4513, 1)
      .setInteractive({ useHandCursor: true });
    this.add.text(GAME_WIDTH / 2, shareY + 42, '📸 Save Card', {
      fontSize: '12px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    cardBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      generateScoreCard(score, Math.max(best, score), zoneName);
    });

    // ─── Badges ───
    const unlockedBadges = BadgeManager.getUnlocked();
    const totalBadges = BadgeManager.getTotalBadges();
    const badgeY = 490;

    // New badges earned this run
    const newBadges = data.newBadges || [];
    if (newBadges.length > 0) {
      const badgeStr = newBadges.map(b => `${b.icon} ${b.name}`).join('  ');
      const newBadgeText = this.add.text(GAME_WIDTH / 2, badgeY, badgeStr, {
        fontSize: '11px',
        fontFamily: 'Arial Black, Arial',
        color: '#FFD700',
        stroke: '#000000',
        strokeThickness: 2,
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
      this.tweens.add({
        targets: newBadgeText,
        scaleX: 1.1,
        scaleY: 1.1,
        duration: 400,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeInOut',
      });
    }

    // Badge count
    this.add.text(GAME_WIDTH / 2, badgeY + 20, `Badges: ${unlockedBadges.length}/${totalBadges}`, {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#AAAAAA',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Tips
    this.add.text(GAME_WIDTH / 2, 540, 'Tap to jump · Swipe ↓ to slide', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    this.add.text(GAME_WIDTH / 2, 558, 'Collect apples to revive · Grab power-ups!', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Fade in
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }
}
