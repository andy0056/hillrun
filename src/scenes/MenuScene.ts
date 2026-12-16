import Phaser from 'phaser';
import { fitCamera } from '../utils/View';
import { buttonFace, panelFace } from '../art/uiArt';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_RESOLUTION, ASSET_SCALE, getChallengeScore, FONT_DISPLAY, FONT_BODY, CREATOR_NAME } from '../config';
import { SHARE_COPY, buildInviteUrl, shareChallenge, openCreatorSite } from '../utils/Share';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { CostumeManager, COSTUMES, CostumeDef } from '../utils/CostumeManager';
import { BadgeManager } from '../utils/BadgeManager';
import { isFirstRun } from './TutorialScene';
import { Haptic } from '../utils/HapticManager';
import { getDailyChallenge, isDailyChallengeCompleted, getDailyStreak } from '../utils/DailyChallenge';
import { canPromptInstall, promptInstall, onInstallAvailabilityChange } from '../utils/Install';
import { logEvent, logEventOnce, visitProps } from '../utils/Analytics';
import { RunSpec, ENDLESS_RUN, getRastaLink, useUpRastaLink, getTodayBest, todayIstDay, formatMetres } from '../utils/Rasta';
import { rastaName, rastaTitle } from '../sim/rastaDay';

// The run cycle as suffixes on a costume's texture prefix, in the order Player animates them
// Same stride order as the in-game run animation (Player.ts)
const RUN_CYCLE = ['-run-0', '-run-1', '-run-3', '-run-2', '-run-4', '-run-5'];
// How long after the menu opens the install chip ignores presses (see create())
const INSTALL_GUARD_MS = 500;

/** Pinned to one locale: a phone set to a language with its own numerals would
 *  otherwise draw them inside the canvas, where only Latin script stays legible. */
function formatNumber(n: number): string {
  return n.toLocaleString('en-IN');
}

/** What a locked costume asks for. Read off its definition, never its id: ids get renamed. */
function unlockHint(c: CostumeDef): string {
  const byScore = Number.isFinite(c.threshold);
  const byApples = typeof c.appleUnlockCost === 'number' && c.appleUnlockCost > 0;
  if (byScore && byApples) {
    return `score ${formatNumber(c.threshold)} or ${c.appleUnlockCost} \u{1F34E} at Chai Stall`;
  }
  if (byScore) return `score ${formatNumber(c.threshold)} to unlock`;
  if (byApples) return `${c.appleUnlockCost} \u{1F34E} at Chai Stall`;
  // Neither a score nor a price: an earned reward. Only the definition's own
  // description can say how it is earned.
  return c.description || 'special reward';
}

