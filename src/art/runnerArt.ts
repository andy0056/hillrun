import type { ArtSpec } from './ArtKit';
import { INK, INK_SOFT, OUTLINE_W, linear, radial, roundRect, contactShadow, smoothShape } from './ArtKit';
import { CostumeManager, type CostumeId } from '../utils/CostumeManager';

/*
 * The runner: one cheerful young Himachali character, seen from the side and running to the
 * right, drawn from a tiny skeleton (hip, legs solved by two-bone IK, arms by angle) so every
 * outfit shares exactly the same body and only swaps clothes.
 *
 * Every texture is 32x48 logical at 2x, like the old block-pixel frames, with the feet on the
 * bottom edge and the body inside x 4..28, the same footprint as before. Collision boxes come
 * from Player.ts and were tuned against that footprint; they are not exactly what you see.
 *
 * Run cycle: six frames. The keys are numbered so that the old four-frame loop that some
 * screens still play by name (run-0, run-1, run-2, run-1) is itself a sensible stride:
 *   run-0  near foot strikes        run-2  far foot strikes
 *   run-1  near foot down, passing   run-4  far foot down, passing
 *   run-3  near foot pushes off      run-5  far foot pushes off
 * so the full cycle, in play order, is run-0, run-1, run-3, run-2, run-4, run-5.
 */

type Pt = [number, number];

// ─── Colour helpers ───

