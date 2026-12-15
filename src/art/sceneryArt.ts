import type { ArtSpec } from './ArtKit';
import { linear, radial, roundRect, ellipse, smoothShape, contactShadow, seeded, INK, PALETTE } from './ArtKit';

// Scenery: the sky, three parallax strips per zone (far peaks, near hills, tree line),
// the road, and a few small decorations. Scenery has no outlines; depth comes from
// atmospheric perspective (farther = paler, bluer, softer). Every strip that scrolls
// as a TileSprite is built from periodic functions or wrapped shapes, so its left
// and right edges match exactly.

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
type Fn = (x: number) => number;
const TAU = Math.PI * 2;

// ─── Colour helpers ───

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function mix(a: string, b: string, t: number): string {
  const ca = hexRgb(a), cb = hexRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

const lighten = (c: string, t: number): string => mix(c, '#ffffff', t);
const darken = (c: string, t: number): string => mix(c, '#141826', t);

// ─── Tiling helpers ───

/** Sum of sines with whole-number frequencies over `period`, so f(x) === f(x + period). */
function wave(seed: number, period: number, terms: Array<[number, number]>): Fn {
  const rnd = seeded(seed);
  const ph = terms.map(() => rnd() * TAU);
  return (x: number) => {
    let s = 0;
    for (let i = 0; i < terms.length; i++) s += terms[i][1] * Math.sin((TAU * terms[i][0] * x) / period + ph[i]);
    return s;
  };
}

/** Signed horizontal distance from px to x on a ring of length `period` */
function wrapDx(x: number, px: number, period: number): number {
  const d = x - px;
  return d - period * Math.round(d / period);
}

/** Draws a shape at x - period, x and x + period so anything crossing a tile edge wraps around */
function wrapped(period: number, x: number, fn: (x: number) => void): void {
  fn(x - period);
  fn(x);
  fn(x + period);
}

// ─── Mountain ranges ───

interface Peak { x: number; h: number; wl: number; wr: number; q?: number; round?: boolean }

/** Height above the strip bottom: the highest of a set of peaks, plus periodic roughness */
function ridge(W: number, peaks: Peak[], rough: Fn = () => 0): Fn {
  return (x: number) => {
    let m = 0;
    for (const p of peaks) {
      const d = wrapDx(x, p.x, W);
      const t = Math.min(1, Math.abs(d) / (d < 0 ? p.wl : p.wr));
      const v = p.round ? p.h * (1 - t * t) * (1 - t * t) : p.h * Math.pow(1 - t, p.q ?? 1.6);
      if (v > m) m = v;
    }
    return m + rough(x);
  };
}

function samplePts(f: Fn, W: number, H: number, step = 2): Pt[] {
  const pts: Pt[] = [];
  for (let x = 0; x <= W + 0.001; x += step) pts.push([x, H - f(x)]);
  return pts;
}

function bodyPath(ctx: Ctx, pts: Pt[], H: number): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], H + 2);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(pts[pts.length - 1][0], H + 2);
  ctx.closePath();
}

/** Snowline (texture y) with long fingers of snow running down the gullies */
function snowLine(W: number, baseY: number, seed: number, finger = 14): Fn {
  const soft = wave(seed, W, [[5, 4], [11, 3], [23, 1.6]]);
  const rnd = seeded(seed + 7);
  const fs = ([[31, 1], [47, 0.8], [71, 0.55], [113, 0.4]] as Array<[number, number]>)
    .map(([f, a]) => [f, a * finger, rnd() * TAU]);
  return (x: number) => {
    let y = baseY + soft(x);
    // broad, tapering tongues of snow (a sharper power reads as paint drips at phone size)
    for (const [f, a, p] of fs) y += a * Math.pow(Math.max(0, Math.sin((TAU * f * x) / W + p)), 3);
    return y;
  };
}

interface RangeLook {
  top: string;                 // lit rock at the highest point
  bottom: string;              // rock at the strip bottom (already partly hazed)
  shade: string;               // overlay on the faces turned away from the light
  gully?: string;              // thin streaks on the lit faces
  rim?: string;                // sunlit edge along left-facing slopes
  snow?: string;
  snowY?: Fn;
  haze: string;                // haze colour, fully opaque at the strip bottom
  hazeTop: number;
  hazeMax?: number;
  inside?: (ctx: Ctx) => void; // extra painting clipped to the range, under the haze
}

function drawRange(ctx: Ctx, W: number, H: number, f: Fn, peaks: Peak[], look: RangeLook, seed: number): Pt[] {
  const pts = samplePts(f, W, H);
  let minY = H;
  for (const p of pts) minY = Math.min(minY, p[1]);

  bodyPath(ctx, pts, H);
  ctx.fillStyle = linear(ctx, 0, minY, 0, H, [[0, look.top], [1, look.bottom]]);
  ctx.fill();

  ctx.save();
  bodyPath(ctx, pts, H);
  ctx.clip();

  if (look.snow && look.snowY) {
    const sy = look.snowY;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(W, -5);
    for (let x = W; x >= 0; x -= 2) ctx.lineTo(x, sy(x));
    ctx.closePath();
    ctx.fillStyle = look.snow;
    ctx.fill();
  }

  if (look.inside) look.inside(ctx);

  // Faces turned away from the light (light comes from the upper left)
  const rnd = seeded(seed);
  const sorted = [...peaks].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    const next = sorted[(i + 1) % sorted.length];
    const nextX = next.x + (i + 1 >= sorted.length ? W : 0);
    // the real summit near the nominal peak
    let ax = p.x, best = -1;
    for (let x = p.x - 10; x <= p.x + 10; x += 1) { const v = f(x); if (v > best) { best = v; ax = x; } }
    // the col (lowest point) between this summit and the next one
    let colX = (ax + nextX) / 2, low = Infinity;
    for (let x = ax + 4; x <= nextX - 4; x += 2) { const v = f(x); if (v < low) { low = v; colX = x; } }
    const ay = H - best;
    const drift = (colX - ax) * (0.12 + rnd() * 0.12);
    const spine: Pt[] = [];
    const n = 9;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const jit = k > 0 && k < n ? (rnd() - 0.5) * 5 : 0;
      spine.push([ax + drift * t + jit, ay + (H + 2 - ay) * t]);
    }
    // gullies on the lit face: thin dark wedges running down from the left flank
    const gullies: Array<[number, number, number]> = [];
    const gn = p.h > 60 ? 3 : 1;
    for (let g = 0; g < gn; g++) gullies.push([ax - (p.wl * (0.15 + 0.6 * rnd())), 0.6 + rnd() * 0.8, 16 + rnd() * 30]);

    for (const off of [-W, 0, W]) {
      ctx.save();
      ctx.translate(off, 0);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      for (const [x, y] of spine) ctx.lineTo(x, y);
      ctx.lineTo(colX, H + 2);
      ctx.lineTo(colX, H - f(colX));
      for (let x = colX; x > ax; x -= 2) ctx.lineTo(x, H - f(x));
      ctx.closePath();
      ctx.fillStyle = p.round
        ? linear(ctx, ax, 0, colX, 0, [[0, 'rgba(0,0,0,0)'], [0.45, look.shade], [1, look.shade]])
        : look.shade;
      ctx.fill();
      if (look.gully) {
        ctx.fillStyle = look.gully;
        for (const [gx, gw, gl] of gullies) {
          const gy = H - f(gx) + 1;
          ctx.beginPath();
          ctx.moveTo(gx - 0.5, gy);
          ctx.quadraticCurveTo(gx + gl * 0.15 + gw * 2, gy + gl * 0.5, gx + gl * 0.32, gy + gl);
          ctx.quadraticCurveTo(gx + gl * 0.1, gy + gl * 0.5, gx - 0.5, gy);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // Sunlit rim along left-facing slopes (inside the clip, so only the inner half shows)
  if (look.rim) {
    ctx.beginPath();
    for (let i = 0; i + 1 < pts.length; i++) {
      if (pts[i + 1][1] < pts[i][1] - 0.15) {
        ctx.moveTo(pts[i][0], pts[i][1]);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      }
    }
    ctx.strokeStyle = look.rim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Atmospheric haze, thickening towards the valley floor
  const hz = look.hazeMax ?? 1;
  ctx.fillStyle = linear(ctx, 0, look.hazeTop, 0, H, [[0, rgba(look.haze, 0)], [1, rgba(look.haze, hz)]]);
  ctx.fillRect(0, look.hazeTop, W, H - look.hazeTop + 2);
  ctx.restore();
  return pts;
}

/** Small firs, batched into two paths (shade side, then sunlit side) */
function firRow(ctx: Ctx, trees: Array<[number, number, number, number]>, dark: string, lit: string): void {
  ctx.beginPath();
  for (const [x, y, h, w] of trees) {
    ctx.moveTo(x, y - h);
    ctx.quadraticCurveTo(x + w * 0.12, y - h * 0.45, x + w / 2, y);
    ctx.lineTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.12, y - h * 0.45, x, y - h);
  }
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.beginPath();
  for (const [x, y, h, w] of trees) {
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + w * 0.05, y);
    ctx.lineTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.12, y - h * 0.45, x, y - h);
  }
  ctx.fillStyle = lit;
  ctx.fill();
}

/** Firs along a ridge crest, wrapped at the tile edges */
function crestFirs(W: number, H: number, f: Fn, seed: number, o: { step: number; hMin: number; hMax: number; w: number; sink: number; skip?: number }): Array<[number, number, number, number]> {
  const rnd = seeded(seed);
  const out: Array<[number, number, number, number]> = [];
  for (let x = 0; x < W; x += o.step) {
    const xx = x + rnd() * o.step * 0.8;
    const h = o.hMin + rnd() * (o.hMax - o.hMin);
    const w = o.w * (0.8 + rnd() * 0.4);
    const keep = rnd() >= (o.skip ?? 0);
    if (!keep) continue;
    const y = H - f(xx) + o.sink + rnd() * 1.5;
    out.push([xx, y, h, w]);
    if (xx < 8) out.push([xx + W, y, h, w]);
    if (xx > W - 8) out.push([xx - W, y, h, w]);
  }
  return out;
}

// ─── Trees and props (no outlines: these are scenery) ───

interface TreePal { lit: string; mid: string; dark: string; hi: string; trunk: string }

const DEODAR_KULLU: TreePal = { lit: '#5C9A58', mid: '#36704A', dark: '#1F4836', hi: '#B2DA84', trunk: '#5B3B27' };
const DEODAR_SHIMLA: TreePal = { lit: '#4E8A6A', mid: '#2D624C', dark: '#183F33', hi: '#9DCDAE', trunk: '#4A3326' };
const DEODAR_HAZE_K: TreePal = { lit: '#8DB49C', mid: '#77A08A', dark: '#66907C', hi: '#BBD8C2', trunk: '#7C8070' };
const DEODAR_HAZE_S: TreePal = { lit: '#86AAA0', mid: '#6F958C', dark: '#5F857D', hi: '#B5D0C8', trunk: '#757A74' };

