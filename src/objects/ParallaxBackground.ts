import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y, ASSET_SCALE } from '../config';

type ZoneConfig = {
  mountainsFar: string;
  mountainsNear: string;
  trees: string;
  ground: string;
};

const ZONES: ZoneConfig[] = [
  { mountainsFar: 'mountains-far', mountainsNear: 'mountains-near', trees: 'trees', ground: 'ground' },
  { mountainsFar: 'mountains-far-shimla', mountainsNear: 'mountains-near-shimla', trees: 'trees-shimla', ground: 'ground-shimla' },
  { mountainsFar: 'mountains-far-spiti', mountainsNear: 'mountains-near-spiti', trees: 'trees-spiti', ground: 'ground-spiti' },
];

export class ParallaxBackground {
  private scene: Phaser.Scene;
  private sky: Phaser.GameObjects.TileSprite;
  private mountainsFar: Phaser.GameObjects.TileSprite;
  private mountainsNear: Phaser.GameObjects.TileSprite;
  private trees: Phaser.GameObjects.TileSprite;
  private ground: Phaser.GameObjects.TileSprite;
  private currentZone: number = 0;

  // Cloud layer
  private clouds: Phaser.GameObjects.Sprite[] = [];

  // Atmospheric depth fog
  private depthFog: Phaser.GameObjects.Rectangle;

