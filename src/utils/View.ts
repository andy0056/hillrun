import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, RENDER_SCALE } from '../config';

/**
 * Every scene works in GAME_WIDTH x GAME_HEIGHT world units. The canvas is RENDER_SCALE
 * times bigger, so each scene's camera zooms by RENDER_SCALE and looks at the middle of
 * the world. Call first thing in create().
 */
export function fitCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  cam.setZoom(RENDER_SCALE);
  cam.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
  // Default physics bounds come from the canvas size, which is no longer the world size
  const physics = (scene as unknown as { physics?: Phaser.Physics.Arcade.ArcadePhysics }).physics;
  physics?.world?.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);
}

/** A camera zoom of `z` relative to the normal view (1 = normal) */
export function viewZoom(z: number): number {
  return z * RENDER_SCALE;
}

/** Shift the view by (dx, dy) world units from its resting position */
export function nudgeCamera(scene: Phaser.Scene, dx: number, dy: number): void {
  scene.cameras.main.centerOn(GAME_WIDTH / 2 + dx, GAME_HEIGHT / 2 + dy);
}

/** Pointer y in world units (pointer.y is in canvas pixels) */
export function pointerWorldY(pointer: Phaser.Input.Pointer): number {
  return pointer.y / RENDER_SCALE;
}
