import Phaser from 'phaser';
import { SITE_DISPLAY, FONT_DISPLAY, FONT_BODY } from '../config';
import { paintArt } from '../art/index';
import { CostumeManager } from './CostumeManager';
import { SHARE_COPY, SaveMethod, saveImage } from './Share';

/**
 * Share cards, drawn with Canvas 2D — no external dependencies.
 *
 * Both cards are 1080x1350 (4:5), which a WhatsApp chat and an Instagram feed
 * show uncropped. They are built to survive as a chat thumbnail: flat colours
 * (small PNG), few words, and the address printed large in the footer, because
 * iOS WhatsApp drops the message text when an image is shared and the printed
 * address is then the only way back to the game.
 */

export const SCORE_CARD_FILENAME = 'hillrun-score.png';
export const KHATAM_CARD_FILENAME = 'hillrun-khatam.png';

export interface ScoreCardData {
  score: number;
  zone: string;
  /** Run distance in metres. The line is left off the card when this is missing. */
  distanceM?: number | null;
  newBest?: boolean;
  /** Daily road: the distance, in whole metres, is the big number (it is what
   *  everyone on the same road compares) and the score goes underneath.
   *  `newBest` then means today's best on the road. */
  distanceFirst?: boolean;
}

export interface KhatamCardData {
  score: number;
  zone: string;
  /** Texture key of the obstacle that ended the run. */
  obstacleKey: string;
  caption: string;
  distanceM?: number | null;
}

type Textures = Phaser.Textures.TextureManager;
type Drawable = HTMLCanvasElement | HTMLImageElement;
type Ctx = CanvasRenderingContext2D;

const W = 1080;
const H = 1350;
const BORDER_H = 48;
const FOOTER_H = 172;
const FOOTER_TOP = H - BORDER_H - FOOTER_H;
const ROAD_TOP = 1040;
const FEET_Y = 1056;

const OUTLINE = '#1A1A2E'; // the sprites' own outline colour
const NAVY = '#14233F';
const GOLD = '#FFD700';
// The game's own type: the phone's heavy rounded face, nothing to download
const DISPLAY_FONT = FONT_DISPLAY;
const BODY_FONT = FONT_BODY;

// ─── Drawing helpers ───

function textureImage(textures: Textures, key: string): Drawable | null {
  if (!textures.exists(key)) return null;
  const img = textures.get(key).getSourceImage() as Drawable;
  return img && img.width > 0 && img.height > 0 ? img : null;
}

/**
 * Draws a game sprite as large as fits the box, standing on bottomY. The art is
 * painted afresh at the card's size so it stays sharp; a texture with no art
 * spec is scaled up smoothly instead.
 */
function drawSprite(ctx: Ctx, textures: Textures, key: string, centerX: number, bottomY: number, boxW: number, boxH: number): boolean {
  try {
    const tex = textureImage(textures, key);
    if (!tex) return false;
    // Logical size: textures are painted at ASSET_SCALE (2) pixels per unit
    const unitW = tex.width / 2;
    const unitH = tex.height / 2;
    const scale = Math.min(boxW / unitW, boxH / unitH);
    const img: Drawable = paintArt(key, scale) ?? tex;
    const w = unitW * scale;
    const h = unitH * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, Math.round(centerX - w / 2), Math.round(bottomY - h), Math.round(w), Math.round(h));
    return true;
  } catch {
    // A texture that is not canvas-backed cannot be drawn here.
    return false;
  }
}

/** The selected costume's stride frame, or the default runner if that costume has no textures (yet). */
function drawRunner(ctx: Ctx, textures: Textures, centerX: number, bottomY: number, boxW: number, boxH: number): void {
  let prefix = 'runner';
  try {
    prefix = CostumeManager.getTexturePrefix();
  } catch {
    // Storage blocked: keep the default runner.
  }
  const keys = [`${prefix}-run-0`, `${prefix}-run-1`, 'runner-run-0', 'runner-run-1', 'runner'];
  for (const key of keys) {
    if (drawSprite(ctx, textures, key, centerX, bottomY, boxW, boxH)) return;
  }
}