  // Environmental details
  private birdTimer: Phaser.Time.TimerEvent | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.sky = scene.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0).setDepth(-5);
    this.mountainsFar = scene.add.tileSprite(0, GROUND_Y - 200, GAME_WIDTH, 200, 'mountains-far').setOrigin(0, 0).setDepth(-4);
    this.mountainsNear = scene.add.tileSprite(0, GROUND_Y - 160, GAME_WIDTH, 160, 'mountains-near').setOrigin(0, 0).setDepth(-3);
    this.trees = scene.add.tileSprite(0, GROUND_Y - 100, GAME_WIDTH, 120, 'trees').setOrigin(0, 0).setDepth(-2);

    const groundHeight = GAME_HEIGHT - GROUND_Y;
    const S = 1 / ASSET_SCALE;
    this.ground = scene.add.tileSprite(0, GROUND_Y, GAME_WIDTH, groundHeight, 'ground').setOrigin(0, 0).setDepth(-1).setTileScale(S, S);

    // Atmospheric depth fog between far and near mountains
    this.depthFog = scene.add.rectangle(
      GAME_WIDTH / 2, GROUND_Y - 200 + 60,
      GAME_WIDTH, 120,
      0xCCDDEE, 0
    ).setOrigin(0.5, 0.5).setDepth(-3.5);
    scene.tweens.add({ targets: this.depthFog, alpha: 0.25, duration: 2000 });

    // Spawn initial clouds
    this.spawnClouds();

    // Bird silhouettes in Kullu (zone 0)
    this.scheduleBird();
  }

  private spawnClouds(): void {
    // 3-4 clouds at random positions across the sky
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const cloud = this.scene.add.sprite(
        Math.random() * GAME_WIDTH,
        40 + Math.random() * 120,
        'cloud'
      ).setDepth(-4.5)
        .setAlpha(0.5 + Math.random() * 0.3)
        .setScale(0.8 + Math.random() * 0.6);
      this.clouds.push(cloud);
    }
  }

  private scheduleBird(): void {
    // Only in Kullu (zone 0)
    this.birdTimer = this.scene.time.addEvent({
      delay: 15000 + Math.random() * 10000,
      callback: () => {
        if (this.currentZone !== 0) return;
        const bird = this.scene.add.sprite(
          GAME_WIDTH + 10,
          60 + Math.random() * 100,
          'bird-silhouette'
        ).setDepth(-3.5).setScale(1.5);
        this.scene.tweens.add({
          targets: bird,
          x: -20,
          y: bird.y + (Math.random() * 30 - 15),
          duration: 6000 + Math.random() * 3000,
          ease: 'Linear',
          onComplete: () => bird.destroy(),
        });
      },
      loop: true,
    });
  }

  update(speed: number, delta: number): void {
    const factor = delta / 1000;
    this.mountainsFar.tilePositionX += speed * 0.1 * factor;
    this.mountainsNear.tilePositionX += speed * 0.3 * factor;
    this.trees.tilePositionX += speed * 0.5 * factor;
    this.ground.tilePositionX += speed * factor;

    // Clouds scroll independently (slower = depth illusion)
    const cloudSpeed = speed * 0.05 * factor;
    this.clouds.forEach(cloud => {
      cloud.x -= cloudSpeed;
      // Wrap around
      if (cloud.x < -40) {
        cloud.x = GAME_WIDTH + 40;
        cloud.y = 40 + Math.random() * 120;
      }
    });
  }

  /** Apply day cycle tint to sky and clouds */
  updateSkyTint(tint: number): void {
    this.sky.setTint(tint);
    this.clouds.forEach(c => c.setTint(tint));
  }

  /** Update depth fog color based on day phase */
  updateFogTint(phase: string): void {
    switch (phase) {
      case 'day':
        this.depthFog.setFillStyle(0xCCDDEE);
        break;
      case 'golden':
        this.depthFog.setFillStyle(0xFFBB77);
        break;
      case 'night':
        this.depthFog.setFillStyle(0x1A2344);
        break;
    }
  }

  /** Get far mountains reference for speed-reactive opacity */
  getMountainsFar(): Phaser.GameObjects.TileSprite {
    return this.mountainsFar;
  }

  /** Transition to a new zone with crossfade */
  setZone(zone: number): void {
    if (zone === this.currentZone || zone < 0 || zone >= ZONES.length) return;
    this.currentZone = zone;
    const config = ZONES[zone];

    // Crossfade: create new layers on top, fade in, then swap
    const groundHeight = GAME_HEIGHT - GROUND_Y;
    const newMF = this.scene.add.tileSprite(0, GROUND_Y - 200, GAME_WIDTH, 200, config.mountainsFar).setOrigin(0, 0).setDepth(-4).setAlpha(0);
    const newMN = this.scene.add.tileSprite(0, GROUND_Y - 160, GAME_WIDTH, 160, config.mountainsNear).setOrigin(0, 0).setDepth(-3).setAlpha(0);
    const newTR = this.scene.add.tileSprite(0, GROUND_Y - 100, GAME_WIDTH, 120, config.trees).setOrigin(0, 0).setDepth(-2).setAlpha(0);
    const S = 1 / ASSET_SCALE;
    const newGR = this.scene.add.tileSprite(0, GROUND_Y, GAME_WIDTH, groundHeight, config.ground).setOrigin(0, 0).setDepth(-1).setAlpha(0).setTileScale(S, S);

    // Copy tile positions
    newMF.tilePositionX = this.mountainsFar.tilePositionX;
    newMN.tilePositionX = this.mountainsNear.tilePositionX;
    newTR.tilePositionX = this.trees.tilePositionX;
    newGR.tilePositionX = this.ground.tilePositionX;

    const oldLayers = [this.mountainsFar, this.mountainsNear, this.trees, this.ground];

    // Fade in new layers
    this.scene.tweens.add({
      targets: [newMF, newMN, newTR, newGR],
      alpha: 1,
      duration: 1500,
      ease: 'Linear',
      onComplete: () => {
        oldLayers.forEach(l => l.destroy());
      },
    });

    // Fade out old layers
    this.scene.tweens.add({
      targets: oldLayers,
      alpha: 0,
      duration: 1500,
      ease: 'Linear',
    });

    this.mountainsFar = newMF;
    this.mountainsNear = newMN;
    this.trees = newTR;
    this.ground = newGR;
  }
}
