import Phaser from 'phaser';
import { ASSET_SCALE } from '../config';

/**
 * One texture drawn with the Canvas 2D API: smooth curves, gradients and soft shading
 * instead of the old block-pixel style.
 *
 * `w` x `h` is the LOGICAL size, the same numbers the old generateTexture(key, w, h) call
 * used. The canvas is `scale` times bigger (default ASSET_SCALE = 2) and the context is
 * pre-scaled, so `draw` always works in logical units. Final texture pixel sizes therefore
 * match the old textures exactly, which keeps sprite sizes and collision bodies unchanged.
 */
export interface ArtSpec {
  key: string;
  w: number;
  h: number;
  /** Device pixels per logical unit in the texture. Default ASSET_SCALE (2). */
  scale?: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

/** Draws one spec onto a fresh canvas. Also used by the dev art gallery. */
export function renderArt(spec: ArtSpec): HTMLCanvasElement {
  const S = spec.scale ?? ASSET_SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(spec.w * S);
  canvas.height = Math.round(spec.h * S);
  // addCanvas() reads the pixels back once; willReadFrequently keeps that off the GPU
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(S, S);
  ctx.imageSmoothingEnabled = true;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  spec.draw(ctx, spec.w, spec.h);
  return canvas;
}

/** Bakes specs into the texture manager, replacing any texture with the same key */
export function bakeArt(scene: Phaser.Scene, specs: ArtSpec[]): void {
  for (const spec of specs) {
    const canvas = renderArt(spec);
    if (scene.textures.exists(spec.key)) scene.textures.remove(spec.key);
    scene.textures.addCanvas(spec.key, canvas);
  }
}

// ─── Small painting helpers shared by the art files ───

export type Stops = Array<[number, string]>;

export function linear(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: Stops): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

export function radial(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, stops: Stops, fx = x, fy = y): CanvasGradient {
  const g = ctx.createRadialGradient(fx, fy, r0, x, y, r1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

/** Rounded-rectangle path (does not fill) */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function ellipse(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(rx, 0.01), Math.max(ry, 0.01), rot, 0, Math.PI * 2);
}

/** Smooth closed curve through the given points (Catmull-Rom as Beziers). Path only. */
export function smoothShape(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, tension = 0.5): void {
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const t = tension / 3;
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t,
      p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t,
      p2[0], p2[1],
    );
  }
  ctx.closePath();
}

/** Soft oval contact shadow, e.g. under a character or object resting on the road */
export function contactShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, alpha = 0.3): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  ctx.fillStyle = radial(ctx, 0, 0, 0, rx, [[0, `rgba(20,16,30,${alpha})`], [1, 'rgba(20,16,30,0)']]);
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Fills the current path, then strokes it with a soft dark outline */
export function fillOutlined(ctx: CanvasRenderingContext2D, fill: string | CanvasGradient, outline = 'rgba(30,22,40,0.85)', width = 1): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (width > 0) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** Deterministic pseudo-random numbers for texture details (same art every boot) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Shared look ───
// Gameplay sprites: soft dark outline (a deep plum-navy, never pure black), light from the
// upper left, one gradient per major shape, a crisp highlight, a small contact shadow.
// Scenery: no outlines, atmospheric perspective (farther = lighter, bluer, less contrast).
export const INK = 'rgba(34,24,48,0.9)';
export const INK_SOFT = 'rgba(34,24,48,0.55)';
export const OUTLINE_W = 0.9;
export const PALETTE = {
  kulluRed: '#C8323A', kulluRedDark: '#8E1F2A',
  marigold: '#F4A825', saffron: '#F07F1E', gold: '#FFD34D',
  pine: '#2F5D3A', pineDark: '#1C3B27', meadow: '#7DB35A',
  slate: '#5D6B7E', slateDark: '#3A4456',
  snow: '#F7FAFF', snowShadow: '#B9C9E3',
  wood: '#7A4E2D', woodDark: '#4E2F1A',
  skin: '#E2A97E', skinShade: '#C1835A',
  appleRed: '#D9302C', leaf: '#4E9A3A',
  skyTop: '#5FA8E8', skyHorizon: '#CFE8F7',
} as const;
