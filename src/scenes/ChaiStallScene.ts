import Phaser from 'phaser';
import { fitCamera } from '../utils/View';
import { buttonFace, panelFace } from '../art/uiArt';
import {
  GAME_WIDTH,
  GAME_HEIGHT,
  TEXT_RESOLUTION,
  ASSET_SCALE,
  RENDER_SCALE,
  CHAI_STALL_KADAK_CHAI_COST,
  CHAI_STALL_SIDDU_COST,
  CHAI_STALL_STREAK_DIYA_COST,
  KADAK_CHAI_FLAG_KEY,
  SIDDU_FLAG_KEY,
  FONT_DISPLAY,
  FONT_BODY,
} from '../config';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { prefersReducedMotion } from '../utils/ScreenWash';
import { CostumeManager, COSTUMES } from '../utils/CostumeManager';
import { hasStreakShield, grantStreakShield } from '../utils/DailyChallenge';
import { Haptic } from '../utils/HapticManager';
import { storage } from '../utils/SafeStorage';

export class ChaiStallScene extends Phaser.Scene {
  private walletText!: Phaser.GameObjects.Text;
  /** Every row's redraw: one purchase changes what the other rows can afford and say */
  private rowRefreshers: Array<() => void> = [];

  constructor() {
    super({ key: 'ChaiStallScene' });
  }

  create(): void {
    fitCamera(this);
    const tS = 1 / ASSET_SCALE;
    this.rowRefreshers = [];

    this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0);
    this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS);
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS);

    // Back to menu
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

    // Title
    this.add.text(GAME_WIDTH / 2, 60, '☕ Chai Stall', {
      fontSize: '28px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#2B5EA7',
      stroke: '#FFFFFF',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);
    this.add.text(GAME_WIDTH / 2, 88, 'Roadside Dhaba', {
      fontSize: '12px',
      fontFamily: FONT_BODY,
      color: '#4A7C59',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Wallet
    panelFace(this, GAME_WIDTH / 2, 122, GAME_WIDTH - 60, 36, 0x8B6914, 0.18, 0xFFD700, 18);
    this.walletText = this.add.text(GAME_WIDTH / 2, 122, `\u{1F34E} ${ScoreManager.getWalletApples()} apples`, {
      fontSize: '16px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    let y = 168;
    const rowH = 66;

    y = this.buildRow(y, rowH, 'chai-tumbler', 16, 25, 'Kadak Chai', 'Next run: faster start + shield', CHAI_STALL_KADAK_CHAI_COST, () => {
      return storage.getItem(KADAK_CHAI_FLAG_KEY) === '1';
    }, () => {
      if (!ScoreManager.spendWalletApples(CHAI_STALL_KADAK_CHAI_COST)) return false;
      storage.setItem(KADAK_CHAI_FLAG_KEY, '1');
      return true;
    });

    y = this.buildRow(y, rowH, 'siddu', 26, 20, 'Siddu', 'One extra revive this run', CHAI_STALL_SIDDU_COST, () => {
      return storage.getItem(SIDDU_FLAG_KEY) === '1';
    }, () => {
      if (!ScoreManager.spendWalletApples(CHAI_STALL_SIDDU_COST)) return false;
      storage.setItem(SIDDU_FLAG_KEY, '1');
      return true;
    });

    y = this.buildRow(y, rowH, 'diya', 20, 22, 'Streak Diya', 'Saves your streak if you miss a day', CHAI_STALL_STREAK_DIYA_COST, () => {
      return hasStreakShield();
    }, () => {
      if (!ScoreManager.spendWalletApples(CHAI_STALL_STREAK_DIYA_COST)) return false;
      grantStreakShield();
      return true;
    });

    // Costume unlocks — only for costumes not yet unlocked
    const unlocked = CostumeManager.getUnlocked();
    const lockedCostumes = COSTUMES.filter(c => c.appleUnlockCost && !unlocked.includes(c.id));
    for (const costume of lockedCostumes) {
      const prefix = CostumeManager.getTexturePrefix(costume.id);
      const spriteKey = `${prefix}-run-1`;
      // The preview is the costume's own standing frame, at the runner's 2:3 proportions
      y = this.buildRow(y, rowH, this.textures.exists(spriteKey) ? spriteKey : 'runner-run-1', 28, 42, costume.name, costume.description, costume.appleUnlockCost!, () => {
        return CostumeManager.getUnlocked().includes(costume.id);
      }, () => {
        if (!CostumeManager.unlockWithApples(costume.id)) return false;
        // Bought to be worn: put it on now, so the very next run shows it
        CostumeManager.setSelected(costume.id);
        return true;
      }, () => (CostumeManager.getSelected() === costume.id ? '✓ Wearing' : '✓ Yours'));
    }

    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  /** Draws one shop row and wires its buy button. Returns the y for the next row. */
  private buildRow(
    y: number,
    rowH: number,
    spriteKey: string,
    dw: number,
    dh: number,
    name: string,
    description: string,
    cost: number,
    isOwned: () => boolean,
    /** Spends apples and applies the effect atomically; returns whether it succeeded */
    attemptPurchase: () => boolean,
    ownedLabel: () => string = () => '✓ Ready',
  ): number {
    const cy = y + rowH / 2;
    panelFace(this, GAME_WIDTH / 2, cy, GAME_WIDTH - 32, rowH - 8, 0x1A1A2E, 0.1, 0xFFFFFF, 10);
    this.add.sprite(36, cy, spriteKey).setDisplaySize(dw, dh);

    this.add.text(60, cy - 12, name, {
      fontSize: '13px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#2B5EA7',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0, 0.5);
    this.add.text(60, cy + 8, description, {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#666666',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0, 0.5);

    // One rounded face per state; the rectangle is only the hit area
    const faces = {
      buy: buttonFace(this, GAME_WIDTH - 56, cy, 78, 32, 0x27AE60, { radius: 10 }),
      short: buttonFace(this, GAME_WIDTH - 56, cy, 78, 32, 0xAA6666, { radius: 10 }),
      owned: buttonFace(this, GAME_WIDTH - 56, cy, 78, 32, 0x888888, { radius: 10 }),
    };
    const showFace = (state: keyof typeof faces): void => {
      for (const [name, face] of Object.entries(faces)) face.setVisible(name === state);
    };
    const buyBtn = this.add.rectangle(GAME_WIDTH - 56, cy, 78, 32, 0x27AE60, 0).setInteractive({ useHandCursor: true });
    const buyText = this.add.text(GAME_WIDTH - 56, cy, `\u{1F34E} ${cost}`, {
      fontSize: '12px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    const refresh = () => {
      if (isOwned()) {
        showFace('owned');
        buyBtn.disableInteractive();
        buyText.setText(ownedLabel());
      } else if (ScoreManager.getWalletApples() < cost) {
        showFace('short');
        buyText.setText(`\u{1F34E} ${cost}`);
      } else {
        showFace('buy');
        buyText.setText(`\u{1F34E} ${cost}`);
      }
    };
    refresh();
    this.rowRefreshers.push(refresh);

    buyBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      if (isOwned()) return;
      if (!attemptPurchase()) {
        SoundGenerator.playClick();
        if (!prefersReducedMotion()) this.cameras.main.shake(150, 0.004 / RENDER_SCALE);
        return;
      }
      SoundGenerator.playPowerUp();
      Haptic.medium(50);
      this.walletText.setText(`\u{1F34E} ${ScoreManager.getWalletApples()} apples`);
      this.rowRefreshers.forEach(redraw => redraw());
    });

    return y + rowH;
  }
}
