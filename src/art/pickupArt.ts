import {
  type ArtSpec, linear, radial, roundRect, ellipse, smoothShape, contactShadow, seeded,
  INK, INK_SOFT, OUTLINE_W, PALETTE,
} from './ArtKit';

// Pickups: collectibles, chai-stall treats, power-up badges and particles.
// Gameplay look: soft INK outline, light from the upper left, one crisp highlight per form.
// Every key keeps the logical size and scale of the old block-pixel texture.

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
const TAU = Math.PI * 2;

// ─── Private painting helpers ───

/** Strokes the current path with the shared soft outline */
function ink(ctx: Ctx, w = OUTLINE_W, color = INK): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

/** Paints inside a path only */
function clipped(ctx: Ctx, path: () => void, paint: () => void): void {
  ctx.save();
  path();
  ctx.clip();
  paint();
  ctx.restore();
}

/** Soft round glow, e.g. the aura around a flame or the golden monal */
function glow(ctx: Ctx, cx: number, cy: number, r: number, rgb: string, a: number): void {
  ctx.fillStyle = radial(ctx, cx, cy, 0, r, [
    [0, `rgba(${rgb},${a})`],
    [0.45, `rgba(${rgb},${a * 0.5})`],
    [1, `rgba(${rgb},0)`],
  ]);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
}

/**
 * Power-up halo: a pale, luminous rim right outside the badge edge, then a saturated colour
 * band that falls off before the box edge. Saturated so it still reads on the pale sky; the
 * light inner rim keeps it looking like light (not muddy paint) on dark hills and night sky.
 */
function badgeHalo(ctx: Ctx, rgb: string, light: string): void {
  ctx.fillStyle = radial(ctx, 12, 12, 0, 12, [
    [0, `rgba(${light},1)`], [0.68, `rgba(${light},0.95)`], [0.79, `rgba(${rgb},0.92)`],
    [0.88, `rgba(${rgb},0.58)`], [0.95, `rgba(${rgb},0.18)`], [1, `rgba(${rgb},0)`],
  ]);
  ctx.fillRect(0, 0, 24, 24);
}

/** Four-point star glint with concave sides (path only) */
function starPath(ctx: Ctx, x: number, y: number, r: number, pinch = 0.22): void {
  const k = r * pinch;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + k, y - k, x + r, y);
  ctx.quadraticCurveTo(x + k, y + k, x, y + r);
  ctx.quadraticCurveTo(x - k, y + k, x - r, y);
  ctx.quadraticCurveTo(x - k, y - k, x, y - r);
  ctx.closePath();
}

/** A sparkle: warm glow plus a four-point star, white-hot centre and gold arms */
function sparkle(ctx: Ctx, x: number, y: number, r: number, rgb = '255,200,70'): void {
  glow(ctx, x, y, r * 0.9, rgb, 0.75);
  starPath(ctx, x, y, r);
  ctx.fillStyle = radial(ctx, x, y, 0, r, [[0, '#FFFFFF'], [0.35, '#FFF4C0'], [1, '#FFC21E']]);
  ctx.fill();
}

/** Elongated feather/leaf shape from base to tip (path only). `point`: 0 = round tip, higher = sharper. */
function featherPath(ctx: Ctx, base: Pt, tip: Pt, width: number, point = 0.25): void {
  const dx = tip[0] - base[0], dy = tip[1] - base[1];
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const px = -uy * width, py = ux * width;
  const t = len * point;
  ctx.beginPath();
  ctx.moveTo(base[0], base[1]);
  ctx.bezierCurveTo(
    base[0] + px * 0.9 + ux * len * 0.25, base[1] + py * 0.9 + uy * len * 0.25,
    tip[0] + px * 0.8 - ux * t, tip[1] + py * 0.8 - uy * t,
    tip[0], tip[1],
  );
  ctx.bezierCurveTo(
    tip[0] - px * 0.8 - ux * t, tip[1] - py * 0.8 - uy * t,
    base[0] - px * 0.9 + ux * len * 0.25, base[1] - py * 0.9 + uy * len * 0.25,
    base[0], base[1],
  );
  ctx.closePath();
}

/** Ellipse with a scalloped rim, like a pattal's overlapping leaf edges (path only) */
function scallopEllipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, n: number, depth: number): void {
  ctx.beginPath();
  const k = ry / rx;
  for (let i = 0; i < n; i++) {
    const a0 = ((i - 0.5) / n) * TAU, a1 = ((i + 0.5) / n) * TAU, am = (i / n) * TAU;
    if (i === 0) ctx.moveTo(cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry);
    ctx.quadraticCurveTo(
      cx + Math.cos(am) * (rx + depth * 2), cy + Math.sin(am) * (ry + depth * 2 * k),
      cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry,
    );
  }
  ctx.closePath();
}

