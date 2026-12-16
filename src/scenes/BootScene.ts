import Phaser from 'phaser';
import { fitCamera } from '../utils/View';
import { bakeArt } from '../art/ArtKit';
import { runnerArt } from '../art/runnerArt';
import { sceneryArt } from '../art/sceneryArt';
import { hazardArt } from '../art/hazardArt';
import { pickupArt } from '../art/pickupArt';
import { SoundGenerator } from '../utils/SoundGenerator';
import { Haptic } from '../utils/HapticManager';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    fitCamera(this);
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
      if (bar) {
        bar.style.animation = 'none'; // index.html moves it while the game downloads
        bar.style.width = `${pct}%`;
      }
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
      // Every texture is painted in code (src/art), so nothing is downloaded
      { pct: 65, label: 'Painting the runner...', run: () => bakeArt(this, runnerArt()) },
      { pct: 75, label: 'Painting the valley...', run: () => bakeArt(this, sceneryArt()) },
      { pct: 85, label: 'Adding details...', run: () => { bakeArt(this, hazardArt()); bakeArt(this, pickupArt()); } },
      { pct: 96, label: 'Almost ready...', run: () => { SoundGenerator.init(); Haptic.init(); } },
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