function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: string, b: string, t: number): string {
  const A = rgbOf(a);
  const B = rgbOf(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return '#' + ((1 << 24) + (c[0] << 16) + (c[1] << 8) + c[2]).toString(16).slice(1);
}

/** Limbs on the far side of the body sit in shadow: pull them toward a deep plum */
const FAR_SHADE = '#2A1E3A';

const SKIN_LIGHT = '#F5CBA2';
const SKIN = '#E2A97E';
const SKIN_SHADE = '#C1835A';
const HAIR = '#2B1D1E';
const HAIR_LIGHT = '#4A3430';
const EYE = '#2A1A2E';
const MOUTH = '#7A2232';

// ─── Outfits ───

type CapStyle = 'kullu' | 'peaked' | 'fur';

interface Outfit {
  /** Coat: light (top-left), mid, dark (bottom-right) */
  coat: [string, string, string];
  /** How far the hem falls below the hip */
  coatLen: number;
  /** Extra width at the hem (long, flared coats) */
  coatFlare: number;
  /** Woven hem border: base, zigzag, dots. Omit for a plain hem */
  hem?: [string, string, string];
  /** Waist sash: light, base */
  sash: [string, string];
  /** Diamond motifs woven along the sash */
  sashMotif: string[];
  /** The waist is a thick wound rope (the Gaddi dora) instead of a cloth sash */
  rope?: boolean;
  cap: CapStyle;
  /** Cap crown: light, mid, dark */
  crown: [string, string, string];
  /** Cap band: light, base */
  band: [string, string];
  /** Diamond motifs along the cap band (Kullu pattern). Empty for a plain velvet band */
  bandMotif: string[];
  /** Marigold tucked into the cap band */
  flower?: boolean;
  /** Trousers: light, dark */
  legs: [string, string];
  /** Shoes or boots: light, dark */
  shoes: [string, string];
  /** Fur cuff: the shins become tall warm boots */
  bootCuff?: string;
  /** Shawl over the shoulder: base, border, motif */
  shawl?: [string, string, string];
  /** Walking staff: light, dark */
  staff?: [string, string];
}

const OUTFITS: Record<CostumeId, Outfit> = {
  // Blue coat, red Kullu topi with a marigold band, red sash, woven green hem
  default: {
    coat: ['#5C9AE8', '#2B5EA7', '#1A3B74'],
    coatLen: 3.8,
    coatFlare: 0,
    hem: ['#2E8B3E', '#FFD34D', '#E2473F'],
    sash: ['#E8574F', '#C8323A'],
    sashMotif: ['#FFD34D'],
    cap: 'kullu',
    crown: ['#F0625A', '#C8323A', '#8E1F2A'],
    band: ['#FFE27A', '#F4A825'],
    bandMotif: ['#C8323A', '#2F7D3A'],
    legs: ['#5E4A3A', '#2E2219'],
    shoes: ['#B0703C', '#6B4422'],
  },
  // Round grey woollen cap with the green velvet band, grey-white woollen coat, patterned shawl
  kinnauri: {
    coat: ['#F2F2F6', '#C6C6CF', '#8A8A97'],
    coatLen: 4.4,
    coatFlare: 0.2,
    hem: ['#8E2B2B', '#F2C230', '#2E9E4F'],
    sash: ['#B44466', '#7A2338'],
    sashMotif: [],
    cap: 'kullu',
    crown: ['#C2C2CB', '#9E9EA9', '#767682'],
    band: ['#52C878', '#1B7A3C'],
    bandMotif: [],
    legs: ['#7C7C86', '#484850'],
    shoes: ['#7A5438', '#3B2A1E'],
    shawl: ['#B83232', '#2E9E4F', '#F2C230'],
  },
  // White woollen chola, black dora wound at the waist, peaked woollen cap, shepherd's staff
  gaddi: {
    coat: ['#FFFDF6', '#E9E2CF', '#B4AA92'],
    coatLen: 7.2,
    coatFlare: 0.8,
    sash: ['#62626E', '#121216'],
    sashMotif: [],
    rope: true,
    cap: 'peaked',
    crown: ['#FFFBF0', '#E6DEC8', '#B5AB92'],
    band: ['#D44A44', '#8E2424'],
    bandMotif: [],
    legs: ['#8E836F', '#5C5346'],
    shoes: ['#7A5434', '#4A3422'],
    staff: ['#A67C46', '#5E3F22'],
  },
  // Long maroon woollen gown, gold sash, fur-trimmed cap, warm boots
  lahauli: {
    coat: ['#AE4B4B', '#7A2E30', '#4A191D'],
    coatLen: 7.8,
    coatFlare: 0.6,
    hem: ['#3C1414', '#E0B04C', '#E0B04C'],
    sash: ['#F0C65E', '#B8862B'],
    sashMotif: ['#7A2E30'],
    cap: 'fur',
    crown: ['#9E5E4A', '#6E3C2E', '#43231B'],
    band: ['#FFF8EA', '#D6C5A0'],
    bandMotif: [],
    legs: ['#7A6A5E', '#4A3E36'],
    shoes: ['#7A5434', '#3E2A1A'],
    bootCuff: '#F2EAD8',
  },
  // Festive Kullvi dress for the Nati: flared white chola, Kullu-pattern sash, Kullu topi with a flower
  nati: {
    coat: ['#FFFFFF', '#EDF0F7', '#B3BCD0'],
    coatLen: 7.0,
    coatFlare: 2.0,
    hem: ['#C62828', '#FFD34D', '#2E9E4F'],
    sash: ['#F05A4A', '#C62828'],
    sashMotif: ['#FFD34D', '#2E9E4F', '#FFFFFF', '#2B5EA7'],
    cap: 'kullu',
    crown: ['#A6A6B0', '#83838F', '#62626E'],
    band: ['#F04A40', '#B71C1C'],
    bandMotif: ['#FFD34D', '#2E9E4F', '#FFFFFF'],
    flower: true,
    legs: ['#FFFFFF', '#BCC3D2'],
    shoes: ['#B0703C', '#6B4422'],
  },
};

// ─── Skeleton ───

const OW = OUTLINE_W;
/** Ankle height of a flat foot on the ground: the sole's outline then just touches y = 48 */
const GROUND = 45.4;
const THIGH = 6.6;
const SHIN = 6.2;
const UPPER_ARM = 4.4;
const FOREARM = 4.2;
const THIGH_W = 4.6;
const SHIN_W = 3.9;
const ARM_W = 3.5;
const HAND_R = 1.75;
const HEAD_R = 8.2;
/** Head centre in the torso frame (origin at the hip, y up is negative) */
const HEAD_AT: Pt = [1.6, -22.3];
const NEAR_SHOULDER: Pt = [0.6, -12.0];
const FAR_SHOULDER: Pt = [-0.6, -12.4];

type Face = 'smile' | 'run' | 'jump' | 'ko' | 'slide';

interface Pose {
  hip: Pt;
  /** Forward lean of the upper body, radians (negative leans back) */
  lean: number;
  nearAnkle: Pt;
  nearFoot: number;
  farAnkle: Pt;
  farFoot: number;
  /** Arms: [upper, forearm] angles in degrees in the torso frame: 0 hangs down, + swings forward */
  nearArm: [number, number];
  farArm: [number, number];
  face: Face;
  /** 0..1: how far sash ends and shawl stream back in the wind */
  flutter: number;
  /** Contact shadow centre x and radius, or none when airborne */
  shadow?: [number, number];
  /** Head tilt in radians (default: a little of the body lean) */
  headTilt?: number;
  /** Override the head position in the torso frame */
  headAt?: Pt;
  /** Override the hem: depth below the hip and the back corner's x */
  hemLen?: number;
  hemBack?: number;
  hemFront?: number;
  /** Knocked cap: offset and spin */
  capOff?: [number, number, number];
  /** Shrinks the whole figure toward the bottom centre (the slide) */
  scale?: number;
  stars?: boolean;
  /** Kicked-up dust behind (the slide) */
  dust?: boolean;
}

const rad = (deg: number): number => (deg * Math.PI) / 180;
const dirDeg = (deg: number): Pt => [Math.sin(rad(deg)), Math.cos(rad(deg))];

/** Two-bone IK with the knee bending forward. Returns knee and the reachable ankle. */
function solveLeg(hip: Pt, target: Pt): [Pt, Pt] {
  const dx = target[0] - hip[0];
  const dy = target[1] - hip[1];
  const raw = Math.hypot(dx, dy);
  const d = Math.min(Math.max(raw, Math.abs(THIGH - SHIN) + 0.05), (THIGH + SHIN) * 0.999);
  const base = Math.atan2(dy, dx);
  const cosA = (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d);
  const a = base - Math.acos(Math.min(1, Math.max(-1, cosA)));
  const knee: Pt = [hip[0] + THIGH * Math.cos(a), hip[1] + THIGH * Math.sin(a)];
  const kx = target[0] - knee[0];
  const ky = target[1] - knee[1];
  const kl = Math.hypot(kx, ky) || 1;
  return [knee, [knee[0] + (kx / kl) * SHIN, knee[1] + (ky / kl) * SHIN]];
}

function armPoints(shoulder: Pt, [upper, fore]: [number, number]): [Pt, Pt, Pt] {
  const u = dirDeg(upper);
  const f = dirDeg(fore);
  const elbow: Pt = [shoulder[0] + u[0] * UPPER_ARM, shoulder[1] + u[1] * UPPER_ARM];
  const wrist: Pt = [elbow[0] + f[0] * FOREARM, elbow[1] + f[1] * FOREARM];
  const hand: Pt = [wrist[0] + f[0] * 0.7, wrist[1] + f[1] * 0.7];
  return [elbow, wrist, hand];
}

// ─── Painting primitives ───

/** Strokes the path a soft ink outline (OW thick outside the shape), then fills it */
function outlined(ctx: CanvasRenderingContext2D, path: () => void, fill: string | CanvasGradient, ow = OW): void {
  path();
  ctx.strokeStyle = INK;
  ctx.lineWidth = ow * 2;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

function segment(ctx: CanvasRenderingContext2D, a: Pt, b: Pt): void {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
}

/** A two-part limb as thick round-capped strokes: an ink pass, then the colour */
function limb(ctx: CanvasRenderingContext2D, pts: Pt[], widths: number[], colour: string | CanvasGradient | Array<string | CanvasGradient>): void {
  ctx.strokeStyle = INK;
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.lineWidth = widths[i] + OW * 2;
    segment(ctx, pts[i], pts[i + 1]);
    ctx.stroke();
  }
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.strokeStyle = Array.isArray(colour) ? colour[i] : colour;
    ctx.lineWidth = widths[i];
    segment(ctx, pts[i], pts[i + 1]);
    ctx.stroke();
  }
}

/** Light from the upper left: a gradient over the box spanned by the points */
function litGradient(ctx: CanvasRenderingContext2D, pts: Pt[], light: string, dark: string, pad = 2): CanvasGradient {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y);
    x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return linear(ctx, x0 - pad, y0 - pad, x1 + pad, y1 + pad, [[0, light], [1, dark]]);
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
}