/** The game's own Kullu border texture, tiled across the card. */
function drawKulluBorder(ctx: Ctx, textures: Textures, y: number): void {
  const tex = textureImage(textures, 'kullu-border');
  if (tex) {
    try {
      // Painted at the border's height (the strip is 8 units tall) so it stays crisp
      const img: Drawable = paintArt('kullu-border', BORDER_H / 8) ?? tex;
      const tileW = img.width * (BORDER_H / img.height);
      ctx.imageSmoothingEnabled = true;
      for (let x = 0; x < W; x += tileW) ctx.drawImage(img, x, y, tileW, BORDER_H);
      return;
    } catch {
      // fall through to the flat stripes
    }
  }
  ctx.fillStyle = '#AA2222';
  ctx.fillRect(0, y, W, BORDER_H);
  ctx.fillStyle = '#228B22';
  ctx.fillRect(0, y + 12, W, 10);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, y + 30, W, 6);
}

function fillPolygon(ctx: Ctx, color: string, points: number[]): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function roundedRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Selects the largest font up to maxSize at which the text fits maxWidth. Fonts differ per phone, so nothing is assumed to fit. */
function fitFont(ctx: Ctx, text: string, weight: number, family: string, maxSize: number, maxWidth: number): number {
  ctx.font = `${weight} ${maxSize}px ${family}`;
  const width = ctx.measureText(text).width;
  if (width <= maxWidth) return maxSize;
  const size = Math.floor(maxSize * maxWidth / width);
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

/**
 * Splits text over one or two lines at the current font, choosing the break
 * that leaves the two lines closest in width. Null if it needs more than two.
 */
function splitInTwo(ctx: Ctx, text: string, maxWidth: number): string[] | null {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const words = text.split(/\s+/);
  let best: string[] | null = null;
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const first = words.slice(0, i).join(' ');
    const second = words.slice(i).join(' ');
    const width = Math.max(ctx.measureText(first).width, ctx.measureText(second).width);
    if (width <= maxWidth && width < bestWidth) {
      best = [first, second];
      bestWidth = width;
    }
  }
  return best;
}

/** Selects the largest headline font, stepping down from maxSize, at which the text fits on one or two lines. */
function fitHeadline(ctx: Ctx, text: string, maxSize: number, maxWidth: number): { size: number; lines: string[] } {
  for (let size = maxSize; size > 30; size -= 6) {
    ctx.font = `900 ${size}px ${DISPLAY_FONT}`;
    const lines = splitInTwo(ctx, text, maxWidth);
    if (lines) return { size, lines };
  }
  // One very long word: a single line squeezed to the width.
  return { size: fitFont(ctx, text, 900, DISPLAY_FONT, 30, maxWidth), lines: [text] };
}

