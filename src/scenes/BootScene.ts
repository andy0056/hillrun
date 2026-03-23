import Phaser from 'phaser';
import { AssetGenerator } from '../utils/AssetGenerator';
import { SoundGenerator } from '../utils/SoundGenerator';
import { Haptic } from '../utils/HapticManager';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    // Generate assets in chunks with progress reporting
    const bar = document.getElementById('loading-bar');
    const text = document.getElementById('loading-text');

    const setProgress = (pct: number, label: string) => {
      if (bar) bar.style.width = `${pct}%`;
      if (text) text.textContent = label;
    };

    // Step 1: Core sprites (30%)
    setProgress(5, 'Generating sprites...');
    AssetGenerator.generateCoreSprites(this);
    setProgress(30, 'Building world...');

    // Step 2: World/backgrounds (60%)
    AssetGenerator.generateBackgrounds(this);
    setProgress(60, 'Adding details...');

    // Step 3: Extras + particles (80%)
    AssetGenerator.generateExtras(this);
    setProgress(80, 'Polishing...');

    // Step 4: Upscale for high-DPI (95%)
    AssetGenerator.finalizeTextures(this);
    setProgress(95, 'Almost ready...');

    // Step 5: Sound + haptic init (100%)
    SoundGenerator.init();
    Haptic.init();
    setProgress(100, 'Ready!');

    // Remove loading overlay with fade
    const overlay = document.getElementById('loading-overlay');
    if (overlay) {
      overlay.classList.add('fade-out');
      setTimeout(() => overlay.remove(), 500);
    }

    this.scene.start('MenuScene');
  }
}
