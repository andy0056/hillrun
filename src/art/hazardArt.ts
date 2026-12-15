import type { ArtSpec } from './ArtKit';
import { linear, radial, roundRect, ellipse, smoothShape, contactShadow, seeded, INK, INK_SOFT, OUTLINE_W, PALETTE } from './ArtKit';

// Hazards: everything on the road that ends a run (and the two road props that share
// their look, the best-distance cairn and the dropped topi). Each texture keeps the size
// and silhouette footprint of the block-pixel art it replaced, because sprite
// display sizes and hitboxes are derived from those.

type Ctx = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Pt = [number, number];

// ─── Colour helpers ───

function rgb(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: string, b: string, t: number): string {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** Shadows lean toward a deep plum, never toward black */
const DEEP = '#261C36';
const lighten = (c: string, t: number): string => mix(c, '#FFFFFF', t);
const darken = (c: string, t: number): string => mix(c, DEEP, t);

/** One form lit from the upper left: lighter top-left, richer bottom-right */
function lit(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, amt = 0.28): CanvasGradient {
  return linear(ctx, x + w * 0.1, y, x + w * 0.5, y + h, [[0, lighten(base, amt)], [0.45, base], [1, darken(base, amt)]]);
}

// ─── Path helpers ───

function poly(ctx: Ctx, pts: Pt[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** Smooth open curve through points (for tails, horns, ropes) */
function curve(ctx: Ctx, pts: Pt[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

/** Irregular closed outline around a centre, for rocks, stones and broken asphalt */
function blob(cx: number, cy: number, rx: number, ry: number, n: number, jitter: number, seed: number, rot = 0): Pt[] {
  const r = seeded(seed);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const k = 1 - jitter / 2 + r() * jitter;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return pts;
}

function strokeLine(ctx: Ctx, pts: Pt[], color: Paint, width: number): void {
  curve(ctx, pts);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Soft white sheen (the one crisp highlight per form) */
function sheen(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, rot: number, alpha: number): void {
  ellipse(ctx, cx, cy, rx, ry, rot);
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.fill();
}

// ─── Sticker drawing ───
// Parts are drawn in two passes: every outline first, then every fill on top. Overlapping
// parts merge into one silhouette with a single clean outer outline; `sep` parts redraw
// their own outline over what is behind them where a separating line helps readability.

interface Part {
  path: () => void;
  /** Area fill (ignored for line parts) */
  fill?: Paint;
  /** Stroke-built part (tail, horn, arm): its width */
  line?: number;
  color?: Paint;
  /** Outline this part again over the parts already painted behind it */
  sep?: boolean;
  noOutline?: boolean;
  /** Painted after the fill, clipped to the part for area parts */
  detail?: () => void;
}

function sticker(ctx: Ctx, parts: Part[], ow = OUTLINE_W): void {
  ctx.save();
  ctx.strokeStyle = INK;
  for (const p of parts) {
    if (p.noOutline) continue;
    p.path();
    ctx.lineWidth = (p.line ?? 0) + ow * 2;
    ctx.stroke();
  }
  ctx.restore();
  for (const p of parts) {
    if (p.sep && !p.noOutline) {
      p.path();
      ctx.strokeStyle = INK;
      ctx.lineWidth = (p.line ?? 0) + ow * 2;
      ctx.stroke();
    }
    p.path();
    if (p.line) {
      ctx.strokeStyle = p.color ?? '#000';
      ctx.lineWidth = p.line;
      ctx.stroke();
    } else {
      ctx.fillStyle = p.fill ?? '#000';
      ctx.fill();
    }
    if (p.detail) {
      ctx.save();
      if (!p.line) {
        p.path();
        ctx.clip();
      }
      p.detail();
      ctx.restore();
    }
  }
}

// ═══════════════════════════════════════════
// POTHOLE: broken asphalt around a deep hole with muddy water, seen slightly from above
// ═══════════════════════════════════════════

const ASPHALT = '#6E6976';

const pothole: ArtSpec = {
  key: 'pothole', w: 40, h: 20,
  draw(ctx) {
    const CX = 20, CY = 12.2;
    const r = seeded(31);
    // Broken asphalt apron: a flattened, chipped oval of road surface seen at a slant
    const rim: Pt[] = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const k = 0.93 + r() * 0.1 - (i % 3 === 0 ? 0.05 : 0);
      rim.push([CX + Math.cos(a) * 18.7 * k, Math.min(CY + Math.sin(a) * 7.2 * k, 19.3)]);
    }
    // The hole, notched and ragged, biggest part of the sprite
    const hole: Pt[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const k = 0.86 + r() * 0.2 + (i % 4 === 1 ? 0.06 : 0);
      hole.push([CX + 0.4 + Math.cos(a) * 14 * k, CY + 0.9 + Math.sin(a) * 4.9 * k]);
    }

    poly(ctx, rim);
    ctx.fillStyle = linear(ctx, 0, 6, 0, 19.3, [[0, lighten(ASPHALT, 0.2)], [0.45, ASPHALT], [1, darken(ASPHALT, 0.3)]]);
    ctx.fill();
    ctx.save();
    poly(ctx, rim);
    ctx.clip();
    for (let i = 0; i < 36; i++) {
      circle(ctx, 1 + r() * 38, 5.5 + r() * 14, 0.3 + r() * 0.3);
      ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(30,22,40,0.2)';
      ctx.fill();
    }
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 0.6;
    for (const c of [
      [[5.8, 11.4], [3.6, 10.4], [1.6, 11.2]],
      [[6.4, 14.4], [3.8, 16.2]],
      [[34.4, 11], [36.6, 9.6], [38.6, 10.4]],
      [[34, 15], [36.6, 16.8]],
      [[12, 17.6], [10.4, 19.4]],
      [[27.6, 17.8], [29.8, 19.4]],
      [[16, 8], [14.6, 6.4]],
    ] as Pt[][]) {
      curve(ctx, c);
      ctx.stroke();
    }
    ctx.restore();
    poly(ctx, rim);
    ctx.strokeStyle = INK;
    ctx.lineWidth = OUTLINE_W;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(CX, CY, 17.4, 6.3, 0, Math.PI * 1.06, Math.PI * 1.46);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Inside: the cut edge of the asphalt layer, earth under it, darkness, muddy water
    poly(ctx, hole);
    ctx.fillStyle = '#3B3544';
    ctx.fill();
    ctx.save();
    poly(ctx, hole);
    ctx.clip();
    ellipse(ctx, CX + 0.4, CY + 2.1, 14, 4.9);
    ctx.fillStyle = linear(ctx, 0, CY - 3, 0, CY + 3, [[0, '#9C7048'], [1, '#5A3A26']]);
    ctx.fill();
    ellipse(ctx, CX + 0.6, CY + 3.8, 13.6, 4.8);
    ctx.fillStyle = radial(ctx, CX + 0.6, CY + 4, 0, 14, [[0, '#0E0A16'], [1, '#2A2036']]);
    ctx.fill();
    ellipse(ctx, CX + 1.2, CY + 4, 9.4, 2);
    ctx.fillStyle = linear(ctx, 0, CY + 2, 0, CY + 6, [[0, '#8AAED0'], [1, '#3A4A6A']]);
    ctx.fill();
    strokeLine(ctx, [[CX - 4.6, CY + 3.4], [CX - 1.8, CY + 3], [CX + 1.2, CY + 3.1]], 'rgba(255,255,255,0.9)', 0.6);
    ctx.restore();
    poly(ctx, hole);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Chunks of asphalt: a frost-heaved slab on the far edge, broken bits in and by the hole
    for (const chunk of [
      { top: [[10.4, 6.2], [14.6, 3.4], [19.6, 4.2], [18.6, 7], [12.6, 7.8]] as Pt[], d: 1.4 },
      { top: [[25, 15.6], [28.2, 14.2], [30.6, 15.6], [28.4, 16.8]] as Pt[], d: 0.8 },
      { top: [[4.4, 17.6], [6.8, 16.4], [8.8, 17.4], [7, 18.4]] as Pt[], d: 0.8 },
    ]) {
      const side = chunk.top.map(([x, y]): Pt => [x, y + chunk.d]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = OUTLINE_W * 1.8;
      poly(ctx, side); ctx.stroke();
      poly(ctx, chunk.top); ctx.stroke();
      ctx.fillStyle = darken(ASPHALT, 0.45);
      for (let dy = chunk.d; dy > 0; dy -= 0.4) { poly(ctx, chunk.top.map(([x, y]): Pt => [x, y + dy])); ctx.fill(); }
      const xs = chunk.top.map(p => p[0]), ys = chunk.top.map(p => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      poly(ctx, chunk.top);
      ctx.fillStyle = lit(ctx, x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0, lighten(ASPHALT, 0.14), 0.22);
      ctx.fill();
    }

    // The local warning: a stick planted in the hole with a red rag tied on (a common
    // sight on hill roads). A tall, bright mark that reads at a glance on a phone.
    sticker(ctx, [
      { path: () => curve(ctx, [[27.4, 15.2], [27.9, 9], [28.5, 2.6]]), line: 1.3, color: linear(ctx, 27, 0, 29, 0, [[0, '#B88A5A'], [1, PALETTE.woodDark]]) },
      // Rag knotted round the top, two loose ends hanging
      { path: () => smoothShape(ctx, [[28.4, 4.4], [30.2, 6.2], [30.4, 9.4], [29.2, 8.6], [27.6, 5.6]], 0.5), fill: PALETTE.kulluRedDark, sep: true },
      {
        path: () => smoothShape(ctx, [[28.8, 3.4], [31.4, 4.4], [33.6, 6.8], [33.4, 8], [31.4, 6.8], [29, 5.4]], 0.5),
        fill: linear(ctx, 28, 3, 33, 8, [[0, '#F0625A'], [0.5, PALETTE.kulluRed], [1, PALETTE.kulluRedDark]]),
        sep: true,
      },
      {
        path: () => ellipse(ctx, 28.6, 4, 1.5, 1.2, -0.3),
        fill: radial(ctx, 28.2, 3.5, 0, 1.6, [[0, '#F47A70'], [1, PALETTE.kulluRed]]),
        sep: true,
      },
    ]);

    // Loose gravel kicked onto the road
    for (const [x, y, rr] of [[3.2, 18.4, 1.1], [8.2, 19.2, 0.7], [33.8, 18.9, 0.9], [37.6, 17.6, 0.7], [23.6, 19.3, 0.6]]) {
      circle(ctx, x, y, rr);
      ctx.fillStyle = linear(ctx, x, y - rr, x, y + rr, [[0, '#ABA5B2'], [1, '#5E5866']]);
      ctx.fill();
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 0.45;
      ctx.stroke();
    }
  },
};

// ═══════════════════════════════════════════
// MONKEY: a cheeky rhesus macaque sitting on the road with a stolen banana
// ═══════════════════════════════════════════

const FUR = '#8E7259';
const FUR_HIND = '#B57A45';
const BELLY = '#D2B890';
const FACE = '#E8A08C';

const monkey: ArtSpec = {
  key: 'monkey', w: 28, h: 36,
  draw(ctx) {
    contactShadow(ctx, 14, 34.6, 12, 1.7, 0.35);
    // Banana: held up by the stem in the right hand, peeled end at the chin, the peel
    // flaps hanging down (the classic banana silhouette reads even at phone size)
    const P0: Pt = [18.4, 27.4], P1: Pt = [13.2, 27.4], P2: Pt = [12.4, 17];
    const at = (t: number): Pt => [
      (1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0],
      (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1],
    ];
    const normal = (t: number): Pt => {
      const dx = 2 * (1 - t) * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]);
      const dy = 2 * (1 - t) * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]);
      const l = Math.hypot(dx, dy);
      return [-dy / l, dx / l];
    };
    const band = (t0: number, t1: number, width: (t: number) => number): Pt[] => {
      const a: Pt[] = [], b: Pt[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = t0 + (t1 - t0) * (i / 12);
        const [x, y] = at(t), [nx, ny] = normal(t), w = width(t) / 2;
        a.push([x + nx * w, y + ny * w]);
        b.unshift([x - nx * w, y - ny * w]);
      }
      return a.concat(b);
    };
    const SPLIT = 0.66;
    const peelW = (t: number): number => 1.1 + 2.5 * Math.sin(Math.min(1, t / SPLIT) * Math.PI * 0.6);
    const fruitW = (t: number): number => 0.3 + 2.5 * Math.sqrt(Math.max(0, Math.cos(((t - SPLIT) / (1 - SPLIT)) * Math.PI * 0.5)));
    const banana = (): Part[] => {
      const peel = band(0.02, SPLIT, peelW);
      const fruit = band(SPLIT - 0.05, 1, fruitW);
      const [ox, oy] = at(SPLIT), [nx, ny] = normal(SPLIT), hw = peelW(SPLIT) / 2 - 0.1;
      const A: Pt = [ox + nx * hw, oy + ny * hw], B: Pt = [ox - nx * hw, oy - ny * hw];
      const [L, R] = A[0] < B[0] ? [A, B] : [B, A];
      // Peel flaps hang from the opening, one each side
      const flapL: Pt[] = [[L[0] + 0.3, L[1] - 0.2], [L[0] - 1.6, L[1] + 1.4], [L[0] - 1.9, L[1] + 3.6], [L[0] + 0.6, L[1] + 1.8]];
      const flapR: Pt[] = [[R[0] - 0.4, R[1] - 0.2], [R[0] + 1.6, R[1] + 1.2], [R[0] + 2.2, R[1] + 3.4], [R[0] - 0.2, R[1] + 2]];
      const yellow = linear(ctx, 12, 19, 19, 28, [[0, '#FFEC8C'], [0.45, PALETTE.gold], [1, '#E8A21E']]);
      return [
        { path: () => smoothShape(ctx, fruit, 0.3), fill: linear(ctx, 11, 16, 15, 22, [[0, '#FFF8E2'], [1, '#EAD29C']]), sep: true },
        {
          path: () => smoothShape(ctx, peel, 0.3), fill: yellow, sep: true,
          detail: () => strokeLine(ctx, [0.2, 0.36, 0.5].map((t): Pt => [at(t)[0] - normal(t)[0] * 0.8, at(t)[1] - normal(t)[1] * 0.8]), 'rgba(255,255,255,0.8)', 0.7),
        },
        { path: () => smoothShape(ctx, flapR, 0.45), fill: darken(PALETTE.gold, 0.1), sep: true },
        { path: () => smoothShape(ctx, flapL, 0.45), fill: lighten(PALETTE.gold, 0.15), sep: true },
        { path: () => ellipse(ctx, P0[0] + 0.2, P0[1], 0.85, 0.75, -0.2), fill: '#5A3A1E', sep: true },
      ];
    };
    const head = (): void => smoothShape(ctx, [[14, 1.4], [19.4, 3.2], [21.4, 8.6], [20.2, 13.6], [14, 16.2], [7.8, 13.6], [6.6, 8.6], [8.6, 3.2]]);
    sticker(ctx, [
      // Tail curls up behind the right shoulder
      { path: () => curve(ctx, [[19.6, 30.4], [25, 28.6], [26.1, 21.4], [25.4, 15.8], [22.8, 13.6]]), line: 2.3, color: linear(ctx, 20, 30, 24, 13, [[0, darken(FUR, 0.25)], [1, FUR]]) },
      // Haunches (rhesus hindquarters run orange)
      { path: () => ellipse(ctx, 8.4, 29.4, 5.2, 4.7), fill: lit(ctx, 3, 25, 10, 9, FUR_HIND) },
      { path: () => ellipse(ctx, 19.6, 29.4, 5.2, 4.7), fill: lit(ctx, 14, 25, 11, 9, FUR_HIND) },
      { path: () => ellipse(ctx, 7.6, 33.6, 3.3, 1.6), fill: '#9C7566', sep: true },
      { path: () => ellipse(ctx, 20.4, 33.6, 3.3, 1.6), fill: '#9C7566', sep: true },
      // Torso with a pale belly
      {
        path: () => ellipse(ctx, 14, 22.4, 7.5, 8.7), fill: lit(ctx, 6.5, 13.7, 15, 17.4, FUR),
        detail: () => {
          ellipse(ctx, 14, 25.4, 4.6, 6);
          ctx.fillStyle = linear(ctx, 0, 19, 0, 31, [[0, lighten(BELLY, 0.2)], [1, darken(BELLY, 0.12)]]);
          ctx.fill();
        },
      },
      // Arms bend up to hold the banana
      { path: () => curve(ctx, [[8.4, 17.6], [6, 21.6], [7.4, 25.8]]), line: 3, color: lit(ctx, 6, 17, 6, 10, FUR), sep: true },
      { path: () => curve(ctx, [[19.6, 17.6], [22.6, 22.4], [19.4, 26.4]]), line: 3, color: lit(ctx, 16, 17, 6, 10, FUR), sep: true },
      // The stolen banana, half peeled, held across the belly
      ...banana(),
      { path: () => ellipse(ctx, 7.6, 26.2, 1.75, 1.5), fill: '#A9806A', sep: true },
      { path: () => ellipse(ctx, 18.6, 26.8, 1.8, 1.6), fill: '#A9806A', sep: true },
      // Ears (small and set back, as on a macaque), then the head
      {
        path: () => ellipse(ctx, 6.7, 9.8, 1.9, 2.4), fill: '#D38A7A',
        detail: () => { ellipse(ctx, 7, 10, 1, 1.4); ctx.fillStyle = '#B06A60'; ctx.fill(); },
      },
      {
        path: () => ellipse(ctx, 21.3, 9.8, 1.9, 2.4), fill: '#D38A7A',
        detail: () => { ellipse(ctx, 21, 10, 1, 1.4); ctx.fillStyle = '#B06A60'; ctx.fill(); },
      },
      {
        path: head, fill: lit(ctx, 6.6, 1.4, 14.8, 14.8, lighten(FUR, 0.08)), sep: true,
        detail: () => {
          // Bare pink face
          smoothShape(ctx, [[14, 4.6], [17.8, 5.2], [19.2, 8.8], [18, 12.6], [14, 15], [10, 12.6], [8.8, 8.8], [10.2, 5.2]]);
          ctx.fillStyle = linear(ctx, 0, 4.6, 0, 15, [[0, lighten(FACE, 0.1)], [1, darken(FACE, 0.12)]]);
          ctx.fill();
          // Pale cheek ruff
          ctx.fillStyle = 'rgba(235,220,196,0.55)';
          ellipse(ctx, 8.2, 12.4, 1.6, 2.4, 0.4); ctx.fill();
          ellipse(ctx, 19.8, 12.4, 1.6, 2.4, -0.4); ctx.fill();
          // Muzzle
          ellipse(ctx, 14, 12.4, 3.4, 2.3);
          ctx.fillStyle = lighten(FACE, 0.22);
          ctx.fill();
          // Brows: one cocked up, one pulled down, for mischief
          ctx.strokeStyle = '#8E4A40';
          ctx.lineWidth = 1.15;
          curve(ctx, [[9.6, 7.2], [11.4, 5.8], [13.2, 6.8]]); ctx.stroke();
          curve(ctx, [[14.8, 7.6], [16.6, 7], [18.4, 7.6]]); ctx.stroke();
          // Eyes slide sideways toward the runner: amber ring, dark pupil, glint
          for (const [ex, lid] of [[11.6, false], [16.4, true]] as Array<[number, boolean]>) {
            ellipse(ctx, ex, 9.3, 1.75, 1.6);
            ctx.fillStyle = '#FFF4E6';
            ctx.fill();
            circle(ctx, ex - 0.55, 9.4, 1.2);
            ctx.fillStyle = radial(ctx, ex - 0.55, 9.4, 0, 1.2, [[0, '#1E1420'], [0.5, '#3A2218'], [1, '#B8702E']]);
            ctx.fill();
            circle(ctx, ex - 0.95, 8.9, 0.42);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            if (lid) {
              // Smug half-closed lid on the far eye
              ctx.beginPath();
              ctx.ellipse(ex, 9.3, 1.95, 1.8, 0, Math.PI, Math.PI * 2);
              ctx.lineTo(ex + 1.95, 9.1);
              ctx.closePath();
              ctx.fillStyle = darken(FACE, 0.12);
              ctx.fill();
              strokeLine(ctx, [[ex - 1.9, 9.2], [ex + 1.9, 9]], '#6A3430', 0.55);
            }
          }
          // Nostrils and a lopsided smirk
          ctx.fillStyle = '#6A3430';
          circle(ctx, 13.3, 11.8, 0.38); ctx.fill();
          circle(ctx, 14.7, 11.8, 0.38); ctx.fill();
          ctx.strokeStyle = '#7A3A34';
          ctx.lineWidth = 0.7;
          curve(ctx, [[11.6, 12.9], [13.2, 14.1], [15.2, 13.8], [16.6, 12.8]]); ctx.stroke();
          // Swept-back crown fur
          sheen(ctx, 10.8, 3.9, 2.4, 1.1, -0.5, 0.35);
        },
      },
    ]);
  },
};

// ═══════════════════════════════════════════
// COW: an unbothered Pahari cow facing the runner, marigold garland round its neck
// ═══════════════════════════════════════════

const COW = '#F3EBDD';
const COW_PATCH = '#9A5B34';
const HORN = '#F0E4C8';

const cow: ArtSpec = {
  key: 'cow', w: 56, h: 40,
  draw(ctx) {
    contactShadow(ctx, 30, 39, 26, 1.9, 0.35);
    const garland: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      // Quadratic Bezier hanging round the neck
      const x = (1 - t) * (1 - t) * 13.4 + 2 * (1 - t) * t * 19.4 + t * t * 13.4;
      const y = (1 - t) * (1 - t) * 14.2 + 2 * (1 - t) * t * 19.8 + t * t * 27.2;
      garland.push([x, y]);
    }
    const flower = [PALETTE.marigold, PALETTE.saffron, PALETTE.marigold, PALETTE.kulluRed];
    // Short zebu horns: tapered crescents that curve outward, then up (long straight
    // horns read as donkey ears at phone size)
    const horn = (a: Pt, out: Pt, tip: Pt, inn: Pt, b: Pt) => (): void => {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo(out[0], out[1], tip[0], tip[1]);
      ctx.quadraticCurveTo(inn[0], inn[1], b[0], b[1]);
      ctx.closePath();
    };
    sticker(ctx, [
      // Tail with a dark tuft
      { path: () => curve(ctx, [[50.6, 13.4], [53.6, 17], [54, 24], [53.4, 29]]), line: 1.3, color: darken(COW, 0.2) },
      { path: () => ellipse(ctx, 53.4, 30.6, 1.7, 2.7), fill: lit(ctx, 51.7, 28, 3.4, 5.4, '#5A3A28') },
      // Far legs, in shade
      { path: () => smoothShape(ctx, [[17.8, 26], [22.8, 26], [22.2, 32], [21.8, 37.6], [18.8, 37.6], [18.4, 32]], 0.3), fill: darken(COW, 0.3) },
      { path: () => smoothShape(ctx, [[43.6, 26], [48.8, 26], [48.2, 32], [47.8, 37.6], [44.8, 37.6], [44.4, 32]], 0.3), fill: darken(COW, 0.3) },
      { path: () => roundRect(ctx, 18, 36.8, 4.6, 2.4, 0.9), fill: '#3B3040' },
      { path: () => roundRect(ctx, 44, 36.8, 4.6, 2.4, 0.9), fill: '#3B3040' },
      // Far horn sits behind the head, curving back
      { path: horn([12.8, 9], [15.8, 7.4], [14.6, 3.2], [13.2, 6.4], [10.4, 8]), fill: linear(ctx, 0, 9, 0, 3, [[0, darken(HORN, 0.2)], [0.6, darken(HORN, 0.28)], [1, '#5E4A3C']]) },
      // Body: zebu hump over the shoulders
      {
        path: () => smoothShape(ctx, [[13.4, 12.4], [16.4, 8.4], [19.6, 5.6], [23.8, 6.4], [27, 9.8], [34, 10.6], [42, 10], [48.6, 10.6], [51.8, 14.6], [51.6, 22], [49, 28.2], [42, 30.6], [30, 31.2], [20, 30.4], [14.6, 27.6], [11.6, 25.4], [10.6, 20], [11.2, 15]]),
        fill: lit(ctx, 10, 5.6, 42, 26, COW, 0.22),
        detail: () => {
          ctx.fillStyle = lit(ctx, 30, 10, 20, 14, COW_PATCH, 0.2);
          ellipse(ctx, 40.4, 17.6, 7.2, 5.4, 0.3); ctx.fill();
          ellipse(ctx, 28.6, 22.4, 4.4, 3.3, -0.25); ctx.fill();
          ellipse(ctx, 49.6, 12.6, 3.4, 2.6, 0.4); ctx.fill();
          // Cool shadow under the belly
          ellipse(ctx, 32, 31.4, 21, 5);
          ctx.fillStyle = 'rgba(70,58,120,0.2)';
          ctx.fill();
          strokeLine(ctx, [[17.6, 8.2], [20.2, 6.4], [23.4, 6.8], [26.6, 10.2], [34, 11.4], [42, 10.9]], 'rgba(255,255,255,0.85)', 0.9);
        },
      },
      // Dewlap: the soft fold hanging under the neck
      {
        path: () => smoothShape(ctx, [[10.4, 19.6], [13.4, 22.6], [15.4, 27.4], [17.6, 29.4], [14.6, 29.2], [11.4, 26.6], [9.4, 23]], 0.5),
        fill: linear(ctx, 10, 19, 16, 30, [[0, COW], [1, darken(COW, 0.16)]]),
      },
      // Near legs
      { path: () => smoothShape(ctx, [[14, 24.6], [20.2, 24.6], [19.6, 30.4], [19.2, 37.6], [15.8, 37.6], [15.2, 30.4]], 0.3), fill: linear(ctx, 14, 25, 20, 38, [[0, COW], [0.7, darken(COW, 0.08)], [1, darken(COW, 0.2)]]), sep: true },
      { path: () => smoothShape(ctx, [[39.6, 22.6], [47.2, 23.4], [46.6, 30.2], [45.8, 37.6], [42.4, 37.6], [42, 31.4], [40.6, 28]], 0.3), fill: linear(ctx, 40, 23, 47, 38, [[0, COW], [0.7, darken(COW, 0.08)], [1, darken(COW, 0.2)]]), sep: true },
      { path: () => roundRect(ctx, 15.2, 36.6, 4.2, 2.6, 0.9), fill: '#3B3040', sep: true },
      { path: () => roundRect(ctx, 41.8, 36.6, 4.2, 2.6, 0.9), fill: '#3B3040', sep: true },
      // Floppy ear sticks out sideways, behind the head
      {
        path: () => smoothShape(ctx, [[11.4, 10.2], [15.4, 10], [19, 12], [16.2, 13.8], [12, 13.2]], 0.55),
        fill: lit(ctx, 11.4, 10, 7.6, 3.8, lighten(COW_PATCH, 0.06)), sep: true,
        detail: () => { ellipse(ctx, 15.4, 11.9, 2.4, 0.8, 0.22); ctx.fillStyle = '#E0A090'; ctx.fill(); },
      },
      // Head: a broad, short cow face in profile, nose down
      {
        path: () => smoothShape(ctx, [[8.6, 7.2], [12, 8], [13.8, 11.2], [13.4, 16.2], [10.8, 20.8], [6.6, 24.8], [3.4, 25.8], [1, 23.8], [1, 20.4], [2.6, 14.6], [5, 9.4]]),
        fill: lit(ctx, 1, 7.2, 12.8, 18.6, COW_PATCH, 0.22),
        sep: true,
        detail: () => {
          // White blaze down the forehead
          smoothShape(ctx, [[6.4, 8.4], [8.2, 9], [6.6, 13.6], [4.6, 17], [3.6, 16.2], [4.8, 11.6]], 0.5);
          ctx.fillStyle = lighten(COW, 0.4);
          ctx.fill();
          // Pale soft muzzle
          ellipse(ctx, 3.4, 22.6, 3.4, 3.2);
          ctx.fillStyle = linear(ctx, 0, 19.4, 0, 25.8, [[0, '#F4D6C4'], [1, '#D9A894']]);
          ctx.fill();
          ellipse(ctx, 1.9, 21.8, 0.55, 0.75, 0.3);
          ctx.fillStyle = '#5A3A3A';
          ctx.fill();
          // Big, sleepy, unbothered eye
          ellipse(ctx, 8.4, 14.4, 1.75, 1.9);
          ctx.fillStyle = '#22182C';
          ctx.fill();
          circle(ctx, 7.8, 14.6, 0.55);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(8.4, 14.4, 2.15, 2.3, 0, Math.PI, Math.PI * 2);
          ctx.lineTo(10.6, 14);
          ctx.closePath();
          ctx.fillStyle = darken(COW_PATCH, 0.08);
          ctx.fill();
          strokeLine(ctx, [[6.2, 14.2], [8.4, 14.7], [10.6, 14.1]], INK, 0.75);
          sheen(ctx, 10.2, 9.6, 1.6, 0.7, -0.5, 0.35);
        },
      },
      // Near horn, curving forward and up from the poll
      {
        path: horn([6.4, 9.4], [3.6, 7.8], [4.6, 3.6], [6.2, 6.6], [9, 8]),
        fill: linear(ctx, 0, 9.4, 0, 3.6, [[0, HORN], [0.6, darken(HORN, 0.1)], [1, '#6E5A48']]),
        sep: true,
        detail: () => strokeLine(ctx, [[5.6, 8.2], [5, 6.4], [5, 5.2]], 'rgba(255,255,255,0.7)', 0.5),
      },
    ]);
    // Marigold garland
    for (let i = 0; i < garland.length; i++) {
      const [x, y] = garland[i];
      circle(ctx, x, y, 1.35);
      ctx.fillStyle = radial(ctx, x - 0.4, y - 0.4, 0, 1.6, [[0, lighten(flower[i % 4], 0.35)], [1, flower[i % 4]]]);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.5;
      ctx.stroke();
      circle(ctx, x + 0.2, y + 0.2, 0.4);
      ctx.fillStyle = darken(flower[i % 4], 0.35);
      ctx.fill();
    }
  },
};

// ═══════════════════════════════════════════
// YAK: big, shaggy and grumpy, from the high Spiti / Lahaul road; red woollen ear tassel
// ═══════════════════════════════════════════

const YAK = '#3C2D31';
const YAK_HORN = '#EDE2C8';

const yak: ArtSpec = {
  key: 'yak', w: 64, h: 44,
  draw(ctx) {
    contactShadow(ctx, 34, 43.1, 28, 2, 0.4);
    const hoof = '#2A2230';
    const coat = lit(ctx, 10, 5, 52, 34, YAK, 0.2);
    sticker(ctx, [
      // Bushy tail
      { path: () => curve(ctx, [[59.4, 12], [61.4, 16], [61.4, 22]]), line: 2.2, color: YAK },
      { path: () => smoothShape(ctx, [[59.8, 20], [62.4, 21.6], [62.8, 29.4], [61.6, 34.6], [59.6, 30.4]]), fill: lit(ctx, 59.6, 20, 3.4, 15, YAK, 0.18) },
      // Stocky legs under the skirt of hair
      { path: () => roundRect(ctx, 22, 32, 4.8, 10.6, 2), fill: darken(YAK, 0.3) },
      { path: () => roundRect(ctx, 50, 32, 4.8, 10.6, 2), fill: darken(YAK, 0.3) },
      { path: () => roundRect(ctx, 15.6, 32, 5.4, 11, 2), fill: lit(ctx, 15.6, 32, 5.4, 11, YAK) },
      { path: () => roundRect(ctx, 43.6, 32, 5.4, 11, 2), fill: lit(ctx, 43.6, 32, 5.4, 11, YAK) },
      { path: () => roundRect(ctx, 15.4, 41, 5.8, 2.6, 1), fill: hoof, sep: true },
      { path: () => roundRect(ctx, 43.4, 41, 5.8, 2.6, 1), fill: hoof, sep: true },
      // Far horn behind the head
      { path: () => curve(ctx, [[13.2, 14.6], [16.6, 10.8], [17, 6], [14.8, 2.6]]), line: 2, color: linear(ctx, 0, 15, 0, 2.6, [[0, darken(YAK_HORN, 0.25)], [0.7, darken(YAK_HORN, 0.3)], [1, '#4A3A30']]) },
      // Body: shoulder hump, long fringe of hair almost to the ground
      {
        path: () => smoothShape(ctx, [
          [13.6, 14], [17, 8], [22, 5.2], [27.4, 5.8], [32, 8.4], [44, 9], [52, 9.4], [58.6, 12], [60.8, 18], [60.4, 26], [59, 33],
          [56.6, 37.6], [55, 35], [52.6, 38.8], [50.4, 35.2], [47.6, 39], [45, 35.4], [41.6, 38.6], [38.6, 35.2], [35.4, 38.4],
          [32.4, 35], [29, 38.6], [26.4, 35.2], [23.4, 39], [21, 35.4], [18.2, 38.6], [15.6, 35.2], [13, 36.6], [11.6, 30], [11.2, 22],
        ]),
        fill: coat,
        detail: () => {
          // Hair strands: warm light ones up top, dark ones in the skirt
          const r = seeded(23);
          ctx.lineWidth = 0.7;
          for (let i = 0; i < 26; i++) {
            const x = 14 + r() * 44, y = 11 + r() * 24;
            const len = 3.5 + r() * 4;
            ctx.strokeStyle = y < 22 ? 'rgba(150,118,96,0.38)' : 'rgba(18,10,24,0.4)';
            curve(ctx, [[x, y], [x + 0.5, y + len * 0.5], [x - 0.6, y + len]]);
            ctx.stroke();
          }
          ellipse(ctx, 36, 38, 26, 6);
          ctx.fillStyle = 'rgba(20,12,30,0.35)';
          ctx.fill();
          // Warm light along the hump and back keeps the dark coat from sinking into
          // dark scenery
          strokeLine(ctx, [[15.4, 10.4], [18.4, 6.6], [22.4, 4.6], [27.8, 5.2], [32.2, 8], [44, 8.6], [52, 9], [58.8, 11.8], [60.8, 16]], 'rgba(196,156,124,0.5)', 2.2);
          for (const [x, y] of [[19, 7.4], [22.6, 6], [26.4, 6.4], [30, 8.2], [34.4, 9.6], [39, 9.8], [43.6, 10.1]]) {
            strokeLine(ctx, [[x - 1.6, y + 0.7], [x, y], [x + 1.4, y + 1.6]], 'rgba(214,176,140,0.42)', 0.8);
          }
        },
      },
      // Head held low
      {
        path: () => smoothShape(ctx, [[9.6, 12.4], [15, 13.4], [17, 19], [15.6, 26.4], [11, 31.6], [5.6, 33], [1.6, 30.8], [1.2, 25.2], [3.4, 18.4], [6, 13.8]]),
        fill: lit(ctx, 1.2, 12.4, 16, 20.6, lighten(YAK, 0.06), 0.2),
        sep: true,
        detail: () => {
          // Grey-brown muzzle
          ellipse(ctx, 4.4, 29.2, 4, 3.6);
          ctx.fillStyle = linear(ctx, 0, 25.6, 0, 33, [[0, '#8A7670'], [1, '#5E4E4E']]);
          ctx.fill();
          circle(ctx, 2.5, 28.6, 0.6);
          ctx.fillStyle = '#1E1624';
          ctx.fill();
          // Eye glaring out under the fringe
          ellipse(ctx, 8.4, 21.9, 1.6, 1.45);
          ctx.fillStyle = radial(ctx, 8.4, 21.9, 0, 1.6, [[0, '#1E1420'], [0.42, '#3A2010'], [1, '#F0A838']]);
          ctx.fill();
          circle(ctx, 7.8, 21.4, 0.5);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          // Shaggy fringe over the forehead, low over the eye
          smoothShape(ctx, [[5.4, 13.4], [12, 12.6], [16.8, 16], [15.6, 19.8], [13.6, 18.2], [11.8, 21], [10, 18.8], [7, 20.6], [6.4, 18.2], [4, 19.2]]);
          ctx.fillStyle = lit(ctx, 4, 12.6, 13, 8.4, lighten(YAK, 0.14), 0.25);
          ctx.fill();
          ctx.strokeStyle = 'rgba(18,10,24,0.6)';
          ctx.lineWidth = 0.6;
          ctx.stroke();
          sheen(ctx, 7.6, 14.6, 2.4, 0.9, -0.3, 0.3);
        },
      },
      // Ear with a red woollen tassel
      { path: () => smoothShape(ctx, [[13.4, 17.4], [18, 16.6], [19.4, 18.2], [17.2, 19.8], [13.6, 19.6]]), fill: lit(ctx, 13, 16.6, 6.4, 3.2, lighten(YAK, 0.08)), sep: true },
      { path: () => curve(ctx, [[18.6, 18.6], [18.8, 20.4]]), line: 0.6, color: PALETTE.kulluRedDark, noOutline: true },
      {
        path: () => circle(ctx, 19, 21.8, 1.6), fill: radial(ctx, 18.5, 21.3, 0, 1.9, [[0, '#F06A5A'], [1, PALETTE.kulluRed]]), sep: true,
      },
      { path: () => smoothShape(ctx, [[17.8, 22.6], [20.2, 22.6], [20, 25.2], [19, 25.8], [18, 25.2]]), fill: PALETTE.kulluRed, sep: true },
      // Near horn
      { path: () => curve(ctx, [[7.4, 15], [3.2, 12], [1.8, 7], [3.8, 2.4]]), line: 2.3, color: linear(ctx, 0, 15, 0, 2.4, [[0, YAK_HORN], [0.65, darken(YAK_HORN, 0.12)], [1, '#4A3A30']]), sep: true },
    ]);
  },
};

// ═══════════════════════════════════════════
// LANDSLIDE: a pile of slate-blue boulders on a spill of fresh earth, dust still settling
// ═══════════════════════════════════════════

const landslide: ArtSpec = {
  key: 'landslide', w: 44, h: 28,
  draw(ctx) {
    contactShadow(ctx, 22, 27.2, 22, 1.6, 0.35);
    // Dust puffs either side
    for (const [x, y, rr] of [[2.6, 23.4, 2.6], [5.4, 21.4, 2], [41.6, 23.8, 2.4], [39.4, 21.8, 1.8]]) {
      circle(ctx, x, y, rr);
      ctx.fillStyle = 'rgba(214,190,152,0.4)';
      ctx.fill();
    }
    const rock = (cx: number, cy: number, r: number, seed: number, base: string): Part => {
      const pts = blob(cx, cy, r, r * 0.86, 7, 0.26, seed, 0.3);
      const j = seeded(seed + 100);
      // Ridge where the lit top plane meets the front and shaded side planes
      const rx = cx + r * (0.05 + j() * 0.3), ry = cy - r * (0.2 + j() * 0.25);
      return {
        path: () => smoothShape(ctx, pts, 0.16),
        fill: lit(ctx, cx - r, cy - r, r * 2, r * 2, base, 0.3),
        sep: true,
        detail: () => {
          poly(ctx, [[cx - r * 1.3, cy - r * 0.05], [rx, ry], [cx + r * 1.3, cy - r * 0.8], [cx + r * 1.3, cy - r * 1.3], [cx - r * 1.3, cy - r * 1.3]]);
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fill();
          poly(ctx, [[rx, ry], [cx + r * 0.45, cy + r * 1.3], [cx + r * 1.3, cy + r * 1.3], [cx + r * 1.3, cy - r * 0.8]]);
          ctx.fillStyle = 'rgba(30,20,50,0.22)';
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(cx, cy, r * 0.8, r * 0.7, 0, Math.PI * 1.08, Math.PI * 1.42);
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 0.7;
          ctx.stroke();
        },
      };
    };
    // Deodar branch torn off the slope, sticking out behind the pile
    strokeLine(ctx, [[30, 10], [36.4, 4.4], [40.6, 2.6]], PALETTE.woodDark, 1.4);
    for (const [x, y, a] of [[33.4, 6.4, -0.5], [36.4, 4.2, -0.3], [39.4, 2.8, -0.2], [35, 5.8, 0.9], [38.2, 3.6, 0.8]]) {
      ellipse(ctx, x, y, 2.2, 1.1, a);
      ctx.fillStyle = lit(ctx, x - 2, y - 1, 4, 2, PALETTE.pine, 0.3);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
    sticker(ctx, [
      // Spill of earth
      {
        path: () => smoothShape(ctx, [[1.6, 27], [3.8, 22.6], [10, 20.4], [22, 19.4], [34, 20.2], [40.4, 22.6], [42.4, 27]], 0.4),
        fill: lit(ctx, 1, 19.4, 42, 8.2, '#86603F', 0.2),
      },
      rock(31, 8.6, 5.4, 5, '#657189'),
      rock(19.8, 7.6, 6.4, 8, '#7F8A9C'),
      rock(9.8, 16.6, 8, 2, '#6E7B8F'),
      rock(35.4, 17.2, 8.4, 9, PALETTE.slate),
      rock(22.6, 17.8, 10.4, 4, '#76839A'),
      rock(5.8, 24.2, 3.4, 12, '#8E847C'),
      rock(16.2, 25.2, 2.3, 14, '#958A80'),
      rock(39.4, 24.6, 3.1, 17, '#7C8189'),
    ]);
    // Loose pebbles
    for (const [x, y, rr] of [[12.2, 26.4, 0.8], [26.4, 26.6, 0.9], [33.4, 26.2, 0.7], [20.6, 27, 0.6]]) {
      circle(ctx, x, y, rr);
      ctx.fillStyle = '#9AA3B2';
      ctx.fill();
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }
  },
};

// ═══════════════════════════════════════════
// TEMPLE BELL: a brass ghanti hanging on a red thread, a red cloth tied at its crown
// ═══════════════════════════════════════════

const templeBell: ArtSpec = {
  key: 'temple-bell', w: 24, h: 24,
  draw(ctx) {
    const brass = linear(ctx, 1, 0, 23, 0, [[0, '#7A4C12'], [0.16, '#E8B54A'], [0.3, '#FFF1B8'], [0.42, '#F0BE4C'], [0.72, '#B57B20'], [1, '#6A4210']]);
    const bellBody = (): void => {
      ctx.beginPath();
      ctx.moveTo(12, 5.6);
      ctx.bezierCurveTo(15.6, 5.6, 17.2, 7.4, 17.6, 10.6);
      ctx.bezierCurveTo(18, 14, 18.8, 16.4, 21.6, 18.4);
      ctx.lineTo(2.4, 18.4);
      ctx.bezierCurveTo(5.2, 16.4, 6, 14, 6.4, 10.6);
      ctx.bezierCurveTo(6.8, 7.4, 8.4, 5.6, 12, 5.6);
      ctx.closePath();
    };
    sticker(ctx, [
      // Red thread it hangs from, running off the top of the box
      { path: () => curve(ctx, [[12, -1], [12, 4.4]]), line: 1.5, color: PALETTE.kulluRedDark },
      // Crown loop
      { path: () => ellipse(ctx, 12, 4.6, 1.9, 1.5), line: 1, color: '#C99532' },
      // Clapper hangs just below the lip
      { path: () => curve(ctx, [[12, 18], [12, 21.4]]), line: 0.9, color: '#7A5A30' },
      { path: () => circle(ctx, 12, 22.2, 1.55), fill: radial(ctx, 11.4, 21.6, 0, 1.9, [[0, '#E8C878'], [1, '#8A6224']]) },
      {
        path: bellBody, fill: brass,
        detail: () => {
          // Cast ridges wrap round the bell
          for (const y of [9.8, 14]) {
            curve(ctx, [[3, y], [12, y + 1.3], [21, y]]);
            ctx.strokeStyle = 'rgba(90,52,10,0.7)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
            curve(ctx, [[3, y + 0.8], [12, y + 2.1], [21, y + 0.8]]);
            ctx.strokeStyle = 'rgba(255,240,190,0.55)';
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
          // Red cloth tied round the crown
          ctx.beginPath();
          ctx.moveTo(7.8, 7);
          ctx.quadraticCurveTo(12, 8.6, 16.2, 7);
          ctx.lineTo(16.8, 8.4);
          ctx.quadraticCurveTo(12, 10.2, 7.2, 8.4);
          ctx.closePath();
          ctx.fillStyle = linear(ctx, 7, 0, 17, 0, [[0, '#E24A40'], [1, PALETTE.kulluRedDark]]);
          ctx.fill();
          strokeLine(ctx, [[7.6, 8.9], [12, 10.5], [16.6, 8.9]], PALETTE.gold, 0.4);
          // The crisp gleam
          strokeLine(ctx, [[8.8, 8.4], [8.2, 12], [7.6, 15.6]], 'rgba(255,255,255,0.8)', 0.9);
        },
      },
      // Flared lip
      {
        path: () => roundRect(ctx, 0.6, 17.8, 22.8, 3.2, 1.6),
        fill: linear(ctx, 0.6, 0, 23.4, 0, [[0, '#7A4C12'], [0.2, '#F4CC66'], [0.34, '#FFF4C8'], [0.5, '#E2AC40'], [1, '#6A4210']]),
        sep: true,
        detail: () => strokeLine(ctx, [[2, 20.4], [22, 20.4]], 'rgba(80,46,8,0.45)', 0.6),
      },
    ]);
  },
};

// ═══════════════════════════════════════════
// HRTC BUS: the state bus, cream with the green livery band, nose to the left because it
// drives at the runner. Chrome, a driver in a topi and luggage piled on the roof rack.
// ═══════════════════════════════════════════

const BUS_CREAM = '#F2E8D0';
const BUS_GREEN = '#1E7A3C';
const CHROME: Array<[number, string]> = [[0, '#FFFFFF'], [0.35, '#D8DEE6'], [0.6, '#8D96A3'], [1, '#C9D0DA']];

const hrtcBus: ArtSpec = {
  key: 'hrtc-bus', w: 56, h: 40,
  draw(ctx) {
    contactShadow(ctx, 28.5, 39.3, 27.5, 1.8, 0.4);
    // Dust kicked up behind the rear wheel: it is coming at you, fast
    for (const [x, y, rr, a] of [[49.6, 36.4, 2.2, 0.5], [53.2, 35.6, 1.8, 0.42], [54.6, 38.2, 1.2, 0.36]]) {
      circle(ctx, x, y, rr);
      ctx.fillStyle = radial(ctx, x - rr * 0.3, y - rr * 0.4, 0, rr, [[0, `rgba(240,226,200,${a})`], [1, `rgba(200,176,140,${a * 0.6})`]]);
      ctx.fill();
    }
    const bodyPath = (): void => {
      ctx.beginPath();
      ctx.moveTo(4.6, 8.6);
      ctx.lineTo(53.2, 8.6);
      ctx.quadraticCurveTo(54.8, 8.6, 54.8, 10.2);
      ctx.lineTo(54.8, 32.4);
      ctx.quadraticCurveTo(54.8, 33.8, 53.4, 33.8);
      ctx.lineTo(2.6, 33.8);
      ctx.quadraticCurveTo(1.2, 33.8, 1.2, 32.4);
      ctx.lineTo(1.4, 13.6);
      ctx.quadraticCurveTo(1.8, 8.6, 4.6, 8.6);
      ctx.closePath();
    };
    const wheel = (cx: number): Part => ({
      path: () => circle(ctx, cx, 35.2, 4.4),
      fill: radial(ctx, cx - 1, 34.2, 0, 4.6, [[0, '#4A4252'], [1, '#1E1A26']]),
      detail: () => {
        circle(ctx, cx, 35.2, 2.1);
        ctx.fillStyle = linear(ctx, cx - 2, 33, cx + 2, 37.4, CHROME);
        ctx.fill();
        ctx.strokeStyle = INK_SOFT;
        ctx.lineWidth = 0.5;
        ctx.stroke();
        circle(ctx, cx, 35.2, 0.7);
        ctx.fillStyle = '#5A6270';
        ctx.fill();
      },
    });

    // Luggage on the roof, behind the rack rail
    sticker(ctx, [
      { path: () => roundRect(ctx, 9.8, 2, 8.6, 5, 0.7), fill: lit(ctx, 9.8, 2, 8.6, 5, PALETTE.kulluRed) },
      { path: () => smoothShape(ctx, [[20, 7], [20.4, 2.4], [25, 0.9], [30.4, 2], [31.4, 7]], 0.4), fill: lit(ctx, 20, 0.9, 11.4, 6, '#3E6FB8') },
      { path: () => smoothShape(ctx, [[33.4, 7], [34.2, 3], [38.8, 1.9], [43.2, 3.4], [43.4, 7]], 0.45), fill: lit(ctx, 33.4, 1.9, 10, 5, '#C9A46A') },
      { path: () => roundRect(ctx, 44.8, 3.4, 5.8, 3.6, 1.6), fill: lit(ctx, 44.8, 3.4, 5.8, 3.6, PALETTE.saffron) },
    ]);
    // Trunk lid, latch, tarp ropes, sack tie, bedroll stripes
    strokeLine(ctx, [[10.2, 3.8], [18, 3.8]], 'rgba(60,10,20,0.5)', 0.5);
    roundRect(ctx, 13.4, 3.4, 1.6, 1.3, 0.3);
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();
    for (const x of [23.4, 27.6]) strokeLine(ctx, [[x, 1.3], [x + 0.4, 7]], 'rgba(240,230,200,0.85)', 0.5);
    strokeLine(ctx, [[38.6, 2], [38.8, 7]], 'rgba(110,80,40,0.7)', 0.5);
    for (const x of [46.6, 48.8]) strokeLine(ctx, [[x, 3.5], [x, 6.9]], 'rgba(255,230,150,0.8)', 0.6);

    sticker(ctx, [
      wheel(9.6),
      wheel(43.6),
      {
        path: bodyPath,
        fill: linear(ctx, 0, 8.6, 0, 34, [[0, '#FFFBEF'], [0.3, BUS_CREAM], [1, darken(BUS_CREAM, 0.15)]]),
        detail: () => {
          // Green livery band with a marigold pinstripe
          ctx.fillStyle = linear(ctx, 0, 23.4, 0, 34, [[0, lighten(BUS_GREEN, 0.15)], [0.6, BUS_GREEN], [1, darken(BUS_GREEN, 0.35)]]);
          ctx.fillRect(0, 23.6, 56, 11);
          ctx.fillStyle = PALETTE.marigold;
          ctx.fillRect(0, 22.6, 56, 0.9);
          // Chrome rub rail
          strokeLine(ctx, [[1, 31.2], [55, 31.2]], 'rgba(220,230,240,0.55)', 0.5);
          // Wheel arches
          for (const cx of [9.6, 43.6]) {
            circle(ctx, cx, 34.6, 5.6);
            ctx.fillStyle = '#1E1A26';
            ctx.fill();
          }
          // HRTC lettering on the band
          ctx.fillStyle = '#FFF6DC';
          ctx.font = 'bold 4.6px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('HRTC', 27, 28.2);
          // Rear lamp
          roundRect(ctx, 53.6, 26, 1.2, 3, 0.4);
          ctx.fillStyle = '#E2322C';
          ctx.fill();
          // Crisp light along the roof edge
          strokeLine(ctx, [[5, 9.4], [53, 9.4]], 'rgba(255,255,255,0.9)', 0.7);
        },
      },
      // Green roof cap
      { path: () => roundRect(ctx, 3.4, 6.6, 50.4, 3, 1.4), fill: linear(ctx, 0, 6.6, 0, 9.6, [[0, lighten(BUS_GREEN, 0.25)], [1, darken(BUS_GREEN, 0.15)]]), sep: true },
      // Chrome front bumper
      { path: () => roundRect(ctx, 0.4, 30.2, 4.6, 3.4, 1.1), fill: linear(ctx, 0, 30.2, 0, 33.6, CHROME), sep: true },
    ]);

    // Roof rack rail and posts
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = '#3A3444';
    for (const x of [8.4, 19.2, 32.4, 44, 51.4]) {
      curve(ctx, [[x, 4.6], [x, 6.8]]);
      ctx.stroke();
    }
    strokeLine(ctx, [[7.6, 4.6], [52, 4.6]], '#3A3444', 0.9);
    strokeLine(ctx, [[7.6, 4.3], [52, 4.3]], 'rgba(255,255,255,0.5)', 0.35);

    // Windows: driver's, the door, then the passenger row
    const glass = (x: number, y: number, w: number, h: number): CanvasGradient =>
      linear(ctx, x, y, x + w * 0.4, y + h, [[0, '#C8E6F8'], [0.45, '#6FA6D2'], [1, '#335E8E']]);
    const pane = (x: number, y: number, w: number, h: number, r: number, inside?: () => void): void => {
      roundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = glass(x, y, w, h);
      ctx.fill();
      ctx.save();
      roundRect(ctx, x, y, w, h, r);
      ctx.clip();
      inside?.();
      // Diagonal reflection
      poly(ctx, [[x + w * 0.15, y + h], [x + w * 0.55, y], [x + w * 0.8, y], [x + w * 0.4, y + h]]);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
      ctx.restore();
      roundRect(ctx, x, y, w, h, r);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    };
    const passenger = (x: number, y: number, cap?: string): void => {
      circle(ctx, x, y, 1.7);
      ctx.fillStyle = '#3A3046';
      ctx.fill();
      ellipse(ctx, x, y + 3.6, 2.6, 2.4);
      ctx.fill();
      if (cap) {
        roundRect(ctx, x - 1.8, y - 2.4, 3.6, 1.6, 0.6);
        ctx.fillStyle = cap;
        ctx.fill();
        ctx.fillStyle = PALETTE.gold;
        ctx.fillRect(x - 1.8, y - 1.2, 3.6, 0.45);
      }
    };
    // Driver's window with the driver in a Kullu topi
    const driverWindow = (): void => {
      ctx.beginPath();
      ctx.moveTo(2.4, 21.6);
      ctx.lineTo(2.6, 14);
      ctx.quadraticCurveTo(2.9, 11.2, 5.4, 11.2);
      ctx.lineTo(11.2, 11.2);
      ctx.lineTo(11.2, 21.6);
      ctx.closePath();
    };
    driverWindow();
    ctx.fillStyle = glass(2.4, 11.2, 8.8, 10.4);
    ctx.fill();
    ctx.save();
    ctx.clip();
    passenger(7.6, 17.4, PALETTE.kulluRed);
    poly(ctx, [[3.6, 21.6], [7.4, 11.2], [9.4, 11.2], [5.6, 21.6]]);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();
    ctx.restore();
    driverWindow();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    // Door behind the front wheel
    roundRect(ctx, 15, 11.2, 5.8, 21.4, 0.6);
    ctx.fillStyle = 'rgba(40,30,60,0.08)';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    pane(15.8, 12, 4.2, 9.4, 0.6);
    roundRect(ctx, 16.2, 25.6, 1.6, 0.7, 0.3);
    ctx.fillStyle = '#E8EDF3';
    ctx.fill();
    // Passenger windows, sliding halves, a few heads looking out
    const heads: Record<number, string | undefined> = { 1: undefined, 3: PALETTE.kulluRed };
    for (let i = 0; i < 5; i++) {
      const x = 22.2 + i * 6.35;
      pane(x, 12, 5.6, 9.2, 0.7, i in heads ? () => passenger(x + 2.8, 18, heads[i]) : undefined);
      strokeLine(ctx, [[x + 2.8, 12.2], [x + 2.8, 21]], 'rgba(40,30,60,0.45)', 0.45);
    }
    // Route board above the driver
    roundRect(ctx, 4.2, 9.4, 7, 1.6, 0.5);
    ctx.fillStyle = '#241C2E';
    ctx.fill();
    ctx.fillStyle = PALETTE.marigold;
    for (let i = 0; i < 4; i++) ctx.fillRect(5 + i * 1.5, 9.95, 1, 0.5);
    // Wing mirror on its arm
    strokeLine(ctx, [[3, 12.4], [0.9, 12.8], [0.9, 14]], '#3A3444', 0.6);
    ellipse(ctx, 1.1, 15.4, 0.85, 1.7);
    ctx.fillStyle = linear(ctx, 0, 13.7, 0, 17, CHROME);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.5;
    ctx.stroke();
    // Headlamp with a warm glow, indicator above it
    circle(ctx, 2.8, 27.2, 3.6);
    ctx.fillStyle = radial(ctx, 2.8, 27.2, 0, 3.6, [[0, 'rgba(255,236,160,0.6)'], [1, 'rgba(255,236,160,0)']]);
    ctx.fill();
    circle(ctx, 2.8, 27.2, 1.5);
    ctx.fillStyle = radial(ctx, 2.4, 26.8, 0, 1.6, [[0, '#FFFFFF'], [0.5, '#FFF1B0'], [1, '#E8B840']]);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    circle(ctx, 2.6, 24.2, 0.7);
    ctx.fillStyle = PALETTE.saffron;
    ctx.fill();
  },
};

// ═══════════════════════════════════════════
// CAIRN: stacked stones with a string of prayer flags, the best-distance marker.
// Shown at half its texture size (20x28), so the outline and details are doubled.
// ═══════════════════════════════════════════

const cairn: ArtSpec = {
  key: 'cairn', w: 40, h: 56,
  draw(ctx) {
    const OW = 1.6;
    contactShadow(ctx, 20, 54.4, 18, 2.2, 0.4);
    // Prayer flags strung from the pole: blue, white, red, green, yellow, in order
    const left = (x: number): number => { const t = (20 - x) / 17; return 6 + t * 9 - Math.sin(t * Math.PI) * -2.6; };
    const right = (x: number): number => { const t = (x - 20) / 17; return 6 + t * 9 - Math.sin(t * Math.PI) * -2.6; };
    const flags: Array<[number, (x: number) => number, string]> = [
      [4.6, left, '#2F6BD0'], [9.6, left, '#F4F1E8'], [14.6, left, '#D23A34'],
      [21.6, right, '#2E9E4E'], [26.6, right, '#F4C430'], [31.6, right, '#2F6BD0'],
    ];
    ctx.strokeStyle = '#5A4430';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let x = 3; x <= 20; x += 1) (x === 3 ? ctx.moveTo(x, left(x)) : ctx.lineTo(x, left(x)));
    for (let x = 20; x <= 37; x += 1) ctx.lineTo(x, right(x));
    ctx.stroke();
    for (const [x, f, color] of flags) {
      const x2 = x + 4.2;
      const q: Pt[] = [[x, f(x)], [x2, f(x2)], [x2 + 0.8, f(x2) + 5.6], [x + 0.8, f(x) + 5.6]];
      poly(ctx, q);
      ctx.fillStyle = linear(ctx, x, f(x), x2, f(x) + 5.6, [[0, lighten(color, 0.18)], [1, darken(color, 0.12)]]);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    const stone = (cx: number, cy: number, rx: number, ry: number, seed: number, base: string, rot = 0): Part => {
      const pts = blob(cx, cy, rx, ry, 9, 0.12, seed, rot);
      return {
        path: () => smoothShape(ctx, pts, 0.5),
        fill: lit(ctx, cx - rx, cy - ry, rx * 2, ry * 2, base, 0.3),
        sep: true,
        detail: () => {
          ellipse(ctx, cx + rx * 0.2, cy + ry * 0.8, rx, ry * 0.5);
          ctx.fillStyle = 'rgba(30,20,50,0.18)';
          ctx.fill();
          sheen(ctx, cx - rx * 0.35, cy - ry * 0.45, rx * 0.4, ry * 0.22, -0.15, 0.45);
        },
      };
    };
    sticker(ctx, [
      // Pole planted in the pile, with a small finial
      { path: () => curve(ctx, [[20, 46], [20, 3.4]]), line: 2.4, color: linear(ctx, 18.8, 0, 21.2, 0, [[0, '#A87A4E'], [1, PALETTE.woodDark]]) },
      { path: () => circle(ctx, 20, 2.6, 1.7), fill: radial(ctx, 19.4, 2, 0, 2, [[0, '#FFE58A'], [1, '#C9922A']]) },
      stone(20, 48.6, 15.6, 6.4, 3, '#6F7C8F'),
      stone(19, 39.6, 11.6, 5.2, 6, '#A08F7C', 0.2),
      stone(20.8, 32.2, 8.6, 4.2, 9, PALETTE.slate),
      // White quartz on top, as on Spiti cairns
      stone(19.8, 26.4, 5.2, 3.3, 11, '#EEF0F4'),
    ], OW);
  },
};

// ═══════════════════════════════════════════
// TOPI: the runner's dropped Kullu cap (same colours as the default runner's: red crown,
// marigold band with red and green diamonds), lying a little tilted
// ═══════════════════════════════════════════

const topi: ArtSpec = {
  key: 'topi', w: 24, h: 16,
  draw(ctx) {
    ctx.save();
    ctx.translate(12, 8.4);
    ctx.rotate(-0.1);
    const RX_TOP = 8.6, RX_BOT = 9.4, Y_TOP = -3.6, Y_BOT = 3.4, RY = 2.6;
    const side = (): void => {
      ctx.beginPath();
      ctx.ellipse(0, Y_BOT, RX_BOT, RY, 0, Math.PI, 0, true);
      ctx.lineTo(RX_TOP, Y_TOP);
      ctx.ellipse(0, Y_TOP, RX_TOP, RY, 0, 0, Math.PI, true);
      ctx.closePath();
    };
    const bandTop = -0.4;
    sticker(ctx, [
      {
        path: side,
        fill: linear(ctx, -RX_BOT, 0, RX_BOT, 0, [[0, '#8E1F2A'], [0.22, '#F0625A'], [0.42, '#C8323A'], [1, '#6E1622']]),
        detail: () => {
          // The patterned front band (patti): diamonds between gold borders
          ctx.beginPath();
          ctx.ellipse(0, Y_BOT, RX_BOT, RY, 0, Math.PI, 0, true);
          ctx.lineTo(RX_BOT, bandTop);
          ctx.ellipse(0, bandTop, RX_BOT - 0.3, RY, 0, 0, Math.PI, false);
          ctx.closePath();
          ctx.fillStyle = linear(ctx, 0, bandTop - 1, 0, Y_BOT + RY, [[0, '#FFE27A'], [1, '#E8961E']]);
          ctx.fill();
          const colors = [PALETTE.kulluRed, '#2F7D3A'];
          for (let i = 0; i < 7; i++) {
            const x = -7.8 + i * 2.6;
            const k = Math.sqrt(Math.max(0, 1 - (x / RX_BOT) ** 2));
            const y = (bandTop + Y_BOT) / 2 + RY * k;
            poly(ctx, [[x, y - 1.5], [x + 1.15, y], [x, y + 1.5], [x - 1.15, y]]);
            ctx.fillStyle = colors[i % colors.length];
            ctx.fill();
          }
          ctx.strokeStyle = PALETTE.kulluRedDark;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.ellipse(0, bandTop, RX_BOT - 0.3, RY, 0, 0, Math.PI, false);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(0, Y_BOT - 0.3, RX_BOT, RY, 0, 0, Math.PI, false);
          ctx.stroke();
          // Shade the far right of the cylinder
          ctx.fillStyle = linear(ctx, -RX_BOT, 0, RX_BOT, 0, [[0, 'rgba(38,28,54,0)'], [0.7, 'rgba(38,28,54,0)'], [1, 'rgba(38,28,54,0.35)']]);
          ctx.fillRect(-RX_BOT, -8, RX_BOT * 2, 16);
          strokeLine(ctx, [[-6.2, -2.4], [-6.6, 0.4]], 'rgba(255,255,255,0.55)', 0.8);
        },
      },
      {
        path: () => ellipse(ctx, 0, Y_TOP, RX_TOP, RY),
        fill: linear(ctx, -RX_TOP, Y_TOP - RY, RX_TOP * 0.5, Y_TOP + RY, [[0, '#F0625A'], [0.6, '#C8323A'], [1, '#8E1F2A']]),
        detail: () => {
          ctx.beginPath();
          ctx.ellipse(0, Y_TOP, RX_TOP - 1.4, RY - 0.8, 0, Math.PI * 1.05, Math.PI * 1.55);
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 0.7;
          ctx.stroke();
        },
      },
    ]);
    ctx.restore();
  },
};

/** Filled in by the art pass. Returns every texture this file owns. */
export function hazardArt(): ArtSpec[] {
  return [pothole, monkey, cow, yak, landslide, templeBell, hrtcBus, cairn, topi];
}