function formatDistance(metres: number): string {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

/** Shared footer: a dark band with the address large enough to read in a chat thumbnail. */
function drawFooter(ctx: Ctx, textures: Textures, bandColor: string): void {
  // Credit, small, in the strip between the lane dashes (ROAD_TOP + 58) and the band
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 22px ${BODY_FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText(SHARE_COPY.cardCredit, W - 36, FOOTER_TOP - 9);
  ctx.restore();

  ctx.fillStyle = bandColor;
  ctx.fillRect(0, FOOTER_TOP, W, FOOTER_H);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, FOOTER_TOP, W, 6);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  fitFont(ctx, SHARE_COPY.cardInvite, 700, BODY_FONT, 40, W - 160);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(SHARE_COPY.cardInvite, W / 2, FOOTER_TOP + 58);
  fitFont(ctx, SITE_DISPLAY, 900, DISPLAY_FONT, 108, W - 160);
  ctx.fillStyle = GOLD;
  ctx.fillText(SITE_DISPLAY, W / 2, FOOTER_TOP + 150);

  drawKulluBorder(ctx, textures, 0);
  drawKulluBorder(ctx, textures, H - BORDER_H);
}

// ─── Score card ───

/** A row of triangular peaks with a lit left face and a shaded right face, as in the game's backdrop. */
function drawPeaks(ctx: Ctx, peaks: Array<[number, number]>, baseY: number, halfWidth: number, lit: string, shade: string): void {
  for (const [x, y] of peaks) {
    fillPolygon(ctx, shade, [x, y, x + halfWidth, baseY, x, baseY]);
    fillPolygon(ctx, lit, [x - halfWidth, baseY, x, y, x, baseY]);
  }
}

function drawMountainScene(ctx: Ctx): void {
  ctx.fillStyle = '#87CEEB';
  ctx.fillRect(0, 0, W, H);

  // Far range with snow caps. Its base sits below the near range's valleys so
  // no sky shows through between the two.
  const far: Array<[number, number]> = [[90, 500], [350, 400], [640, 470], [900, 390], [1080, 520]];
  const farBase = 900;
  const farHalf = 290;
  drawPeaks(ctx, far, farBase, farHalf, '#7B8FA1', '#5A6A80');
  const snowDepth = 90;
  for (const [x, y] of far) {
    const w = farHalf * snowDepth / (farBase - y);
    fillPolygon(ctx, '#F5F5F5', [x, y, x - w, y + snowDepth, x - w * 0.4, y + snowDepth - 26, x, y + snowDepth + 10]);
    fillPolygon(ctx, '#DDDDDD', [x, y, x, y + snowDepth + 10, x + w * 0.45, y + snowDepth - 24, x + w, y + snowDepth]);
  }

  // Near green range, filled solid below the valleys
  ctx.fillStyle = '#4A7C59';
  ctx.fillRect(0, 880, W, ROAD_TOP - 880);
  drawPeaks(ctx, [[140, 700], [470, 760], [800, 680], [1060, 770]], ROAD_TOP, 330, '#4A7C59', '#3A6040');

  // Road
  ctx.fillStyle = '#5A5A5A';
  ctx.fillRect(0, ROAD_TOP, W, FOOTER_TOP - ROAD_TOP);
  ctx.fillStyle = '#3A3A3A';
  ctx.fillRect(0, ROAD_TOP, W, 14);
  ctx.fillStyle = '#F2F2F2';
  for (let x = 50; x < W; x += 210) ctx.fillRect(x, ROAD_TOP + 46, 100, 12);
}

/** Roadside milestone: zone on the yellow cap, score and distance in black on white. */
function drawMilestone(ctx: Ctx, data: ScoreCardData): void {
  const x = 410;
  const w = 610;
  const top = 470;
  const capH = 140;
  const plinthTop = 1006;
  const h = plinthTop - top;
  const r = 90;
  const centerX = x + w / 2;
  const ol = 10; // one sprite pixel at the runner's scale, so the line weights match

  const stonePath = (inset: number): void => {
    const rr = r + inset;
    ctx.beginPath();
    ctx.moveTo(x - inset, top + h);
    ctx.lineTo(x - inset, top - inset + rr);
    ctx.arcTo(x - inset, top - inset, x - inset + rr, top - inset, rr);
    ctx.lineTo(x + w + inset - rr, top - inset);
    ctx.arcTo(x + w + inset, top - inset, x + w + inset, top - inset + rr, rr);
    ctx.lineTo(x + w + inset, top + h);
    ctx.closePath();
  };

  // Plinth
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x - 30 - ol, plinthTop - ol, w + 60 + ol * 2, FEET_Y - plinthTop + ol);
  ctx.fillStyle = '#8E9499';
  ctx.fillRect(x - 30, plinthTop, w + 60, FEET_Y - plinthTop);

  // Stone
  ctx.fillStyle = OUTLINE;
  stonePath(ol);
  ctx.fill();
  ctx.fillStyle = '#FFFDF5';
  stonePath(0);
  ctx.fill();
  ctx.save();
  stonePath(0);
  ctx.clip();
  ctx.fillStyle = '#E6E0CF';
  ctx.fillRect(x + w - 26, top, 26, h);
  ctx.fillStyle = '#F4C20D';
  ctx.fillRect(x, top, w, capH);
  ctx.fillStyle = '#D4A50B';
  ctx.fillRect(x + w - 26, top, 26, capH);
  ctx.restore();
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x, top + capH, w, 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const zone = data.zone.toUpperCase();
  fitFont(ctx, zone, 900, DISPLAY_FONT, 66, w - 110);
  ctx.fillStyle = OUTLINE;
  ctx.fillText(zone, centerX, top + capH / 2 + 8);

  const hasDistance = typeof data.distanceM === 'number' && data.distanceM > 0;
  const distanceFirst = data.distanceFirst === true && hasDistance;

  const label = distanceFirst
    ? (data.newBest ? 'AAJ KA BEST!' : 'DOORI')
    : (data.newBest ? 'NAYA RECORD!' : 'SCORE');
  ctx.font = `700 40px ${BODY_FONT}`;
  ctx.fillStyle = data.newBest ? '#C0392B' : '#5C6370';
  ctx.fillText(label, centerX, hasDistance ? 648 : 690);

  // The label sits just above the numerals: the big number is capped a little
  // smaller when the second row is present so the two never touch.
  const bigText = distanceFirst
    ? `${Math.floor(data.distanceM as number).toLocaleString('en-IN')} m`
    : `${data.score}`;
  fitFont(ctx, bigText, 900, DISPLAY_FONT, hasDistance ? 216 : 240, w - 90);
  ctx.fillStyle = OUTLINE;
  ctx.fillText(bigText, centerX, hasDistance ? 792 : 840);

  if (hasDistance) {
    ctx.fillStyle = '#D9D4C4';
    ctx.fillRect(x + 80, 892, w - 160, 6);
    ctx.font = `700 62px ${BODY_FONT}`;
    ctx.fillStyle = OUTLINE;
    ctx.fillText(distanceFirst ? `Score ${data.score}` : formatDistance(data.distanceM as number), centerX, 950);
  }
}