/** Himalayan cedar: stacked drooping tiers and the nodding leader at the top */
function deodar(ctx: Ctx, x: number, baseY: number, h: number, w: number, pal: TreePal, seed: number): void {
  const rnd = seeded(seed);
  const n = Math.max(4, Math.round(h / 12));
  const topY = baseY - h;
  const crownBot = baseY - h * 0.11;
  const th = ((crownBot - topY) * 2) / (n + 1);

  ctx.fillStyle = linear(ctx, x - 2, 0, x + 2, 0, [[0, lighten(pal.trunk, 0.15)], [1, darken(pal.trunk, 0.35)]]);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.05 - 0.5, baseY);
  ctx.lineTo(x - 0.5, topY + h * 0.3);
  ctx.lineTo(x + 0.5, topY + h * 0.3);
  ctx.lineTo(x + w * 0.05 + 0.5, baseY);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const yb = crownBot - (i * th) / 2;
    const ya = yb - th;
    const wi = w * (0.16 + 0.84 * Math.pow(1 - t, 0.9)) * (0.92 + rnd() * 0.16);
    const droop = th * 0.2 + 0.6;
    const cx = x + (rnd() - 0.5) * 1.2;
    const sc = 2 + Math.round(wi / 8);
    const jit = Array.from({ length: sc + 1 }, () => rnd());
    const L = x - wi / 2, R = x + wi / 2;
    const path = (): void => {
      ctx.beginPath();
      ctx.moveTo(cx, ya);
      ctx.bezierCurveTo(cx - wi * 0.1, ya + th * 0.5, L + wi * 0.12, yb - th * 0.2, L, yb + droop);
      for (let j = 1; j <= sc; j++) {
        const xj = L + (wi * j) / sc;
        const xm = L + (wi * (j - 0.5)) / sc;
        const tipY = j === sc ? yb + droop : yb + droop * (0.35 + jit[j] * 0.65);
        ctx.quadraticCurveTo(xm, yb - th * 0.24, xj, tipY);
      }
      ctx.bezierCurveTo(R - wi * 0.12, yb - th * 0.2, cx + wi * 0.1, ya + th * 0.5, cx, ya);
      ctx.closePath();
    };
    if (i > 0) {
      ctx.save();
      ctx.translate(0.7, 1.7);
      path();
      ctx.fillStyle = 'rgba(8,24,18,0.32)';
      ctx.fill();
      ctx.restore();
    }
    path();
    ctx.fillStyle = linear(ctx, L, ya, R, yb, [[0, pal.lit], [0.42, pal.mid], [1, pal.dark]]);
    ctx.fill();
    ctx.fillStyle = linear(ctx, 0, ya, 0, yb + droop, [[0.5, 'rgba(6,22,16,0)'], [1, 'rgba(6,22,16,0.3)']]);
    ctx.fill();
    // sunlit upper-left edge
    ctx.beginPath();
    ctx.moveTo(cx - 0.3, ya + 0.8);
    ctx.bezierCurveTo(cx - wi * 0.1, ya + th * 0.5, L + wi * 0.12, yb - th * 0.2, L + 0.6, yb + droop - 0.6);
    ctx.strokeStyle = rgba(pal.hi, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // the deodar's gently nodding leader
  ctx.beginPath();
  ctx.moveTo(x - 0.3, topY + th * 0.4);
  ctx.quadraticCurveTo(x - 0.1, topY - 1.2, x + 1.3, topY - 0.9);
  ctx.strokeStyle = pal.mid;
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

/** Round-crowned orchard apple tree with red fruit */
function appleTree(ctx: Ctx, x: number, baseY: number, h: number, w: number, seed: number): void {
  const rnd = seeded(seed);
  // trunk with a fork
  ctx.strokeStyle = '#5A3A26';
  ctx.lineWidth = Math.max(1.6, w * 0.09);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x - 0.3, baseY - h * 0.42);
  ctx.moveTo(x - 0.3, baseY - h * 0.38);
  ctx.lineTo(x - w * 0.18, baseY - h * 0.6);
  ctx.moveTo(x - 0.3, baseY - h * 0.4);
  ctx.lineTo(x + w * 0.16, baseY - h * 0.62);
  ctx.stroke();

  const cy = baseY - h * 0.64;
  const blobs: Array<[number, number, number]> = [
    [x - w * 0.24, cy + h * 0.06, w * 0.27],
    [x + w * 0.22, cy + h * 0.07, w * 0.27],
    [x - w * 0.06, cy - h * 0.12, w * 0.31],
    [x + w * 0.12, cy - h * 0.02, w * 0.28],
    [x - w * 0.02, cy + h * 0.12, w * 0.26],
  ];
  ctx.beginPath();
  for (const [bx, by, r] of blobs) { ctx.moveTo(bx + r, by); ctx.arc(bx, by, r, 0, TAU); }
  ctx.fillStyle = radial(ctx, x - w * 0.25, cy - h * 0.25, 1, w * 0.85, [[0, '#9BD06A'], [0.45, '#5DA444'], [1, '#2D6A30']]);
  ctx.fill();
  ctx.fillStyle = linear(ctx, 0, cy - h * 0.1, 0, cy + h * 0.32, [[0, 'rgba(10,40,20,0)'], [1, 'rgba(10,40,20,0.35)']]);
  ctx.fill();
  // leafy highlights
  ctx.fillStyle = 'rgba(200,240,150,0.35)';
  for (const [bx, by, r] of blobs.slice(0, 4)) { ellipse(ctx, bx - r * 0.3, by - r * 0.35, r * 0.42, r * 0.26, -0.4); ctx.fill(); }
  // apples
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const rr = w * (0.18 + rnd() * 0.25);
    const ax = x + Math.cos(a) * rr;
    const ay = cy + Math.sin(a) * rr * 0.75 + h * 0.04;
    ctx.fillStyle = PALETTE.appleRed;
    ellipse(ctx, ax, ay, 1.35, 1.35);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,190,170,0.9)';
    ellipse(ctx, ax - 0.45, ay - 0.45, 0.45, 0.45);
    ctx.fill();
  }
}

/** A low leafy bush; optional marigold flowers */
function bush(ctx: Ctx, x: number, baseY: number, h: number, w: number, lit: string, dark: string, flowers?: string): void {
  ctx.beginPath();
  const lobes: Array<[number, number, number]> = [
    [x - w * 0.28, baseY - h * 0.38, h * 0.5],
    [x + w * 0.02, baseY - h * 0.55, h * 0.62],
    [x + w * 0.3, baseY - h * 0.36, h * 0.48],
  ];
  for (const [bx, by, r] of lobes) { ctx.moveTo(bx + r * 1.2, by); ctx.ellipse(bx, by, r * 1.2, r, 0, 0, TAU); }
  ctx.rect(x - w * 0.42, baseY - h * 0.4, w * 0.84, h * 0.4);
  ctx.fillStyle = linear(ctx, x - w / 2, baseY - h, x + w / 2, baseY, [[0, lit], [1, dark]]);
  ctx.fill();
  if (flowers) {
    const rnd = seeded(Math.round(x * 13 + h));
    for (let i = 0; i < 5; i++) {
      const fx = x - w * 0.35 + rnd() * w * 0.7;
      const fy = baseY - h * 0.25 - rnd() * h * 0.55;
      ctx.fillStyle = flowers;
      ellipse(ctx, fx, fy, 1.2, 1.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,180,0.8)';
      ellipse(ctx, fx - 0.3, fy - 0.35, 0.45, 0.4);
      ctx.fill();
    }
  }
}

/** Lombardy-style poplar of the Spiti villages: tall, narrow and bright */
function poplar(ctx: Ctx, x: number, baseY: number, h: number, w: number, seed: number): void {
  const rnd = seeded(seed);
  ctx.fillStyle = '#6E5A44';
  ctx.fillRect(x - 0.7, baseY - h * 0.2, 1.4, h * 0.2);
  const pts: Pt[] = [
    [x + 0.4, baseY - h],
    [x + w * 0.38, baseY - h * 0.72],
    [x + w * 0.5, baseY - h * 0.42],
    [x + w * 0.36, baseY - h * 0.16],
    [x, baseY - h * 0.1],
    [x - w * 0.38, baseY - h * 0.16],
    [x - w * 0.5, baseY - h * 0.44],
    [x - w * 0.34, baseY - h * 0.74],
  ];
  smoothShape(ctx, pts, 0.55);
  ctx.fillStyle = linear(ctx, x - w / 2, 0, x + w / 2, 0, [[0, '#C8CF62'], [0.45, '#8FAE45'], [1, '#55782F']]);
  ctx.fill();
  // leaf clumps
  ctx.fillStyle = 'rgba(240,235,150,0.45)';
  for (let i = 0; i < 6; i++) {
    const t = 0.2 + rnd() * 0.65;
    ellipse(ctx, x - w * (0.05 + rnd() * 0.25), baseY - h * t, w * 0.16, h * 0.04, -0.3);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(30,50,20,0.25)';
  for (let i = 0; i < 4; i++) {
    const t = 0.2 + rnd() * 0.6;
    ellipse(ctx, x + w * (0.12 + rnd() * 0.2), baseY - h * t, w * 0.14, h * 0.035, 0.3);
    ctx.fill();
  }
}

/** Cast-iron Mall Road lamp post */
function lampPost(ctx: Ctx, x: number, baseY: number, h: number): void {
  const iron = '#24352F', ironLit = '#4A6158';
  ctx.fillStyle = iron;
  roundRect(ctx, x - 2.2, baseY - 4, 4.4, 4, 0.8);
  ctx.fill();
  roundRect(ctx, x - 1.5, baseY - 7, 3, 3.5, 0.6);
  ctx.fill();
  ctx.fillRect(x - 0.65, baseY - h + 6, 1.3, h - 12);
  ctx.fillStyle = ironLit;
  ctx.fillRect(x - 0.65, baseY - h + 6, 0.5, h - 12);
  // lantern
  const ly = baseY - h;
  ctx.fillStyle = iron;
  ctx.beginPath();
  ctx.moveTo(x - 3.4, ly + 1.6);
  ctx.lineTo(x, ly - 1.4);
  ctx.lineTo(x + 3.4, ly + 1.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = linear(ctx, x - 2.5, ly + 1.6, x + 2.5, ly + 6.5, [[0, '#FFF6D2'], [1, '#F1C66A']]);
  ctx.beginPath();
  ctx.moveTo(x - 2.6, ly + 1.6);
  ctx.lineTo(x + 2.6, ly + 1.6);
  ctx.lineTo(x + 1.8, ly + 6.4);
  ctx.lineTo(x - 1.8, ly + 6.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = iron;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x, ly + 1.6);
  ctx.lineTo(x, ly + 6.4);
  ctx.stroke();
  ctx.fillStyle = iron;
  ctx.fillRect(x - 2.1, ly + 6.2, 4.2, 1.1);
  ellipse(ctx, x, ly - 1.8, 0.7, 0.7);
  ctx.fill();
}

/** Whitewashed chorten (stupa) of Spiti */
function chorten(ctx: Ctx, x: number, baseY: number, s: number): void {
  const white = '#F4F1EA', shade = 'rgba(80,90,130,0.22)';
  const steps: Array<[number, number]> = [[1, 0.2], [0.82, 0.13], [0.64, 0.1]];
  let y = baseY;
  for (const [fw, fh] of steps) {
    const w = s * fw, h = s * fh;
    ctx.fillStyle = white;
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = shade;
    ctx.fillRect(x + w * 0.12, y - h, w * 0.38, h);
    ctx.fillStyle = 'rgba(120,80,60,0.25)';
    ctx.fillRect(x - w / 2, y - h, w, 0.5);
    y -= h;
  }
  // dome (bumpa)
  const r = s * 0.27;
  ctx.fillStyle = radial(ctx, x - r * 0.4, y - r * 0.6, 0.5, r * 1.6, [[0, '#FFFFFF'], [0.6, '#EEEAE2'], [1, '#C9C8CF']]);
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.bezierCurveTo(x - r, y - r * 1.25, x + r, y - r * 1.25, x + r, y);
  ctx.closePath();
  ctx.fill();
  y -= r * 0.95;
  // harmika and spire of rings
  ctx.fillStyle = '#E9E4DA';
  ctx.fillRect(x - s * 0.09, y - s * 0.07, s * 0.18, s * 0.07);
  y -= s * 0.07;
  ctx.fillStyle = linear(ctx, x - s * 0.08, 0, x + s * 0.08, 0, [[0, '#D9A443'], [1, '#9E6A22']]);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.075, y);
  ctx.lineTo(x - s * 0.025, y - s * 0.3);
  ctx.lineTo(x + s * 0.025, y - s * 0.3);
  ctx.lineTo(x + s * 0.075, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,20,0.5)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (let k = 1; k < 5; k++) {
    const yy = y - (s * 0.3 * k) / 5;
    const hw = s * 0.075 - (s * 0.05 * k) / 5;
    ctx.moveTo(x - hw, yy);
    ctx.lineTo(x + hw, yy);
  }
  ctx.stroke();
  // sun and moon finial
  y -= s * 0.3;
  ctx.fillStyle = '#E8B83E';
  ellipse(ctx, x, y - s * 0.05, s * 0.045, s * 0.045);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - s * 0.02, s * 0.06, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.strokeStyle = '#E8B83E';
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

/** A string of lung-ta prayer flags between two poles, in the traditional colour order */
function prayerFlags(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, sag: number, seed: number): void {
  const rnd = seeded(seed);
  const colors = ['#2F62C2', '#F4F2EC', '#C8323A', '#3A9A4A', '#F2C230'];
  // poles
  ctx.strokeStyle = '#6A5038';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - 1);
  ctx.lineTo(x1, y1 + 60);
  ctx.moveTo(x2, y2 - 1);
  ctx.lineTo(x2, y2 + 60);
  ctx.stroke();
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag;
  ctx.strokeStyle = 'rgba(80,60,45,0.8)';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();
  const n = Math.floor(Math.abs(x2 - x1) / 4.6);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2;
    const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * my + t * t * y2;
    const slope = Math.atan2(2 * (1 - t) * (my - y1) + 2 * t * (y2 - my), 2 * (1 - t) * (mx - x1) + 2 * t * (x2 - mx));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(slope * 0.6 + (rnd() - 0.5) * 0.25);
    ctx.fillStyle = colors[i % 5];
    ctx.beginPath();
    ctx.moveTo(-1.8, 0);
    ctx.lineTo(1.8, 0);
    ctx.lineTo(1.9 + (rnd() - 0.3) * 0.6, 4.4);
    ctx.lineTo(-1.6, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(40,30,50,0.18)';
    ctx.fillRect(-1.7, 3, 3.6, 1.5);
    ctx.restore();
  }
}

/** A small timber-and-stone Kullu house (kath-kuni) with a slate roof, for the near hills */
function kulluHouse(ctx: Ctx, x: number, baseY: number, w: number, h: number): void {
  const top = baseY - h;
  ctx.fillStyle = '#DCCDB4';
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.fillStyle = '#7A5236';
  for (let y = top + h * 0.45; y < baseY; y += 2.2) ctx.fillRect(x - w / 2, y, w, 0.9);
  // timber balcony on the upper floor
  ctx.fillStyle = '#6A4128';
  ctx.fillRect(x - w / 2 - 0.6, top, w + 1.2, h * 0.4);
  ctx.fillStyle = '#E9C27A';
  for (let k = 0; k < 3; k++) ctx.fillRect(x - w / 2 + 1 + k * (w / 3), top + h * 0.12, w / 3 - 2, h * 0.16);
  ctx.fillStyle = 'rgba(30,34,70,0.28)';
  ctx.fillRect(x + w * 0.12, top, w * 0.38 + 0.6, h);
  // slate roof
  ctx.fillStyle = linear(ctx, x - w / 2, top - h * 0.6, x + w / 2, top, [[0, '#A3ABBC'], [1, '#5E677C']]);
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 1.8, top + 0.6);
  ctx.lineTo(x - w * 0.12, top - h * 0.62);
  ctx.lineTo(x + w * 0.12, top - h * 0.62);
  ctx.lineTo(x + w / 2 + 1.8, top + 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(235,240,250,0.6)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 1.6, top + 0.4);
  ctx.lineTo(x - w * 0.12, top - h * 0.6);
  ctx.lineTo(x + w * 0.1, top - h * 0.6);
  ctx.stroke();
}

