import Phaser from 'phaser';
import { fitCamera } from '../utils/View';
import { buttonFace } from '../art/uiArt';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_RESOLUTION, ASSET_SCALE, getChallengeScore, getOpenChallenge, ZONE_STEPS, ZONE_2_THRESHOLD, ZONE_3_THRESHOLD, DEATH_CAPTIONS, PX_PER_METRE, FONT_DISPLAY, FONT_BODY, CREATOR_NAME } from '../config';
import { ScoreManager } from '../utils/ScoreManager';
import { SoundGenerator } from '../utils/SoundGenerator';
import { renderScoreCard, renderDeathMemeCard, SCORE_CARD_FILENAME, KHATAM_CARD_FILENAME } from '../utils/ScoreCardGenerator';
import {
  SHARE_COPY, SaveMethod, ShareSource, buildChallengeUrl, challengeShareText, shareChallenge, copyLink, saveImage,
  canShareImage, isAndroid, isInAppBrowser, openInChrome, hasShareSheet, postToX, openCreatorSite,
} from '../utils/Share';
import { BadgeManager } from '../utils/BadgeManager';
import { ObstacleType } from '../objects/Obstacle';
import { Haptic } from '../utils/HapticManager';
import { ChallengeDefinition, getDailyStreak, isDailyChallengeCompleted } from '../utils/DailyChallenge';
import { getDroppedTopi } from '../utils/TopiTracker';
import { COSTUMES, CostumeId, CostumeManager } from '../utils/CostumeManager';
import { EffectsManager } from '../utils/EffectsManager';
import { RunSpec, RastaRecord, runSpecFrom, buildRastaUrl, todayIstDay, formatMetres } from '../utils/Rasta';
import { rastaCardName, rastaName, rastaTitle } from '../sim/rastaDay';
import { nextGoal, nextRoadGoal } from '../sim/goal';
import { logEvent, scoreBucket } from '../utils/Analytics';

// Taps that began during the run are ignored for this long after the screen opens.
const INPUT_GUARD_MS = 400;
// Longer hold when the Dev Sabha celebration plays on this screen
const SABHA_INPUT_GUARD_MS = 1500;
// How far (game px) a finger may wander between press and release and still count as a tap.
const TAP_SLOP = 16;