/** Steam wisp: a soft S-curve rising from (x, y0) to y1 */
function steam(ctx: Ctx, x: number, y0: number, y1: number, sway: number, alpha = 0.8): void {
  const h = y0 - y1;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.bezierCurveTo(x + sway, y0 - h * 0.35, x - sway, y0 - h * 0.6, x + sway * 0.4, y1);
  ctx.lineCap = 'round';
  // A faint cool-grey edge so the white wisp still shows on light backgrounds (Chai Stall, sky)
  ctx.strokeStyle = `rgba(120,130,160,${alpha * 0.32})`;
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ─── Collectibles ───

function applePath(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(10, 6.7);
  ctx.bezierCurveTo(8.5, 4.6, 6.4, 4.2, 4.8, 4.8);
  ctx.bezierCurveTo(1.6, 6.0, 0.8, 9.5, 1.0, 12.5);
  ctx.bezierCurveTo(1.4, 16.4, 3.5, 19.6, 6.0, 20.6);
  ctx.bezierCurveTo(7.4, 21.2, 8.6, 20.9, 10, 20.5);
  ctx.bezierCurveTo(11.4, 20.9, 12.6, 21.2, 14.0, 20.6);
  ctx.bezierCurveTo(16.5, 19.6, 18.6, 16.4, 19.0, 12.5);
  ctx.bezierCurveTo(19.2, 9.5, 18.4, 6.0, 15.2, 4.8);
  ctx.bezierCurveTo(13.6, 4.2, 11.5, 4.6, 10, 6.7);
  ctx.closePath();
}

function drawApple(ctx: Ctx): void {
  // Body: deep Himachali red, lit from the upper left
  applePath(ctx);
  ctx.fillStyle = radial(ctx, 7, 10, 0.5, 14.5, [
    [0, '#FF8466'], [0.28, '#F03A30'], [0.66, '#C11E2A'], [1, '#76101F'],
  ], 6, 8.6);
  ctx.fill();

  clipped(ctx, () => applePath(ctx), () => {
    // Royal Delicious streaks, following the curve of the fruit
    ctx.strokeStyle = 'rgba(112,8,26,0.26)';
    ctx.lineWidth = 1.2;
    for (const [x0, bow] of [[4.6, -1.6], [7.6, -0.8], [12.6, 0.8], [15.6, 1.6]] as Array<[number, number]>) {
      ctx.beginPath();
      ctx.moveTo(x0, 6.5);
      ctx.quadraticCurveTo(x0 + bow * 1.4, 14, x0 + bow * 0.5, 21.5);
      ctx.stroke();
    }
    // Warm golden blush around the stem cavity
    ctx.fillStyle = radial(ctx, 10, 6, 0, 4.6, [[0, 'rgba(255,200,110,0.5)'], [1, 'rgba(255,200,110,0)']]);
    ctx.fillRect(4, 1, 12, 10);
    // Bounce light along the lower-right rim
    ctx.strokeStyle = 'rgba(255,140,120,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(10.1, 13.2, 8.5, 7.8, 0, 0.1, 1.45);
    ctx.stroke();
    // Broad soft sheen
    ctx.fillStyle = radial(ctx, 6.2, 10, 0, 5.2, [[0, 'rgba(255,255,255,0.42)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(0, 3, 13, 14);
  });

  // Stem cavity
  ellipse(ctx, 10, 6.9, 2.2, 1.0);
  ctx.fillStyle = 'rgba(96,10,24,0.6)';
  ctx.fill();

  applePath(ctx);
  ink(ctx);

  // One crisp specular highlight
  ellipse(ctx, 5.6, 9.4, 1.25, 2.4, 0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();

  // Stem
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(10.1, 7.0);
  ctx.quadraticCurveTo(9.7, 4.3, 10.9, 2.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = '#74492A';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Leaf
  const leaf = (): void => {
    ctx.beginPath();
    ctx.moveTo(10.6, 3.8);
    ctx.bezierCurveTo(12.4, 1.5, 16.2, 1.1, 18.6, 2.5);
    ctx.bezierCurveTo(16.8, 5.3, 13.0, 6.1, 10.6, 3.8);
    ctx.closePath();
  };
  leaf();
  ctx.fillStyle = linear(ctx, 12, 1.4, 16, 5.5, [[0, '#9BDB62'], [0.5, '#4FA23A'], [1, '#2C6A26']]);
  ctx.fill();
  ink(ctx);
  ctx.beginPath();
  ctx.moveTo(11.4, 3.7);
  ctx.quadraticCurveTo(15, 2.9, 17.9, 2.6);
  ctx.strokeStyle = 'rgba(225,255,190,0.7)';
  ctx.lineWidth = 0.55;
  ctx.stroke();
}

function drawMonalFeather(ctx: Ctx): void {
  // A gently tilted Himalayan monal feather: iridescent blue-green tip, copper toward the quill
  // Bare quill (calamus), drawn first so the vane overlaps its top
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(7.6, 16.8);
  ctx.quadraticCurveTo(7.1, 19.8, 6.6, 22.0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#F1E2BE';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Downy fluff (afterfeather) at the base of the vane: warm bronze wisps
  for (const tip of [[4.4, 19.2], [10.0, 19.0], [5.6, 20.6], [9.0, 20.4]] as Pt[]) {
    featherPath(ctx, [7.4, 17.4], tip, 0.8, 0.4);
    ctx.fillStyle = 'rgba(214,150,86,0.85)';
    ctx.fill();
  }

  // Vane: slightly asymmetric (narrower trailing side on the right), tip leaning right
  const vane = (): void => smoothShape(ctx, [
    [11.0, 1.7], [13.0, 3.6], [14.1, 6.6], [14.0, 10.0], [12.7, 13.4], [10.5, 16.2], [8.4, 18.0],
    [6.6, 18.1], [4.4, 16.8], [2.4, 14.0], [1.5, 10.2], [2.2, 6.4], [4.4, 3.6], [7.8, 1.9],
  ], 0.55);
  vane();
  // Iridescent jewel tones: violet tip into royal blue, teal and emerald; bronze only at the base
  ctx.fillStyle = linear(ctx, 11.0, 1.7, 7.2, 18, [
    [0, '#3A2FB4'], [0.2, '#2366D6'], [0.42, '#12A2B4'], [0.62, '#1FA05A'], [0.73, '#B8B434'], [0.86, '#E08E2C'], [1, '#A04E1E'],
  ]);
  ctx.fill();
  clipped(ctx, vane, () => {
    // Metallic sheen: bright centre-left, deep navy toward the edges
    ctx.fillStyle = radial(ctx, 6.6, 8.6, 0.5, 9.5, [
      [0, 'rgba(150,255,230,0.38)'], [0.45, 'rgba(120,230,255,0.1)'], [0.8, 'rgba(18,14,70,0.12)'], [1, 'rgba(18,14,70,0.42)'],
    ]);
    ctx.fillRect(0, 0, 16, 19);
    // Shade the right (trailing) side
    ctx.fillStyle = linear(ctx, 8, 0, 15, 0, [[0, 'rgba(20,10,60,0)'], [1, 'rgba(20,10,60,0.3)']]);
    ctx.fillRect(0, 0, 16, 19);
    // Barbs angling up and out from the rachis
    ctx.strokeStyle = 'rgba(16,24,70,0.28)';
    ctx.lineWidth = 0.6;
    for (const y of [5.6, 9.4, 13.4]) {
      const rx = 7.2 + (18 - y) * 0.2;
      ctx.beginPath();
      ctx.moveTo(rx + 0.3, y + 1.6); ctx.quadraticCurveTo(rx + 3, y, 14.8, y - 1.8);
      ctx.moveTo(rx - 0.3, y + 2.6); ctx.quadraticCurveTo(rx - 3, y + 1.6, 1.2, y + 0.2);
      ctx.stroke();
    }
    // Iridescent sheen band (the crisp highlight)
    featherPath(ctx, [5.0, 12.0], [8.8, 3.4], 1.05, 0.3);
    ctx.fillStyle = 'rgba(190,255,240,0.7)';
    ctx.fill();
  });
  vane();
  ink(ctx);

  // Two splits where the barbs have parted, the way real feathers do; their edges get the outline too
  const splits: Array<[Pt, Pt, Pt]> = [
    [[3.7, 12.2], [0.0, 9.8], [0.3, 11.9]],
    [[12.1, 8.4], [15.9, 5.4], [16.0, 7.6]],
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const [inner, a, b] of splits) {
    ctx.beginPath();
    ctx.moveTo(inner[0], inner[1]); ctx.lineTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  clipped(ctx, vane, () => {
    for (const [inner, a, b] of splits) {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]); ctx.lineTo(inner[0], inner[1]); ctx.lineTo(b[0], b[1]);
      ink(ctx, 0.8);
    }
  });

  // Rachis (central shaft) running up the vane
  ctx.beginPath();
  ctx.moveTo(7.5, 17.8);
  ctx.quadraticCurveTo(7.6, 9.4, 10.5, 2.6);
  ctx.strokeStyle = 'rgba(250,238,210,0.95)';
  ctx.lineWidth = 0.85;
  ctx.stroke();
}

function drawDhamPlate(ctx: Ctx): void {
  // Drawn on a 14.4-centred layout, then scaled a touch and centred in the box so the
  // scalloped rim and its outline stay clear of every edge (the old plate was centred at y=12)
  ctx.translate(14, 12);
  ctx.scale(0.93, 0.93);
  ctx.translate(-14, -15.5);
  const cx = 14, cy = 14.4, rx = 11.7, ry = 7.0;
  // Pattal (stitched leaf plate): underside rim, then the top with leaf-tip scallops
  const under = (): void => scallopEllipse(ctx, cx, cy + 1.3, rx, ry, 16, 0.8);
  const top = (): void => scallopEllipse(ctx, cx, cy, rx, ry, 16, 0.8);
  under(); ink(ctx, OUTLINE_W * 2);
  top(); ink(ctx, OUTLINE_W * 2);
  under();
  ctx.fillStyle = '#545A1E';
  ctx.fill();
  top();
  // Dried sal-leaf olive, a touch warmer than the grass so the plate separates from the hills
  ctx.fillStyle = radial(ctx, cx - 4, cy - 4, 1, 15, [[0, '#D4DA7C'], [0.5, '#A2AE48'], [1, '#6C7A2A']]);
  ctx.fill();
  clipped(ctx, top, () => {
    // Overlapping leaf seams, radiating from the middle
    ctx.strokeStyle = 'rgba(70,92,26,0.45)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 4, cy + Math.sin(a) * 2.4);
      ctx.quadraticCurveTo(
        cx + Math.cos(a + 0.25) * 9, cy + Math.sin(a + 0.25) * 5.4,
        cx + Math.cos(a + 0.15) * 13, cy + Math.sin(a + 0.15) * 7.8,
      );
      ctx.stroke();
    }
    // Raised rim: lighter flat centre
    ellipse(ctx, cx, cy + 0.3, rx - 2.4, ry - 1.6);
    ctx.strokeStyle = 'rgba(60,80,20,0.25)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  });
  // Rim catch-light on the upper left
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 0.6, ry - 0.5, 0, Math.PI * 1.02, Math.PI * 1.42);
  ctx.strokeStyle = 'rgba(244,255,205,0.75)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Bhaat: a steaming mound of rice at the back
  const rice = (): void => smoothShape(ctx, [
    [7.6, 14.4], [8.0, 11.0], [10.2, 8.0], [13.0, 7.0], [15.8, 7.8], [17.6, 10.6], [18.0, 14.0], [15.6, 15.6], [12.6, 16.0], [9.6, 15.6],
  ]);
  rice();
  ctx.fillStyle = radial(ctx, 11.2, 9.2, 0.5, 9.5, [[0, '#FFFFFF'], [0.5, '#F6F0E0'], [1, '#D4C6A4']]);
  ctx.fill();
  // A few grains catching the light, plus soft shade between them
  const grains = (seed: number, x0: number, y0: number, w: number, h: number, light: string, dark: string): void => {
    const rnd = seeded(seed);
    for (let i = 0; i < 14; i++) {
      ellipse(ctx, x0 + rnd() * w, y0 + rnd() * h, 0.8, 0.4, rnd() * Math.PI);
      ctx.fillStyle = i % 2 === 0 ? light : dark;
      ctx.fill();
    }
  };
  clipped(ctx, rice, () => grains(41, 8.4, 8.0, 9.4, 7.6, 'rgba(255,255,255,0.95)', 'rgba(196,178,138,0.3)'));
  rice();
  ink(ctx, 0.7, INK_SOFT);

  // Dal: bright yellow, with a tadka of cumin, red chilli and coriander
  ellipse(ctx, 21.0, 14.6, 4.3, 2.5);
  ctx.fillStyle = radial(ctx, 20, 13.6, 0.3, 5, [[0, '#FFF0A0'], [0.5, '#F7CF2E'], [1, '#C99A12']]);
  ctx.fill();
  ink(ctx, 0.7, INK_SOFT);
  for (const [x, y, c] of [[19.4, 15.2, '#6A2A0E'], [21.8, 15.7, '#C0301A'], [22.8, 14.2, '#6A2A0E'], [21.0, 14.4, '#3E8A2E']] as Array<[number, number, string]>) {
    ellipse(ctx, x, y, 0.55, 0.38);
    ctx.fillStyle = c;
    ctx.fill();
  }
  ellipse(ctx, 19.8, 13.6, 1.5, 0.5, -0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();

  // Mittha: saffron-orange sweet rice with dark raisins
  const mittha = (): void => smoothShape(ctx, [[3.0, 15.8], [3.8, 13.4], [6.2, 12.4], [8.6, 13.4], [9.4, 15.8], [6.8, 17.2], [4.4, 17.0]]);
  mittha();
  ctx.fillStyle = radial(ctx, 5.2, 13.4, 0.3, 5, [[0, '#FFC25A'], [0.5, '#F5841E'], [1, '#C9520F']]);
  ctx.fill();
  clipped(ctx, mittha, () => grains(77, 3.0, 12.4, 6.4, 4.8, 'rgba(255,226,150,0.9)', 'rgba(170,64,10,0.3)'));
  mittha();
  ink(ctx, 0.7, INK_SOFT);
  for (const [x, y] of [[5.2, 15.2], [7.6, 14.4], [6.4, 13.4]] as Pt[]) {
    ellipse(ctx, x, y, 0.7, 0.52);
    ctx.fillStyle = '#3E1712';
    ctx.fill();
  }

  // Madra: chickpeas in a creamy yoghurt gravy, at the front
  ellipse(ctx, 13.6, 18.6, 5.0, 2.4);
  ctx.fillStyle = radial(ctx, 12.4, 17.6, 0.3, 5.5, [[0, '#FFF4D2'], [0.55, '#F3D594'], [1, '#D8AE62']]);
  ctx.fill();
  ink(ctx, 0.7, INK_SOFT);
  for (const [x, y] of [[10.6, 18.4], [12.4, 17.6], [14.4, 18.2], [16.2, 17.8], [12.2, 19.6], [14.6, 19.8], [16.8, 19.2]] as Pt[]) {
    ctx.beginPath();
    ctx.arc(x, y, 0.95, 0, TAU);
    ctx.fillStyle = radial(ctx, x - 0.3, y - 0.35, 0.1, 1.1, [[0, '#F7D79A'], [0.6, '#D9A050'], [1, '#A86A2A']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,30,0.55)';
    ctx.lineWidth = 0.35;
    ctx.stroke();
  }
}

function drawGoldenMonal(ctx: Ctx): void {
  // Festive aura: an oval glow with soft rays, fading out before every edge of the box
  ctx.save();
  ctx.translate(16, 14.2);
  ctx.scale(1, 13.6 / 15.6);
  ctx.fillStyle = radial(ctx, 0, 0, 0, 15.6, [
    [0, 'rgba(255,220,100,0.85)'], [0.4, 'rgba(255,204,64,0.55)'], [0.75, 'rgba(255,190,50,0.2)'], [1, 'rgba(255,190,50,0)'],
  ]);
  ctx.beginPath(); ctx.arc(0, 0, 15.6, 0, TAU); ctx.fill();
  ctx.fillStyle = radial(ctx, 0, 0, 3, 15.4, [[0, 'rgba(255,246,200,0.55)'], [0.55, 'rgba(255,236,160,0.25)'], [1, 'rgba(255,236,160,0)']]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.13, da = 0.11;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - da) * 15.4, Math.sin(a - da) * 15.4);
    ctx.lineTo(Math.cos(a + da) * 15.4, Math.sin(a + da) * 15.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Silhouette pieces (bird faces right, wing raised mid-glide)
  // Broad cinnamon tail, as on a real monal: wide feathers fanned out and overlapping,
  // listed bottom to top so the upper (lit) feathers lie over the lower ones
  const tailRoot: Pt = [11.6, 17.4];
  const tails: Array<[number, number]> = [[1.98, 9.4], [2.28, 10.2], [2.6, 10.4], [2.92, 10.0]]; // angle (rad), length
  const tailTip = (a: number, len: number): Pt => [tailRoot[0] + Math.cos(a) * len, tailRoot[1] + Math.sin(a) * len];
  const tail = (a: number, len: number): void => featherPath(ctx, tailRoot, tailTip(a, len), 2.9, 0.12);
  const body = (): void => ellipse(ctx, 15.4, 16.2, 8.4, 6.2, -0.22);
  const neck = (): void => smoothShape(ctx, [[19.4, 11.0], [22.2, 7.6], [26.2, 9.0], [25.0, 14.0], [21.4, 15.8]]);
  const head = (): void => { ctx.beginPath(); ctx.arc(24.4, 8.4, 4.3, 0, TAU); };
  const beak = (): void => {
    ctx.beginPath();
    ctx.moveTo(27.7, 7.3);
    ctx.quadraticCurveTo(30.0, 7.2, 30.5, 9.8);
    ctx.quadraticCurveTo(29.4, 9.5, 27.9, 10.1);
    ctx.closePath();
  };
  const wingEdge = (): void => {
    ctx.moveTo(19.2, 12.0);
    ctx.quadraticCurveTo(18.8, 5.6, 13.6, 3.4);
    ctx.quadraticCurveTo(9.6, 1.4, 4.6, 1.6);
    ctx.quadraticCurveTo(4.8, 3.6, 7.2, 4.1);
    ctx.quadraticCurveTo(6.2, 5.8, 8.6, 6.5);
    ctx.quadraticCurveTo(7.6, 8.4, 10.0, 9.0);
    ctx.quadraticCurveTo(9.4, 11.0, 11.8, 11.6);
    ctx.quadraticCurveTo(12.0, 13.6, 14.2, 14.4);
  };
  const wing = (): void => { ctx.beginPath(); wingEdge(); ctx.closePath(); };

  // Outline underlay: one clean silhouette line around everything
  for (const [a, len] of tails) { tail(a, len); ink(ctx, OUTLINE_W * 2); }
  body(); ink(ctx, OUTLINE_W * 2);
  neck(); ink(ctx, OUTLINE_W * 2);
  head(); ink(ctx, OUTLINE_W * 2);
  beak(); ink(ctx, OUTLINE_W * 2);
  ctx.beginPath(); wingEdge(); ink(ctx, OUTLINE_W * 2);

  // Tail: cinnamon, gold at the root, a darker band just inside each rounded tip
  for (const [a, len] of tails) {
    const t = tailTip(a, len);
    tail(a, len);
    ctx.fillStyle = linear(ctx, tailRoot[0], tailRoot[1], t[0], t[1], [
      [0, '#FFD860'], [0.4, '#F4A03A'], [0.72, '#D8692A'], [0.8, '#9A3E1A'], [0.87, '#A8471C'], [1, '#E08A40'],
    ]);
    ctx.fill();
    ink(ctx, 0.55, INK_SOFT);
    // Light catching the upper edge of each feather
    ctx.beginPath();
    const n: Pt = [-Math.sin(a), Math.cos(a)];
    const m0 = tailTip(a, len * 0.45), m1 = tailTip(a, len * 0.85);
    ctx.moveTo(m0[0] - n[0] * 1.3, m0[1] - n[1] * 1.3);
    ctx.lineTo(m1[0] - n[0] * 1.2, m1[1] - n[1] * 1.2);
    ctx.strokeStyle = 'rgba(255,236,180,0.45)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // Body: polished gold
  body();
  ctx.fillStyle = radial(ctx, 13, 12.5, 0.5, 12, [[0, '#FFF6BE'], [0.32, '#FFD84A'], [0.7, '#F0A020'], [1, '#B0600E']]);
  ctx.fill();

  // Neck: monal copper
  neck();
  ctx.fillStyle = linear(ctx, 20, 8, 25, 15, [[0, '#FFB45A'], [0.5, '#E0742A'], [1, '#A8481A']]);
  ctx.fill();

  // Head: iridescent emerald
  head();
  ctx.fillStyle = radial(ctx, 23, 6.6, 0.3, 5.6, [[0, '#9CFFCB'], [0.4, '#22C07A'], [1, '#0B6A5C']]);
  ctx.fill();
  // Crisp highlight on the head
  ellipse(ctx, 22.6, 6.3, 1.2, 0.7, -0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();

  // Crest: spatulate plumes curving back
  ctx.lineCap = 'round';
  const crest: Array<[Pt, Pt]> = [[[21.3, 2.5], [22.2, 3.3]], [[23.4, 2.2], [23.4, 3.2]], [[25.5, 2.7], [24.6, 3.4]]];
  for (const [tip, ctrl] of crest) {
    ctx.beginPath(); ctx.moveTo(24.0, 4.6); ctx.quadraticCurveTo(ctrl[0], ctrl[1], tip[0], tip[1]);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = '#1FB884'; ctx.lineWidth = 0.6; ctx.stroke();
  }
  for (const [tip] of crest) {
    ellipse(ctx, tip[0], tip[1], 0.95, 1.15);
    ctx.fillStyle = radial(ctx, tip[0] - 0.3, tip[1] - 0.4, 0.1, 1.4, [[0, '#E6FFB0'], [0.5, '#3BD08A'], [1, '#147A68']]);
    ctx.fill();
    ink(ctx, 0.6);
  }

  // Eye: the monal's bright blue eye-patch
  ellipse(ctx, 25.5, 8.5, 1.9, 1.6, 0.2);
  ctx.fillStyle = '#3CB8F4';
  ctx.fill();
  ctx.beginPath(); ctx.arc(25.8, 8.4, 0.95, 0, TAU);
  ctx.fillStyle = '#1A1430'; ctx.fill();
  ctx.beginPath(); ctx.arc(25.5, 8.05, 0.36, 0, TAU);
  ctx.fillStyle = '#FFFFFF'; ctx.fill();

  // Beak: dark horn, hooked
  beak();
  ctx.fillStyle = linear(ctx, 28, 7.4, 30, 10, [[0, '#9A7A58'], [1, '#4A3626']]);
  ctx.fill();

  // Wing: gold coverts into iridescent teal-violet flight feathers
  wing();
  ctx.fillStyle = linear(ctx, 15.4, 4.4, 9.4, 11.6, [
    [0, '#FFF2A2'], [0.32, '#FFC83A'], [0.56, '#E8961E'], [0.7, '#1FB39A'], [1, '#3A55C8'],
  ]);
  ctx.fill();
  clipped(ctx, wing, () => {
    // Feather separations from each scallop toward the leading edge
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 0.5;
    for (const [x0, y0, x1, y1] of [[7.2, 4.1, 11.4, 3.6], [8.6, 6.5, 13.2, 5.6], [10.0, 9.0, 15.0, 7.6], [11.8, 11.6, 16.6, 9.8]]) {
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    // Sheen along the leading edge
    ctx.strokeStyle = 'rgba(255,255,230,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(17.6, 9.6); ctx.quadraticCurveTo(16.2, 5.0, 11.4, 3.2); ctx.stroke();
  });
  ctx.beginPath(); wingEdge(); ink(ctx, 0.6, INK_SOFT);

  // Glints of luck
  sparkle(ctx, 28.6, 17.8, 2.3);
  sparkle(ctx, 2.8, 9.6, 1.7);
  sparkle(ctx, 26.6, 24.4, 1.5);
}

// ─── Chai stall treats ───

function drawChai(ctx: Ctx): void {
  // Kadak chai in a ribbed dhaba glass. Kept fairly slim: the Chai Stall shows this texture
  // at 20x24, stretching it 1.43x wide but only 1.09x tall, so slim here reads as a
  // classic cutting-chai glass there.
  const L = 2.1, R = 11.9, TOP = 7.8, taper = 1.3;
  const glass = (): void => {
    ctx.beginPath();
    ctx.moveTo(L, TOP);
    ctx.lineTo(L + taper, 20.5);
    ctx.quadraticCurveTo(L + taper + 0.1, 21.5, L + taper + 1.0, 21.5);
    ctx.lineTo(R - taper - 1.0, 21.5);
    ctx.quadraticCurveTo(R - taper - 0.1, 21.5, R - taper, 20.5);
    ctx.lineTo(R, TOP);
    ctx.ellipse(7, TOP, (R - L) / 2, 1.0, 0, 0, Math.PI, true);
    ctx.closePath();
  };
  // Edge x of the glass at height y (inner face), for the facets
  const edgeL = (y: number): number => L + (y - TOP) * (taper / 12.7);
  const edgeR = (y: number): number => R - (y - TOP) * (taper / 12.7);

  glass();
  ctx.fillStyle = 'rgba(214,234,246,0.45)';
  ctx.fill();
  clipped(ctx, glass, () => {
    // The chai itself
    ctx.fillStyle = linear(ctx, 2, 10, 12, 18, [[0, '#D39A5C'], [0.45, '#A9652E'], [1, '#6A3718']]);
    ctx.fillRect(0, 9.3, 14, 10.4);
    // Thick glass base
    ctx.fillStyle = linear(ctx, 0, 19.6, 0, 21.6, [[0, 'rgba(190,214,228,0.95)'], [1, 'rgba(150,178,196,0.95)']]);
    ctx.fillRect(0, 19.6, 14, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(4.0, 19.9, 6, 0.45);
    // Vertical facets of the ribbed glass
    for (const [u, c] of [[0.3, 'rgba(255,255,255,0.18)'], [0.55, 'rgba(255,255,255,0.12)'], [0.8, 'rgba(40,16,4,0.2)']] as Array<[number, string]>) {
      const xt = edgeL(TOP) + (edgeR(TOP) - edgeL(TOP)) * u;
      const xb = edgeL(21.5) + (edgeR(21.5) - edgeL(21.5)) * u;
      ctx.beginPath(); ctx.moveTo(xt, 7); ctx.lineTo(xb, 22);
      ctx.strokeStyle = c; ctx.lineWidth = 1.0; ctx.stroke();
    }
    // Right wall in shade
    ctx.fillStyle = linear(ctx, 8.6, 0, 12, 0, [[0, 'rgba(30,10,0,0)'], [1, 'rgba(30,10,0,0.3)']]);
    ctx.fillRect(8.6, 7, 5, 15);
  });
  // Malai-coloured surface of the chai
  ellipse(ctx, 7, 9.3, edgeR(9.3) - 7 - 0.15, 0.85);
  ctx.fillStyle = linear(ctx, 3, 9, 11, 9.8, [[0, '#F0CB96'], [1, '#C98A4C']]);
  ctx.fill();
  // Rim lip
  ellipse(ctx, 7, TOP, (R - L) / 2, 1.0);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 0.55;
  ctx.stroke();
  glass();
  ink(ctx);
  // One crisp reflection down the left of the glass
  ctx.beginPath();
  ctx.moveTo(3.5, 9.8); ctx.lineTo(4.3, 18.4);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.stroke();

  steam(ctx, 5.4, 6.0, 1.6, 1.1, 0.6);
  steam(ctx, 8.6, 6.0, 1.4, -1.1, 0.7);
}

function drawSiddu(ctx: Ctx): void {
  contactShadow(ctx, 10, 14.8, 8.6, 1.1, 0.3);
  const bun = (): void => smoothShape(ctx, [
    [1.1, 11.6], [1.9, 8.4], [4.4, 5.8], [8.4, 4.7], [12.6, 4.7], [16.4, 5.8], [18.6, 8.4], [18.9, 11.6], [17.2, 14.2], [12.6, 15.1], [7.4, 15.1], [2.8, 14.2],
  ]);
  bun();
  // Steamed wheat dough: pale and soft, not baked brown
  ctx.fillStyle = radial(ctx, 7, 6.4, 0.5, 14, [[0, '#FFF6E0'], [0.42, '#F3DCAE'], [0.82, '#D9B072'], [1, '#B68650']]);
  ctx.fill();
  clipped(ctx, bun, () => {
    // Soft underside shade
    ctx.fillStyle = linear(ctx, 0, 10, 0, 15.5, [[0, 'rgba(150,96,40,0)'], [1, 'rgba(150,96,40,0.35)']]);
    ctx.fillRect(0, 9, 20, 7);
  });
  // Pinched seam along the top: a soft raised ridge with gentle pleat dents
  ctx.lineCap = 'round';
  const seamY = (x: number): number => 8.6 - Math.sin(((x - 3.4) / 13.2) * Math.PI) * 1.4;
  const seam = (dy: number): void => {
    ctx.beginPath();
    ctx.moveTo(3.4, seamY(3.4) + dy);
    for (let x = 4.0; x <= 16.6; x += 0.6) ctx.lineTo(x, seamY(x) + dy);
  };
  seam(0.75);
  ctx.strokeStyle = 'rgba(160,104,44,0.4)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  seam(0);
  ctx.strokeStyle = '#FFF4DA';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(170,118,56,0.38)';
  ctx.lineWidth = 0.55;
  for (let x = 5.0; x < 16; x += 2.2) {
    const y = seamY(x);
    ctx.beginPath(); ctx.arc(x, y - 0.2, 0.8, 0.3, Math.PI - 0.3); ctx.stroke();
  }
  bun();
  ink(ctx);

  // Melted ghee glazing the top along the seam, one drip (the crisp highlight lives here)
  smoothShape(ctx, [[4.8, 7.2], [7.0, 5.4], [10.4, 4.9], [13.8, 5.3], [15.6, 6.8], [13.6, 7.4], [12.6, 9.0], [11.6, 7.6], [8.0, 7.8]]);
  ctx.fillStyle = linear(ctx, 6, 4.8, 13, 9, [[0, 'rgba(255,236,140,0.8)'], [0.6, 'rgba(246,190,60,0.72)'], [1, 'rgba(226,146,30,0.8)']]);
  ctx.fill();
  ink(ctx, 0.4, 'rgba(196,122,20,0.55)');
  ctx.beginPath();
  ctx.moveTo(7.4, 6.1); ctx.quadraticCurveTo(9.6, 5.2, 12.0, 5.4);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  steam(ctx, 6.6, 4.6, 1.0, 0.9, 0.55);
  steam(ctx, 14.0, 4.8, 1.4, -0.9, 0.45);
}

function drawDiya(ctx: Ctx): void {
  contactShadow(ctx, 7.8, 16.8, 6.4, 1.0, 0.32);
  // Warm light around the flame: a tall oval that fades out before the box edges
  ctx.save();
  ctx.translate(11.9, 5.4);
  ctx.scale(0.74, 1);
  ctx.fillStyle = radial(ctx, 0, 0, 0, 5.3, [
    [0, 'rgba(255,214,110,0.75)'], [0.5, 'rgba(255,190,70,0.32)'], [1, 'rgba(255,180,60,0)'],
  ]);
  ctx.beginPath(); ctx.arc(0, 0, 5.3, 0, TAU); ctx.fill();
  ctx.restore();

  // The lamp is drawn on a 16-wide layout and scaled to 0.9 so its rim and spout clear the
  // side edges; the base still rests on the bottom of the box like the old diya
  ctx.save();
  ctx.translate(8, 13.2);
  ctx.scale(0.9, 0.9);
  ctx.translate(-8, -13.2);

  // Terracotta lamp: teardrop bowl, spout to the right
  const rimFront = (): void => {
    ctx.quadraticCurveTo(10.6, 14.6, 6.4, 14.3);
    ctx.quadraticCurveTo(1.2, 13.8, 1.0, 11.4);
  };
  const bowl = (): void => {
    ctx.beginPath();
    ctx.moveTo(1.0, 11.4);
    ctx.quadraticCurveTo(1.6, 17.4, 7.0, 17.3);
    ctx.quadraticCurveTo(12.0, 17.2, 15.1, 10.2);
    rimFront();
    ctx.closePath();
  };
  const rim = (): void => {
    ctx.beginPath();
    ctx.moveTo(1.0, 11.4);
    ctx.quadraticCurveTo(0.8, 8.4, 6.0, 8.3);
    ctx.quadraticCurveTo(10.6, 8.3, 15.1, 10.2);
    rimFront();
    ctx.closePath();
  };
  bowl(); ink(ctx, OUTLINE_W * 2);
  rim(); ink(ctx, OUTLINE_W * 2);
  bowl();
  ctx.fillStyle = linear(ctx, 3, 11, 10, 18, [[0, '#E0864A'], [0.5, '#B85A2A'], [1, '#7C3417']]);
  ctx.fill();
  // Painted marigold dots on the clay
  for (const [x, y] of [[3.4, 14.6], [6.0, 15.8], [8.8, 15.6], [11.2, 14.2]] as Pt[]) {
    ctx.beginPath(); ctx.arc(x, y, 0.6, 0, TAU);
    ctx.fillStyle = PALETTE.marigold; ctx.fill();
  }
  rim();
  ctx.fillStyle = linear(ctx, 1, 8, 12, 14, [[0, '#F2A672'], [1, '#C86A36']]);
  ctx.fill();
  // Oil well, glinting with the flame
  smoothShape(ctx, [[2.6, 11.2], [4.2, 9.6], [7.6, 9.4], [11.6, 10.4], [9.6, 12.6], [5.4, 12.8]]);
  ctx.fillStyle = radial(ctx, 9, 10.4, 0.3, 6, [[0, '#B86A24'], [0.5, '#6A3412'], [1, '#3E1C0A']]);
  ctx.fill();
  ellipse(ctx, 8.6, 10.6, 1.6, 0.45, 0.15);
  ctx.fillStyle = 'rgba(255,214,120,0.85)';
  ctx.fill();
  // Rim highlight
  ctx.beginPath();
  ctx.moveTo(1.8, 10.4); ctx.quadraticCurveTo(2.6, 8.9, 5.6, 8.8);
  ctx.strokeStyle = 'rgba(255,226,190,0.9)';
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // Cotton wick at the spout
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(11.4, 10.8); ctx.lineTo(12.4, 9.4);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = '#F4E6CC'; ctx.lineWidth = 0.8; ctx.stroke();

  // Flame: red-orange rim, golden body, white-hot core, a touch of blue at the root.
  // Scaled back up so it keeps its full size on the smaller lamp.
  const flame = (s: number): void => {
    ctx.save();
    ctx.translate(12.4, 9.4);
    ctx.scale(s * 1.1, s * 1.1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-2.6, 0, -3.0, -2.8, -1.8, -4.6);
    ctx.bezierCurveTo(-1.0, -5.9, -0.9, -7.2, -1.2, -8.6);
    ctx.bezierCurveTo(1.4, -7.0, 2.8, -4.6, 2.4, -2.4);
    ctx.bezierCurveTo(2.2, -0.8, 1.4, 0, 0, 0);
    ctx.closePath();
    ctx.restore();
  };
  flame(1);
  ctx.fillStyle = linear(ctx, 12, 0.8, 12, 9.4, [[0, '#F2551C'], [1, '#FF8A1F']]);
  ctx.fill();
  ink(ctx, 0.55, 'rgba(176,52,16,0.85)');
  flame(0.72);
  ctx.fillStyle = linear(ctx, 12, 3, 12, 9.4, [[0, '#FFB23A'], [1, '#FFD45A']]);
  ctx.fill();
  flame(0.42);
  ctx.fillStyle = '#FFF8DC';
  ctx.fill();
  ellipse(ctx, 12.4, 8.9, 0.9, 0.5);
  ctx.fillStyle = 'rgba(90,140,255,0.55)';
  ctx.fill();
  ctx.restore();
}

// ─── Power-up badges (24x24): a coloured halo, then a bold outlined badge ───

function drawShawl(ctx: Ctx): void {
  badgeHalo(ctx, '56,156,255', '206,236,255');
  const shield = (): void => {
    ctx.beginPath();
    ctx.moveTo(4.3, 4.6);
    ctx.quadraticCurveTo(12, 2.2, 19.7, 4.6);
    ctx.lineTo(19.7, 11.0);
    ctx.bezierCurveTo(19.7, 16.0, 15.8, 19.6, 12, 21.6);
    ctx.bezierCurveTo(8.2, 19.6, 4.3, 16.0, 4.3, 11.0);
    ctx.closePath();
  };
  shield();
  ctx.fillStyle = linear(ctx, 6, 4, 18, 20, [[0, '#F45B50'], [0.45, PALETTE.kulluRed], [1, PALETTE.kulluRedDark]]);
  ctx.fill();
  clipped(ctx, shield, () => {
    // Kullu shawl border band: green edges, gold rules, bold diamonds on indigo
    ctx.fillStyle = '#2E9A4A';
    ctx.fillRect(0, 8.0, 24, 7.6);
    ctx.fillStyle = '#1E3A8C';
    ctx.fillRect(0, 9.2, 24, 5.2);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(0, 8.9, 24, 0.55);
    ctx.fillRect(0, 14.15, 24, 0.55);
    const diamond = (x: number, y: number, hw: number, hh: number): void => {
      ctx.beginPath();
      ctx.moveTo(x, y - hh); ctx.lineTo(x + hw, y); ctx.lineTo(x, y + hh); ctx.lineTo(x - hw, y);
      ctx.closePath();
    };
    for (const x of [5.4, 12, 18.6]) {
      diamond(x, 11.8, 2.4, 2.4);
      ctx.fillStyle = PALETTE.marigold; ctx.fill();
      diamond(x, 11.8, 1.1, 1.1);
      ctx.fillStyle = '#FFFFFF'; ctx.fill();
    }
    for (const x of [8.7, 15.3]) {
      diamond(x, 11.8, 0.9, 0.9);
      ctx.fillStyle = '#F45B50'; ctx.fill();
    }
    // Woven texture hint and shading
    ctx.fillStyle = linear(ctx, 4, 0, 20, 0, [[0, 'rgba(255,255,255,0.12)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(40,0,20,0.25)']]);
    ctx.fillRect(0, 0, 24, 24);
    // Gold inner rim
    shield();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.7;
    ctx.stroke();
  });
  shield();
  ink(ctx);
  // Crisp highlight on the top-left shoulder
  ctx.beginPath();
  ctx.moveTo(6.0, 7.6); ctx.quadraticCurveTo(6.2, 5.6, 9.4, 4.9);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawHadimba(ctx: Ctx): void {
  badgeHalo(ctx, '255,104,44', '255,214,150');
  const gem = (inset: number): void => {
    const r = 9.6 - inset;
    ctx.beginPath();
    ctx.moveTo(12, 12 - r);
    ctx.arcTo(12 + r, 12, 12, 12 + r, 1.6);
    ctx.arcTo(12, 12 + r, 12 - r, 12, 1.6);
    ctx.arcTo(12 - r, 12, 12, 12 - r, 1.6);
    ctx.arcTo(12, 12 - r, 12 + r, 12, 1.6);
    ctx.closePath();
  };
  gem(0);
  ctx.fillStyle = linear(ctx, 6, 4, 18, 20, [[0, '#E8463A'], [0.5, '#B4141F'], [1, '#6A0814']]);
  ctx.fill();
  clipped(ctx, () => gem(0), () => {
    gem(0);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2.0;
    ctx.stroke();
    // Inner warm glow behind the flame
    glow(ctx, 12, 13.5, 7, '255,170,60', 0.55);
  });
  gem(0);
  ink(ctx);

  // Flame leaning back, as if rushing forward
  const flame = (s: number): void => {
    ctx.save();
    ctx.translate(12, 18.2);
    ctx.scale(s * 0.92, s * 0.92);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-4.4, 0, -5.4, -4.2, -3.4, -7.4);
    ctx.bezierCurveTo(-2.4, -9.0, -1.8, -11.0, -2.6, -14.2);
    ctx.bezierCurveTo(1.6, -12.2, 5.4, -8.6, 4.6, -4.6);
    ctx.bezierCurveTo(4.2, -1.6, 2.4, 0, 0, 0);
    ctx.closePath();
    ctx.restore();
  };
  flame(1);
  ctx.fillStyle = linear(ctx, 12, 4.8, 12, 19, [[0, '#FF6A1E'], [1, '#E2321A']]);
  ctx.fill();
  ink(ctx);
  flame(0.68);
  ctx.fillStyle = linear(ctx, 12, 9, 12, 19, [[0, '#FFA42E'], [1, '#FFC23C']]);
  ctx.fill();
  flame(0.38);
  ctx.fillStyle = '#FFF4C2';
  ctx.fill();
  // Crisp highlight on the gem's top-left facet
  ctx.beginPath();
  ctx.moveTo(4.6, 11.0); ctx.lineTo(10.8, 4.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawBijli(ctx: Ctx): void {
  badgeHalo(ctx, '255,206,30', '255,246,170');
  const disc = (): void => { ctx.beginPath(); ctx.arc(12, 12, 9.4, 0, TAU); };
  disc();
  ctx.fillStyle = radial(ctx, 9, 8, 0.5, 13, [[0, '#4A5786'], [0.5, '#262D55'], [1, '#141834']]);
  ctx.fill();
  clipped(ctx, disc, () => {
    // Storm clouds across the top
    for (const [x, y, r] of [[6.4, 7.6, 3.2], [10.6, 6.2, 3.6], [15.4, 6.8, 3.4], [19.0, 8.6, 2.8]] as Array<[number, number, number]>) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = 'rgba(112,128,180,0.55)'; ctx.fill();
    }
    // Glow behind the bolt
    glow(ctx, 12, 12.5, 8, '255,220,80', 0.5);
    // Electric blue rim
    disc();
    ctx.strokeStyle = '#5AB0FF';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  });
  disc();
  ink(ctx);

  // Lightning bolt, bursting past the badge edge
  const bolt = (): void => {
    ctx.beginPath();
    ctx.moveTo(14.6, 1.6);
    ctx.lineTo(7.4, 13.2);
    ctx.lineTo(11.6, 13.0);
    ctx.lineTo(9.0, 22.4);
    ctx.lineTo(16.8, 10.0);
    ctx.lineTo(12.6, 10.2);
    ctx.lineTo(17.0, 1.6);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  bolt();
  ink(ctx, OUTLINE_W * 2);
  ctx.fillStyle = linear(ctx, 10, 2, 14, 22, [[0, '#FFF7B0'], [0.45, '#FFD724'], [1, '#F4A10E']]);
  ctx.fill();
  // Crisp white core
  ctx.beginPath();
  ctx.moveTo(14.4, 3.4); ctx.lineTo(9.6, 11.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawBeas(ctx: Ctx): void {
  badgeHalo(ctx, '30,192,240', '196,242,255');
  // Ripple where the drop meets the water
  ellipse(ctx, 12, 21.6, 8.0, 1.5);
  ctx.strokeStyle = 'rgba(150,220,255,0.75)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  const drop = (): void => {
    ctx.beginPath();
    ctx.moveTo(12, 1.8);
    ctx.bezierCurveTo(13.4, 5.2, 19.6, 9.2, 19.6, 14.2);
    ctx.bezierCurveTo(19.6, 18.4, 16.2, 21.8, 12, 21.8);
    ctx.bezierCurveTo(7.8, 21.8, 4.4, 18.4, 4.4, 14.2);
    ctx.bezierCurveTo(4.4, 9.2, 10.6, 5.2, 12, 1.8);
    ctx.closePath();
  };
  drop();
  ctx.fillStyle = radial(ctx, 10, 11, 0.5, 12, [[0, '#A6E6FF'], [0.38, '#3EA6EC'], [0.78, '#1C6CC0'], [1, '#124A92']]);
  ctx.fill();
  clipped(ctx, drop, () => {
    // Beas river waves inside the drop
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1;
    for (const y of [15.8, 18.6]) {
      ctx.beginPath();
      ctx.moveTo(4, y);
      ctx.bezierCurveTo(7, y - 1.4, 9, y + 1.4, 12, y);
      ctx.bezierCurveTo(15, y - 1.4, 17, y + 1.4, 20, y);
      ctx.stroke();
    }
    // Deeper water below the waves
    ctx.fillStyle = 'rgba(14,60,140,0.25)';
    ctx.fillRect(0, 16.6, 24, 8);
  });
  drop();
  ink(ctx);
  // Crisp highlight: curved reflection along the upper left
  ctx.beginPath();
  ctx.moveTo(9.6, 7.8);
  ctx.quadraticCurveTo(6.6, 10.6, 6.8, 14.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath(); ctx.arc(7.2, 16.0, 0.6, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();
  // A small healing glint
  starPath(ctx, 15.6, 11.0, 1.8);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
}

// ─── Particles ───
// particle-sparkle is tinted at runtime in some effects, so its centre is pure white
// (tint shows true) and only the arms are warm gold for the untinted uses.

function drawDust(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = radial(ctx, w / 2, h / 2, 0, w / 2, [
    [0, 'rgba(232,206,166,1)'], [0.5, 'rgba(214,184,140,0.85)'], [1, 'rgba(200,168,124,0)'],
  ]);
  ctx.fillRect(0, 0, w, h);
}

function drawSparkle(ctx: Ctx, w: number, h: number): void {
  const c = w / 2;
  ctx.fillStyle = radial(ctx, c, c, 0, c, [[0, 'rgba(255,236,140,0.7)'], [1, 'rgba(255,214,80,0)']]);
  ctx.fillRect(0, 0, w, h);
  starPath(ctx, c, c, c, 0.2);
  ctx.fillStyle = radial(ctx, c, c, 0, c, [[0, '#FFFFFF'], [0.4, '#FFF6C8'], [1, '#FFD34D']]);
  ctx.fill();
}

function drawRain(ctx: Ctx, w: number, h: number): void {
  // Mid-tone blue streak with a bright head: shows on the pale sky and on dark hills alike
  roundRect(ctx, w / 2 - 0.75, 0, 1.5, h, 0.75);
  ctx.fillStyle = linear(ctx, 0, 0, 0, h, [[0, 'rgba(84,132,186,0)'], [0.45, 'rgba(84,132,186,0.75)'], [0.8, 'rgba(120,168,214,1)'], [1, 'rgba(214,236,255,1)']]);
  ctx.fill();
}

function drawSnow(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = radial(ctx, w / 2, h / 2, 0, w / 2, [
    [0, 'rgba(255,255,255,1)'], [0.5, 'rgba(244,248,255,0.9)'], [1, 'rgba(220,232,255,0)'],
  ]);
  ctx.fillRect(0, 0, w, h);
}

function drawStar(ctx: Ctx, w: number, h: number): void {
  ctx.fillStyle = radial(ctx, w / 2, h / 2, 0, w * 0.72, [[0, 'rgba(255,252,236,1)'], [1, 'rgba(255,248,220,0.25)']]);
  ctx.fillRect(0, 0, w, h);
}

/** Every texture this file owns. */
export function pickupArt(): ArtSpec[] {
  return [
    { key: 'apple', w: 20, h: 22, draw: drawApple },
    { key: 'monal-feather', w: 16, h: 24, draw: drawMonalFeather },
    { key: 'dham-plate', w: 28, h: 24, draw: drawDhamPlate },
    { key: 'golden-monal', w: 32, h: 28, draw: drawGoldenMonal },
    { key: 'chai-tumbler', w: 14, h: 22, draw: drawChai },
    { key: 'siddu', w: 20, h: 16, draw: drawSiddu },
    { key: 'diya', w: 16, h: 18, draw: drawDiya },
    { key: 'shawl-powerup', w: 24, h: 24, draw: drawShawl },
    { key: 'hadimba-powerup', w: 24, h: 24, draw: drawHadimba },
    { key: 'bijli-powerup', w: 24, h: 24, draw: drawBijli },
    { key: 'beas-powerup', w: 24, h: 24, draw: drawBeas },
    { key: 'particle-dust', w: 4, h: 4, draw: drawDust },
    { key: 'particle-sparkle', w: 4, h: 4, draw: drawSparkle },
    { key: 'particle-rain', w: 2, h: 6, scale: 1, draw: drawRain },
    { key: 'particle-snow', w: 4, h: 4, scale: 1, draw: drawSnow },
    { key: 'particle-star', w: 2, h: 2, scale: 1, draw: drawStar },
  ];
}