/** A Shimla hillside house: painted walls, coloured tin roof, rows of windows */
function shimlaHouse(ctx: Ctx, x: number, baseY: number, w: number, h: number, wall: string, roof: string): void {
  const top = baseY - h;
  ctx.fillStyle = wall;
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.fillStyle = 'rgba(40,50,80,0.25)';
  ctx.fillRect(x + w * 0.15, top, w * 0.35, h);
  ctx.fillStyle = '#3A4256';
  const cols = Math.max(2, Math.floor(w / 3.2));
  const rows = Math.max(1, Math.floor(h / 4));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = x - w / 2 + (w * (c + 0.5)) / cols - 0.55;
      const wy = top + 1.4 + r * 4;
      ctx.fillRect(wx, wy, 1.1, 1.6);
    }
  }
  ctx.fillStyle = linear(ctx, x - w / 2, top - 4, x + w / 2, top, [[0, lighten(roof, 0.25)], [1, darken(roof, 0.25)]]);
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 1.2, top + 0.5);
  ctx.lineTo(x - w * 0.2, top - Math.min(4.5, w * 0.35));
  ctx.lineTo(x + w * 0.2, top - Math.min(4.5, w * 0.35));
  ctx.lineTo(x + w / 2 + 1.2, top + 0.5);
  ctx.closePath();
  ctx.fill();
}

/** Whitewashed monastery block with a maroon parapet band and dark windows */
function gompaBlock(ctx: Ctx, x: number, baseY: number, w: number, h: number, band: boolean): void {
  const top = baseY - h;
  ctx.fillStyle = '#F5F2EA';
  ctx.fillRect(x - w / 2, top, w, h);
  ctx.fillStyle = 'rgba(90,100,150,0.22)';
  ctx.fillRect(x + w * 0.1, top, w * 0.4, h);
  if (band) {
    ctx.fillStyle = '#7B2A2A';
    ctx.fillRect(x - w / 2, top, w, Math.min(1.6, h * 0.25));
  }
  ctx.fillStyle = '#2B2226';
  const n = Math.max(1, Math.floor(w / 4));
  for (let k = 0; k < n; k++) {
    const wx = x - w / 2 + (w * (k + 0.5)) / n;
    ctx.beginPath();
    ctx.moveTo(wx - 0.7, top + h * 0.45);
    ctx.lineTo(wx + 0.7, top + h * 0.45);
    ctx.lineTo(wx + 0.5, top + h * 0.45 + 1.8);
    ctx.lineTo(wx - 0.5, top + h * 0.45 + 1.8);
    ctx.closePath();
    ctx.fill();
  }
}

// ─── Sky, clouds, birds ───

