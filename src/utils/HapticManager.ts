/**
 * HapticManager — Vibration feedback for mobile devices.
 * Uses navigator.vibrate() (Chrome Android). Gracefully no-ops on iOS Safari.
 * Respects both sound mute and independent haptic toggle.
 */

import { storage } from './SafeStorage';

const HAPTIC_KEY = 'hillrun-haptic';

class HapticManagerClass {
  private _enabled: boolean = true;
  private _supported: boolean = false;

  init(): void {
    try {
      this._supported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    } catch (_) {
      this._supported = false;
    }
    this._enabled = storage.getItem(HAPTIC_KEY) !== '0'; // enabled by default
  }

  get supported(): boolean {
    return this._supported;
  }

  get enabled(): boolean {
    return this._enabled;
  }

  toggle(): boolean {
    this._enabled = !this._enabled;
    storage.setItem(HAPTIC_KEY, this._enabled ? '1' : '0');
    return this._enabled;
  }

  /** Light tap — jumps, UI clicks (10-25ms) */
  light(ms: number = 15): void {
    this.vibrate(ms);
  }

  /** Medium buzz — collectibles, power-ups, landings (30-80ms) */
  medium(ms: number = 50): void {
    this.vibrate(ms);
  }

  /** Strong vibration — death, rare catches, major events (100-250ms) */
  strong(ms: number = 200): void {
    this.vibrate(ms);
  }

  /** Pattern vibration — alternating vibrate/pause durations */
  pattern(durations: number[]): void {
    if (!this._supported || !this._enabled) return;
    try {
      navigator.vibrate(durations);
    } catch (_) {
      // Silently fail
    }
  }

  private vibrate(ms: number): void {
    if (!this._supported || !this._enabled) return;
    try {
      navigator.vibrate(ms);
    } catch (_) {
      // Silently fail
    }
  }
}

export const Haptic = new HapticManagerClass();
