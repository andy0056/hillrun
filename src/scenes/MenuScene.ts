import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_RESOLUTION, ASSET_SCALE, getChallengeScore } from '../config';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { CostumeManager, COSTUMES, CostumeId } from '../utils/CostumeManager';
import { BadgeManager } from '../utils/BadgeManager';
import { isFirstRun } from './TutorialScene';
import { Haptic } from '../utils/HapticManager';
import { getDailyChallenge, isDailyChallengeCompleted, getDailyStreak } from '../utils/DailyChallenge';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    const S = ASSET_SCALE;
    const tS = 1 / S;

    // Background
    this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0);

    // Kullu border — top edge
    this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS);

    // Mute toggle (top-right)
    const muteBtn = this.add.text(GAME_WIDTH - 10, 14, SoundGenerator.muted ? '\u{1F507}' : '\u{1F50A}', {
      fontSize: '18px',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setDepth(5);
    muteBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      const muted = SoundGenerator.toggleMute();
      muteBtn.setText(muted ? '\u{1F507}' : '\u{1F50A}');
    });

    // Haptic toggle (next to mute)
    if (Haptic.supported) {
      const hapticBtn = this.add.text(GAME_WIDTH - 36, 14, Haptic.enabled ? '\u{1F4F3}' : '\u{1F4F4}', {
        fontSize: '18px',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setDepth(5);
      hapticBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        const enabled = Haptic.toggle();
        hapticBtn.setText(enabled ? '\u{1F4F3}' : '\u{1F4F4}');
        if (enabled) Haptic.light(20); // test pulse
      });
    }

    // Title
    this.add.text(GAME_WIDTH / 2, 120, 'HILL RUN', {
      fontSize: '44px',
      fontFamily: 'Arial Black, Arial',
      color: '#2B5EA7',
      stroke: '#FFFFFF',
      strokeThickness: 6,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Title shadow for depth
    this.add.text(GAME_WIDTH / 2 + 2, 122, 'HILL RUN', {
      fontSize: '44px',
      fontFamily: 'Arial Black, Arial',
      color: '#1A3D6E',
      stroke: '#1A3D6E',
      strokeThickness: 6,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setAlpha(0.3).setDepth(-1);

    // Subtitle
    this.add.text(GAME_WIDTH / 2, 170, 'A Himachal Adventure \u2014 Devbhoomi', {
      fontSize: '12px',
      fontFamily: 'Arial',
      color: '#4A7C59',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Kullu border — divider after title
    this.add.tileSprite(GAME_WIDTH / 2 - 100, 195, 200, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.7).setTileScale(tS, tS);

    // ─── Costume Selector ───
    const unlocked = CostumeManager.getUnlocked();
    let selectedIdx = COSTUMES.findIndex(c => c.id === CostumeManager.getSelected());
    if (selectedIdx < 0) selectedIdx = 0;

    const costumePrefix = CostumeManager.getTexturePrefix(COSTUMES[selectedIdx].id);
    const runner = this.add.sprite(GAME_WIDTH / 2, 245, `${costumePrefix}-run-1`)
      .setDisplaySize(32 * 1.4, 48 * 1.4);
    if (this.anims.exists('run')) {
      runner.play('run');
    }

    const costumeNameText = this.add.text(GAME_WIDTH / 2, 280, COSTUMES[selectedIdx].name, {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#666666',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    const updateCostumeDisplay = () => {
      const c = COSTUMES[selectedIdx];
      const isUnlocked = unlocked.includes(c.id);
      const prefix = CostumeManager.getTexturePrefix(c.id);
      const texKey = `${prefix}-run-1`;
      const hasTex = this.textures.exists(texKey);

      if (isUnlocked && hasTex) {
        runner.setTexture(texKey);
        costumeNameText.setText(c.name);
        costumeNameText.setColor('#666666');
        CostumeManager.setSelected(c.id);
      } else if (hasTex) {
        runner.setTexture(texKey);
        costumeNameText.setText(`\u{1F512} ${c.name} (${c.threshold}pts)`);
        costumeNameText.setColor('#999999');
      } else {
        runner.setTexture('runner-run-1');
        costumeNameText.setText(isUnlocked ? c.name : `\u{1F512} ${c.name} (${c.threshold}pts)`);
        costumeNameText.setColor(isUnlocked ? '#666666' : '#999999');
      }
    };

    // Only show arrows if there's more than one costume
    if (COSTUMES.length > 1) {
      const leftArrow = this.add.text(GAME_WIDTH / 2 - 50, 245, '\u25C0', {
        fontSize: '20px',
        color: '#888888',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(3);

      const rightArrow = this.add.text(GAME_WIDTH / 2 + 50, 245, '\u25B6', {
        fontSize: '20px',
        color: '#888888',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(3);

      leftArrow.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        selectedIdx = (selectedIdx - 1 + COSTUMES.length) % COSTUMES.length;
        updateCostumeDisplay();
        SoundGenerator.playClick();
      });

      rightArrow.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        selectedIdx = (selectedIdx + 1) % COSTUMES.length;
        updateCostumeDisplay();
        SoundGenerator.playClick();
      });
    }

    // Play button — rounded look with shadow
    const btnShadow = this.add.rectangle(GAME_WIDTH / 2 + 2, 332, 160, 50, 0x1A3D6E, 0.4);
    const btn = this.add.rectangle(GAME_WIDTH / 2, 330, 160, 50, 0x2B5EA7, 1)
      .setInteractive({ useHandCursor: true });
    this.add.rectangle(GAME_WIDTH / 2, 330, 162, 52, 0xFFFFFF, 0.2);
    const btnText = this.add.text(GAME_WIDTH / 2, 330, '\u25B6  PLAY', {
      fontSize: '24px',
      fontFamily: 'Arial Black, Arial',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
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
      this.add.text(GAME_WIDTH / 2, 380, `\u{1F3C6} Best: ${best}`, {
        fontSize: '16px',
        fontFamily: 'Arial',
        color: '#5A5A5A',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // Challenge display (if ?challenge=XXX in URL)
    const challenge = getChallengeScore();
    if (challenge !== null) {
      const challengeText = this.add.text(GAME_WIDTH / 2, 410, `\u{1F3AF} Challenge: Beat ${challenge.toLocaleString()}!`, {
        fontSize: '14px',
        fontFamily: 'Arial Black, Arial',
        color: '#FFD700',
        stroke: '#000000',
        strokeThickness: 2,
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);

      this.tweens.add({
        targets: challengeText,
        scaleX: 1.08,
        scaleY: 1.08,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // ─── Daily Devta Challenge Card ───
    const daily = getDailyChallenge();
    const dailyDone = isDailyChallengeCompleted();
    const streak = getDailyStreak();
    const dailyY = challenge !== null ? 440 : 420;

    // Amber/gold background card — tappable, opens the Dev Sabha shrine
    const dailyCard = this.add.rectangle(GAME_WIDTH / 2, dailyY, GAME_WIDTH - 40, 48, 0x8B6914, 0.15)
      .setInteractive({ useHandCursor: true });
    this.add.rectangle(GAME_WIDTH / 2, dailyY, GAME_WIDTH - 40, 48, 0xFFD700, 0).setStrokeStyle(1, 0xFFD700, 0.4);
    dailyCard.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      this.scene.start('DevSabhaScene');
    });

    // Devta icon + name
    this.add.text(GAME_WIDTH / 2, dailyY - 12, `${daily.icon} ${daily.devta}'s Challenge`, {
      fontSize: '11px',
      fontFamily: 'Arial Black, Arial',
      color: dailyDone ? '#44FF44' : '#FFD700',
      stroke: '#000000',
      strokeThickness: 1,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Challenge description
    const descText = dailyDone ? `\u2705 ${daily.title} — Completed!` : `${daily.title}: ${daily.description}`;
    this.add.text(GAME_WIDTH / 2, dailyY + 8, descText, {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: dailyDone ? '#AAFFAA' : '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Streak display
    if (streak > 1) {
      this.add.text(GAME_WIDTH - 30, dailyY, `\u{1F525}${streak}`, {
        fontSize: '12px',
        fontFamily: 'Arial Black, Arial',
        color: '#FF8C00',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // Shrine hint
    this.add.text(GAME_WIDTH / 2, dailyY + 22, '\u{1F6D5} tap for Dev Sabha shrine', {
      fontSize: '8px',
      fontFamily: 'Arial',
      color: '#AA8833',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // ─── How to Play section ───
    const howY = (challenge !== null ? 450 : 440) + 55;

    this.add.text(GAME_WIDTH / 2, howY, 'HOW TO PLAY', {
      fontSize: '11px',
      fontFamily: 'Arial Black, Arial',
      color: '#888888',
      letterSpacing: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Three columns: Jump / Collect / Avoid — sprites displayed at 1x size
    const cols = [
      { x: GAME_WIDTH / 2 - 110, sprite: 'runner-jump', label: 'Tap to Jump', dw: 32 * 0.8, dh: 48 * 0.8 },
      { x: GAME_WIDTH / 2, sprite: 'apple', label: 'Collect Items', dw: 20 * 1.1, dh: 22 * 1.1 },
      { x: GAME_WIDTH / 2 + 110, sprite: 'cow', label: 'Avoid Obstacles', dw: 56 * 0.8, dh: 40 * 0.8 },
    ];

    cols.forEach(col => {
      this.add.sprite(col.x, howY + 30, col.sprite).setDisplaySize(col.dw, col.dh);
      this.add.text(col.x, howY + 55, col.label, {
        fontSize: '10px',
        fontFamily: 'Arial',
        color: '#666666',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    });

    // Collectibles guide
    this.add.text(GAME_WIDTH / 2, howY + 80, '\u{1F34E} Apple +50    \u{1FAB6} Feather +75    \u{1F37D}\uFE0F Dham +100    \u{1F9E3} Shield!', {
      fontSize: '9px',
      fontFamily: 'Arial',
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Badge count + Tutorial button row
    const badges = BadgeManager.getUnlocked();
    const bottomRowY = howY + 100;

    if (badges.length > 0) {
      this.add.text(GAME_WIDTH / 2 - 80, bottomRowY, `\u{1F396} ${badges.length}/${BadgeManager.getTotalBadges()}`, {
        fontSize: '10px',
        fontFamily: 'Arial',
        color: '#888888',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // Tutorial button (small, always visible)
    const tutBtn = this.add.text(GAME_WIDTH / 2, bottomRowY, '\u{1F4D6} Tutorial', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#2B5EA7',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    tutBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      this.scene.start('TutorialScene');
    });

    // Chai Stall button
    const chaiBtn = this.add.text(GAME_WIDTH / 2 + 80, bottomRowY, '☕ Chai Stall', {
      fontSize: '10px',
      fontFamily: 'Arial',
      color: '#8B4513',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    chaiBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      this.scene.start('ChaiStallScene');
    });

    // Kullu border — bottom edge
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS);

    // Start game — ONLY via Play button or keyboard (no global tap)
    const startGame = () => {
      SoundGenerator.resume();
      SoundGenerator.playClick();
      // First-time players go through tutorial
      if (isFirstRun()) {
        this.scene.start('TutorialScene');
      } else {
        this.scene.start('GameScene');
      }
    };
    btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      startGame();
    });
    this.input.keyboard?.on('keydown-SPACE', startGame);
    this.input.keyboard?.on('keydown-ENTER', startGame);

    // Fade in
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }
}