function drawSky(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = linear(ctx, 0, 0, 0, h, [
    [0, '#57A2E0'], [0.22, '#72B3E8'], [0.42, '#A3CFEE'], [0.56, '#C7E2F1'],
    [0.66, '#E2EDEE'], [0.77, '#F3EEE1'], [1, '#F4E7D0'],
  ]);
  ctx.fillRect(0, 0, w, h);
  // warm glow low over the ridges, high enough to show between the peaks in play
  // (symmetric, so the left and right edges still match)
  ctx.save();
  ctx.translate(w / 2, h * 0.64);
  ctx.scale(1, 0.45);
  ctx.fillStyle = radial(ctx, 0, 0, 0, w * 0.9, [[0, 'rgba(255,244,214,0.55)'], [1, 'rgba(255,244,214,0)']]);
  ctx.fillRect(-w, -h, w * 2, h * 2);
  ctx.restore();
  // faint high cirrus, wrapped across the edges
  const wisps: Array<[number, number, number, number]> = [[70, 92, 70, 0.16], [250, 150, 90, 0.13], [330, 60, 55, 0.1], [150, 228, 80, 0.1]];
  for (const [x, y, len, a] of wisps) {
    wrapped(w, x, (xx) => {
      ctx.save();
      ctx.translate(xx, y);
      ctx.scale(1, 0.09);
      ctx.fillStyle = radial(ctx, 0, 0, 0, len, [[0, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)']]);
      ctx.fillRect(-len, -len, len * 2, len * 2);
      ctx.restore();
    });
  }
}

function drawCloud(ctx: Ctx): void {
  const lobes: Array<[number, number, number]> = [
    [15, 16, 6.4], [24.5, 12.6, 8.2], [36, 11, 9.4], [47.5, 13.2, 7.8], [55.4, 16.2, 5.4],
  ];
  const shape = (grow: number): void => {
    ctx.beginPath();
    for (const [x, y, r] of lobes) { ctx.moveTo(x + r + grow, y); ctx.arc(x, y, r + grow, 0, TAU); }
    // same winding as the arcs, so the overlaps stay filled
    ctx.moveTo(12 - grow, 14.5);
    ctx.lineTo(58 + grow, 14.5);
    ctx.lineTo(58 + grow, 21 + grow);
    ctx.lineTo(12 - grow, 21 + grow);
    ctx.closePath();
  };
  // a faint halo keeps the edge soft
  ctx.globalAlpha = 0.28;
  shape(1.2);
  ctx.fillStyle = '#F4F7FC';
  ctx.fill();
  ctx.globalAlpha = 1;
  shape(0);
  ctx.fillStyle = linear(ctx, 0, 0, 0, 21, [[0, '#FFFFFF'], [0.55, '#F5F8FD'], [1, '#D2DCEA']]);
  ctx.fill();
  ctx.save();
  shape(0);
  ctx.clip();
  // sunlit upper-left lobes and a cool shaded belly
  ctx.fillStyle = radial(ctx, 28, 4, 0, 18, [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillRect(0, 0, 64, 24);
  ctx.fillStyle = linear(ctx, 0, 13, 0, 21, [[0, 'rgba(160,178,210,0)'], [1, 'rgba(160,178,210,0.4)']]);
  ctx.fillRect(0, 13, 64, 9);
  ctx.restore();
}

function drawBird(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(42,36,58,0.9)';
  ctx.beginPath();
  ctx.moveTo(0.2, 1.9);
  ctx.quadraticCurveTo(2.2, 0.1, 4, 2.9);
  ctx.quadraticCurveTo(5.8, 0.1, 7.8, 1.9);
  ctx.quadraticCurveTo(5.8, 1.3, 4, 4.4);
  ctx.quadraticCurveTo(2.2, 1.3, 0.2, 1.9);
  ctx.closePath();
  ctx.fill();
}

/**
 * A paraglider far off in the sky, as over Solang and Bir: a striped ram-air wing
 * seen from below, its lines, and the pilot sitting in the harness, flying left.
 */
function drawParaglider(ctx: Ctx, W: number): void {
  const L = 3.6, R = W - 3.6; // underside ends
  const underY = (t: number): number => (1 - t) * (1 - t) * 9.6 + 2 * t * (1 - t) * 3.2 + t * t * 9.6;
  const wing = new Path2D();
  wing.moveTo(1.5, 8.5);
  wing.quadraticCurveTo(W / 2, -2.6, W - 1.5, 8.5);
  wing.quadraticCurveTo(W - 2.4, 10.3, R, 9.6);
  wing.quadraticCurveTo(W / 2, 3.2, L, 9.6);
  wing.quadraticCurveTo(2.4, 10.3, 1.5, 8.5);
  wing.closePath();

  ctx.save();
  ctx.clip(wing);
  const colors = ['#D2412F', '#F5B83D', '#F7F1E3', '#2F6DB5'];
  const cells = 9;
  const cw = (W - 3) / cells;
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(1.5 + i * cw, -3, cw + 0.06, 15);
  }
  // lit top, shaded underside
  ctx.fillStyle = linear(ctx, 0, 0, 0, 10.5, [[0, 'rgba(255,255,255,0.28)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(20,22,60,0.38)']]);
  ctx.fillRect(0, -3, W, 15);
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,32,60,0.55)';
  ctx.lineWidth = 0.4;
  ctx.stroke(wing);

  // Lines, from the underside down to the pilot
  const px = W / 2 - 0.4, py = 19.4;
  ctx.strokeStyle = 'rgba(40,36,60,0.45)';
  ctx.lineWidth = 0.22;
  for (const t of [0.04, 0.2, 0.38, 0.62, 0.8, 0.96]) {
    ctx.beginPath();
    ctx.moveTo(L + t * (R - L), underY(t));
    ctx.lineTo(px + (t < 0.5 ? -0.8 : 0.8), py - 1.6);
    ctx.stroke();
  }

  // Pilot: arms up to the brakes, seated in the harness, legs out in front (left)
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3A3550';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(px - 0.6, py); ctx.lineTo(px - 1.2, py - 1.9);
  ctx.moveTo(px + 0.8, py); ctx.lineTo(px + 1.3, py - 1.9);
  ctx.stroke();
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(px - 0.8, py + 2.1); ctx.lineTo(px - 3.6, py + 2.7);
  ctx.stroke();
  ctx.fillStyle = '#3A3550';
  ellipse(ctx, px + 0.3, py + 1.7, 2.1, 1.35);
  ctx.fill();
  ctx.fillStyle = '#D2412F';
  roundRect(ctx, px - 0.7, py - 0.6, 1.8, 2.2, 0.6);
  ctx.fill();
  ctx.fillStyle = '#F5B83D';
  ellipse(ctx, px + 0.2, py - 1.0, 1.0, 0.95);
  ctx.fill();
}

// ─── Zone 0: Kullu valley ───

function farKullu(ctx: Ctx, W: number, H: number): void {
  // the snowy Dhauladhar / Pir Panjal wall
  const back: Peak[] = [
    { x: 28, h: 150, wl: 120, wr: 135 },
    { x: 158, h: 114, wl: 80, wr: 95 },
    { x: 292, h: 176, wl: 135, wr: 150, q: 1.75 },
    { x: 420, h: 126, wl: 90, wr: 85 },
    { x: 532, h: 160, wl: 115, wr: 125 },
    { x: 644, h: 118, wl: 80, wr: 100 },
  ];
  const fb = ridge(W, back, wave(11, W, [[7, 3], [19, 2], [37, 1.4], [61, 0.9], [97, 0.5]]));
  drawRange(ctx, W, H, fb, back, {
    top: '#A3B3D3', bottom: '#CBD7EA', shade: 'rgba(66,82,138,0.32)', gully: 'rgba(66,82,138,0.16)',
    rim: 'rgba(255,255,255,0.7)', snow: '#F7FAFF', snowY: snowLine(W, H - 90, 12, 12),
    haze: '#DCE7F3', hazeTop: 60, hazeMax: 0.95,
  }, 101);

  // forested blue foothills in front
  const front: Peak[] = [
    { x: 80, h: 84, wl: 150, wr: 120, round: true },
    { x: 250, h: 66, wl: 110, wr: 120, round: true },
    { x: 420, h: 90, wl: 130, wr: 140, round: true },
    { x: 600, h: 72, wl: 120, wr: 130, round: true },
  ];
  const ff = ridge(W, front, wave(13, W, [[9, 3], [21, 1.6], [43, 0.7]]));
  drawRange(ctx, W, H, ff, front, {
    top: '#8EA7C0', bottom: '#C9D8E7', shade: 'rgba(60,78,120,0.18)', haze: '#D9E5F0', hazeTop: 110, hazeMax: 0.9,
  }, 102);
  firRow(ctx, crestFirs(W, H, ff, 14, { step: 3.2, hMin: 3.5, hMax: 7, w: 3.2, sink: 1.6, skip: 0.15 }), '#8098B2', '#93AAC2');
}

function nearKullu(ctx: Ctx, W: number, H: number): void {
  // back hills: hazy blue-green, fir-fringed
  const back: Peak[] = [
    { x: 40, h: 100, wl: 140, wr: 120, round: true },
    { x: 232, h: 86, wl: 110, wr: 120, round: true },
    { x: 410, h: 106, wl: 130, wr: 130, round: true },
    { x: 590, h: 92, wl: 120, wr: 140, round: true },
  ];
  const fb = ridge(W, back, wave(21, W, [[6, 3], [17, 1.6], [39, 0.6]]));
  drawRange(ctx, W, H, fb, back, {
    top: '#7FA592', bottom: '#B2CCC4', shade: 'rgba(40,70,80,0.2)', haze: '#D3E3E6', hazeTop: 70, hazeMax: 0.85,
  }, 201);
  firRow(ctx, crestFirs(W, H, fb, 22, { step: 2.8, hMin: 5, hMax: 10, w: 3.8, sink: 2, skip: 0.1 }), '#6A947F', '#80A891');

  // front hills: green slopes with meadows, orchards and houses
  const front: Peak[] = [
    { x: 130, h: 70, wl: 140, wr: 120, round: true },
    { x: 330, h: 58, wl: 110, wr: 110, round: true },
    { x: 520, h: 78, wl: 130, wr: 120, round: true },
    { x: 690, h: 56, wl: 110, wr: 100, round: true },
  ];
  const ff = ridge(W, front, wave(23, W, [[8, 2.4], [19, 1.2], [41, 0.5]]));
  const meadows: Array<[number, number, number]> = [[110, 24, 60], [325, 20, 46], [500, 26, 58], [690, 20, 40]];
  drawRange(ctx, W, H, ff, front, {
    top: '#5C9A52', bottom: '#4A8048', shade: 'rgba(20,50,40,0.2)', haze: '#D6E6E2', hazeTop: 112, hazeMax: 0.85,
    inside: (c) => {
      // sunlit meadow clearings
      for (const [mx, depth, mw] of meadows) {
        wrapped(W, mx, (xx) => {
          const y = H - ff(mx) + depth;
          c.save();
          c.translate(xx, y);
          c.scale(1, 0.4);
          c.fillStyle = radial(c, -mw * 0.15, -6, 0, mw * 0.66, [[0, 'rgba(160,206,104,0.62)'], [0.55, 'rgba(140,192,94,0.42)'], [1, 'rgba(140,192,94,0)']]);
          c.fillRect(-mw, -mw, mw * 2, mw * 2);
          c.restore();
        });
      }
    },
  }, 202);
  // forest on the crests and down the shoulders
  const trees = crestFirs(W, H, ff, 24, { step: 3.4, hMin: 6, hMax: 11, w: 4.4, sink: 2.4, skip: 0.35 });
  const rnd = seeded(25);
  const patches: Array<[number, number]> = [[40, 30], [210, 34], [420, 36], [610, 30]];
  for (const [px, pw] of patches) {
    for (let k = 0; k < 26; k++) {
      const x = px + (rnd() - 0.5) * pw * 2;
      const depth = 4 + rnd() * 34;
      const y = H - ff(x) + depth;
      const tree: [number, number, number, number] = [x, y, 6 + rnd() * 4, 4 + rnd()];
      trees.push(tree);
      if (x < 10) trees.push([x + W, y, tree[2], tree[3]]);
      if (x > W - 10) trees.push([x - W, y, tree[2], tree[3]]);
    }
  }
  trees.sort((a, b) => a[1] - b[1]);
  firRow(ctx, trees, '#2C5B3C', '#4A7E4C');

  // orchards: rows of little apple trees on the clearings
  for (const [ox, depth] of [[96, 22], [512, 24]] as Array<[number, number]>) {
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 6; k++) {
        const x = ox - 15 + k * 6 + row * 3;
        const y = H - ff(x) + depth + row * 5;
        wrapped(W, x, (xx) => {
          ctx.fillStyle = '#4B8A3C';
          ellipse(ctx, xx, y - 2, 2.4, 2);
          ctx.fill();
          ctx.fillStyle = '#6FAE4E';
          ellipse(ctx, xx - 0.6, y - 2.6, 1.3, 1);
          ctx.fill();
          ctx.fillStyle = '#D9302C';
          ctx.fillRect(xx + 0.4, y - 2.2, 0.9, 0.9);
          ctx.fillRect(xx - 1.2, y - 1.2, 0.8, 0.8);
        });
      }
    }
  }
  // houses on the clearings
  for (const [hx, depth, hw, hh] of [[132, 18, 10, 7], [340, 16, 9, 6.5], [548, 20, 11, 7.5], [684, 15, 8, 6]] as Array<[number, number, number, number]>) {
    wrapped(W, hx, (xx) => kulluHouse(ctx, xx, H - ff(hx) + depth, hw, hh));
  }

  // valley mist
  ctx.fillStyle = linear(ctx, 0, 112, 0, H, [[0, 'rgba(222,234,238,0)'], [1, 'rgba(222,234,238,0.8)']]);
  ctx.fillRect(0, 112, W, H - 112);
}

function treesKullu(ctx: Ctx, W: number, H: number): void {
  const bank = (x: number): number => 91 + wave(31, W, [[5, 2.2], [13, 1.2], [29, 0.6]])(x);
  // hazy trees behind
  for (const [x, h, w] of [[100, 40, 18], [128, 30, 14], [300, 44, 19], [470, 38, 17], [496, 46, 20], [624, 36, 16], [712, 42, 18]] as Array<[number, number, number]>) {
    wrapped(W, x, (xx) => deodar(ctx, xx, bank(x) + 2, h, w, DEODAR_HAZE_K, x));
  }
  // grassy bank
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 3) ctx.lineTo(x, bank(x));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = linear(ctx, 0, 86, 0, 104, [[0, '#6FA853'], [1, '#3F7440']]);
  ctx.fill();
  // main trees
  const items: Array<[string, number, number, number]> = [
    ['d', 26, 88, 36], ['d', 62, 62, 28], ['a', 156, 38, 30], ['a', 192, 33, 27],
    ['d', 252, 96, 40], ['d', 288, 70, 30], ['b', 336, 13, 22], ['a', 398, 40, 32],
    ['d', 456, 80, 34], ['b', 530, 12, 20], ['d', 578, 92, 38], ['d', 612, 66, 28], ['a', 672, 35, 28],
  ];
  for (const [type, x, h, w] of items) {
    wrapped(W, x, (xx) => {
      const by = bank(x) + 4;
      ctx.save();
      contactShadow(ctx, xx + 2, by - 1, w * 0.55, 2.2, 0.25);
      ctx.restore();
      if (type === 'd') deodar(ctx, xx, by, h, w, DEODAR_KULLU, x * 7 + 1);
      else if (type === 'a') appleTree(ctx, xx, by, h, w, x * 7 + 2);
      else bush(ctx, xx, by, h, w, '#79B055', '#3E7440', PALETTE.marigold);
    });
  }
  // grass blades and marigolds along the bank
  const rnd = seeded(33);
  ctx.strokeStyle = 'rgba(150,205,110,0.8)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let x = 3; x < W - 3; x += 2.3 + rnd() * 2) {
    const y = bank(x) + 1.5;
    const lean = (rnd() - 0.4) * 2;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.3, y - 2, x + lean, y - 2.6 - rnd() * 1.6);
  }
  ctx.stroke();
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W;
    const y = bank(x) + 2 + rnd() * 3;
    wrapped(W, x, (xx) => {
      ctx.fillStyle = i % 3 ? PALETTE.marigold : PALETTE.saffron;
      ellipse(ctx, xx, y, 1.1, 1);
      ctx.fill();
    });
  }
}

// ─── Zone 1: Shimla ───

