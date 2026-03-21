import Phaser from 'phaser';
import { AssetGenerator } from '../utils/AssetGenerator';
import { SoundGenerator } from '../utils/SoundGenerator';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create(): void {
    AssetGenerator.generateAll(this);
    SoundGenerator.init();
    this.scene.start('MenuScene');
  }
}
