import Phaser from 'phaser';
import { fitCamera } from '../utils/View';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_RESOLUTION, ASSET_SCALE, FONT_DISPLAY, FONT_BODY } from '../config';
import { SoundGenerator } from '../utils/SoundGenerator';
import {
  getTomorrowChallenge,
  getTimeUntilNextChallenge,
  getDailyStreak,
  getMohraCollection,
  allMohrasCollected,
  getAllChallenges,
} from '../utils/DailyChallenge';
import { COSTUMES, DEV_SABHA_COSTUME_ID } from '../utils/CostumeManager';

export class DevSabhaScene extends Phaser.Scene {
  constructor() {
    super({ key: 'DevSabhaScene' });
  }

  create(): void {
    fitCamera(this);
    const tS = 1 / ASSET_SCALE;

    this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0);
    this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS);
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS);

    const backBtn = this.add.text(10, 14, '← Menu', {
      fontSize: '14px',
      fontFamily: FONT_BODY,
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    backBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      this.scene.start('MenuScene');
    });

    const muteBtn = this.add.text(GAME_WIDTH - 10, 14, SoundGenerator.muted ? '\u{1F507}' : '\u{1F50A}', {
      fontSize: '18px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    muteBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      const muted = SoundGenerator.toggleMute();
      muteBtn.setText(muted ? '\u{1F507}' : '\u{1F50A}');
    });

    this.add.text(GAME_WIDTH / 2, 56, '\u{1F6D5} Dev Sabha', {
      fontSize: '26px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#2B5EA7',
      stroke: '#FFFFFF',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);
    this.add.text(GAME_WIDTH / 2, 82, 'Devta Shrine', {
      fontSize: '12px',
      fontFamily: FONT_BODY,
      color: '#4A7C59',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Streak + tomorrow preview card
    const streak = getDailyStreak();
    const tomorrow = getTomorrowChallenge();
    const timeLeft = getTimeUntilNextChallenge();

    this.add.rectangle(GAME_WIDTH / 2, 116, GAME_WIDTH - 40, 46, 0x8B6914, 0.15).setStrokeStyle(1, 0xFFD700, 0.4);
    this.add.text(GAME_WIDTH / 2, 105, `\u{1F525} Streak: ${streak} day${streak === 1 ? '' : 's'}`, {
      fontSize: '13px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FF8C00',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);
    this.add.text(GAME_WIDTH / 2, 124, `Next: ${tomorrow.icon} ${tomorrow.devta} in ${timeLeft.hours}h ${timeLeft.minutes}m`, {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#666666',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Milestone markers
    this.add.text(GAME_WIDTH / 2, 148, `3-day \u{1F34E}${streak >= 3 ? '✅' : ''}   7-day \u{1F4AA}${streak >= 7 ? '✅' : ''}   14-day ✨${streak >= 14 ? '✅' : ''}`, {
      fontSize: '9px',
      fontFamily: FONT_BODY,
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // 12-slot aashirwad grid
    const collection = getMohraCollection();
    const challenges = getAllChallenges();
    const gridStartX = 22;
    const gridStartY = 190;
    const cellW = (GAME_WIDTH - gridStartX * 2) / 4;
    const cellH = 80;

    for (let i = 0; i < challenges.length; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const cx = gridStartX + col * cellW + cellW / 2;
      const cy = gridStartY + row * cellH + cellH / 2;
      const collected = collection[i];

      this.add.rectangle(cx, cy, cellW - 8, cellH - 10, collected ? 0xFFD700 : 0x1A1A2E, collected ? 0.18 : 0.1)
        .setStrokeStyle(1, collected ? 0xFFD700 : 0x888888, collected ? 0.7 : 0.3);
      this.add.text(cx, cy - 16, challenges[i].icon, {
        fontSize: '20px',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5).setAlpha(collected ? 1 : 0.35);
      this.add.text(cx, cy + 12, challenges[i].devta, {
        fontSize: '8px',
        fontFamily: FONT_BODY,
        color: collected ? '#8B6914' : '#999999',
        align: 'center',
        wordWrap: { width: cellW - 12 },
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
      if (!collected) {
        this.add.text(cx, cy - 16, '\u{1F512}', { fontSize: '11px', resolution: TEXT_RESOLUTION }).setOrigin(0.5).setAlpha(0.6);
      }
    }

    const gridBottom = gridStartY + 3 * cellH + 10;

    if (allMohrasCollected()) {
      const rewardCostume = COSTUMES.find(c => c.id === DEV_SABHA_COSTUME_ID);
      const rewardName = rewardCostume ? rewardCostume.name : 'Dev Sabha';
      const banner = this.add.rectangle(GAME_WIDTH / 2, gridBottom + 20, GAME_WIDTH - 40, 34, 0xFFD700, 0.85);
      const bannerText = this.add.text(GAME_WIDTH / 2, gridBottom + 20, `\u{1F389} ${rewardName} costume unlocked!`, {
        fontSize: '12px',
        fontFamily: FONT_DISPLAY, fontStyle: '900',
        color: '#333333',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
      this.tweens.add({
        targets: [banner, bannerText],
        scaleX: 1.05,
        scaleY: 1.05,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.add.text(GAME_WIDTH / 2, gridBottom + 20, `${collection.filter(Boolean).length}/12 devtas blessed you`, {
        fontSize: '11px',
        fontFamily: FONT_BODY,
        color: '#666666',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // These twelve are a small selection, not a ranking. Saying so heads off the
    // two readings that cause offence: a "top 12", and "why is our devta missing?"
    this.add.text(GAME_WIDTH / 2, gridBottom + 62, 'Himachal mein hazaaron devi-devta hain.\nYeh Sabha sirf ek jhalak hai. \u{1F64F}', {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#555555',
      align: 'center',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    this.cameras.main.fadeIn(300, 0, 0, 0);
  }
}