/** A row of chunky diamonds alternating through the colours (Kullu-pattern weave) */
function diamondRow(ctx: CanvasRenderingContext2D, colours: string[], x0: number, x1: number, cy: number, rx: number, ry: number, step: number): void {
  if (colours.length === 0) return;
  for (let x = x0, i = 0; x <= x1; x += step, i++) {
    ctx.fillStyle = colours[i % colours.length];
    diamond(ctx, x, cy, rx, ry);
    ctx.fill();
  }
}

// ─── Body parts ───

function shoePath(ctx: CanvasRenderingContext2D, boot: boolean): void {
  ctx.beginPath();
  ctx.moveTo(-1.9, -0.9);
  ctx.bezierCurveTo(-2.5, 0.2, -2.3, 1.75, -1.1, 1.75);
  if (boot) {
    ctx.lineTo(3.4, 1.75);
    ctx.bezierCurveTo(4.9, 1.75, 5.1, -0.2, 3.6, -0.6);
    ctx.bezierCurveTo(2.4, -1.0, 1.2, -1.6, 0.0, -1.7);
  } else {
    // Jutti: a pointed toe that curls up
    ctx.lineTo(3.4, 1.75);
    ctx.quadraticCurveTo(5.0, 1.6, 5.7, -0.5);
    ctx.quadraticCurveTo(4.9, 0.4, 3.6, 0.25);
    ctx.bezierCurveTo(2.4, 0.0, 1.2, -1.4, 0.0, -1.5);
  }
  ctx.closePath();
}

function drawLeg(ctx: CanvasRenderingContext2D, o: Outfit, hip: Pt, target: Pt, footAngle: number, isFar: boolean): void {
  const [knee, ankle] = solveLeg(hip, target);
  const t = isFar ? 0.3 : 0;
  const legLight = mix(o.legs[0], FAR_SHADE, t);
  const legDark = mix(o.legs[1], FAR_SHADE, t);
  const thighFill = litGradient(ctx, [hip, knee], legLight, legDark);
  const shinFill = o.bootCuff
    ? litGradient(ctx, [knee, ankle], mix(o.shoes[0], FAR_SHADE, t), mix(o.shoes[1], FAR_SHADE, t))
    : litGradient(ctx, [knee, ankle], legLight, legDark);
  limb(ctx, [hip, knee, ankle], [THIGH_W, SHIN_W], [thighFill, shinFill]);
  if (o.bootCuff) {
    // Fur cuff at the top of the boot
    const c0: Pt = [knee[0] + (ankle[0] - knee[0]) * 0.12, knee[1] + (ankle[1] - knee[1]) * 0.12];
    const c1: Pt = [knee[0] + (ankle[0] - knee[0]) * 0.36, knee[1] + (ankle[1] - knee[1]) * 0.36];
    limb(ctx, [c0, c1], [SHIN_W + 1.4], mix(o.bootCuff, FAR_SHADE, t));
  }
  // Shoe
  ctx.save();
  ctx.translate(ankle[0], ankle[1]);
  ctx.rotate(footAngle);
  const shoeFill = linear(ctx, -2, -1.5, 4, 2, [[0, mix(o.shoes[0], FAR_SHADE, t)], [1, mix(o.shoes[1], FAR_SHADE, t)]]);
  outlined(ctx, () => shoePath(ctx, !!o.bootCuff), shoeFill);
  // Sole edge
  ctx.strokeStyle = 'rgba(34,24,48,0.35)';
  ctx.lineWidth = 0.6;
  segment(ctx, [-1.0, 1.2], [3.3, 1.2]);
  ctx.stroke();
  ctx.restore();
}

function drawArm(ctx: CanvasRenderingContext2D, o: Outfit, shoulder: Pt, angles: [number, number], isFar: boolean): void {
  const [elbow, wrist, hand] = armPoints(shoulder, angles);
  const t = isFar ? 0.3 : 0;
  // The near sleeve sits closer to the light than the coat behind it, so it reads apart from it
  const fill = isFar
    ? litGradient(ctx, [shoulder, elbow, wrist], mix(o.coat[0], FAR_SHADE, t * 0.8), mix(o.coat[2], FAR_SHADE, t))
    : litGradient(ctx, [shoulder, elbow, wrist], mix(o.coat[0], '#FFFFFF', 0.12), o.coat[1]);
  limb(ctx, [shoulder, elbow, wrist], [ARM_W, ARM_W * 0.94], fill);
  if (o.hem) {
    // Woven cuff at the wrist, in the hem colour
    const k = 0.78;
    const c0: Pt = [elbow[0] + (wrist[0] - elbow[0]) * k, elbow[1] + (wrist[1] - elbow[1]) * k];
    ctx.strokeStyle = mix(o.hem[0], FAR_SHADE, t);
    ctx.lineWidth = ARM_W * 0.94;
    ctx.lineCap = 'butt';
    segment(ctx, c0, wrist);
    ctx.stroke();
    ctx.lineCap = 'round';
  }
  const skin = mix(SKIN, FAR_SHADE, t * 0.7);
  outlined(ctx, () => {
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], HAND_R, 0, Math.PI * 2);
  }, radial(ctx, hand[0] - 0.6, hand[1] - 0.6, 0.2, HAND_R + 0.4, [[0, mix(SKIN_LIGHT, FAR_SHADE, t * 0.7)], [1, skin]]));
}

/** Coat outline in the torso frame. `len` is the hem depth below the hip. */
function coatPath(ctx: CanvasRenderingContext2D, len: number, front: number, back: number): void {
  ctx.beginPath();
  ctx.moveTo(-1.8, -15.0);
  ctx.quadraticCurveTo(0.8, -15.9, 3.4, -14.9);
  ctx.bezierCurveTo(6.1, -13.6, 7.1, -10.0, 6.9, -6.2);
  ctx.quadraticCurveTo(6.7, -2.6, 6.2, -0.8);
  ctx.quadraticCurveTo(front - 0.9, len * 0.45, front, len);
  ctx.quadraticCurveTo((front + back) / 2, len + 1.1, back, len - 0.3);
  ctx.quadraticCurveTo(back + 1.3, len * 0.4, -6.5, -0.8);
  ctx.bezierCurveTo(-7.3, -5.0, -7.1, -11.2, -4.9, -13.8);
  ctx.quadraticCurveTo(-3.5, -15.0, -1.8, -15.0);
  ctx.closePath();
}