function drawScoreCard(ctx: Ctx, textures: Textures, data: ScoreCardData): void {
  drawMountainScene(ctx);
  drawMilestone(ctx, data);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(210, FEET_Y + 2, 120, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  drawRunner(ctx, textures, 210, FEET_Y, 330, 480);

  // Title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  fitFont(ctx, 'HILL RUN', 900, DISPLAY_FONT, 118, W - 200);
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 18;
  ctx.strokeText('HILL RUN', W / 2, 170);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('HILL RUN', W / 2, 170);

  // Dare banner
  ctx.fillStyle = OUTLINE;
  roundedRectPath(ctx, 62, 196, W - 124, 104, 52);
  ctx.fill();
  ctx.fillStyle = GOLD;
  roundedRectPath(ctx, 70, 204, W - 140, 88, 44);
  ctx.fill();
  ctx.textBaseline = 'middle';
  fitFont(ctx, SHARE_COPY.cardDare, 700, BODY_FONT, 56, W - 220);
  ctx.fillStyle = NAVY;
  ctx.fillText(SHARE_COPY.cardDare, W / 2, 250);

  drawFooter(ctx, textures, NAVY);
}

// ─── Khatam card ───

/**
 * The death meme: the obstacle that ended the run blown up large, its caption
 * as the headline, and a rotated "KHAPP HO GYI" stamp.
 */
function drawKhatamCard(ctx: Ctx, textures: Textures, data: KhatamCardData): void {
  ctx.fillStyle = '#2A1010';
  ctx.fillRect(0, 0, W, H);

  // Brooding ridge line
  fillPolygon(ctx, '#1F0B0B', [
    0, FOOTER_TOP, 0, 820, 160, 660, 330, 760, 510, 620, 690, 730,
    850, 600, 1010, 700, W, 660, W, FOOTER_TOP,
  ]);

  // Pale spotlight behind the obstacle: the yak and the pothole are nearly as
  // dark as the card.
  ctx.fillStyle = '#F5E6C8';
  ctx.beginPath();
  ctx.arc(W / 2, 640, 270, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `900 64px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FF8A80';
  ctx.fillText('HILL RUN', W / 2, 112);

  // Caption headline: at most two lines, shrinking until it fits. No stroke:
  // captions carry emoji, and stroking colour glyphs is unreliable.
  const headline = fitHeadline(ctx, data.caption, 84, W - 140);
  const lineH = headline.size * 1.2;
  ctx.fillStyle = '#FFFFFF';
  headline.lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, 262 + (i - (headline.lines.length - 1) / 2) * lineH);
  });

  drawSprite(ctx, textures, data.obstacleKey, W / 2, 880, 620, 440);

  // Rotated stamp over the obstacle's shoulder
  ctx.save();
  ctx.translate(840, 520);
  ctx.rotate(-0.28);
  ctx.fillStyle = '#2A1010';
  ctx.fillRect(-160, -90, 320, 180);
  ctx.strokeStyle = '#FF3B30';
  ctx.lineWidth = 10;
  ctx.strokeRect(-160, -90, 320, 180);
  ctx.font = `900 62px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FF3B30';
  ctx.fillText('KHAPP', 0, -36);
  ctx.fillText('HO GYI', 0, 38);
  ctx.restore();

  const scoreLine = `Score ${data.score}`;
  fitFont(ctx, scoreLine, 900, DISPLAY_FONT, 112, W - 160);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(scoreLine, W / 2, 968);

  const hasDistance = typeof data.distanceM === 'number' && data.distanceM > 0;
  const detail = hasDistance ? `${data.zone}  \u00B7  ${formatDistance(data.distanceM as number)}` : data.zone;
  fitFont(ctx, detail, 700, BODY_FONT, 50, W - 160);
  ctx.fillStyle = '#FFCCCC';
  ctx.fillText(detail, W / 2, 1068);

  drawFooter(ctx, textures, '#140707');
}

// ─── Entry points ───

function renderCard(draw: (ctx: Ctx) => void): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('2D canvas unavailable'));
      return;
    }
    draw(ctx);
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Card PNG could not be encoded'));
    }, 'image/png');
  });
}