function farShimla(ctx: Ctx, W: number, H: number): void {
  // the distant snowy range seen from the Ridge
  const back: Peak[] = [
    { x: 60, h: 128, wl: 110, wr: 120 },
    { x: 200, h: 146, wl: 120, wr: 110 },
    { x: 330, h: 118, wl: 90, wr: 100 },
    { x: 470, h: 152, wl: 130, wr: 120 },
    { x: 610, h: 124, wl: 100, wr: 110 },
  ];
  const fb = ridge(W, back, wave(41, W, [[7, 2.5], [19, 1.6], [41, 1.1], [83, 0.5]]));
  drawRange(ctx, W, H, fb, back, {
    top: '#AFC0DB', bottom: '#D3DEEE', shade: 'rgba(70,90,150,0.28)', gully: 'rgba(70,90,150,0.14)',
    rim: 'rgba(255,255,255,0.65)', snow: '#F5F8FF', snowY: snowLine(W, H - 108, 42, 9),
    haze: '#DEE8F3', hazeTop: 55, hazeMax: 0.95,
  }, 401);

  // the town ridge, a long hazy spur covered in deodars
  const front: Peak[] = [
    { x: 140, h: 92, wl: 170, wr: 150, round: true },
    { x: 330, h: 70, wl: 110, wr: 120, round: true },
    { x: 520, h: 98, wl: 160, wr: 150, round: true },
    { x: 680, h: 72, wl: 100, wr: 110, round: true },
  ];
  const ff = ridge(W, front, wave(43, W, [[9, 2.6], [23, 1.2]]));
  drawRange(ctx, W, H, ff, front, {
    top: '#86A3B4', bottom: '#C2D4E1', shade: 'rgba(50,70,110,0.18)', haze: '#D8E4EF', hazeTop: 110, hazeMax: 0.85,
  }, 402);
  firRow(ctx, crestFirs(W, H, ff, 44, { step: 3, hMin: 4, hMax: 8, w: 3.4, sink: 1.8, skip: 0.2 }), '#6E8EA4', '#84A2B6');

  // town silhouettes stacked along the ridge tops, with the church spire
  // kept in the ridge's haze: only a little darker than the slope it stands on
  const town = '#7690AA', townLit = '#8EA6BD', win = 'rgba(244,240,226,0.6)';
  const rnd = seeded(45);
  for (const [cx, n] of [[140, 9], [520, 10]] as Array<[number, number]>) {
    const blocks: Array<[number, number, number, number]> = [];
    for (let k = 0; k < n; k++) {
      const bx = cx - n * 3.4 + k * 6.8 + (rnd() - 0.5) * 2;
      const bw = 5 + rnd() * 3;
      const bh = 6 + rnd() * 7;
      const by = H - ff(bx) + 3 + Math.abs(bx - cx) * 0.12;
      blocks.push([bx, by, bw, bh]);
    }
    blocks.sort((a, b) => a[1] - b[1]);
    for (const [bx, by, bw, bh] of blocks) {
      ctx.fillStyle = town;
      ctx.fillRect(bx - bw / 2, by - bh, bw, bh);
      ctx.fillStyle = townLit;
      ctx.fillRect(bx - bw / 2, by - bh, bw * 0.4, bh);
      ctx.fillStyle = town;
      ctx.beginPath();
      ctx.moveTo(bx - bw / 2 - 0.8, by - bh + 0.3);
      ctx.lineTo(bx, by - bh - 2.6);
      ctx.lineTo(bx + bw / 2 + 0.8, by - bh + 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = win;
      for (let wy = by - bh + 2; wy < by - 1.5; wy += 3) ctx.fillRect(bx - bw / 2 + 1, wy, bw - 2, 0.7);
    }
  }
  // Christ Church on the Ridge: nave and spired tower
  const chx = 150, chy = H - ff(150) + 2;
  ctx.fillStyle = town;
  ctx.fillRect(chx - 9, chy - 10, 10, 10);
  ctx.beginPath();
  ctx.moveTo(chx - 9.6, chy - 9.6);
  ctx.lineTo(chx - 4, chy - 13.5);
  ctx.lineTo(chx + 1.6, chy - 9.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(chx + 1, chy - 19, 4.6, 19);
  ctx.beginPath();
  ctx.moveTo(chx + 0.6, chy - 18.6);
  ctx.lineTo(chx + 3.3, chy - 30);
  ctx.lineTo(chx + 6, chy - 18.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = townLit;
  ctx.fillRect(chx + 1, chy - 19, 1.6, 19);
  ctx.fillStyle = win;
  ctx.fillRect(chx + 2.4, chy - 15, 1.8, 2.4);
}

function nearShimla(ctx: Ctx, W: number, H: number): void {
  const back: Peak[] = [
    { x: 90, h: 106, wl: 130, wr: 120, round: true },
    { x: 280, h: 90, wl: 120, wr: 110, round: true },
    { x: 470, h: 110, wl: 140, wr: 130, round: true },
    { x: 650, h: 94, wl: 110, wr: 120, round: true },
  ];
  const fb = ridge(W, back, wave(51, W, [[6, 3], [15, 1.5], [37, 0.6]]));
  drawRange(ctx, W, H, fb, back, {
    top: '#6E9890', bottom: '#AAC6C6', shade: 'rgba(30,60,80,0.2)', haze: '#D2E1E8', hazeTop: 70, hazeMax: 0.85,
  }, 501);
  firRow(ctx, crestFirs(W, H, fb, 52, { step: 2.6, hMin: 6, hMax: 11, w: 3.8, sink: 2, skip: 0.05 }), '#5B867C', '#729C90');

  const front: Peak[] = [
    { x: 30, h: 70, wl: 120, wr: 130, round: true },
    { x: 200, h: 84, wl: 120, wr: 110, round: true },
    { x: 380, h: 64, wl: 110, wr: 120, round: true },
    { x: 560, h: 80, wl: 130, wr: 120, round: true },
  ];
  const ff = ridge(W, front, wave(53, W, [[8, 2.2], [19, 1.1]]));
  drawRange(ctx, W, H, ff, front, {
    top: '#4F846A', bottom: '#3E6E59', shade: 'rgba(16,40,44,0.22)', haze: '#D3E2E6', hazeTop: 112, hazeMax: 0.85,
  }, 502);
  // dense deodar forest over the hills
  const trees = crestFirs(W, H, ff, 54, { step: 3, hMin: 7, hMax: 12, w: 4.4, sink: 2.4, skip: 0.15 });
  const rnd = seeded(55);
  for (let k = 0; k < 150; k++) {
    const x = rnd() * W;
    const y = H - ff(x) + 5 + rnd() * 40;
    const t: [number, number, number, number] = [x, y, 6 + rnd() * 5, 4 + rnd() * 1.2];
    trees.push(t);
    if (x < 10) trees.push([x + W, y, t[2], t[3]]);
    if (x > W - 10) trees.push([x - W, y, t[2], t[3]]);
  }
  trees.sort((a, b) => a[1] - b[1]);
  firRow(ctx, trees, '#22493B', '#3B6B53');

  // houses stacked up the hillsides
  const walls = ['#F1E6CC', '#EED596', '#F4F2EC', '#E8C4B0', '#DCE3E8'];
  const roofs = ['#B4433A', '#4C7F57', '#7E2E33', '#5C6E86', '#B4433A', '#3F6A8C'];
  let ri = 0;
  for (const [cx, n, spread] of [[200, 16, 70], [560, 15, 66], [380, 6, 30]] as Array<[number, number, number]>) {
    const houses: Array<[number, number, number, number, string, string]> = [];
    for (let k = 0; k < n; k++) {
      const x = cx + (rnd() - 0.5) * spread * 2;
      const depth = 3 + rnd() * 26;
      const y = H - ff(x) + depth;
      const w = 6 + rnd() * 5;
      const h = 5 + rnd() * 5;
      houses.push([x, y, w, h, walls[k % walls.length], roofs[ri++ % roofs.length]]);
    }
    houses.sort((a, b) => a[1] - b[1]);
    for (const [x, y, w, h, wall, roof] of houses) wrapped(W, x, (xx) => shimlaHouse(ctx, xx, y, w, h, wall, roof));
  }
  ctx.fillStyle = linear(ctx, 0, 112, 0, H, [[0, 'rgba(214,228,234,0)'], [1, 'rgba(214,228,234,0.8)']]);
  ctx.fillRect(0, 112, W, H - 112);
}

function treesShimla(ctx: Ctx, W: number, H: number): void {
  const bank = (x: number): number => 92 + wave(61, W, [[4, 2], [11, 1.2], [27, 0.5]])(x);
  for (const [x, h, w] of [[96, 46, 20], [160, 38, 17], [338, 50, 21], [500, 44, 19], [622, 40, 18]] as Array<[number, number, number]>) {
    wrapped(W, x, (xx) => deodar(ctx, xx, bank(x) + 2, h, w, DEODAR_HAZE_S, x + 3));
  }
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 3) ctx.lineTo(x, bank(x));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = linear(ctx, 0, 87, 0, 104, [[0, '#5E8F68'], [1, '#2F5A45']]);
  ctx.fill();
  const items: Array<[string, number, number, number]> = [
    ['d', 22, 98, 38], ['d', 60, 76, 31], ['l', 130, 44, 0], ['d', 204, 102, 40], ['d', 240, 72, 30],
    ['d', 300, 88, 35], ['l', 380, 44, 0], ['d', 432, 100, 40], ['d', 468, 74, 30], ['d', 548, 90, 36],
    ['l', 604, 44, 0], ['d', 654, 98, 38], ['d', 692, 70, 28],
  ];
  for (const [type, x, h, w] of items) {
    wrapped(W, x, (xx) => {
      const by = bank(x) + 4;
      if (type === 'l') {
        contactShadow(ctx, xx + 1, by - 1, 4, 1.2, 0.25);
        lampPost(ctx, xx, by, h);
      } else {
        contactShadow(ctx, xx + 2, by - 1, w * 0.55, 2.2, 0.25);
        deodar(ctx, xx, by, h, w, DEODAR_SHIMLA, x * 5 + 3);
      }
    });
  }
  const rnd = seeded(63);
  ctx.strokeStyle = 'rgba(140,190,140,0.7)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let x = 3; x < W - 3; x += 2.6 + rnd() * 2) {
    const y = bank(x) + 1.5;
    const lean = (rnd() - 0.4) * 2;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.3, y - 2, x + lean, y - 2.4 - rnd() * 1.4);
  }
  ctx.stroke();
}

// ─── Zone 2: Spiti ───

function farSpiti(ctx: Ctx, W: number, H: number): void {
  const back: Peak[] = [
    { x: 50, h: 160, wl: 110, wr: 120, q: 1.4 },
    { x: 190, h: 132, wl: 90, wr: 110, q: 1.4 },
    { x: 330, h: 172, wl: 130, wr: 120, q: 1.5 },
    { x: 470, h: 140, wl: 100, wr: 110, q: 1.4 },
    { x: 610, h: 166, wl: 120, wr: 130, q: 1.5 },
  ];
  const fb = ridge(W, back, wave(71, W, [[7, 3], [17, 2.4], [37, 1.6], [67, 1], [113, 0.6]]));
  drawRange(ctx, W, H, fb, back, {
    top: '#B6A0A0', bottom: '#D8CCC6', shade: 'rgba(96,66,96,0.3)', gully: 'rgba(96,66,96,0.16)',
    rim: 'rgba(255,248,240,0.7)', snow: '#F8F9FD', snowY: snowLine(W, H - 118, 72, 10),
    haze: '#E4E0E2', hazeTop: 70, hazeMax: 0.9,
  }, 701);
  // bare ochre spurs in front
  const front: Peak[] = [
    { x: 120, h: 86, wl: 120, wr: 90, q: 1.2 },
    { x: 290, h: 70, wl: 90, wr: 100, q: 1.2 },
    { x: 450, h: 92, wl: 110, wr: 100, q: 1.2 },
    { x: 620, h: 76, wl: 100, wr: 110, q: 1.2 },
  ];
  const ff = ridge(W, front, wave(73, W, [[9, 2.5], [23, 1.6], [53, 0.8]]));
  drawRange(ctx, W, H, ff, front, {
    top: '#C29A7C', bottom: '#DCC8B6', shade: 'rgba(110,60,60,0.22)', gully: 'rgba(110,60,60,0.12)',
    rim: 'rgba(255,240,220,0.5)', haze: '#E6DDD8', hazeTop: 110, hazeMax: 0.9,
  }, 702);
}

