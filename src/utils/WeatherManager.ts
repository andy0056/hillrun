import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config';
import { SoundGenerator } from './SoundGenerator';

type WeatherType = 'rain' | 'fog' | 'snow' | 'none';

export class WeatherManager {
  private scene: Phaser.Scene;
  private rainEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private snowEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private fogOverlay: Phaser.GameObjects.Rectangle | null = null;
  private currentWeather: WeatherType = 'none';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  setZoneWeather(zone: number): void {
    const newWeather: WeatherType = zone === 0 ? 'rain' : zone === 1 ? 'fog' : 'snow';
    if (newWeather === this.currentWeather) return;

    // Clean up previous weather
    this.cleanup();
    this.currentWeather = newWeather;

    switch (newWeather) {
      case 'rain':
        this.startRain();
        break;
      case 'fog':
        this.startFog();
        break;
      case 'snow':
        this.startSnow();
        break;
    }

    // Start zone-specific ambient sound
    SoundGenerator.startAmbience(zone);
  }

  /** Update rain angle based on game speed (higher speed = more tilted rain) */
  updateWindAngle(speed: number): void {
    if (this.rainEmitter) {
      // At 200 speed: 85-95 degrees (near vertical)
      // At 500 speed: 72-82 degrees (more angled)
      const angleShift = Math.min((speed - 200) / 300, 1) * 13;
      (this.rainEmitter as any).particleAngle = { min: 85 - angleShift, max: 95 - angleShift };
      (this.rainEmitter as any).particleSpeed = { min: 250 + speed * 0.3, max: 400 + speed * 0.3 };
    }
    if (this.snowEmitter) {
      // Snow drifts more at high speed
      const drift = Math.min((speed - 200) / 300, 1) * 15;
      (this.snowEmitter as any).particleAngle = { min: 80 - drift, max: 100 - drift };
    }
  }

  private startRain(): void {
    this.rainEmitter = this.scene.add.particles(0, 0, 'particle-rain', {
      x: { min: 0, max: GAME_WIDTH },
      y: -10,
      angle: { min: 85, max: 95 },
      speed: { min: 250, max: 400 },
      lifespan: 600,
      scale: { start: 0.8, end: 0.4 },
      alpha: { start: 0.4, end: 0.1 },
      frequency: 40,
      quantity: 2,
    });
    this.rainEmitter.setDepth(7);
  }

  private startFog(): void {
    this.fogOverlay = this.scene.add.rectangle(
      GAME_WIDTH / 2, GAME_HEIGHT / 2,
      GAME_WIDTH, GAME_HEIGHT,
      0xFFFFFF, 0.08
    ).setDepth(0);

    // Subtle breathing effect
    this.scene.tweens.add({
      targets: this.fogOverlay,
      alpha: 0.14,
      duration: 3000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private startSnow(): void {
    this.snowEmitter = this.scene.add.particles(0, 0, 'particle-snow', {
      x: { min: 0, max: GAME_WIDTH },
      y: -10,
      angle: { min: 80, max: 100 },
      speed: { min: 30, max: 60 },
      lifespan: 4000,
      scale: { start: 0.6, end: 0.2 },
      alpha: { start: 0.7, end: 0 },
      frequency: 100,
      quantity: 1,
    });
    this.snowEmitter.setDepth(7);
  }

  private cleanup(): void {
    if (this.rainEmitter) {
      this.rainEmitter.destroy();
      this.rainEmitter = null;
    }
    if (this.snowEmitter) {
      this.snowEmitter.destroy();
      this.snowEmitter = null;
    }
    if (this.fogOverlay) {
      this.scene.tweens.killTweensOf(this.fogOverlay);
      this.fogOverlay.destroy();
      this.fogOverlay = null;
    }
  }

  destroy(): void {
    this.cleanup();
  }
}