// The Khatam card travels into family WhatsApp groups, so captions that joke
// about a deity, a sacred cow or dying are kept off it. (The caption list
// itself lives in config.ts.)
const CARD_CAPTION_BLOCKLIST = /devta|gau mata|sacred|aashirwad|heaven/i;
const CARD_CAPTION_FALLBACK = 'Pahadi road ne phir hara diya!';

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
    /** Run distance in px. Optional: see the topi fallback below. */
    distance?: number;
    /** This run completed the Dev Sabha (the twelfth daily blessing). */
    sabhaComplete?: boolean;
    /** What the run was; retry starts the same again. */
    run?: RunSpec;
    /** Daily road: today's best after this run (null for an older road from a link). */
    rastaRecord?: RastaRecord | null;
    /** What went wrong in the crash, and what to do about it */
    tip?: string;
    /** The player's best score before this run */
    bestBefore?: number;
    applesEarned?: number;
    /** Outfits this run unlocked */
    newOutfits?: CostumeId[];
  }): void {
    fitCamera(this);
    const tS = 1 / ASSET_SCALE;
    const score = data.score;
    const challenge = getChallengeScore();
    const deathCause = data.deathCause || 'pothole';
    const run = runSpecFrom(data.run);
    // Aaj ka Rasta: the screen leads with distance, which is what everyone on the same road compares
    const rasta = run.mode === 'rasta' ? run : null;
    const runMetres = Math.floor((data.distance ?? 0) / PX_PER_METRE);
    const rastaRecord = data.rastaRecord ?? null;
    const rastaBeaten = rasta !== null && rasta.targetM !== null && runMetres >= rasta.targetM;

    // Async work (card rendering, clipboard) can finish after the player has left.
    let alive = true;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { alive = false; });

    // The Dev Sabha celebration plays here rather than in the run's last second,
    // where the death zoom and the scene change cut it off after about a second.
    // It is a once-ever moment, so the screen holds its buttons a little longer
    // than usual: a reflex tap on retry must not skip it.
    const inputGuardMs = data.sabhaComplete ? SABHA_INPUT_GUARD_MS : INPUT_GUARD_MS;
    if (data.sabhaComplete) {
      // Banner above the title, dancers along the foot of the screen: clear of
      // the score, the buttons and the status line.
      new EffectsManager(this).showRathParade({ bannerY: 62, dancersY: 598 });
    }

    // Every control on this screen acts on release, and only for a real tap:
    // pressed on the control, released on it, hardly moved in between.
    // - Release is what browsers accept as a user activation for navigator.share,
    //   window.open and the clipboard. A Phaser 'pointerdown' is a DOM touchstart,
    //   which is not one; 'pointerup' is emitted synchronously inside the DOM
    //   touchend / mouseup handler, which is.
    // - Tracking the press per control means one tap can never fire two controls,
    //   and a press left over from the run cannot restart the game.
    const openedAt = Date.now();
    const onTap = (target: Phaser.GameObjects.GameObject, action: () => void, slop: number = TAP_SLOP): void => {
      let pressedBy = -1;
      target.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        pressedBy = Date.now() - openedAt >= inputGuardMs ? pointer.id : -1;
      });
      target.on('pointerout', () => { pressedBy = -1; });
      target.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        const armed = pressedBy === pointer.id;
        pressedBy = -1;
        // Phaser also emits pointerup for a cancelled touch.
        if (!armed || pointer.wasCanceled || pointer.getDistance() > slop) return;
        action();
      });
    };

    // Determine current zone name for score card
    const zoneName = score >= ZONE_3_THRESHOLD ? 'Spiti Valley' : score >= ZONE_2_THRESHOLD ? 'Shimla Ridge' : 'Kullu Valley';

    // Dim background
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.65);

    // Kullu borders — top and bottom
    this.add.tileSprite(0, 0, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.7).setTileScale(tS, tS);
    this.add.tileSprite(0, GAME_HEIGHT - 8, GAME_WIDTH, 8, 'kullu-border').setOrigin(0, 0).setAlpha(0.7).setTileScale(tS, tS);

    // Dead runner sprite — display at 1x size, clear of the title's left edge
    const costumeDeadKey = `${CostumeManager.getTexturePrefix()}-dead`;
    this.add.sprite(GAME_WIDTH / 2 - 144, 130, this.textures.exists(costumeDeadKey) ? costumeDeadKey : 'runner-dead')
      .setDisplaySize(32 * 1.2, 48 * 1.2).setTint(0xFF6666).setAlpha(0.8);

    // Game Over title
    this.add.text(GAME_WIDTH / 2, 120, 'GAME OVER', {
      fontSize: '36px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FF4444',
      stroke: '#000000',
      strokeThickness: 4,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Challenge result (if applicable)
    const pulse = (target: Phaser.GameObjects.Text, scale: number, duration: number): void => {
      this.tweens.add({ targets: target, scaleX: scale, scaleY: scale, duration, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    };
    if (rasta) {
      if (rasta.targetM !== null && rastaBeaten) {
        pulse(this.add.text(GAME_WIDTH / 2, 165, '\u{1F389} CHALLENGE PAAR!', {
          fontSize: '16px',
          fontFamily: FONT_DISPLAY, fontStyle: '900',
          color: '#44FF44',
          stroke: '#000000',
          strokeThickness: 2,
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5), 1.1, 600);
      } else if (rasta.targetM !== null) {
        this.add.text(GAME_WIDTH / 2, 165, `\u{1F624} ${formatMetres(rasta.targetM)} m paar karna tha`, {
          fontSize: '12px',
          fontFamily: FONT_BODY,
          color: '#FFA500',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
      } else {
        this.add.text(GAME_WIDTH / 2, 165, `\u{1F3D4}\uFE0F ${rastaTitle(rasta.istDay, todayIstDay())}`, {
          fontSize: '14px',
          fontFamily: FONT_DISPLAY, fontStyle: '900',
          color: '#FFE08A',
          stroke: '#000000',
          strokeThickness: 2,
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
      }
    } else if (challenge !== null) {
      if (score >= challenge) {
        const challengeText = this.add.text(GAME_WIDTH / 2, 165, '\u{1F389} CHALLENGE BEATEN!', {
          fontSize: '16px',
          fontFamily: FONT_DISPLAY, fontStyle: '900',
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
      } else if (getOpenChallenge() !== null) {
        this.add.text(GAME_WIDTH / 2, 165, `\u{1F624} Score to beat: ${challenge}`, {
          fontSize: '12px',
          fontFamily: FONT_BODY,
          color: '#FFA500',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
      }
    }

    // Kullu divider
    this.add.tileSprite(GAME_WIDTH / 2 - 80, rasta || challenge !== null ? 185 : 170, 160, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.5).setTileScale(tS, tS);

    const fitLabel = (label: Phaser.GameObjects.Text, maxWidth: number): void => {
      label.setScale(1);
      if (label.width > maxWidth) label.setScale(maxWidth / label.width);
    };

    // Score (distance on the daily road)
    const scoreText = this.add.text(GAME_WIDTH / 2, 212, rasta ? `${formatMetres(runMetres)} m` : `Score: ${score}`, {
      fontSize: '28px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // Apples this run put in the wallet
    if (data.applesEarned) {
      this.add.text(scoreText.x + scoreText.width / 2 + 10, 212, `+${data.applesEarned} \u{1F34E}`, {
        fontSize: '14px',
        fontFamily: FONT_DISPLAY, fontStyle: '900',
        color: '#FFB3A7',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0, 0.5);
    }

    // Best score
    const best = ScoreManager.getBestScore();
    const bestBefore = data.bestBefore ?? best;
    const isNewBest = !rasta && score > bestBefore;

    if (rasta) {
      // Today's best on this road. The first try of the day is today's best by
      // default, so the celebration waits for a run that beats an earlier one.
      if (rastaRecord && rastaRecord.newBest && rastaRecord.runs > 1) {
        pulse(this.add.text(GAME_WIDTH / 2, 243, '\u{1F3C6} AAJ KA NAYA BEST! \u{1F3C6}', {
          fontSize: '18px',
          fontFamily: FONT_DISPLAY, fontStyle: '900',
          color: '#FFD700',
          stroke: '#000000',
          strokeThickness: 2,
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5), 1.15, 500);
      } else {
        const line = rastaRecord
          ? `Aaj ka best: ${formatMetres(rastaRecord.best)} m \u00B7 Score ${score}`
          : `${rastaName(rasta.istDay)} \u00B7 Score ${score}`;
        this.add.text(GAME_WIDTH / 2, 243, line, {
          fontSize: '15px',
          fontFamily: FONT_BODY,
          color: '#CCCCCC',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
      }
    } else if (isNewBest) {
      const newBestText = this.add.text(GAME_WIDTH / 2, 243, '\u{1F3C6} NEW BEST! \u{1F3C6}', {
        fontSize: '18px',
        fontFamily: FONT_DISPLAY, fontStyle: '900',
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
      this.add.text(GAME_WIDTH / 2, 243, `Best: ${best}`, {
        fontSize: '16px',
        fontFamily: FONT_BODY,
        color: '#CCCCCC',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
    }

    // ─── The next thing to aim for, and one tip on how to get there ───
    const goal = this.add.text(GAME_WIDTH / 2, 266, this.goalLine(data, rasta ? { metres: runMetres, target: rasta.targetM } : null, bestBefore), {
      fontSize: '14px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFD700',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);
    fitLabel(goal, GAME_WIDTH - 24);
    if (data.tip) {
      const tip = this.add.text(GAME_WIDTH / 2, 288, `\u{1F4A1} ${data.tip}`, {
        fontSize: '12px',
        fontFamily: FONT_BODY,
        color: '#FFFFFF',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5);
      fitLabel(tip, GAME_WIDTH - 24);
    }

    // ─── Daily Challenge Result ───
    const chInfo = data.challengeInfo;
    const chComplete = data.challengeComplete;
    const chProgress = data.challengeProgress;
    let retryOffset = 0;

    if (chInfo) {
      if (chComplete) {
        const streak = getDailyStreak();
        const streakStr = streak > 1 ? ` \u{1F525}${streak} streak!` : '';
        const chText = this.add.text(GAME_WIDTH / 2, 309, `\u{1F64F} ${chInfo.devta} ka aashirwad mila!${streakStr}`, {
          fontSize: '12px',
          fontFamily: FONT_DISPLAY, fontStyle: '900',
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
      } else if (isDailyChallengeCompleted()) {
        // Earned in an earlier run today: nothing left to chase until tomorrow,
        // so do not tell the player to try again.
        this.add.text(GAME_WIDTH / 2, 309, `\u2705 Aaj ka challenge poora \u2014 kal naya!`, {
          fontSize: '10px',
          fontFamily: FONT_BODY,
          color: '#9BE7A0',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
        retryOffset = 25;
      } else if (chProgress) {
        this.add.text(GAME_WIDTH / 2, 309, `\u{1F3AF} ${chInfo.title}: ${chProgress.current}/${chProgress.target} \u2014 try again!`, {
          fontSize: '10px',
          fontFamily: FONT_BODY,
          color: '#FFD700',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5);
        retryOffset = 25;
      }
    }

    // Kullu divider (sits just above the retry button, not under it)
    this.add.tileSprite(GAME_WIDTH / 2 - 80, 310 + retryOffset, 160, 6, 'kullu-border').setOrigin(0, 0).setAlpha(0.5).setTileScale(tS, tS);

    // ─── TAP TO RETRY — large, prominent, pulsing ───
    const retryFace = buttonFace(this, GAME_WIDTH / 2, 348 + retryOffset, 220, 54, 0x27AE60, { radius: 18 });
    const retryBtn = this.add.rectangle(GAME_WIDTH / 2, 348 + retryOffset, 220, 54, 0x27AE60, 0)
      .setInteractive({ useHandCursor: true });
    const retryText = this.add.text(GAME_WIDTH / 2, 348 + retryOffset, '\u25B6  TAP TO RETRY', {
      fontSize: '20px',
      fontFamily: FONT_DISPLAY, fontStyle: '900',
      color: '#FFFFFF',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);

    // Pulse animation — green button draws attention
    this.tweens.add({
      targets: [retryBtn, retryText],
      scaleX: 1.05,
      onUpdate: () => retryFace.setScale(retryBtn.scaleX / ASSET_SCALE, retryBtn.scaleY / ASSET_SCALE),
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
    onTap(muteBtn, () => {
      const muted = SoundGenerator.toggleMute();
      muteBtn.setText(muted ? '\u{1F507}' : '\u{1F50A}');
    });

    // Menu button (top-left)
    const menuBtn = this.add.text(10, 14, '☰ Menu', {
      fontSize: '14px',
      fontFamily: FONT_BODY,
      color: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 2,
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    onTap(menuBtn, () => {
      SoundGenerator.playClick();
      logEvent('after_run', { action: 'menu', score: scoreBucket(score) });
      this.scene.start('MenuScene');
    });

    // The release only has to land on the button: a sloppy thumb must still retry.
    onTap(retryBtn, () => {
      SoundGenerator.playClick();
      Haptic.light(15);
      logEvent('after_run', { action: 'retry', score: scoreBucket(score) });
      // The same run again: endless, or the same road with the same distance to beat
      this.scene.start('GameScene', run);
    }, Infinity);

    // ─── Share cards ───
    // Run distance for the cards. GameScene does not pass it yet, but it stores
    // the final distance with the dropped topi on every death, so read that.
    let distancePx = data.distance;
    if (distancePx === undefined) {
      try {
        distancePx = getDroppedTopi()?.distance;
      } catch {
        // Storage blocked: the cards simply leave the distance off.
      }
    }
    const distanceM = distancePx !== undefined ? distancePx / PX_PER_METRE : null;

    const captionPool = (DEATH_CAPTIONS[deathCause] || DEATH_CAPTIONS['pothole'])
      .filter(c => !CARD_CAPTION_BLOCKLIST.test(c));
    const khatamCaption = captionPool.length > 0 ? Phaser.Utils.Array.GetRandom(captionPool) : CARD_CAPTION_FALLBACK;

    // Both cards are rendered now, one after the other, so a tap can hand a
    // finished PNG straight to navigator.share. Encoding inside the tap handler
    // would outlive the user activation and the share would be refused.
    const cards: { score: Blob | null; khatam: Blob | null } = { score: null, khatam: null };
    let cardsSettled = false;
    const cardZone = rasta ? rastaCardName(rasta.istDay) : zoneName;
    const scoreCard = rasta
      ? { score, zone: cardZone, distanceM: runMetres, newBest: rastaRecord?.newBest ?? false, distanceFirst: true }
      : { score, zone: zoneName, distanceM, newBest: isNewBest };
    renderScoreCard(this.textures, scoreCard)
      .then((blob) => { cards.score = blob; }, () => { /* sharing falls back to text */ })
      // Skipped once the player has left: the next run should not pay for it.
      .then(() => (alive ? renderDeathMemeCard(this.textures, {
        score, zone: cardZone, obstacleKey: deathCause, caption: khatamCaption, distanceM,
      }) : null))
      .then((blob) => { cards.khatam = blob; }, () => { /* the button reports it */ })
      .then(() => { cardsSettled = true; });

    // ─── Share: one primary action, three small ones ───
    // Primary: WhatsApp. Dark text on the light brand green, so it cannot be
    // mistaken for the retry button above it.
    const waY = 411 + retryOffset;
    const waW = 240;
    buttonFace(this, GAME_WIDTH / 2, waY, waW, 48, 0x25D366, { radius: 16 });
    const waBtn = this.add.rectangle(GAME_WIDTH / 2, waY, waW, 48, 0x25D366, 0)
      .setInteractive({ useHandCursor: true });
    const waLabel = this.add.text(GAME_WIDTH / 2, waY, '\u{1F4AC} WhatsApp pe challenge karo', {
      fontSize: '14px',
      fontFamily: FONT_DISPLAY,
      fontStyle: 'bold',
      color: '#06281F',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setDepth(2);
    fitLabel(waLabel, waW - 20);

    const beatenChallenge = challenge !== null && score >= challenge ? challenge : null;
    // Daily road: the link opens the same road, with this run's distance to beat
    const rastaUrl = rasta ? (source: ShareSource) => buildRastaUrl(rasta.istDay, runMetres, source) : undefined;
    const shareText = (url: string): string => {
      if (!rasta) return challengeShareText(score, url, beatenChallenge);
      const road = rastaName(rasta.istDay);
      return rasta.targetM !== null && rastaBeaten
        ? SHARE_COPY.rastaBeat(road, formatMetres(runMetres), formatMetres(rasta.targetM), url)
        : SHARE_COPY.rasta(road, formatMetres(runMetres), url);
    };
    onTap(waBtn, () => {
      SoundGenerator.playClick();
      shareChallenge({
        // 'whatsapp' also tells shareChallenge to keep the link on iOS: keep it for the daily road too
        channel: 'whatsapp',
        score,
        text: shareText,
        buildUrl: rastaUrl,
        card: cards.score ? { blob: cards.score, filename: SCORE_CARD_FILENAME } : null,
      });
    });

    // Secondary row
    const rowY = 461 + retryOffset;
    const smallButton = (x: number, text: string, color: number): Phaser.GameObjects.Rectangle => {
      buttonFace(this, x, rowY, 100, 34, color, { radius: 10 });
      const btn = this.add.rectangle(x, rowY, 100, 34, color, 0)
        .setInteractive({ useHandCursor: true });
      const label = this.add.text(x, rowY, text, {
        fontSize: '11px',
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        color: '#FFFFFF',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5).setDepth(2);
      fitLabel(label, 92);
      return btn;
    };
    const saveBtn = smallButton(GAME_WIDTH / 2 - 104, '\u{1F4F8} Save card', 0x8B4513);
    const copyBtn = smallButton(GAME_WIDTH / 2, '\u{1F517} Copy link', 0x666666);
    const khatamBtn = smallButton(GAME_WIDTH / 2 + 104, '\u{1F605} Khatam card', 0x8B1A1A);

    // One line under the row confirms copy and save.
    const statusText = this.add.text(GAME_WIDTH / 2, 491 + retryOffset, '', {
      fontSize: '11px',
      fontFamily: FONT_BODY,
      color: '#9BE7A7',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);
    let statusTimer: Phaser.Time.TimerEvent | null = null;
    const flash = (message: string, good: boolean): void => {
      if (!alive) return;
      statusText.setColor(good ? '#9BE7A7' : '#FFD27F');
      statusText.setText(message);
      fitLabel(statusText, GAME_WIDTH - 20);
      statusTimer?.remove();
      statusTimer = this.time.delayedCall(2600, () => statusText.setText(''));
    };
    const cardNotReady = (): void => {
      flash(cardsSettled ? 'Card nahi ban paya. Link bhej do!' : 'Card ban raha hai, ek second...', false);
    };
    const reportSave = (how: SaveMethod): void => {
      if (how === 'download') flash('Card save ho gaya! Downloads mein dekho', true);
      else if (how === 'unsupported') flash('Yahan save nahi hota. Chrome mein khol ke try karo', false);
      // 'sheet': the system sheet is its own feedback.
    };

    onTap(saveBtn, () => {
      SoundGenerator.playClick();
      if (!cards.score) {
        cardNotReady();
        return;
      }
      reportSave(saveImage(cards.score, SCORE_CARD_FILENAME, 'save'));
    });

    onTap(copyBtn, () => {
      SoundGenerator.playClick();
      copyLink(rastaUrl ? rastaUrl('copy') : buildChallengeUrl(score, 'copy')).then((ok) => {
        if (ok) flash('Link copy ho gaya! Ab group mein paste karo', true);
        else flash('Copy nahi hua. Ek baar phir try karo', false);
      });
    });

    // Khatam card: shared as an image where the browser can, saved otherwise.
    onTap(khatamBtn, () => {
      SoundGenerator.playClick();
      const blob = cards.khatam;
      if (!blob) {
        cardNotReady();
        return;
      }
      if (canShareImage(blob, KHATAM_CARD_FILENAME)) {
        shareChallenge({
          channel: 'khatam',
          score,
          text: (url) => SHARE_COPY.khatam(khatamCaption, score, url),
          buildUrl: rastaUrl,
          card: { blob, filename: KHATAM_CARD_FILENAME },
        });
      } else {
        reportSave(saveImage(blob, KHATAM_CARD_FILENAME, 'khatam'));
      }
    });

    // Android in-app browsers (WhatsApp links opened inside Instagram, Facebook...)
    // have no share sheet and cannot save files, so offer the way out.
    const showChromeLink = isAndroid() && isInAppBrowser();
    if (showChromeLink) {
      const linkY = 510 + retryOffset;
      const chromeLink = this.add.text(GAME_WIDTH / 2, linkY, 'Chrome mein khelo: wahan card share aur save hota hai \u2197', {
        fontSize: '11px',
        fontFamily: FONT_BODY,
        color: '#9FD3FF',
        resolution: TEXT_RESOLUTION,
      }).setOrigin(0.5).setPadding(10, 5, 10, 5).setInteractive({ useHandCursor: true });
      this.add.rectangle(GAME_WIDTH / 2, linkY + 8, chromeLink.width - 20, 1, 0x9FD3FF, 0.8);
      onTap(chromeLink, () => {
        SoundGenerator.playClick();
        openInChrome();
      });
    }

    // ─── Badges ───
    const unlockedBadges = BadgeManager.getUnlocked();
    const totalBadges = BadgeManager.getTotalBadges();
    const badgeY = (showChromeLink ? 532 : 514) + retryOffset;

    // New badges earned this run
    const newBadges = data.newBadges || [];
    if (newBadges.length > 0) {
      const badgeStr = newBadges.map(b => `${b.icon} ${b.name}`).join('  ');
      const newBadgeText = this.add.text(GAME_WIDTH / 2, badgeY, badgeStr, {
        fontSize: '11px',
        fontFamily: FONT_DISPLAY, fontStyle: '900',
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
    this.add.text(GAME_WIDTH / 2, badgeY + 17, `Badges: ${unlockedBadges.length}/${totalBadges}`, {
      fontSize: '10px',
      fontFamily: FONT_BODY,
      color: '#AAAAAA',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5);

    // ─── Everywhere else: Instagram, Snapchat, X... ───
    // Phones: the system sheet with the card image attached, on iOS too (the
    // WhatsApp button keeps iOS to text so its link survives; Instagram and
    // friends want the picture). Desktop has no sheet: post to X. Android
    // in-app browsers can do neither and already show the Chrome link above.
    const sheet = hasShareSheet();
    if (sheet || !isInAppBrowser()) {
      const elsewhere = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 52,
        sheet ? '\u{1F4E4} Instagram, Snapchat... sab jagah share karo' : 'X (Twitter) pe post karo \u2197', {
          fontSize: '11px',
          fontFamily: FONT_BODY,
          fontStyle: 'bold',
          color: '#9FD3FF',
          resolution: TEXT_RESOLUTION,
        }).setOrigin(0.5).setPadding(10, 6, 10, 6).setInteractive({ useHandCursor: true });
      fitLabel(elsewhere, GAME_WIDTH - 20);
      onTap(elsewhere, () => {
        SoundGenerator.playClick();
        if (!sheet) {
          postToX(shareText(rastaUrl ? rastaUrl('x') : buildChallengeUrl(score, 'x')));
          return;
        }
        if (!cards.score) {
          cardNotReady();
          return;
        }
        shareChallenge({
          channel: 'apps',
          score,
          text: shareText,
          buildUrl: rastaUrl,
          card: { blob: cards.score, filename: SCORE_CARD_FILENAME },
        });
      });
    }

    // Credit, quiet and optional
    const credit = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 28, `Made by ${CREATOR_NAME} \u2197`, {
      fontSize: '9px',
      fontFamily: FONT_BODY,
      color: '#8C93A3',
      resolution: TEXT_RESOLUTION,
    }).setOrigin(0.5).setPadding(10, 5, 10, 5).setInteractive({ useHandCursor: true });
    onTap(credit, () => openCreatorSite('game_over'));

    // Fade in (faster for quicker retry)
    this.cameras.main.fadeIn(200, 0, 0, 0);
  }

  /** What to chase next, in one line: what this run only just missed. */
  private goalLine(
    data: { score: number; newOutfits?: CostumeId[] },
    road: { metres: number; target: number | null } | null,
    bestBefore: number,
  ): string {
    const outfits = COSTUMES.filter(c => data.newOutfits?.includes(c.id)).map(c => c.name);
    if (outfits.length) return `\u{1F381} New outfit: ${outfits.join(', ')}!`;
    if (road) {
      const next = nextRoadGoal(road.metres, road.target);
      return next.round
        ? `\u{1F3C1} ${next.left} m more to ${formatMetres(next.at)} m`
        : `\u{1F3C1} ${formatMetres(next.left)} m more to beat the challenge`;
    }
    const unlocked = CostumeManager.getUnlocked();
    const next = nextGoal({
      score: data.score,
      best: bestBefore,
      friend: getOpenChallenge(),
      zones: ZONE_STEPS,
      outfits: COSTUMES.filter(c => Number.isFinite(c.threshold) && !unlocked.includes(c.id))
        .map(c => ({ name: c.name, at: c.threshold })),
    });
    switch (next.kind) {
      case 'friend': return `\u{1F3C1} ${next.left} more to beat the challenge`;
      case 'best': return `\u{1F3C1} ${next.left} more for a new best`;
      case 'outfit': return `\u{1F3C1} ${next.left} more for the ${next.name} outfit`;
      default: return `\u{1F3C1} ${next.left} more to ${next.name}`;
    }
  }
}
