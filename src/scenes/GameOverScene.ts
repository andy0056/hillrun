import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_RESOLUTION, ASSET_SCALE, getChallengeScore, ZONE_2_THRESHOLD, ZONE_3_THRESHOLD, DEATH_CAPTIONS } from '../config';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { generateScoreCard, generateDeathMemeCard } from '../utils/ScoreCardGenerator';
import { BadgeManager } from '../utils/BadgeManager';
import { ObstacleType } from '../objects/Obstacle';
import { Haptic } from '../utils/HapticManager';
import { ChallengeDefinition, getDailyStreak } from '../utils/DailyChallenge';

// Contextual death tips with Himachali flavor
const DEATH_TIPS: Record<string, string> = {
  'pothole': 'Bhaiji, tap karke jump karo! Pothole se bacho!',
  'monkey': 'Oye! Bandar se bachne ke liye jump time karo!',
  'cow': 'Ara, double-tap se double jump kar sakta hai!',
  'yak': 'Yak bada hai, bhaiji! Jaldi jump maar!',
  'landslide': 'Landslide! Aage dekh ke chal, ara!',
  'temple-bell': 'Temple bell! Swipe down karke slide kar, bhaiji!',
  'hrtc-bus': 'Bus ka horn suna? Uske baad turant jump maar!',
};

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameOverScene' });
  }

  create(data: {
    score: number;
    newBadges?: Array<{ name: string; icon: string }>;
    deathCause?: ObstacleType;
    challengeComplete?: boolean;
    challengeProgress?: { current: number; target: number };
    challengeInfo?: ChallengeDefinition;
  }): void {
    const tS = 1 / ASSET_SCALE;
    const score = data.score;
    const challenge = getChallengeScore();
    const deathCause = data.deathCause || 'pothole';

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
        const challengeText = this.add.text(GAME_WIDTH / 2, 165, '\u{1F389} CHALLENGE BEATEN!', {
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
        this.add.text(GAME_WIDTH / 2, 165, `\u{1F624} So close! Beat ${challenge} next time!`, {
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
    this.add.text(GAME_WIDTH / 2, 215, `Score: ${score}`, {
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
      const newBestText = this.add.text(GAME_WIDTH / 2, 255, '\u{1F3C6} NEW BEST! \u{1F3C6}', {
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
      this.add.text(GAME_WIDTH / 2, 255, `Best: ${best}`, {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#CCCCCC',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // ─── Contextual Death Tip ───
    const tip = DEATH_TIPS[deathCause] || DEATH_TIPS['pothole'];
    this.add.text(GAME_WIDTH / 2, 285, tip, {
      fontSize: '11px',
      fontFamily: 'Arial',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 1,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // ─── Daily Challenge Result ───
    const chInfo = data.challengeInfo;
    const chComplete = data.challengeComplete;
    const chProgress = data.challengeProgress;
    let retryOffset = 0;

    if (chInfo) {
      if (chComplete) {
        const streak = getDailyStreak();
        const streakStr = streak > 1 ? ` \u{1F525}${streak} streak!` : '';
        const chText = this.add.text(GAME_WIDTH / 2, 305, `\u{1F64F} ${chInfo.devta} is pleased!${streakStr}`, {
          fontSize: '12px',
          fontFamily: 'Arial Black, Arial',
          color: '#44FF44',
          stroke: '#000000',
          strokeThickness: 2,
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
        this.tweens.add({
          targets: chText,
          scaleX: 1.08, scaleY: 1.08,
          duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        });
        retryOffset = 25;
      } else if (chProgress) {
        this.add.text(GAME_WIDTH / 2, 305, `\u{1F3AF} ${chInfo.title}: ${chProgress.current}/${chProgress.target} \u2014 try again!`, {
          fontSize: '10px',
          fontFamily: 'Arial',
          color: '#FFD700',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
        retryOffset = 25;
      }
    }

    // Kullu divider
    this.add.tileSprite(GAME_WIDTH / 2 - 80, 320 + retryOffset, 160, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.5).setTileScale(tS, tS);

    // ─── TAP TO RETRY — large, prominent, pulsing ───
    this.add.rectangle(GAME_WIDTH / 2 + 2, 350 + retryOffset, 220, 54, 0x1A3D6E, 0.4);
    const retryBtn = this.add.rectangle(GAME_WIDTH / 2, 348 + retryOffset, 220, 54, 0x27AE60, 1)
      .setInteractive({ useHandCursor: true });
    this.add.rectangle(GAME_WIDTH / 2, 348 + retryOffset, 222, 56, 0xFFFFFF, 0.2);
    const retryText = this.add.text(GAME_WIDTH / 2, 348 + retryOffset, '\u25B6  TAP TO RETRY', {
      fontSize: '20px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    // Pulse animation — green button draws attention
    this.tweens.add({
      targets: [retryBtn, retryText],
      scaleX: 1.05,
      scaleY: 1.05,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Mute toggle
    const muteBtn = this.add.text(GAME_WIDTH - 10, 14, SoundGenerator.muted ? '\u{1F507}' : '\u{1F50A}', {
      fontSize: '18px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    muteBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      const muted = SoundGenerator.toggleMute();
      muteBtn.setText(muted ? '\u{1F507}' : '\u{1F50A}');
    });

    // Menu button (top-left)
    const menuBtn = this.add.text(10, 14, '☰ Menu', {
      fontSize: '14px',
      fontFamily: 'Arial',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    menuBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      this.scene.start('MenuScene');
    });

    retryBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      Haptic.light(15);
      this.scene.start('GameScene');
    });

    // ─── Share Buttons ───
    const shareY = 400 + retryOffset;
    const shareUrl = `https://hillrun.fun?challenge=${score}`;

    // Build share message
    let shareMessage: string;
    if (challenge !== null && score >= challenge) {
      shareMessage = `I beat the ${challenge}-point challenge with ${score} in Hill Run! \u{1F3D4}\uFE0F\nCan you beat me? \u{1F447}\n${shareUrl}`;
    } else {
      shareMessage = `I scored ${score} in Hill Run \u{1F3D4}\uFE0F \u2014 a Himachali endless runner!\nCan you beat me? \u{1F447}\n${shareUrl}`;
    }

    // WhatsApp button
    const waBtn = this.add.rectangle(GAME_WIDTH / 2 - 100, shareY, 86, 34, 0x25D366, 1)
      .setInteractive({ useHandCursor: true });
    this.add.text(GAME_WIDTH / 2 - 100, shareY, '\u{1F4AC} Share', {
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
    this.add.text(GAME_WIDTH / 2, shareY, '\u{1D54F} Tweet', {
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
    const copyText = this.add.text(GAME_WIDTH / 2 + 100, shareY, '\u{1F517} Copy', {
      fontSize: '12px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    copyBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      navigator.clipboard.writeText(shareUrl).then(() => {
        copyText.setText('\u2713 Copied!');
        this.time.delayedCall(2000, () => {
          copyText.setText('\u{1F517} Copy');
        });
      }).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copyText.setText('\u2713 Copied!');
        this.time.delayedCall(2000, () => {
          copyText.setText('\u{1F517} Copy');
        });
      });
    });

    // ─── Save Card / Khatam Card Buttons (side by side) ───
    const cardBtn = this.add.rectangle(GAME_WIDTH / 2 - 62, shareY + 42, 110, 32, 0x8B4513, 1)
      .setInteractive({ useHandCursor: true });
    this.add.text(GAME_WIDTH / 2 - 62, shareY + 42, '\u{1F4F8} Save Card', {
      fontSize: '11px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    const khatamBtn = this.add.rectangle(GAME_WIDTH / 2 + 62, shareY + 42, 110, 32, 0x8B1A1A, 1)
      .setInteractive({ useHandCursor: true });
    this.add.text(GAME_WIDTH / 2 + 62, shareY + 42, '\u{1F480} Khatam Card', {
      fontSize: '11px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    khatamBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      const captions = DEATH_CAPTIONS[deathCause] || DEATH_CAPTIONS['pothole'];
      const caption = Phaser.Utils.Array.GetRandom(captions);
      generateDeathMemeCard(this, score, deathCause, zoneName, caption);
    });

    cardBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      generateScoreCard(score, Math.max(best, score), zoneName);
    });

    // ─── Badges ───
    const unlockedBadges = BadgeManager.getUnlocked();
    const totalBadges = BadgeManager.getTotalBadges();
    const badgeY = shareY + 75;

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

    // Controls reminder
    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 50, 'Tap to jump \u00B7 Swipe \u2193 to slide', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 34, 'Collect apples to revive \u00B7 Grab power-ups!', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Fade in (faster for quicker retry)
    this.cameras.main.fadeIn(200, 0, 0, 0);
  }
}