function nearSpiti(ctx: Ctx, W: number, H: number): void {
  // eroded, layered mountains
  const back: Peak[] = [
    { x: 70, h: 124, wl: 120, wr: 100, q: 1.25 },
    { x: 250, h: 104, wl: 100, wr: 110, q: 1.25 },
    { x: 420, h: 130, wl: 120, wr: 120, q: 1.3 },
    { x: 600, h: 112, wl: 110, wr: 120, q: 1.25 },
  ];
  const fb = ridge(W, back, wave(81, W, [[7, 3], [17, 2], [41, 1.2], [79, 0.6]]));
  const strata = wave(82, W, [[3, 3], [7, 2]]);
  const gul = seeded(83);
  const gullies: Array<[number, number, number]> = Array.from({ length: 34 }, () => [gul() * W, 18 + gul() * 40, 0.8 + gul() * 1.4]);
  drawRange(ctx, W, H, fb, back, {
    top: '#C07F5A', bottom: '#D9B898', shade: 'rgba(90,40,50,0.26)', rim: 'rgba(255,228,200,0.6)',
    haze: '#E7DDD3', hazeTop: 76, hazeMax: 0.85,
    inside: (c) => {
      // sedimentary bands
      for (let k = 0; k < 9; k++) {
        const y0 = 22 + k * 13;
        c.beginPath();
        c.moveTo(0, y0 + strata(0) + k * 0.6);
        for (let x = 0; x <= W; x += 6) c.lineTo(x, y0 + strata(x + k * 40) + (k % 2) * wave(84 + k, W, [[5, 1.5]])(x));
        c.lineTo(W, y0 + 5 + strata(W + k * 40));
        for (let x = W; x >= 0; x -= 6) c.lineTo(x, y0 + 4.5 + strata(x + k * 40));
        c.closePath();
        c.fillStyle = k % 3 === 0 ? 'rgba(130,70,55,0.22)' : k % 3 === 1 ? 'rgba(240,200,150,0.22)' : 'rgba(120,110,110,0.18)';
        c.fill();
      }
      // erosion gullies
      c.fillStyle = 'rgba(95,45,40,0.2)';
      for (const [gx, gl, gw] of gullies) {
        wrapped(W, gx, (xx) => {
          const gy = H - fb(gx) + 2;
          c.beginPath();
          c.moveTo(xx - gw, gy);
          c.quadraticCurveTo(xx + 0.5, gy + gl * 0.6, xx + gw * 0.3, gy + gl);
          c.quadraticCurveTo(xx + gw * 1.2, gy + gl * 0.5, xx + gw, gy);
          c.closePath();
          c.fill();
        });
      }
    },
  }, 801);

  // lower scree hills, one crowned by the monastery
  const front: Peak[] = [
    { x: 160, h: 60, wl: 140, wr: 110, round: true },
    { x: 330, h: 86, wl: 62, wr: 66, q: 1.05 },
    { x: 520, h: 64, wl: 130, wr: 140, round: true },
    { x: 690, h: 52, wl: 100, wr: 100, round: true },
  ];
  const ff = ridge(W, front, wave(85, W, [[8, 2], [21, 1], [47, 0.5]]));
  drawRange(ctx, W, H, ff, front, {
    top: '#C9A274', bottom: '#B48C62', shade: 'rgba(100,60,40,0.24)', rim: 'rgba(255,236,200,0.5)',
    haze: '#E6DDD3', hazeTop: 118, hazeMax: 0.8,
  }, 802);

  // monastery on the conical hill (after the Key gompa): white blocks stepping down the slopes
  const mx = 330;
  // [x offset, sink below the slope, width, height, maroon band]
  const spots: Array<[number, number, number, number, boolean]> = [
    [-1, 4, 10, 9, true],
    [-9, 5, 8, 8, true],
    [8, 5, 8, 7, false],
    [-16, 5, 8, 7, false],
    [2, 13, 11, 8, true],
    [15, 5, 7, 6, false],
    [-8, 14, 9, 7, false],
    [11, 14, 9, 6, false],
    [-22, 5, 7, 6, false],
    [21, 6, 7, 5, false],
  ];
  const blocks: Array<[number, number, number, number, boolean]> = spots.map(([dx, sink, bw, bh, band]) => {
    const bx = mx + dx;
    // rest the block on the lower of its two bottom corners so it never floats
    const by = Math.max(H - ff(bx - bw / 2), H - ff(bx + bw / 2)) + sink * 0.4;
    return [bx, by, bw, bh, band];
  });
  blocks.sort((a, b) => a[1] - b[1]);
  for (const [bx, by, bw, bh, band] of blocks) gompaBlock(ctx, bx, by, bw, bh, band);
  // golden finial on the top hall
  const [tx, tby, , tbh] = blocks.find(b => b[0] === mx - 1)!;
  const ft = tby - tbh;
  ctx.fillStyle = '#E8B83E';
  ctx.beginPath();
  ctx.moveTo(tx - 0.7, ft + 0.2);
  ctx.lineTo(tx, ft - 4);
  ctx.lineTo(tx + 0.7, ft + 0.2);
  ctx.closePath();
  ctx.fill();
  ellipse(ctx, tx, ft - 4.4, 0.75, 0.75);
  ctx.fill();
  // a few chortens along the ridge
  for (const cx of [470, 486, 502]) chorten(ctx, cx, H - ff(cx) + 4, 7);

  ctx.fillStyle = linear(ctx, 0, 118, 0, H, [[0, 'rgba(232,222,210,0)'], [1, 'rgba(232,222,210,0.75)']]);
  ctx.fillRect(0, 118, W, H - 118);
}

function treesSpiti(ctx: Ctx, W: number, H: number): void {
  const bank = (x: number): number => 93 + wave(91, W, [[4, 2.4], [13, 1.4], [31, 0.7]])(x);
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 3) ctx.lineTo(x, bank(x));
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = linear(ctx, 0, 88, 0, 104, [[0, '#C8A87E'], [1, '#93765A']]);
  ctx.fill();
  // stones in the bank
  const rnd = seeded(93);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W, r = 0.8 + rnd() * 1.4;
    const y = bank(x) + 2 + rnd() * 5;
    wrapped(W, x, (xx) => {
      ctx.fillStyle = '#8D8378';
      ellipse(ctx, xx, y, r * 1.3, r);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,245,230,0.45)';
      ellipse(ctx, xx - r * 0.3, y - r * 0.4, r * 0.6, r * 0.35);
      ctx.fill();
    });
  }
  const items: Array<[string, number, number, number]> = [
    ['p', 52, 78, 11], ['p', 66, 92, 12], ['p', 82, 70, 10], ['s', 118, 12, 18],
    ['c', 196, 17, 0], ['s', 360, 10, 16], ['p', 432, 84, 12], ['p', 448, 68, 10],
    ['s', 520, 12, 20], ['p', 680, 76, 11],
  ];
  for (const [type, x, h, w] of items) {
    wrapped(W, x, (xx) => {
      const by = bank(x) + 4;
      if (type === 'p') {
        contactShadow(ctx, xx + 1.5, by - 1, w * 0.6, 1.6, 0.25);
        poplar(ctx, xx, by, h, w, x * 3 + 7);
      } else if (type === 's') {
        bush(ctx, xx, by, h, w, '#9DAA5A', '#5E6F35');
      } else {
        contactShadow(ctx, xx + 1, by - 1, 10, 1.8, 0.25);
        chorten(ctx, xx, by, h);
        // mani stones piled beside it
        ctx.fillStyle = '#9E978E';
        for (const [sx, sy, sr] of [[14, -1.2, 2.2], [17.5, -1, 1.8], [15.8, -3.2, 1.6], [20, -0.9, 1.4]] as Array<[number, number, number]>) {
          ellipse(ctx, xx + sx, by + sy, sr * 1.3, sr * 0.8);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,250,240,0.5)';
        ellipse(ctx, xx + 15.4, by - 3.6, 0.9, 0.4);
        ctx.fill();
      }
    });
  }
  // prayer flags strung between poles
  for (const [x1, x2, top, sag] of [[262, 330, 40, 9], [560, 616, 46, 8]] as Array<[number, number, number, number]>) {
    wrapped(W, x1, (xx) => prayerFlags(ctx, xx, top, xx + (x2 - x1), top + 6, sag, x1));
  }
}

// ─── Roads (128 x 140: road surface on top, retaining wall or earth below) ───
// The strip covers y 500-640 exactly, so nothing repeats vertically. The runner's feet
// are drawn about 24 units below the physics ground line, so each road surface is
// ~27 units deep and the feet land on it.

interface StoneOpts { y0: number; y1: number; hMin: number; hMax: number; wMin: number; wMax: number; colors: string[]; seed: number; gap: number; regular: boolean; moss?: number; hi?: number; shade?: number }

/**
 * Below the road the wall should frame the action, not compete with it: it falls away
 * into a deep plum shadow, so the bright gameplay band (sky, hills, road) reads first.
 */
function recede(ctx: Ctx, W: number, y0: number, H: number, mid = 0.55, end = 0.9): void {
  ctx.fillStyle = linear(ctx, 0, y0, 0, H, [[0, 'rgba(18,12,28,0.12)'], [0.35, `rgba(18,12,28,${mid})`], [1, `rgba(18,12,28,${end})`]]);
  ctx.fillRect(0, y0, W, H - y0);
  // the road's lip throws a shadow on the top course
  ctx.fillStyle = linear(ctx, 0, y0, 0, y0 + 7, [[0, 'rgba(12,8,20,0.55)'], [1, 'rgba(12,8,20,0)']]);
  ctx.fillRect(0, y0, W, 7);
}

/** Bevelled kerb blocks along the road's near edge; `period` must divide W evenly */
function kerbBlocks(ctx: Ctx, W: number, y: number, h: number, period: number, colors: string[]): void {
  ctx.fillStyle = '#1E1A26';
  ctx.fillRect(0, y, W, h);
  for (let k = 0; k < W / period; k++) {
    const x = k * period;
    const base = colors[k % colors.length];
    roundRect(ctx, x + 0.35, y + 0.1, period - 0.7, h - 0.2, 1);
    ctx.fillStyle = linear(ctx, 0, y, 0, y + h, [[0, lighten(base, 0.22)], [0.32, base], [1, darken(base, 0.32)]]);
    ctx.fill();
    // lit top face
    roundRect(ctx, x + 1.1, y + 0.45, period - 2.2, 1, 0.5);
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.fill();
  }
}