/** Sash ends tied at the back, streaming behind */
function drawSashTails(ctx: CanvasRenderingContext2D, o: Outfit, flutter: number): void {
  const f = flutter;
  const tail = (dy: number, len: number, droop: number, colour: string) => {
    const end: Pt = [-6.2 - len * (0.55 + f * 0.27), -2.0 + dy + len * (droop - f * 0.45)];
    const mid: Pt = [(-6.2 + end[0]) / 2, (-2.4 + end[1]) / 2 - 0.6 * f];
    outlined(ctx, () => {
      smoothShape(ctx, [[-5.6, -3.4 + dy], mid, end, [mid[0] + 0.4, mid[1] + 1.6], [-5.6, -0.6 + dy]], 0.5);
    }, colour);
  };
  tail(0.6, 5.4, 0.75, mix(o.sash[1], FAR_SHADE, 0.25));
  tail(-0.2, 6.4, 0.55, o.sash[1]);
}

/** Thick rope wound round the waist many times (Gaddi dora) */
function drawRope(ctx: CanvasRenderingContext2D, o: Outfit): void {
  const top = -4.9;
  const bot = -0.1;
  ctx.fillStyle = o.sash[1];
  ctx.fillRect(-9, top, 18, bot - top);
  // Coils: three round wraps of black wool, each lit like a tube so the rope reads as wound
  const rows = 3;
  const h = (bot - top) / rows;
  for (let i = 0; i < rows; i++) {
    const y = top + h * i;
    roundRect(ctx, -9.5, y + 0.1, 19, h - 0.2, (h - 0.2) / 2);
    ctx.fillStyle = linear(ctx, 0, y, 0, y + h, [[0, o.sash[0]], [0.5, mix(o.sash[0], o.sash[1], 0.6)], [1, o.sash[1]]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.4;
    segment(ctx, [-8, y + 0.55], [8, y + 0.55]);
    ctx.stroke();
  }
}

function drawSash(ctx: CanvasRenderingContext2D, o: Outfit): void {
  const top = -4.0;
  const bot = -0.9;
  ctx.fillStyle = linear(ctx, 0, top, 0, bot, [[0, o.sash[0]], [1, o.sash[1]]]);
  ctx.fillRect(-9, top, 18, bot - top);
  diamondRow(ctx, o.sashMotif, -6.4, 7.5, (top + bot) / 2, 0.95, 1.05, 2.6);
  ctx.strokeStyle = INK_SOFT;
  ctx.lineWidth = 0.5;
  segment(ctx, [-9, top], [9, top]);
  ctx.stroke();
  segment(ctx, [-9, bot], [9, bot]);
  ctx.stroke();
}

function drawHemBorder(ctx: CanvasRenderingContext2D, hem: [string, string, string], len: number): void {
  const top = len - 2.5;
  ctx.fillStyle = hem[0];
  ctx.fillRect(-14, top, 28, 6);
  // Zigzag woven band with dots in the triangles
  ctx.strokeStyle = hem[1];
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let x = -13, i = 0; x <= 13; x += 1.6, i++) {
    const y = top + (i % 2 === 0 ? 0.65 : 1.85);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = hem[2];
  for (let x = -12.2, i = 0; x <= 13; x += 3.2, i++) {
    ctx.beginPath();
    ctx.arc(x, top + 0.75, 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = INK_SOFT;
  ctx.lineWidth = 0.5;
  segment(ctx, [-14, top], [14, top]);
  ctx.stroke();
}

/** The shawl's front: a patterned band from the shoulder down across the chest */
function drawShawlFront(ctx: CanvasRenderingContext2D, s: [string, string, string]): void {
  const band = () => {
    ctx.beginPath();
    ctx.moveTo(-6.6, -10.8);
    ctx.quadraticCurveTo(-3.6, -16.0, 0.4, -15.4);
    ctx.quadraticCurveTo(4.6, -10.2, 7.4, -4.2);
    ctx.lineTo(7.4, -0.4);
    ctx.quadraticCurveTo(2.0, -6.8, -2.0, -10.6);
    ctx.quadraticCurveTo(-4.4, -10.4, -6.6, -8.0);
    ctx.closePath();
  };
  band();
  ctx.fillStyle = linear(ctx, -6, -15, 7, -1, [[0, mix(s[0], '#FFFFFF', 0.18)], [1, mix(s[0], FAR_SHADE, 0.2)]]);
  ctx.fill();
  // Border stripes along both edges
  ctx.save();
  band();
  ctx.clip();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = s[1];
  ctx.beginPath();
  ctx.moveTo(-4.2, -14.6);
  ctx.quadraticCurveTo(2.2, -12.4, 7.2, -2.6);
  ctx.stroke();
  ctx.strokeStyle = s[2];
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-5.4, -12.6);
  ctx.quadraticCurveTo(1.4, -11.2, 6.8, -1.4);
  ctx.stroke();
  ctx.restore();
  band();
  ctx.strokeStyle = INK_SOFT;
  ctx.lineWidth = 0.55;
  ctx.stroke();
}

/** The shawl's free end, streaming behind the shoulders */
function drawShawlBack(ctx: CanvasRenderingContext2D, s: [string, string, string], flutter: number): void {
  const f = flutter;
  const pts: Pt[] = [
    [-3.6, -14.8], [-6.8, -13.0],
    [-9.6 - f * 1.1, -9.0 + f * 0.6], [-10.6 - f * 1.2, -4.0 + f * 0.2],
    [-8.2 - f * 0.6, -3.2], [-6.2, -7.6],
  ];
  outlined(ctx, () => smoothShape(ctx, pts, 0.45), linear(ctx, -11, -14, -4, -3, [[0, s[0]], [1, mix(s[0], FAR_SHADE, 0.35)]]));
  // Patterned border at the free end
  ctx.save();
  smoothShape(ctx, pts, 0.45);
  ctx.clip();
  const ex = -9.8 - f * 1.1;
  const ey = -4.6 + f * 0.3;
  ctx.strokeStyle = s[1];
  ctx.lineWidth = 1.3;
  segment(ctx, [ex - 3, ey - 1.2], [ex + 4, ey + 1.6]);
  ctx.stroke();
  ctx.strokeStyle = s[2];
  ctx.lineWidth = 0.7;
  segment(ctx, [ex - 3, ey - 2.6], [ex + 4, ey + 0.2]);
  ctx.stroke();
  ctx.restore();
}

function drawTorso(ctx: CanvasRenderingContext2D, o: Outfit, len: number, front: number, back: number): void {
  const path = () => coatPath(ctx, len, front, back);
  outlined(ctx, path, linear(ctx, -7, -15, 7, len, [[0, o.coat[0]], [0.5, o.coat[1]], [1, o.coat[2]]]));
  ctx.save();
  path();
  ctx.clip();
  // Soft form shading down the front and under the chin
  ctx.fillStyle = linear(ctx, 2, 0, 8, 0, [[0, 'rgba(30,20,50,0)'], [1, 'rgba(30,20,50,0.16)']]);
  ctx.fillRect(2, -16, 8, len + 18);
  if (o.hem) drawHemBorder(ctx, o.hem, len);
  if (o.rope) drawRope(ctx, o); else drawSash(ctx, o);
  if (o.shawl) drawShawlFront(ctx, o.shawl);
  // Chin shadow
  ctx.fillStyle = radial(ctx, 2.4, -15.0, 0, 5, [[0, 'rgba(30,20,50,0.28)'], [1, 'rgba(30,20,50,0)']]);
  ctx.fillRect(-4, -17, 12, 6);
  ctx.restore();
  // Crisp highlight along the back of the shoulder
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-6.0, -8.6);
  ctx.quadraticCurveTo(-5.6, -12.4, -2.8, -14.2);
  ctx.stroke();
}

// ─── Head and caps ───

function capKullu(ctx: CanvasRenderingContext2D, o: Outfit): void {
  const crown = () => {
    ctx.beginPath();
    ctx.moveTo(-8.6, -5.4);
    ctx.bezierCurveTo(-8.9, -8.0, -8.3, -9.3, -6.6, -9.4);
    ctx.lineTo(6.4, -9.7);
    ctx.bezierCurveTo(8.0, -9.7, 8.7, -8.5, 8.5, -5.6);
    ctx.closePath();
  };
  const band = () => roundRect(ctx, -9.3, -6.4, 18.4, 3.6, 1.3);
  crown(); ctx.strokeStyle = INK; ctx.lineWidth = OW * 2; ctx.stroke();
  band(); ctx.stroke();
  crown();
  ctx.fillStyle = linear(ctx, -8, -10, 7, -5, [[0, o.crown[0]], [0.55, o.crown[1]], [1, o.crown[2]]]);
  ctx.fill();
  // Soft sheen on the felted wool (a hard streak would read as a metal tin)
  ctx.save();
  crown();
  ctx.clip();
  ctx.fillStyle = radial(ctx, -3.4, -9.4, 0, 6.5, [[0, 'rgba(255,255,255,0.34)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillRect(-10, -11, 20, 7);
  ctx.restore();
  band();
  ctx.fillStyle = linear(ctx, 0, -6.4, 0, -2.8, [[0, o.band[0]], [1, o.band[1]]]);
  ctx.fill();
  ctx.save();
  band();
  ctx.clip();
  if (o.bandMotif.length > 0) {
    diamondRow(ctx, o.bandMotif, -7.6, 8.4, -4.6, 1.15, 1.45, 2.65);
  } else {
    // Velvet sheen
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.7;
    segment(ctx, [-8, -5.6], [8, -5.7]);
    ctx.stroke();
  }
  ctx.restore();
}

function capPeaked(ctx: CanvasRenderingContext2D, o: Outfit): void {
  const cone = () => {
    ctx.beginPath();
    ctx.moveTo(-8.3, -5.0);
    ctx.bezierCurveTo(-8.6, -8.2, -5.8, -10.4, -2.8, -10.7);
    ctx.quadraticCurveTo(-1.4, -10.9, -0.6, -10.2);
    ctx.bezierCurveTo(2.8, -8.8, 7.4, -7.6, 8.3, -5.0);
    ctx.closePath();
  };
  const band = () => roundRect(ctx, -9.2, -6.0, 18.2, 3.2, 1.4);
  cone(); ctx.strokeStyle = INK; ctx.lineWidth = OW * 2; ctx.stroke();
  band(); ctx.stroke();
  cone();
  ctx.fillStyle = linear(ctx, -8, -11, 7, -5, [[0, o.crown[0]], [0.55, o.crown[1]], [1, o.crown[2]]]);
  ctx.fill();
  // Soft fold of the wool down the cone
  ctx.strokeStyle = 'rgba(120,100,70,0.35)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-1.4, -9.8);
  ctx.quadraticCurveTo(1.4, -7.4, 1.8, -5.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-6.8, -6.6);
  ctx.quadraticCurveTo(-6.2, -9.0, -3.2, -9.9);
  ctx.stroke();
  // Rolled woollen brim with a red band woven in
  band();
  ctx.fillStyle = linear(ctx, 0, -6.0, 0, -2.8, [[0, o.crown[0]], [1, o.crown[2]]]);
  ctx.fill();
  ctx.save();
  band();
  ctx.clip();
  ctx.fillStyle = linear(ctx, 0, -5.2, 0, -3.6, [[0, o.band[0]], [1, o.band[1]]]);
  ctx.fillRect(-10, -5.2, 20, 1.5);
  ctx.restore();
}

function capFur(ctx: CanvasRenderingContext2D, o: Outfit): void {
  const crown = () => {
    ctx.beginPath();
    ctx.moveTo(-7.6, -5.2);
    ctx.bezierCurveTo(-7.8, -10.4, 7.4, -10.8, 7.6, -5.2);
    ctx.closePath();
  };
  outlined(ctx, crown, linear(ctx, -7, -10, 6, -5, [[0, o.crown[0]], [0.55, o.crown[1]], [1, o.crown[2]]]));
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-5.2, -7.6);
  ctx.quadraticCurveTo(-3.4, -9.4, -0.4, -9.6);
  ctx.stroke();
  // Thick fur trim, scalloped so it reads as fluffy
  const pts: Pt[] = [];
  for (let i = 0; i <= 8; i++) pts.push([-9.0 + i * 2.25, i % 2 === 0 ? -7.0 : -6.2]);
  pts.push([9.9, -4.6]);
  for (let i = 8; i >= 0; i--) pts.push([-9.0 + i * 2.25, i % 2 === 0 ? -2.2 : -2.9]);
  pts.push([-9.9, -4.6]);
  outlined(ctx, () => smoothShape(ctx, pts, 0.6), linear(ctx, 0, -7, 0, -2.2, [[0, o.band[0]], [1, o.band[1]]]));
  ctx.strokeStyle = 'rgba(150,130,95,0.55)';
  ctx.lineWidth = 0.5;
  for (let i = 0; i < 7; i++) {
    const x = -7.6 + i * 2.5;
    segment(ctx, [x, -5.6], [x + 0.6, -4.3]);
    ctx.stroke();
  }
}

function drawFlower(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const petals: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    petals.push([cx + Math.cos(a) * 1.25, cy + Math.sin(a) * 1.25]);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = OW * 1.6;
  for (const [x, y] of petals) { ctx.beginPath(); ctx.arc(x, y, 0.95, 0, Math.PI * 2); ctx.stroke(); }
  for (const [x, y] of petals) {
    ctx.fillStyle = radial(ctx, x, y, 0, 1, [[0, '#FFB43A'], [1, '#F07F1E']]);
    ctx.beginPath(); ctx.arc(x, y, 0.95, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = radial(ctx, cx - 0.3, cy - 0.3, 0, 1, [[0, '#FFF2A0'], [1, '#F4A825']]);
  ctx.beginPath(); ctx.arc(cx, cy, 0.95, 0, Math.PI * 2); ctx.fill();
}

function drawCap(ctx: CanvasRenderingContext2D, o: Outfit): void {
  ctx.save();
  ctx.rotate(-0.06);
  if (o.cap === 'kullu') capKullu(ctx, o);
  else if (o.cap === 'peaked') capPeaked(ctx, o);
  else capFur(ctx, o);
  if (o.flower) drawFlower(ctx, 5.4, -6.9);
  ctx.restore();
}

function drawFace(ctx: CanvasRenderingContext2D, face: Face): void {
  // Rosy cheek
  ctx.fillStyle = radial(ctx, 3.6, 3.4, 0, 2.2, [[0, 'rgba(236,104,96,0.55)'], [1, 'rgba(236,104,96,0)']]);
  ctx.fillRect(1, 1, 5.4, 5);

  if (face === 'ko') {
    ctx.strokeStyle = EYE;
    ctx.lineWidth = 0.95;
    for (const [x, y, s] of [[2.6, 0.4, 1.3], [6.3, 0.3, 1.05]] as Array<[number, number, number]>) {
      segment(ctx, [x - s, y - s], [x + s, y + s]); ctx.stroke();
      segment(ctx, [x + s, y - s], [x - s, y + s]); ctx.stroke();
    }
    // Round "oh" mouth with a little tongue
    ctx.fillStyle = MOUTH;
    ctx.beginPath(); ctx.ellipse(5.6, 4.6, 1.05, 1.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#E8737A';
    ctx.beginPath(); ctx.ellipse(5.7, 5.3, 0.7, 0.45, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }

  if (face === 'jump') {
    // Squeezed-shut happy eyes
    ctx.strokeStyle = EYE;
    ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.arc(2.6, 1.2, 1.25, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(6.3, 1.1, 1.0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else {
    // Big glossy eyes looking ahead
    ctx.fillStyle = EYE;
    ctx.beginPath(); ctx.ellipse(2.7, 0.7, 1.2, 1.75, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6.35, 0.55, 0.95, 1.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(2.35, 0.0, 0.52, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6.1, -0.1, 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.7;
    ctx.beginPath(); ctx.arc(3.05, 1.55, 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Brows: raised for joy, set for running
  ctx.strokeStyle = HAIR;
  ctx.lineWidth = 0.85;
  const lift = face === 'jump' ? -0.5 : face === 'smile' ? -0.2 : 0;
  const tilt = face === 'run' || face === 'slide' ? 0.35 : 0;
  ctx.beginPath(); ctx.moveTo(1.3, -2.3 + lift - tilt); ctx.quadraticCurveTo(2.6, -3.0 + lift, 3.9, -2.4 + lift + tilt); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5.5, -2.4 + lift + tilt * 0.3); ctx.quadraticCurveTo(6.4, -2.8 + lift, 7.1, -2.2 + lift + tilt); ctx.stroke();

  // Mouth
  if (face === 'smile') {
    ctx.strokeStyle = MOUTH;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(4.2, 4.1);
    ctx.quadraticCurveTo(5.6, 5.5, 7.0, 3.9);
    ctx.stroke();
  } else {
    const big = face === 'jump' ? 1.25 : 1;
    ctx.fillStyle = MOUTH;
    ctx.beginPath();
    ctx.moveTo(4.1, 3.9);
    ctx.quadraticCurveTo(5.6, 4.4, 7.2, 3.7);
    ctx.quadraticCurveTo(6.6, 3.9 + 2.4 * big, 4.9, 3.9 + 1.7 * big);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E8737A';
    ctx.beginPath(); ctx.ellipse(5.5, 4.0 + 1.35 * big, 0.8, 0.45, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHead(ctx: CanvasRenderingContext2D, o: Outfit, face: Face, capOff?: [number, number, number]): void {
  const headPath = () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, HEAD_R, HEAD_R * 0.97, 0, 0, Math.PI * 2);
    ctx.moveTo(9.25, 2.0);
    ctx.arc(8.0, 2.0, 1.25, 0, Math.PI * 2);
  };
  outlined(ctx, headPath, linear(ctx, -6, -7, 6, 8, [[0, SKIN_LIGHT], [0.5, SKIN], [1, SKIN_SHADE]]));

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, HEAD_R, HEAD_R * 0.97, 0, 0, Math.PI * 2);
  ctx.clip();
  // Hair at the back of the head, under the cap
  ctx.fillStyle = linear(ctx, -8, -4, -3, 6, [[0, HAIR_LIGHT], [1, HAIR]]);
  smoothShape(ctx, [[-2.2, -4.4], [-8.6, -4.4], [-9.0, 1.0], [-7.2, 5.6], [-4.4, 6.6], [-3.0, 3.6], [-2.4, -0.6]], 0.5);
  ctx.fill();
  // Soft jaw shadow
  ctx.fillStyle = radial(ctx, 1.5, 9.5, 0, 6, [[0, 'rgba(150,80,60,0.3)'], [1, 'rgba(150,80,60,0)']]);
  ctx.fillRect(-6, 3, 14, 6);
  ctx.restore();

  // Ear
  outlined(ctx, () => { ctx.beginPath(); ctx.ellipse(-1.6, 1.4, 1.5, 2.0, 0.15, 0, Math.PI * 2); }, linear(ctx, -3, -0.5, 0, 3.5, [[0, SKIN_LIGHT], [1, SKIN_SHADE]]), 0.45);
  ctx.strokeStyle = 'rgba(150,80,60,0.7)';
  ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.arc(-1.5, 1.5, 0.8, -1.2, 1.6); ctx.stroke();

  // Highlight on the brow
  ctx.fillStyle = 'rgba(255,240,225,0.45)';
  ctx.beginPath(); ctx.ellipse(3.0, -2.9, 2.6, 0.9, -0.1, 0, Math.PI * 2); ctx.fill();

  drawFace(ctx, face);

  ctx.save();
  if (capOff) {
    ctx.translate(capOff[0], capOff[1]);
    ctx.rotate(capOff[2]);
  }
  drawCap(ctx, o);
  ctx.restore();
}

function drawStaff(ctx: CanvasRenderingContext2D, o: Outfit, hand: Pt, angle: number): void {
  const s = o.staff!;
  const up: Pt = [Math.sin(angle), -Math.cos(angle)];
  const top: Pt = [hand[0] + up[0] * 15, hand[1] + up[1] * 15];
  const bottom: Pt = [hand[0] - up[0] * 20, hand[1] - up[1] * 20];
  limb(ctx, [top, bottom], [1.7], linear(ctx, top[0] - 1, 0, top[0] + 1, 0, [[0, s[0]], [1, s[1]]]));
  outlined(ctx, () => { ctx.beginPath(); ctx.arc(top[0], top[1], 1.25, 0, Math.PI * 2); }, s[0]);
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  outlined(ctx, () => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.42;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }, '#FFD34D', 0.6);
}

/** Soft puffs of road dust kicked up behind a slide */
function drawDust(ctx: CanvasRenderingContext2D): void {
  const puffs: Array<[number, number, number, number]> = [[3.4, 44.8, 2.1, 0.5], [6.4, 45.0, 2.9, 0.75], [9.8, 45.6, 2.5, 0.7]];
  for (const [x, y, r, a] of puffs) {
    ctx.fillStyle = radial(ctx, x - r * 0.3, y - r * 0.3, 0, r, [[0, `rgba(240,228,204,${a})`], [0.7, `rgba(214,196,160,${a * 0.8})`], [1, 'rgba(214,196,160,0)']]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ─── The figure ───

function drawRunner(ctx: CanvasRenderingContext2D, o: Outfit, p: Pose): void {
  if (p.shadow) contactShadow(ctx, p.shadow[0], 47.4, p.shadow[1], 1.6, 0.26);
  if (p.dust) drawDust(ctx);

  ctx.save();
  if (p.scale) {
    ctx.translate(16, 48);
    ctx.scale(p.scale, p.scale);
    ctx.translate(-16, -48);
  }
  const [hx, hy] = p.hip;
  const cos = Math.cos(p.lean);
  const sin = Math.sin(p.lean);
  const toWorld = ([x, y]: Pt): Pt => [hx + x * cos - y * sin, hy + x * sin + y * cos];
  const toLocal = ([x, y]: Pt): Pt => {
    const dx = x - hx, dy = y - hy;
    return [dx * cos + dy * sin, -dx * sin + dy * cos];
  };
  const inTorso = (draw: () => void) => {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(p.lean);
    draw();
    ctx.restore();
  };

  // A staff is heavy: the arm that carries it swings only a little and stays behind
  const farArm: [number, number] = o.staff ? [-80 + p.farArm[0] * 0.08, -54 + p.farArm[0] * 0.08] : p.farArm;
  const nearHip: Pt = toWorld([1.0, -0.6]);
  const farHip: Pt = toWorld([-1.0, -0.6]);

  if (o.staff) {
    const hand = toWorld(armPoints(FAR_SHOULDER, farArm)[2]);
    // Never tipped so far back that the top leaves the box (the slide leans hard)
    drawStaff(ctx, o, hand, Math.max(-0.2, -0.1 + p.lean * 0.3));
  }

  inTorso(() => {
    drawArm(ctx, o, FAR_SHOULDER, farArm, true);
    if (o.shawl) drawShawlBack(ctx, o.shawl, p.flutter);
    if (!o.rope) drawSashTails(ctx, o, p.flutter);
  });

  drawLeg(ctx, o, farHip, p.farAnkle, p.farFoot, true);
  drawLeg(ctx, o, nearHip, p.nearAnkle, p.nearFoot, false);

  // The coat's front edge rides on the forward thigh
  const [knee] = solveLeg(nearHip, p.nearAnkle);
  const kneeLocal = toLocal(knee);
  const len = p.hemLen ?? o.coatLen;
  const front = p.hemFront ?? Math.max(7.4 + o.coatFlare * 0.5, Math.min(kneeLocal[0] + 2.6, 11));
  // Wide festive hems flare less in the wind so the back corner stays inside the box
  const back = p.hemBack ?? -(7.5 + o.coatFlare * 0.8 + p.flutter * (1.4 - o.coatFlare * 0.35));
  inTorso(() => drawTorso(ctx, o, len, front, back));

  const headAt = toWorld(p.headAt ?? HEAD_AT);
  ctx.save();
  ctx.translate(headAt[0], headAt[1]);
  ctx.rotate(p.headTilt ?? p.lean * 0.35);
  drawHead(ctx, o, p.face, p.capOff);
  ctx.restore();

  inTorso(() => drawArm(ctx, o, NEAR_SHOULDER, p.nearArm, false));

  if (p.stars) {
    star(ctx, headAt[0] - 8.5, headAt[1] - 7.5, 2.0);
    star(ctx, headAt[0] + 9.5, headAt[1] - 9.0, 1.6);
  }
  ctx.restore();
}

// ─── Poses ───

const RUN_X = 12.6;

interface Stride {
  bob: number;
  lean: number;
  /** Ankle targets: x relative to the hip, y absolute, then the foot angle */
  plant: [number, number, number];
  swing: [number, number, number];
  /** Phase of the near arm's swing, -1 back .. 1 forward */
  arm: number;
  flutter: number;
  shadow: number;
}

// Half a stride: the planted leg strikes, sinks and pushes off while the other swings through.
// The body rides low (knees always a little bent) so the highest point of the bob, and the
// tallest cap, still clears the top edge of the box.
const HALF: Stride[] = [
  // Contact: front foot strikes, back foot kicks up behind
  { bob: 1.0, lean: 0.2, plant: [6.0, GROUND, -0.24], swing: [-7.0, 39.6, 1.05], arm: -1, flutter: 0.55, shadow: 10 },
  // Down: weight on the planted foot, the other heel tucked up under the seat, passing
  { bob: 2.2, lean: 0.23, plant: [0.8, GROUND, 0.0], swing: [-3.6, 38.4, 1.35], arm: -0.35, flutter: 0.35, shadow: 9 },
  // Up: push off the back foot, knee drives forward, both feet off the ground
  { bob: 0.2, lean: 0.19, plant: [-7.4, 44.4, 0.95], swing: [5.0, 40.6, 0.3], arm: 0.6, flutter: 1, shadow: 8 },
];

function armSwing(phase: number): [number, number] {
  // A forward arm folds up to the chest, a back arm swings out behind with the elbow open
  const upper = phase > 0 ? 50 * phase : 62 * phase;
  return [upper, upper + 84 + 10 * phase];
}

function runPose(s: Stride, nearPlants: boolean): Pose {
  const hip: Pt = [RUN_X, 34 + s.bob];
  const plantAnkle: Pt = [RUN_X + s.plant[0], s.plant[1]];
  const swingAnkle: Pt = [RUN_X + s.swing[0], s.swing[1]];
  const phase = nearPlants ? s.arm : -s.arm;
  return {
    hip,
    lean: s.lean,
    nearAnkle: nearPlants ? plantAnkle : swingAnkle,
    nearFoot: nearPlants ? s.plant[2] : s.swing[2],
    farAnkle: nearPlants ? swingAnkle : plantAnkle,
    farFoot: nearPlants ? s.swing[2] : s.plant[2],
    nearArm: armSwing(phase),
    farArm: armSwing(-phase),
    face: 'run',
    flutter: s.flutter,
    shadow: [RUN_X + 2, s.shadow],
  };
}

/** Texture suffix -> pose, in play order. Key numbering explained at the top of the file. */
const RUN_FRAMES: Array<[string, Pose]> = [
  ['-run-0', runPose(HALF[0], true)],
  ['-run-1', runPose(HALF[1], true)],
  ['-run-3', runPose(HALF[2], true)],
  ['-run-2', runPose(HALF[0], false)],
  ['-run-4', runPose(HALF[1], false)],
  ['-run-5', runPose(HALF[2], false)],
];

const STANDING: Pose = {
  hip: [15.2, 34.4],
  lean: 0.02,
  nearAnkle: [18.0, GROUND], nearFoot: 0,
  farAnkle: [13.2, GROUND], farFoot: 0,
  nearArm: [-6, 14],
  farArm: [8, 26],
  face: 'smile',
  flutter: 0,
  shadow: [16, 10],
};

// Leap: front knee driven high, back leg stretched out behind (a split that still reads
// below a long coat), near arm reaching ahead, far arm flung back. The hip rides low enough
// that the cap clears the top edge.
const JUMP: Pose = {
  hip: [14.2, 34.8],
  lean: 0.12,
  nearAnkle: [21.4, 39.6], nearFoot: 0.3,
  farAnkle: [5.4, 43.2], farFoot: 1.15,
  nearArm: [84, 102],
  farArm: [-126, -156],
  face: 'jump',
  flutter: 0.9,
};

// Knocked back with a comic stumble, cap flying off
const DEAD: Pose = {
  hip: [18.0, 36.6],
  lean: -0.24,
  nearAnkle: [25.0, 43.0], nearFoot: -0.6,
  farAnkle: [15.4, GROUND], farFoot: 0,
  nearArm: [76, 58],
  farArm: [-118, -152],
  face: 'ko',
  flutter: 0.3,
  shadow: [17, 10],
  headTilt: -0.16,
  capOff: [1.2, -1.1, -0.24],
  stars: true,
};

// Feet-first slide: leaning well back, front leg out along the road, back hand trailing in the dust
const SLIDE: Pose = {
  hip: [18.6, 43.6],
  lean: -0.88,
  nearAnkle: [30.0, 45.3], nearFoot: -1.25,
  farAnkle: [24.6, GROUND], farFoot: -0.1,
  nearArm: [16, 30],
  farArm: [-92, -72],
  face: 'slide',
  flutter: 1,
  shadow: [17, 14],
  headAt: [7.4, -16.4],
  headTilt: -0.14,
  hemLen: 1.6,
  hemBack: -6.0,
  hemFront: 7.0,
  scale: 0.86,
  dust: true,
};

// ─── Specs ───

const W = 32;
const H = 48;

function outfitSpecs(id: CostumeId): ArtSpec[] {
  const o = OUTFITS[id];
  const prefix = CostumeManager.getTexturePrefix(id);
  const frame = (suffix: string, pose: Pose): ArtSpec => ({
    key: prefix + suffix,
    w: W,
    h: H,
    draw: ctx => drawRunner(ctx, o, pose),
  });
  return [
    frame('', STANDING),
    ...RUN_FRAMES.map(([suffix, pose]) => frame(suffix, pose)),
    frame('-jump', JUMP),
    frame('-dead', DEAD),
    frame('-slide', SLIDE),
  ];
}

const COSTUME_ORDER = Object.keys(OUTFITS) as CostumeId[];

/** Every runner texture: for each outfit its standing frame (the default's is 'runner'), six run frames, jump, dead and slide */
export function runnerArt(): ArtSpec[] {
  return COSTUME_ORDER.flatMap(outfitSpecs);
}
