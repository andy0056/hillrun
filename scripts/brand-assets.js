/*
 * Brand images (link preview + app icons), painted from the game's own art
 * (src/art) at full size, so they are as sharp as the art itself.
 *
 * The game has no binary art: these images are the one exception, because link
 * previews and home-screen icons must be real image files. Regenerate them
 * whenever the runner, the bus, the scenery or the palette changes:
 *
 *   1. npm run dev, open the game, wait for the menu.
 *   2. Paste this file into the browser console.
 *   3. Move the five downloaded files into public/ (icons go in public/icons/).
 *
 * Output: og-image.jpg (1200x630), apple-touch-icon.png (180),
 *         icon-192.png, icon-512.png, maskable-512.png.
 */
(async () => {
  const game = window.__GAME__;
  if (!game) throw new Error('Run this in a dev build: window.__GAME__ is missing');
  // Art is repainted at the size it is shown (world units x scale), never blown up
  const { paintArt } = await import('/src/art/index.ts');
  const { FONT_DISPLAY, FONT_BODY, CREATOR_NAME } = await import('/src/config.ts');
  const art = (key, scale) => {
    const c = paintArt(key, scale);
    if (!c) throw new Error(`No art for ${key}`);
    return c;
  };

  const OUTLINE = '#1A1A2E';
  const NAVY = '#14233F';
  const GOLD = '#FFD700';
  const DISPLAY = FONT_DISPLAY;
  const BODY = FONT_BODY;

  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    return [c, ctx];
  };
  const poly = (ctx, fill, pts) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  const pill = (ctx, x, y, w, h) => {
    const r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  /** A snow-capped peak: lit left face, shaded right face. */
  const peak = (ctx, x, y, base, half, light, dark, snow) => {
    poly(ctx, light, [x, y, x - half, base, x, base]);
    poly(ctx, dark, [x, y, x, base, x + half, base]);
    if (!snow) return;
    const w = half * snow / (base - y);
    poly(ctx, '#F5F5F5', [x, y, x - w, y + snow, x - w * 0.4, y + snow - snow * 0.3, x, y + snow + snow * 0.1]);
    poly(ctx, '#DDDDDD', [x, y, x, y + snow + snow * 0.1, x + w * 0.45, y + snow - snow * 0.27, x + w, y + snow]);
  };
  const border = (ctx, y, w, h) => {
    const strip = art('kullu-border', h / 8); // the strip is 8 units tall
    for (let x = 0; x < w; x += strip.width) ctx.drawImage(strip, x, y);
  };
  /** Draws a sprite with its feet on `footY`, centred on `cx`. `scale`: pixels per texture pixel (2 per unit). */
  const sprite = (ctx, key, cx, footY, scale, flip) => {
    const img = art(key, scale * 2);
    const w = img.width;
    const h = img.height;
    ctx.save();
    ctx.translate(cx, footY - h);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, flip ? -w / 2 : -w / 2, 0, w, h);
    ctx.restore();
  };
  // The link preview is a JPEG: WhatsApp skips preview images much over 300 KB,
  // and a painted scene is several times that as a PNG. Icons stay PNG.
  const toBlob = (c, name) => new Promise((res) =>
    name.endsWith('.jpg') ? c.toBlob(res, 'image/jpeg', 0.86) : c.toBlob(res, 'image/png'));

  // ─── Link preview: 1200x630 ───
  const drawOg = () => {
    const W = 1200, H = 630, B = 24, FOOT = 96;
    const [c, ctx] = canvas(W, H);
    const roadTop = 430;
    const footTop = H - B - FOOT;

    // The Kullu valley as in the game: sky, far peaks, near hills, tree line, road.
    // k = pixels per world unit; each strip sits where it does above the game's road.
    const k = 1.7;
    ctx.drawImage(art('sky', 1), 0, 0, 360, 500, 0, 0, W, roadTop);
    ctx.drawImage(art('mountains-far', k), 0, roadTop - 200 * k);
    ctx.drawImage(art('mountains-near', k), 0, roadTop - 160 * k);
    ctx.drawImage(art('trees', k), 0, roadTop - 100 * k);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, roadTop, W, footTop - roadTop);
    ctx.clip();
    const ground = art('ground', k);
    // Tiles overlap by 1px: each tile's last column is only partly painted
    for (let x = 0; x < W; x += ground.width - 1) ctx.drawImage(ground, x, roadTop);
    ctx.restore();

    // The chase: runner in front, HRTC bus right behind
    const footY = roadTop + 30;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(250, footY + 2, 150, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(640, footY + 2, 60, 8, 0, 0, Math.PI * 2); ctx.fill();
    sprite(ctx, 'hrtc-bus', 250, footY, 2.6, false);
    sprite(ctx, 'runner-run-0', 640, footY, 2.0, false);
    sprite(ctx, 'pothole', 900, footY + 14, 1.6, false);
    sprite(ctx, 'apple', 800, footY - 96, 1.5, false);
    sprite(ctx, 'apple', 1000, footY - 96, 1.5, false);
    sprite(ctx, 'temple-bell', 1110, footY - 96, 1.6, false);

    // Title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.font = `900 124px ${DISPLAY}`;
    ctx.strokeStyle = NAVY;
    ctx.lineWidth = 18;
    ctx.strokeText('HILL RUN', W / 2, 146);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('HILL RUN', W / 2, 146);

    ctx.fillStyle = OUTLINE;
    pill(ctx, W / 2 - 310, 166, 620, 68);
    ctx.fill();
    ctx.fillStyle = GOLD;
    pill(ctx, W / 2 - 304, 172, 608, 56);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.font = `700 34px ${BODY}`;
    ctx.fillStyle = NAVY;
    ctx.fillText('Himachal ka apna game', W / 2, 201);

    // Footer
    ctx.fillStyle = NAVY;
    ctx.fillRect(0, footTop, W, FOOT);
    ctx.fillStyle = GOLD;
    ctx.fillRect(0, footTop, W, 4);
    ctx.textAlign = 'left';
    ctx.font = `900 62px ${DISPLAY}`;
    ctx.fillStyle = GOLD;
    ctx.fillText('hillrun.fun', 48, footTop + FOOT / 2 + 4);
    ctx.textAlign = 'right';
    ctx.font = `700 30px ${BODY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Free hai · seedha browser mein khelo', W - 48, footTop + 44);
    ctx.font = `600 21px ${BODY}`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(`Made by ${CREATOR_NAME}`, W - 48, footTop + 76);

    border(ctx, 0, W, B);
    border(ctx, H - B, W, B);
    return c;
  };

  // ─── App icon: the runner's face and topi ───
  // `share` is the part of the icon's width the face may fill: maskable icons are
  // cropped to a circle, so their art stays inside the central 80%.
  const drawIcon = (size, share) => {
    const [c, ctx] = canvas(size, size);
    const sky = ctx.createLinearGradient(0, 0, 0, size);
    sky.addColorStop(0, '#4FB0E5');
    sky.addColorStop(1, '#BFE6F7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size, size);

    const base = size;
    peak(ctx, size * 0.16, size * 0.50, base, size * 0.42, '#7B8FA1', '#5A6A80', size * 0.10);
    peak(ctx, size * 0.86, size * 0.44, base, size * 0.46, '#7B8FA1', '#5A6A80', size * 0.11);
    ctx.fillStyle = '#4A7C59';
    ctx.fillRect(0, size * 0.86, size, size * 0.14);

    // Head and shoulders of the standing runner (x 6-30, y 0-26 in world units),
    // painted at the size it is shown
    const sx = 6, sy = 0, sw = 24, sh = 26;
    const scale = (size * share) / sw;
    const img = art('runner', scale);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(img, sx * scale, sy * scale, dw, dh, Math.round((size - dw) / 2), Math.round((size - dh) / 2 + size * 0.06), dw, dh);
    return c;
  };

  const files = [
    ['og-image.jpg', drawOg()],
    ['apple-touch-icon.png', drawIcon(180, 0.78)],
    ['icon-192.png', drawIcon(192, 0.78)],
    ['icon-512.png', drawIcon(512, 0.78)],
    ['maskable-512.png', drawIcon(512, 0.56)],
  ];

  const results = [];
  for (const [name, c] of files) {
    const blob = await toBlob(c, name);
    if (typeof window.__BRAND_SAVE__ === 'function') {
      await window.__BRAND_SAVE__(name, blob);
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    }
    results.push(`${name}: ${blob.size} bytes`);
  }
  window.__BRAND_RESULT__ = results;
  console.log(results.join('\n'));
})();