/** Courses of stones whose widths add up to the tile width, so every row wraps cleanly */
function stoneCourses(ctx: Ctx, W: number, o: StoneOpts): void {
  const rnd = seeded(o.seed);
  let y = o.y0;
  while (y < o.y1) {
    const rowH = o.hMin + rnd() * (o.hMax - o.hMin);
    const widths: number[] = [];
    let sum = 0;
    while (W - sum > o.wMax) { const sw = o.wMin + rnd() * (o.wMax - o.wMin); widths.push(sw); sum += sw; }
    const rem = W - sum;
    if (rem < o.wMin && widths.length) widths[widths.length - 1] += rem; else widths.push(rem);
    let x = rnd() * W;
    for (const sw of widths) {
      const base = o.colors[Math.floor(rnd() * o.colors.length)];
      const col = o.moss && y < o.y0 + 30 && rnd() < o.moss ? mix(base, '#6E8F4A', 0.26) : base;
      const sx = x + o.gap / 2, sy = y + o.gap / 2, w = sw - o.gap, h = rowH - o.gap;
      const pts: Pt[] = o.regular ? [] : [
        [sx + w * (0.05 + rnd() * 0.1), sy + rnd() * 1.2],
        [sx + w * (0.5 + (rnd() - 0.5) * 0.3), sy + rnd() * 0.8],
        [sx + w * (0.9 + rnd() * 0.08), sy + rnd() * 1.4],
        [sx + w, sy + h * (0.45 + (rnd() - 0.5) * 0.3)],
        [sx + w * (0.92 + rnd() * 0.06), sy + h - rnd() * 1.2],
        [sx + w * (0.5 + (rnd() - 0.5) * 0.3), sy + h - rnd() * 0.6],
        [sx + w * (0.06 + rnd() * 0.08), sy + h - rnd() * 1.2],
        [sx, sy + h * (0.5 + (rnd() - 0.5) * 0.3)],
      ];
      const shape = (dx: number): void => {
        if (o.regular) roundRect(ctx, sx + dx, sy, w, h, 1.2);
        else smoothShape(ctx, pts.map(([px, py]) => [px + dx, py] as Pt), 0.5);
      };
      wrapped(W, 0, (off) => {
        ctx.save();
        ctx.translate(0.7, 1);
        shape(off);
        ctx.fillStyle = 'rgba(8,8,16,0.45)';
        ctx.fill();
        ctx.restore();
        shape(off);
        const sh = o.shade ?? 0.2;
        ctx.fillStyle = linear(ctx, sx + off, sy, sx + off + w * 0.5, sy + h, [[0, lighten(col, sh * 0.9)], [1, darken(col, sh * 1.1)]]);
        ctx.fill();
        // sunlit top edge
        ctx.fillStyle = `rgba(255,255,255,${o.hi ?? 0.14})`;
        ellipse(ctx, sx + off + w * 0.42, sy + h * 0.25, w * 0.32, h * 0.16);
        ctx.fill();
      });
      x += sw;
    }
    y += rowH;
  }
}

/** Speckled road grain, wrapped */
function grain(ctx: Ctx, W: number, y0: number, y1: number, n: number, seed: number, light: string, dark: string): void {
  const rnd = seeded(seed);
  for (let i = 0; i < n; i++) {
    const x = rnd() * W, y = y0 + rnd() * (y1 - y0), r = 0.25 + rnd() * 0.45;
    const c = rnd() < 0.5 ? light : dark;
    wrapped(W, x, (xx) => {
      ctx.fillStyle = c;
      ellipse(ctx, xx, y, r * 1.3, r);
      ctx.fill();
    });
  }
}

function groundKullu(ctx: Ctx, W: number, H: number): void {
  const road = 27, kerb = 5, wall = road + kerb;
  // retaining wall of slate rubble stone, falling away into shadow
  ctx.fillStyle = linear(ctx, 0, wall, 0, H, [[0, '#2E2A33'], [1, '#1A1620']]);
  ctx.fillRect(0, wall - 1, W, H - wall + 1);
  stoneCourses(ctx, W, {
    y0: wall + 0.6, y1: H, hMin: 13, hMax: 17, wMin: 18, wMax: 30, gap: 1.4, regular: false, seed: 301, moss: 0.3,
    hi: 0.08, shade: 0.12,
    colors: ['#6B6E7A', '#726E6C', '#64697A', '#7A7266', '#6A6F7D'],
  });
  recede(ctx, W, wall, H);

  // asphalt: warm charcoal, lighter where the far edge catches the sky
  ctx.fillStyle = linear(ctx, 0, 0, 0, road, [[0, '#74737E'], [0.14, '#5E5E6A'], [1, '#45444F']]);
  ctx.fillRect(0, 0, W, road);
  grain(ctx, W, 2, road - 1, 130, 302, 'rgba(210,205,220,0.16)', 'rgba(20,18,30,0.2)');
  // a smoother, paler wheel track down the middle of the lane
  ctx.fillStyle = linear(ctx, 0, 15, 0, 23, [[0, 'rgba(150,150,165,0)'], [0.5, 'rgba(150,150,165,0.1)'], [1, 'rgba(150,150,165,0)']]);
  ctx.fillRect(0, 15, W, 8);
  ctx.fillStyle = 'rgba(255,250,240,0.4)';
  ctx.fillRect(0, 0, W, 1.1);
  ctx.fillStyle = 'rgba(20,16,30,0.18)';
  ctx.fillRect(0, 1.1, W, 0.8);
  // centre dashes, worn a little
  for (const dx of [20, 84]) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    roundRect(ctx, dx + 0.4, 11.9, 24, 2.6, 1.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(240,234,216,0.85)';
    roundRect(ctx, dx, 11.2, 24, 2.6, 1.3);
    ctx.fill();
  }
  // painted kerb stones, white and black like the hill roads
  kerbBlocks(ctx, W, road, kerb, 16, ['#E8E2D2', '#3E3E4A']);
  // grass and fern tufts spilling over the wall
  const tuft = (x: number, y: number, s: number): void => {
    ctx.lineWidth = 1;
    for (const [col, k0] of [['#3F7A3A', 0], ['#6FAE50', 1]] as Array<[string, number]>) {
      ctx.strokeStyle = col;
      ctx.beginPath();
      for (let k = -3 + k0; k <= 3; k += 2) {
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + k * s * 0.5, y + s * 0.3, x + k * s * 0.9, y + s * (1.2 - Math.abs(k) * 0.12));
      }
      ctx.stroke();
    }
  };
  wrapped(W, 6, (xx) => tuft(xx, wall + 0.2, 3.4));
  wrapped(W, 75, (xx) => tuft(xx, wall + 0.2, 2.4));
  wrapped(W, 103, (xx) => tuft(xx, wall + 0.2, 2.9));
}

function groundShimla(ctx: Ctx, W: number, H: number): void {
  const road = 26, kerb = 5, wall = road + kerb;
  // dressed-stone wall of colonial Shimla
  ctx.fillStyle = linear(ctx, 0, wall, 0, H, [[0, '#2C2A35'], [1, '#18161F']]);
  ctx.fillRect(0, wall - 1, W, H - wall + 1);
  stoneCourses(ctx, W, {
    y0: wall + 0.6, y1: H, hMin: 12, hMax: 12, wMin: 20, wMax: 30, gap: 1.1, regular: true, seed: 401,
    hi: 0.07, shade: 0.1,
    colors: ['#767C8C', '#6F7586', '#7D8190', '#837D74', '#737A8A'],
  });
  recede(ctx, W, wall, H);

  // the Ridge's flagstone paving, seen at a low angle: courses get deeper towards us
  ctx.fillStyle = '#3B3A44';
  ctx.fillRect(0, 0, W, road);
  const rnd = seeded(402);
  const slabs = ['#8C8A90', '#85848C', '#918D8C', '#8A8992', '#8F8B86'];
  let y = 1.2;
  for (const [rh, wMin, wMax] of [[4.2, 13, 19], [5.6, 16, 23], [6.8, 19, 27], [8.2, 22, 31]] as Array<[number, number, number]>) {
    const widths: number[] = [];
    let sum = 0;
    while (W - sum > wMax) { const sw = wMin + rnd() * (wMax - wMin); widths.push(sw); sum += sw; }
    const rem = W - sum;
    if (rem < wMin && widths.length) widths[widths.length - 1] += rem; else widths.push(rem);
    let x = rnd() * W;
    for (const sw of widths) {
      const c = slabs[Math.floor(rnd() * slabs.length)];
      const sx = x, sy = y;
      wrapped(W, 0, (off) => {
        roundRect(ctx, sx + off + 0.35, sy + 0.3, sw - 0.7, rh - 0.6, 0.9);
        ctx.fillStyle = linear(ctx, 0, sy, 0, sy + rh, [[0, lighten(c, 0.12)], [1, darken(c, 0.1)]]);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(sx + off + 1.1, sy + 0.45, sw - 2.2, 0.5);
      });
      x += sw;
    }
    y += rh;
  }
  // the far courses sit in the haze, the near ones in shade
  ctx.fillStyle = linear(ctx, 0, 0, 0, road, [[0, 'rgba(225,232,240,0.16)'], [0.5, 'rgba(225,232,240,0)'], [1, 'rgba(20,16,30,0.18)']]);
  ctx.fillRect(0, 0, W, road);
  ctx.fillStyle = 'rgba(255,250,240,0.4)';
  ctx.fillRect(0, 0, W, 1.1);
  // brick-red kerb
  kerbBlocks(ctx, W, road, kerb, 32, ['#B45A3A', '#A9512F']);
}

function groundSpiti(ctx: Ctx, W: number, H: number): void {
  // layered earth
  const edge = wave(501, W, [[2, 1.2], [5, 0.8], [11, 0.5]]);
  ctx.fillStyle = linear(ctx, 0, 24, 0, H, [[0, '#A07A55'], [1, '#5A4433']]);
  ctx.fillRect(0, 24, W, H - 24);
  const bands = ['#A7825C', '#93603F', '#AE9070', '#887A6C', '#9C6C48', '#A58D70', '#85593F', '#928474'];
  let y = 30;
  for (let k = 0; y < H; k++) {
    const t = 8 + (k % 3) * 3;
    const wv = wave(510 + k, W, [[1, 1.4], [3, 0.8], [7, 0.4]]);
    ctx.beginPath();
    ctx.moveTo(0, y + wv(0));
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, y + wv(x));
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    // strata stay gentle so the bank frames the road instead of striping the screen
    ctx.fillStyle = mix(bands[k % bands.length], '#8C7056', 0.45);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,215,0.12)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, y + wv(0) + 0.4);
    for (let x = 0; x <= W; x += 2) ctx.lineTo(x, y + wv(x) + 0.4);
    ctx.stroke();
    y += t;
  }
  // river cobbles bedded in the earth
  const rnd = seeded(520);
  for (let i = 0; i < 18; i++) {
    const x = rnd() * W, cy = 36 + rnd() * (H - 42), r = 1.4 + rnd() * 2.8;
    const c = ['#8A8580', '#9A9086', '#7E7A78', '#A09484'][Math.floor(rnd() * 4)];
    wrapped(W, x, (xx) => {
      ctx.fillStyle = 'rgba(30,20,15,0.3)';
      ellipse(ctx, xx + 0.5, cy + 0.8, r * 1.3, r * 0.9);
      ctx.fill();
      ctx.fillStyle = linear(ctx, xx - r, cy - r, xx + r, cy + r, [[0, lighten(c, 0.25)], [1, darken(c, 0.2)]]);
      ellipse(ctx, xx, cy, r * 1.3, r * 0.9);
      ctx.fill();
    });
  }
  ctx.fillStyle = linear(ctx, 0, 28, 0, H, [[0, 'rgba(26,14,16,0.1)'], [0.35, 'rgba(26,14,16,0.48)'], [1, 'rgba(26,14,16,0.86)']]);
  ctx.fillRect(0, 28, W, H - 28);

  // packed dirt road with a crumbly lower edge
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  for (let x = W; x >= 0; x -= 2) ctx.lineTo(x, 27 + edge(x));
  ctx.closePath();
  ctx.fillStyle = linear(ctx, 0, 0, 0, 29, [[0, '#AB906C'], [0.15, '#9C8160'], [1, '#7C644A']]);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,12,10,0.35)';
  ctx.beginPath();
  for (let x = 0; x <= W; x += 2) ctx.lineTo(x, 27 + edge(x));
  for (let x = W; x >= 0; x -= 2) ctx.lineTo(x, 29.5 + edge(x));
  ctx.closePath();
  ctx.fill();
  // tyre ruts
  ctx.fillStyle = 'rgba(60,40,25,0.25)';
  for (const [x, yy, l] of [[4, 7, 26], [38, 7.4, 22], [76, 7, 34], [16, 17, 30], [52, 17.4, 18], [92, 17, 26]] as Array<[number, number, number]>) {
    wrapped(W, x, (xx) => { roundRect(ctx, xx, yy, l, 1.4, 0.7); ctx.fill(); });
  }
  grain(ctx, W, 2, 26, 90, 521, 'rgba(235,215,185,0.35)', 'rgba(50,35,25,0.3)');
  // pebbles
  for (let i = 0; i < 14; i++) {
    const x = rnd() * W, py = 3 + rnd() * 22, r = 0.7 + rnd() * 0.9;
    wrapped(W, x, (xx) => {
      ctx.fillStyle = '#8A8178';
      ellipse(ctx, xx, py, r * 1.3, r);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,240,0.5)';
      ellipse(ctx, xx - r * 0.3, py - r * 0.35, r * 0.5, r * 0.3);
      ctx.fill();
    });
  }
  ctx.fillStyle = 'rgba(255,245,225,0.35)';
  ctx.fillRect(0, 0, W, 1.1);
}

