import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config';

/**
 * A soft full-screen colour wash for big moments, used instead of Phaser's camera flash.
 *
 * camera.flash() paints the whole screen at full strength on its first frame and then
 * fades, which reads as a hard blink. In a long run those blinks came every few seconds.
 * A wash rises over a few frames to a low peak and fades out, so the moment glows
 * instead of blinking. Only one wash shows per scene: a new one takes over the old one
 * rather than stacking on top of it.
 */

/** faint: frequent moments. soft: rewards. medium: death and big changes. */
export type WashStrength = 'faint' | 'soft' | 'medium';

const PEAK_ALPHA: Record<WashStrength, number> = { faint: 0.12, soft: 0.2, medium: 0.28 };
const RISE_MS = 90;
const MIN_FADE_MS = 150;
// Above every gameplay and HUD layer (the highest depth in use is 26)
const WASH_DEPTH = 100;

let reducedMotionQuery: MediaQueryList | null | undefined;

/** True when the player's device is set to reduce motion */
export function prefersReducedMotion(): boolean {
  if (reducedMotionQuery === undefined) {
    reducedMotionQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  }
  return reducedMotionQuery?.matches ?? false;
}

const washes = new WeakMap<Phaser.Scene, Phaser.GameObjects.Rectangle>();

/**
 * Wash the screen with `color`. `durationMs` is the whole rise-and-fade.
 * Halved in strength when the device asks for reduced motion.
 */
export function screenWash(
  scene: Phaser.Scene,
  color: number,
  strength: WashStrength = 'soft',
  durationMs = 400,
): void {
  let rect = washes.get(scene);
  // A scene restart destroys its display list, so a stored rectangle can be dead
  if (!rect || !rect.active) {
    // Twice the world size, so camera shake, zoom and nudges never uncover an edge
    rect = scene.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH * 2, GAME_HEIGHT * 2, color, 1)
      .setDepth(WASH_DEPTH)
      .setAlpha(0);
    washes.set(scene, rect);
  }

  const wash = rect;
  scene.tweens.killTweensOf(wash);
  wash.setFillStyle(color, 1);

  const peak = Math.max(
    PEAK_ALPHA[strength] * (prefersReducedMotion() ? 0.5 : 1),
    wash.alpha,
  );
  scene.tweens.add({
    targets: wash,
    alpha: peak,
    duration: RISE_MS,
    ease: 'Sine.easeOut',
    onComplete: () => {
      scene.tweens.add({
        targets: wash,
        alpha: 0,
        duration: Math.max(durationMs - RISE_MS, MIN_FADE_MS),
        ease: 'Sine.easeInOut',
      });
    },
  });
}