/** Shrinks a one-line label to fit, so a long hint or a huge number cannot run off the screen. */
function fitWidth(text: Phaser.GameObjects.Text, maxWidth: number): void {
  text.setScale(1);
  if (text.width > maxWidth) text.setScale(maxWidth / text.width);
}

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    fitCamera(this);
    const S = ASSET_SCALE;
    const tS = 1 / S;

    // A link to a day's road (?rasta=) wins over an endless-run challenge (?challenge=)
    const rastaLink = getRastaLink();
    const challenge = rastaLink ? null : getChallengeScore();
    const today = todayIstDay();

    logEventOnce('menu_shown', visitProps(today, isFirstRun()));
    if (challenge !== null) logEventOnce('challenge_open');
    if (rastaLink) logEventOnce('rasta_open', { challenge: rastaLink.targetM !== null, today: rastaLink.istDay === today });

    // Vertical layout, top to bottom (360x640). Everything from PLAY down sits at
    // fixed heights. A challenge link adds a "Beat N!" headline between the
    // costume picker and PLAY; without one, the header block drops into that gap.
    const hasHeadline = challenge !== null || rastaLink !== null;
    const headerY = hasHeadline ? 0 : 14;
    const costumeY = 194 + headerY;
    const playY = 318;
    const bestY = 362;
    const rastaY = 400;
    const dailyY = 456;
    const howY = 502;
    const bottomRowY = 598;
    const creditY = 620;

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

    // ─── Install chip (top-left) — shown only while the browser has an install prompt on offer ───
    let menuAlive = true;
    // The visible pill is 28 high; this unseen rectangle gives it a 44-high touch target
    const installHit = this.add.rectangle(84, 30, 152, 44, 0x000000, 0)
      .setInteractive({ useHandCursor: true }).setDepth(5);
    const installBg = buttonFace(this, 84, 26, 148, 28, 0x2B5EA7, { radius: 14 }).setDepth(5);
    const installText = this.add.text(84, 26, '\u{1F4F2} Phone pe lagao', {
      fontSize: '11px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(6);
    const installParts = [installHit, installBg, installText];
    const setInstallVisible = (show: boolean) => installParts.forEach(part => part.setVisible(show));
    const refreshInstall = () => {
      if (menuAlive) setInstallVisible(canPromptInstall());
    };
    refreshInstall();

    // Acts on release: the browser only allows its install dialog once the tap has
    // finished. Armed on press so a drag that merely ends here does not count.
    // The chip sits where Game Over, the Chai Stall and the Dev Sabha draw their
    // "Menu" button, so a double-tap on that button lands its second tap here:
    // presses in the menu's first moments are ignored.
    const installOpenedAt = Date.now();
    let installArmed = false;
    installHit.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      installArmed = Date.now() - installOpenedAt >= INSTALL_GUARD_MS;
    });
    installHit.on('pointerout', () => { installArmed = false; });
    installHit.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!installArmed) return;
      installArmed = false;
      // Phaser reports a cancelled touch as a release too
      if (pointer.wasCanceled) return;
      if (!canPromptInstall()) return;
      SoundGenerator.playClick();
      setInstallVisible(false);
      // Install.ts logs the outcome itself. All the chip needs afterwards is
      // whether a prompt is on offer again (e.g. the dialog could not be shown).
      void promptInstall().catch(() => undefined).then(refreshInstall);
    });
    const unsubscribeInstall = onInstallAvailabilityChange(refreshInstall);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      menuAlive = false;
      unsubscribeInstall();
    });

    // Title
    this.add.text(GAME_WIDTH / 2, 86 + headerY, 'HILL RUN', {
      fontSize: '44px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#2B5EA7',
      stroke: '#FFFFFF',
      strokeThickness: 6,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Title shadow for depth
    this.add.text(GAME_WIDTH / 2 + 2, 88 + headerY, 'HILL RUN', {
      fontSize: '44px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#1A3D6E',
      stroke: '#1A3D6E',
      strokeThickness: 6,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setAlpha(0.3).setDepth(-1);

    // Subtitle
    this.add.text(GAME_WIDTH / 2, 128 + headerY, 'A Himachal Adventure — Devbhoomi', {
      fontSize: '12px',
      fontFamily: FONT_BODY,
      color: '#4A7C59',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Kullu border — divider after title
    this.add.tileSprite(GAME_WIDTH / 2 - 100, 146 + headerY, 200, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.7).setTileScale(tS, tS);

    // ─── Costume Selector ───
    const unlocked = CostumeManager.getUnlocked();
    let selectedIdx = COSTUMES.findIndex(c => c.id === CostumeManager.getSelected());
    if (selectedIdx < 0) selectedIdx = 0;

    const runner = this.add.sprite(GAME_WIDTH / 2, costumeY, 'runner-run-1')
      .setDisplaySize(32 * 1.4, 48 * 1.4);

    const costumeNameText = this.add.text(GAME_WIDTH / 2, costumeY + 44, '', {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#666666',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5, 0);

    // The preview steps through the costume's own frames by hand. The 'run'
    // animation is always the default runner, and a costume's own animation is
    // only registered once it has been worn in a run.
    let runFrame = 1;
    const showRunFrame = () => {
      const suffix = RUN_CYCLE[runFrame % RUN_CYCLE.length];
      const key = CostumeManager.getTexturePrefix(COSTUMES[selectedIdx].id) + suffix;
      runner.setTexture(this.textures.exists(key) ? key : `runner${suffix}`);
      runner.setDisplaySize(32 * 1.4, 48 * 1.4);
    };
    this.time.addEvent({
      delay: 80,
      loop: true,
      callback: () => {
        runFrame++;
        showRunFrame();
      },
    });

    const showCostume = () => {
      const c = COSTUMES[selectedIdx];
      const isUnlocked = unlocked.includes(c.id);
      showRunFrame();
      runner.setAlpha(isUnlocked ? 1 : 0.55);
      costumeNameText.setText(isUnlocked ? c.name : `\u{1F512} ${c.name} — ${unlockHint(c)}`);
      costumeNameText.setColor(isUnlocked ? '#666666' : '#999999');
      fitWidth(costumeNameText, GAME_WIDTH - 24);
    };
    showCostume();

    // Only show arrows if there's more than one costume
    if (COSTUMES.length > 1) {
      const browse = (step: number) => {
        selectedIdx = (selectedIdx + step + COSTUMES.length) % COSTUMES.length;
        showCostume();
        // An unlocked costume becomes the choice the next run uses. Browsing onto
        // a locked one only previews it; the last unlocked choice stays saved.
        const c = COSTUMES[selectedIdx];
        if (unlocked.includes(c.id)) CostumeManager.setSelected(c.id);
        SoundGenerator.playClick();
      };

      // Padding widens the touch target without moving the glyph
      const arrowStyle = {
        fontSize: '20px',
        color: '#888888',
        resolution: TEXT_RESOLUTION,
        padding: { x: 12, y: 10 },
      };
      const leftArrow = this.add.text(GAME_WIDTH / 2 - 50, costumeY, '◀', arrowStyle)
        .setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(3);
      const rightArrow = this.add.text(GAME_WIDTH / 2 + 50, costumeY, '▶', arrowStyle)
        .setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(3);

      leftArrow.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        browse(-1);
      });
      rightArrow.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pointer.event.stopPropagation();
        browse(1);
      });
    }

    // ─── Challenge headline (if ?challenge=XXX in URL) — the call to action, directly above PLAY ───
    let challengeHeadline: Phaser.GameObjects.Text | null = null;
    const headline = rastaLink
      ? (rastaLink.targetM !== null
        ? `\u{1F3AF} Beat ${formatMetres(rastaLink.targetM)} m \u00B7 ${rastaName(rastaLink.istDay)}`
        : `\u{1F3D4}\uFE0F ${rastaTitle(rastaLink.istDay, today)}`)
      : challenge !== null ? `\u{1F3AF} Beat ${formatNumber(challenge)}!` : null;
    if (headline !== null) {
      challengeHeadline = this.add.text(GAME_WIDTH / 2, 271, headline, {
        fontSize: '22px',
        fontFamily: FONT_DISPLAY, fontStyle: '900',
        color: '#FFD700',
        stroke: '#000000',
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      fitWidth(challengeHeadline, GAME_WIDTH - 40);

      const baseScale = challengeHeadline.scaleX;
      this.tweens.add({
        targets: challengeHeadline,
        scaleX: baseScale * 1.06,
        scaleY: baseScale * 1.06,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Play button — rounded look with shadow
    // The rectangle is the hit area; the rounded face is what shows
    const btnShadow = buttonFace(this, GAME_WIDTH / 2, playY, 160, 50, 0x2B5EA7, { radius: 16 });
    const btn = this.add.rectangle(GAME_WIDTH / 2, playY, 160, 50, 0x2B5EA7, 0)
      .setInteractive({ useHandCursor: true });
    const btnText = this.add.text(GAME_WIDTH / 2, playY, '▶  PLAY', {
      fontSize: '24px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    // Pulse animation on play button
    this.tweens.add({
      targets: [btn, btnText],
      scaleX: 1.04,
      // The face is a half-scale texture, so it follows the hit area rather than tweening to 1.04
      onUpdate: () => btnShadow.setScale(btn.scaleX / ASSET_SCALE, btn.scaleY / ASSET_SCALE),
      scaleY: 1.04,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Best score
    const best = ScoreManager.getBestScore();
    if (best > 0) {
      this.add.text(GAME_WIDTH / 2, bestY, `\u{1F3C6} Best: ${best}`, {
        fontSize: '16px',
        fontFamily: FONT_BODY,
        color: '#5A5A5A',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // ─── Aaj ka Rasta: one road a day, the same for everyone ───
    const todayBest = getTodayBest();
    const rastaW = 250;
    const rastaH = 40;
    buttonFace(this, GAME_WIDTH / 2, rastaY, rastaW, rastaH, 0xC0392B, { rim: 0xFFD34D, radius: 12 });
    const rastaBtn = this.add.rectangle(GAME_WIDTH / 2, rastaY, rastaW, rastaH, 0xC0392B, 0)
      .setInteractive({ useHandCursor: true });
    const rastaTitleText = this.add.text(GAME_WIDTH / 2, rastaY - 7, `\u{1F3D4}\uFE0F ${rastaTitle(today, today)}`, {
      fontSize: '14px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);
    fitWidth(rastaTitleText, rastaW - 16);
    const rastaSub = todayBest
      ? `Aaj ka best: ${formatMetres(todayBest.m)} m \u00B7 sabke liye ek hi rasta`
      : 'Sabke liye ek hi rasta \u00B7 kitna door jaoge?';
    const rastaSubText = this.add.text(GAME_WIDTH / 2, rastaY + 10, rastaSub, {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#FFE9B0',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);
    fitWidth(rastaSubText, rastaW - 16);

    // ─── Daily Devta Challenge Card ───
    const daily = getDailyChallenge();
    const dailyDone = isDailyChallengeCompleted();
    const streak = getDailyStreak();

    // Amber/gold background card — tappable, opens the Dev Sabha shrine
    // Tall enough for the title, the task and the shrine hint (dailyY - 26 to + 31)
    panelFace(this, GAME_WIDTH / 2, dailyY + 2.5, GAME_WIDTH - 40, 57, 0x5A3E0A, 0.22, 0xFFD34D);
    const dailyCard = this.add.rectangle(GAME_WIDTH / 2, dailyY + 2.5, GAME_WIDTH - 40, 57, 0x8B6914, 0)
      .setInteractive({ useHandCursor: true });
    dailyCard.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      this.scene.start('DevSabhaScene');
    });

    // Devta icon + name
    this.add.text(GAME_WIDTH / 2, dailyY - 12, `${daily.icon} ${daily.devta}'s Challenge`, {
      fontSize: '11px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: dailyDone ? '#44FF44' : '#FFD700',
      stroke: '#000000',
      strokeThickness: 1,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Challenge description
    const descText = dailyDone ? `✅ ${daily.title} — Completed!` : `${daily.title}: ${daily.description}`;
    this.add.text(GAME_WIDTH / 2, dailyY + 8, descText, {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: dailyDone ? '#AAFFAA' : '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Streak display
    if (streak > 1) {
      this.add.text(GAME_WIDTH - 30, dailyY, `\u{1F525}${streak}`, {
        fontSize: '12px',
        fontFamily: FONT_DISPLAY, fontStyle: '900',
        color: '#FF8C00',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // Shrine hint
    this.add.text(GAME_WIDTH / 2, dailyY + 23, '\u{1F6D5} tap for Dev Sabha shrine', {
      fontSize: '8px',
      fontFamily: FONT_BODY,
      color: '#AA8833',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // ─── How to Play section ───
    this.add.text(GAME_WIDTH / 2, howY, 'HOW TO PLAY', {
      fontSize: '11px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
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
      this.add.sprite(col.x, howY + 28, col.sprite).setDisplaySize(col.dw, col.dh);
      this.add.text(col.x, howY + 52, col.label, {
        fontSize: '10px',
        fontFamily: FONT_BODY,
        color: '#666666',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    });

    // Collectibles guide
    this.add.text(GAME_WIDTH / 2, howY + 73, '\u{1F34E} Apple +50    \u{1FAB6} Feather +75    \u{1F37D}️ Dham +100    \u{1F9E3} Shield!', {
      fontSize: '9px',
      fontFamily: FONT_BODY,
      color: '#888888',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // ─── Bottom row: badge count · Tutorial · Chai Stall with the apple wallet ───
    const badges = BadgeManager.getUnlocked();
    const bottomRow: Phaser.GameObjects.Text[] = [];
    // Padding makes the two links easier to hit without changing how they look
    const linkPadding = { x: 6, y: 12 };

    if (badges.length > 0) {
      bottomRow.push(this.add.text(0, bottomRowY, `\u{1F396} ${badges.length}/${BadgeManager.getTotalBadges()}`, {
        fontSize: '10px',
        fontFamily: FONT_BODY,
        color: '#888888',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5));
    }

    // Tutorial button (small, always visible) — optional practice, never required
    const tutBtn = this.add.text(0, bottomRowY, '\u{1F4D6} Tutorial', {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#2B5EA7',
      resolution: TEXT_RESOLUTION,
      padding: linkPadding,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    tutBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.resume();
      SoundGenerator.playClick();
      this.scene.start('TutorialScene');
    });
    bottomRow.push(tutBtn);

    // Chai Stall button, with the wallet it spends from
    const wallet = ScoreManager.getWalletApples() || 0;
    const chaiBtn = this.add.text(0, bottomRowY, `☕ Chai Stall · \u{1F34E} ${wallet}`, {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#8B4513',
      resolution: TEXT_RESOLUTION,
      padding: linkPadding,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    chaiBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      SoundGenerator.playClick();
      this.scene.start('ChaiStallScene');
    });
    bottomRow.push(chaiBtn);

    // Invite friends without needing a run first. Acts on release: the share
    // sheet and window.open need the user activation a touchend carries.
    const inviteBtn = this.add.text(0, bottomRowY, '\u{1F4E4} Dosto ko bhejo', {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      fontStyle: 'bold',
      color: '#1E8E3E',
      resolution: TEXT_RESOLUTION,
      padding: linkPadding,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    inviteBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    inviteBtn.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasCanceled || pointer.getDistance() > 12) return;
      SoundGenerator.resume();
      SoundGenerator.playClick();
      shareChallenge({
        channel: 'invite',
        score: best,
        text: (url) => SHARE_COPY.invite(best, url),
        buildUrl: (source) => buildInviteUrl(best, source),
      });
    });
    bottomRow.push(inviteBtn);

    // Centre the row as a group, whatever the wallet's width and whether badges show.
    // Wide system fonts (SF Pro on iPhones) plus a big wallet can make four items
    // wider than the screen: close the gaps first, then shrink the row to fit.
    const maxRowW = GAME_WIDTH - 12;
    const itemsW = bottomRow.reduce((sum, item) => sum + item.width, 0);
    const gaps = bottomRow.length - 1;
    const rowGap = gaps > 0 ? Phaser.Math.Clamp((maxRowW - itemsW) / gaps, 6, 14) : 0;
    const fit = Math.min(1, maxRowW / (itemsW + rowGap * gaps));
    let rowX = (GAME_WIDTH - (itemsW + rowGap * gaps) * fit) / 2;
    for (const item of bottomRow) {
      item.setScale(fit);
      item.setX(rowX + item.displayWidth / 2);
      rowX += item.displayWidth + rowGap * fit;
    }

    // Credit, quiet and optional: tapping it opens the maker's site
    const credit = this.add.text(GAME_WIDTH / 2, creditY, `Made by ${CREATOR_NAME} \u2197`, {
      fontSize: '9px',
      fontFamily: FONT_BODY,
      color: '#8A97AD',
      resolution: TEXT_RESOLUTION,
      padding: { x: 10, y: 4 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    credit.on('pointerdown', (pointer: Phaser.Input.Pointer) => pointer.event.stopPropagation());
    credit.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasCanceled || pointer.getDistance() > 12) return;
      openCreatorSite('menu');
    });

    // Kullu border — bottom edge
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.85).setTileScale(tS, tS);

    // Start game — ONLY via Play button, the challenge headline or keyboard (no global tap).
    // PLAY always starts a real run: a first-timer is taught inside it (GameScene's
    // first-run opening and its slide hint), so nobody has to sit through the
    // tutorial before playing.
    // A link to a day's road makes that road (and the sender's distance) the
    // thing PLAY starts; the Rasta button always starts today's road.
    let starting = false;
    const startRun = (run: RunSpec, via: string) => {
      if (starting) return;
      starting = true;
      // The link's road and distance live on in the run (and its retries), not in the menu
      if (rastaLink && run.mode === 'rasta') useUpRastaLink();
      logEvent('play_tap', { first: isFirstRun(), via, mode: run.mode });
      SoundGenerator.resume();
      SoundGenerator.playClick();
      this.scene.start('GameScene', run);
    };
    const linkRun: RunSpec = rastaLink
      ? { mode: 'rasta', istDay: rastaLink.istDay, targetM: rastaLink.targetM }
      : ENDLESS_RUN;
    const todayRun: RunSpec = {
      mode: 'rasta',
      istDay: today,
      targetM: rastaLink && rastaLink.istDay === today ? rastaLink.targetM : null,
    };
    const startGame = () => startRun(linkRun, 'play');
    btn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      startGame();
    });
    challengeHeadline?.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      startRun(linkRun, 'headline');
    });
    rastaBtn.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      pointer.event.stopPropagation();
      startRun(todayRun, 'rasta');
    });
    this.input.keyboard?.on('keydown-SPACE', startGame);
    this.input.keyboard?.on('keydown-ENTER', startGame);

    // Fade in
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }
}