// ─── Kullu shawl border ───

function kulluBorder(ctx: Ctx, W: number, H: number): void {
  ctx.fillStyle = '#241A30';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PALETTE.kulluRed;
  ctx.fillRect(0, 0, W, 1.1);
  ctx.fillRect(0, H - 1.1, W, 1.1);
  const pairs: Array<[string, string]> = [
    [PALETTE.marigold, PALETTE.kulluRed],
    ['#3FA24E', '#FFE07A'],
    ['#E2434A', '#F7F1E1'],
    ['#3E7FD3', '#FFD34D'],
  ];
  const diamond = (cx: number, cy: number, rx: number, ry: number): void => {
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy);
    ctx.lineTo(cx, cy - ry);
    ctx.lineTo(cx + rx, cy);
    ctx.lineTo(cx, cy + ry);
    ctx.closePath();
  };
  for (let k = 0; k < 4; k++) {
    const cx = 8 + k * 16;
    const [a, b] = pairs[k];
    diamond(cx, 4, 5.6, 2.75);
    ctx.fillStyle = a;
    ctx.fill();
    diamond(cx, 4, 2.9, 1.45);
    ctx.fillStyle = b;
    ctx.fill();
    diamond(cx, 4, 0.9, 0.5);
    ctx.fillStyle = '#241A30';
    ctx.fill();
  }
  // saw-tooth triangles and small lozenges between the diamonds
  for (let k = 0; k <= 4; k++) {
    const x = k * 16;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(x - 2.4, 1.1);
    ctx.lineTo(x + 2.4, 1.1);
    ctx.lineTo(x, 3.1);
    ctx.closePath();
    ctx.moveTo(x - 2.4, H - 1.1);
    ctx.lineTo(x + 2.4, H - 1.1);
    ctx.lineTo(x, H - 3.1);
    ctx.closePath();
    ctx.fill();
    diamond(x, 4, 1.1, 0.75);
    ctx.fillStyle = '#F7F1E1';
    ctx.fill();
  }
}

// ─── Nati dancer (two frames) ───

function natiDancer(ctx: Ctx, frame: number): void {
  // Chibi proportions like the runners: a big head, short body, chunky limbs
  const b = frame === 1 ? 0.6 : 0;
  const sway = frame === 1 ? 0.7 : -0.6;
  const ink = INK;
  contactShadow(ctx, 8, 23.3, 5.2, 1, 0.3);

  // legs (white churidar) and shoes
  const leg = (x0: number, y0: number, x1: number, y1: number): void => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.3;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#EFE8DA';
    ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  const shoe = (x: number, y: number, rot: number): void => {
    ellipse(ctx, x, y, 1.6, 0.95, rot);
    ctx.fillStyle = '#3A2A24';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  };
  leg(6.4, 19.4 + b, 6, 22.4);
  shoe(5.6, 23, 0);
  if (frame === 1) {
    leg(9.8, 19.4 + b, 11.4, 21.2);
    shoe(12.1, 21.6, -0.5);
  } else {
    leg(9.6, 19.4, 10.2, 22.4);
    shoe(10.6, 23, 0);
  }

  // arms raised beside the head, behind the body
  const arm = (pts: Pt[]): void => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.1;
    ctx.stroke();
    ctx.strokeStyle = '#F3E7CF';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ellipse(ctx, pts[2][0], pts[2][1], 1.05, 1.05);
    ctx.fillStyle = PALETTE.skin;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  };
  if (frame === 0) {
    arm([[5.9, 11.6], [2.6, 11.2], [1.9, 6.6]]);
    arm([[10.1, 11.6], [13.4, 11.2], [14.1, 6.6]]);
  } else {
    arm([[5.9, 11.8 + b], [2.4, 12.2], [1.6, 8.6]]);
    arm([[10.1, 11.8 + b], [13.8, 10.2], [13.8, 5.4]]);
  }

  // pattu: the wrapped woollen dress, flaring at the hem
  ctx.beginPath();
  ctx.moveTo(5.5, 10.6 + b);
  ctx.quadraticCurveTo(5.2, 12.4 + b, 5.9, 13.9 + b);
  ctx.quadraticCurveTo(4.2 + sway, 16.6 + b, 3 + sway, 19.7 + b);
  ctx.quadraticCurveTo(8 + sway, 20.6 + b, 13 + sway, 19.7 + b);
  ctx.quadraticCurveTo(11.8 + sway, 16.6 + b, 10.1, 13.9 + b);
  ctx.quadraticCurveTo(10.8, 12.4 + b, 10.5, 10.6 + b);
  ctx.quadraticCurveTo(8, 9.8 + b, 5.5, 10.6 + b);
  ctx.closePath();
  ctx.fillStyle = linear(ctx, 4, 10, 12, 20, [[0, '#E4555A'], [0.45, PALETTE.kulluRed], [1, PALETTE.kulluRedDark]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Kullu-pattern border at the hem: marigold band, green band, white zigzag
  ctx.fillStyle = PALETTE.marigold;
  ctx.fillRect(0, 17.4 + b, 16, 1.5);
  ctx.fillStyle = '#2F8A4A';
  ctx.fillRect(0, 18.9 + b, 16, 2);
  ctx.fillStyle = '#F7F1E1';
  ctx.beginPath();
  for (let x = 1; x < 16; x += 2) {
    ctx.moveTo(x, 18.9 + b);
    ctx.lineTo(x + 1, 20 + b);
    ctx.lineTo(x + 2, 18.9 + b);
  }
  ctx.fill();
  // highlight on the lit shoulder
  ctx.fillStyle = 'rgba(255,220,210,0.35)';
  ellipse(ctx, 6.6, 11.6 + b, 1.3, 0.75, -0.3);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.85;
  ctx.stroke();
  // gachi (waist sash)
  roundRect(ctx, 5.4, 13.3 + b, 5.2, 1.4, 0.6);
  ctx.fillStyle = '#F2EAD8';
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.6;
  ctx.stroke();
  // silver brooches at the shoulders
  ctx.fillStyle = '#E8EEF6';
  ellipse(ctx, 6.4, 11.1 + b, 0.55, 0.55); ctx.fill();
  ellipse(ctx, 9.6, 11.1 + b, 0.55, 0.55); ctx.fill();

  // head: dark hair framing a round face
  const hy = 6.5 + b;
  ellipse(ctx, 8, hy, 3.55, 3.6);
  ctx.fillStyle = '#2E2026';
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ellipse(ctx, 8, hy + 0.55, 3.0, 2.95);
  ctx.fillStyle = radial(ctx, 7.1, hy - 0.2, 0.3, 3.6, [[0, '#F2C6A0'], [1, PALETTE.skinShade]]);
  ctx.fill();
  ctx.fillStyle = '#2A1E2A';
  ellipse(ctx, 6.85, hy + 0.9, 0.45, 0.55); ctx.fill();
  ellipse(ctx, 9.15, hy + 0.9, 0.45, 0.55); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ellipse(ctx, 6.7, hy + 0.7, 0.16, 0.16); ctx.fill();
  ellipse(ctx, 9.0, hy + 0.7, 0.16, 0.16); ctx.fill();
  ctx.fillStyle = 'rgba(230,110,100,0.5)';
  ellipse(ctx, 6.0, hy + 2.0, 0.7, 0.38); ctx.fill();
  ellipse(ctx, 10.0, hy + 2.0, 0.7, 0.38); ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,40,0.85)';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.arc(8, hy + 1.85, 0.7, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  // dhatu: headscarf over the crown, knotted at the back with the tail flying
  ctx.beginPath();
  ctx.moveTo(4.5, hy + 0.2);
  ctx.quadraticCurveTo(4.3, hy - 4.2, 8, hy - 4.2);
  ctx.quadraticCurveTo(11.7, hy - 4.2, 11.5, hy - 0.1);
  ctx.quadraticCurveTo(13, hy + 0.6, 13.8 + sway * 0.6, hy + 2.8);
  ctx.quadraticCurveTo(12.2, hy + 2.4, 11, hy + 1);
  ctx.quadraticCurveTo(10.2, hy - 1.9, 8, hy - 2);
  ctx.quadraticCurveTo(5.8, hy - 1.9, 4.5, hy + 0.2);
  ctx.closePath();
  ctx.fillStyle = linear(ctx, 5, hy - 4, 12, hy + 2, [[0, '#56B86C'], [1, '#1F6E3A']]);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // woven border along the brow (red, so it never reads as fair hair)
  ctx.strokeStyle = '#E2434A';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(5.0, hy - 0.5);
  ctx.quadraticCurveTo(8, hy - 2.9, 11.0, hy - 0.6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ellipse(ctx, 6.6, hy - 3.1, 1.1, 0.45, -0.3);
  ctx.fill();
}

/** Every texture this file owns */
/**
 * A TileSprite repeats vertically too, so with smooth filtering its top edge blends with the
 * texture's bottom row and shows a faint line across the screen. The bottoms of these strips
 * are always hidden behind the next layer down, so clearing the last row removes the line.
 */
function noTopSeam(draw: ArtSpec['draw']): ArtSpec['draw'] {
  return (ctx, w, h) => {
    draw(ctx, w, h);
    ctx.clearRect(0, h - 1, w, 1);
  };
}

export function sceneryArt(): ArtSpec[] {
  return [
    { key: 'sky', w: 360, h: 640, scale: 1, draw: drawSky },
    { key: 'mountains-far', w: 720, h: 200, scale: 1, draw: noTopSeam(farKullu) },
    { key: 'mountains-far-shimla', w: 720, h: 200, scale: 1, draw: noTopSeam(farShimla) },
    { key: 'mountains-far-spiti', w: 720, h: 200, scale: 1, draw: noTopSeam(farSpiti) },
    { key: 'mountains-near', w: 720, h: 160, scale: 2, draw: noTopSeam(nearKullu) },
    { key: 'mountains-near-shimla', w: 720, h: 160, scale: 2, draw: noTopSeam(nearShimla) },
    { key: 'mountains-near-spiti', w: 720, h: 160, scale: 2, draw: noTopSeam(nearSpiti) },
    { key: 'trees', w: 720, h: 120, scale: 2, draw: noTopSeam(treesKullu) },
    { key: 'trees-shimla', w: 720, h: 120, scale: 2, draw: noTopSeam(treesShimla) },
    { key: 'trees-spiti', w: 720, h: 120, scale: 2, draw: noTopSeam(treesSpiti) },
    { key: 'ground', w: 128, h: 140, scale: 2, draw: groundKullu },
    { key: 'ground-shimla', w: 128, h: 140, scale: 2, draw: groundShimla },
    { key: 'ground-spiti', w: 128, h: 140, scale: 2, draw: groundSpiti },
    { key: 'kullu-border', w: 64, h: 8, scale: 2, draw: kulluBorder },
    { key: 'nati-dancer-0', w: 16, h: 24, scale: 2, draw: (c) => natiDancer(c, 0) },
    { key: 'nati-dancer-1', w: 16, h: 24, scale: 2, draw: (c) => natiDancer(c, 1) },
    { key: 'cloud', w: 64, h: 24, scale: 1, draw: drawCloud },
    { key: 'bird-silhouette', w: 8, h: 5, scale: 1, draw: drawBird },
    { key: 'paraglider', w: 30, h: 24, scale: 2, draw: (c, w) => drawParaglider(c, w) },
  ];
}