/**
 * The score card as a PNG blob. Render it when the Game Over screen opens, not
 * in the tap handler: navigator.share must be called synchronously from the
 * tap, and waiting for the PNG there loses the user activation.
 */
export function renderScoreCard(textures: Textures, data: ScoreCardData): Promise<Blob> {
  return renderCard((ctx) => drawScoreCard(ctx, textures, data));
}

/** The Khatam card as a PNG blob. Pre-render it for the same reason as the score card. */
export function renderDeathMemeCard(textures: Textures, data: KhatamCardData): Promise<Blob> {
  return renderCard((ctx) => drawKhatamCard(ctx, textures, data));
}

/**
 * Renders the score card and saves it, in one call. The save happens after the
 * PNG is encoded, i.e. outside the tap, so on iOS (where saving goes through
 * the share sheet) it can be refused: from a button, pre-render with
 * renderScoreCard and call saveImage in the handler instead.
 */
export function generateScoreCard(textures: Textures, data: ScoreCardData): Promise<SaveMethod> {
  return renderScoreCard(textures, data).then((blob) => saveImage(blob, SCORE_CARD_FILENAME, 'save'));
}

/** Renders the Khatam card and saves it, in one call. Same caveat as generateScoreCard. */
export function generateDeathMemeCard(textures: Textures, data: KhatamCardData): Promise<SaveMethod> {
  return renderDeathMemeCard(textures, data).then((blob) => saveImage(blob, KHATAM_CARD_FILENAME, 'khatam'));
}
