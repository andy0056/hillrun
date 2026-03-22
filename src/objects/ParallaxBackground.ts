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

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.sky = scene.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0).setDepth(-5);
    this.mountainsFar = scene.add.tileSprite(0, GROUND_Y - 200, GAME_WIDTH, 200, 'mountains-far').setOrigin(0, 0).setDepth(-4);
    this.mountainsNear = scene.add.tileSprite(0, GROUND_Y - 160, GAME_WIDTH, 160, 'mountains-near').setOrigin(0, 0).setDepth(-3);
    this.trees = scene.add.tileSprite(0, GROUND_Y - 100, GAME_WIDTH, 120, 'trees').setOrigin(0, 0).setDepth(-2);

    const groundHeight = GAME_HEIGHT - GROUND_Y;
    const S = 1 / ASSET_SCALE;
    this.ground = scene.add.tileSprite(0, GROUND_Y, GAME_WIDTH, groundHeight, 'ground').setOrigin(0, 0).setDepth(-1).setTileScale(S, S);
  }

  update(speed: number, delta: number): void {
    const factor = delta / 1000;
    this.mountainsFar.tilePositionX += speed * 0.1 * factor;
    this.mountainsNear.tilePositionX += speed * 0.3 * factor;
    this.trees.tilePositionX += speed * 0.5 * factor;
    this.ground.tilePositionX += speed * factor;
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
