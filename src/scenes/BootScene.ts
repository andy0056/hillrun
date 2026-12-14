import Phaser from 'phaser';
import { AssetGenerator } from '../utils/AssetGenerator';
import { SoundGenerator } from '../utils/SoundGenerator';
import { Haptic } from '../utils/HapticManager';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    void this.boot();
  }

  /**
   * Generates every asset, then starts the menu. Never rejects: whatever goes wrong ends in a
   * 'hillrun:boot-error' event, which index.html turns into a Reload button.
   */
  private async boot(): Promise<void> {
    const bar = document.getElementById('loading-bar');
    const text = document.getElementById('loading-text');

    const setProgress = (pct: number, label: string) => {
      if (bar) bar.style.width = `${pct}%`;
      if (text) text.textContent = label;
    };

    // Boot now spans several browser tasks, so the scene can be stopped between two of them.
    let stopped = false;
    const onStop = () => { stopped = true; };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, onStop);
    this.events.once(Phaser.Scenes.Events.DESTROY, onStop);

    // A step blocks the main thread, so the bar only repaints if the browser gets a turn first.
    // setTimeout, not requestAnimationFrame: rAF never fires in a background tab and boot has to
    // finish there too. A background tab also paints nothing and clamps timers to about one a
    // second, so there we skip the wait altogether.
    const letBrowserPaint = (): Promise<void> =>
      document.hidden
        ? Promise.resolve()
        : new Promise<void>(resolve => { setTimeout(resolve, 0); });

    // The progress shown while a step runs, then the step itself.
    const steps: Array<{ pct: number; label: string; run: () => void }> = [
      { pct: 5, label: 'Generating sprites...', run: () => AssetGenerator.generateCoreSprites(this) },
      { pct: 30, label: 'Building world...', run: () => AssetGenerator.generateBackgrounds(this) },
      { pct: 60, label: 'Adding details...', run: () => AssetGenerator.generateExtras(this) },
      // Upscale for high-DPI
      { pct: 80, label: 'Polishing...', run: () => AssetGenerator.finalizeTextures(this) },
      { pct: 95, label: 'Almost ready...', run: () => { SoundGenerator.init(); Haptic.init(); } },
    ];

    try {
      for (const step of steps) {
        setProgress(step.pct, step.label);
        await letBrowserPaint();
        if (stopped) throw new Error('BootScene was stopped before boot finished');
        step.run();
      }
      setProgress(100, 'Ready!');

      this.scene.start('MenuScene');

      // Remove loading overlay with fade
      const overlay = document.getElementById('loading-overlay');
      if (overlay) {
        overlay.classList.add('fade-out');
        setTimeout(() => overlay.remove(), 500);
      }

      window.dispatchEvent(new CustomEvent('hillrun:booted'));
    } catch (err) {
      console.error('[BootScene] boot failed', err);
      window.dispatchEvent(new CustomEvent('hillrun:boot-error'));
    }
  }
}
