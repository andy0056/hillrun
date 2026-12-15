import Phaser from 'phaser';
import { ASSET_SCALE } from '../config';
import { renderArt, roundRect, linear } from './ArtKit';

function mix(c: number, toward: number, t: number): string {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const R = (toward >> 16) & 255, G = (toward >> 8) & 255, B = toward & 255;
  const m = (a: number, z: number) => Math.round(a + (z - a) * t);
  return `rgb(${m(r, R)},${m(g, G)},${m(b, B)})`;
}

const PAD_X = 4;
const PAD_TOP = 3;
const PAD_BOTTOM = 8;

/**
 * A rounded, glossy, slightly raised button face of w x h world units centred on (x, y):
 * soft drop shadow, a darker lip along the bottom, gradient body, light top sheen and an
 * optional coloured rim. Purely visual: keep the existing rectangle as the hit area.
 */
export function buttonFace(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number, base: number,
  opts: { rim?: number; radius?: number } = {},
): Phaser.GameObjects.Image {
  const radius = opts.radius ?? Math.min(h / 2, 14);
  const key = `btnface-${w}x${h}-${base.toString(16)}-${opts.rim?.toString(16) ?? 'n'}-${radius}`;
  if (!scene.textures.exists(key)) {
    const canvas = renderArt({
      key, w: w + PAD_X * 2, h: h + PAD_TOP + PAD_BOTTOM,
      draw: (ctx) => {
        const x0 = PAD_X, y0 = PAD_TOP;
        // Drop shadow
        ctx.save();
        ctx.shadowColor = 'rgba(20,14,30,0.35)';
        ctx.shadowBlur = 5 * ASSET_SCALE;
        ctx.shadowOffsetY = 2 * ASSET_SCALE;
        roundRect(ctx, x0, y0 + 2, w, h, radius);
        ctx.fillStyle = mix(base, 0x000000, 0.45);
        ctx.fill();
        ctx.restore();
        // Lip (the button's raised edge)
        roundRect(ctx, x0, y0 + 2, w, h, radius);
        ctx.fillStyle = mix(base, 0x000000, 0.38);
        ctx.fill();
        // Body
        roundRect(ctx, x0, y0, w, h - 1, radius);
        ctx.fillStyle = linear(ctx, 0, y0, 0, y0 + h, [[0, mix(base, 0xffffff, 0.22)], [0.55, mix(base, 0x000000, 0)], [1, mix(base, 0x000000, 0.14)]]);
        ctx.fill();
        // Sheen on the upper half
        ctx.save();
        roundRect(ctx, x0, y0, w, h - 1, radius);
        ctx.clip();
        roundRect(ctx, x0 + 3, y0 + 2, w - 6, h * 0.42, Math.max(radius - 3, 2));
        ctx.fillStyle = linear(ctx, 0, y0, 0, y0 + h * 0.45, [[0, 'rgba(255,255,255,0.38)'], [1, 'rgba(255,255,255,0.04)']]);
        ctx.fill();
        ctx.restore();
        // Rim
        roundRect(ctx, x0 + 0.6, y0 + 0.6, w - 1.2, h - 2.2, radius);
        ctx.lineWidth = opts.rim !== undefined ? 1.6 : 1;
        ctx.strokeStyle = opts.rim !== undefined ? mix(opts.rim, 0xffffff, 0.1) : 'rgba(255,255,255,0.35)';
        ctx.stroke();
      },
    });
    scene.textures.addCanvas(key, canvas);
  }
  // Origin so that the body (not the shadow padding) is centred on (x, y)
  const tw = w + PAD_X * 2, th = h + PAD_TOP + PAD_BOTTOM;
  return scene.add.image(x, y, key)
    .setOrigin((PAD_X + w / 2) / tw, (PAD_TOP + h / 2) / th)
    .setScale(1 / ASSET_SCALE)
    .setDepth(1);
}

/** A rounded translucent card (w x h, centred) with a thin coloured rim. Visual only. */
export function panelFace(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number,
  fill: number, alpha: number, rim: number, radius = 12,
): Phaser.GameObjects.Image {
  const key = `panel-${w}x${h}-${fill.toString(16)}-${alpha}-${rim.toString(16)}-${radius}`;
  if (!scene.textures.exists(key)) {
    const canvas = renderArt({
      key, w: w + 2, h: h + 2,
      draw: (ctx) => {
        roundRect(ctx, 1, 1, w, h, radius);
        ctx.fillStyle = linear(ctx, 0, 1, 0, h + 1, [[0, toRgba(fill, alpha * 0.8)], [1, toRgba(fill, alpha * 1.25)]]);
        ctx.fill();
        roundRect(ctx, 1.5, 1.5, w - 1, h - 1, radius);
        ctx.lineWidth = 1;
        ctx.strokeStyle = toRgba(rim, 0.75);
        ctx.stroke();
      },
    });
    scene.textures.addCanvas(key, canvas);
  }
  return scene.add.image(x, y, key).setScale(1 / ASSET_SCALE);
}

function toRgba(c: number, a: number): string {
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${Math.min(1, a)})`;
}
