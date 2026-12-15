import Phaser from 'phaser';
import { GROUND_Y, APPLE_SCORE_BONUS, FEATHER_SCORE_BONUS, DHAM_SCORE_BONUS, GOLDEN_MONAL_SCORE, ASSET_SCALE } from '../config';

export type CollectibleType = 'apple' | 'monal-feather' | 'dham-plate' | 'golden-monal' | 'topi';

const COLLECTIBLE_CONFIG: Record<CollectibleType, { textureKey: string; width: number; height: number; points: number }> = {
  'apple': { textureKey: 'apple', width: 24, height: 26, points: APPLE_SCORE_BONUS },
  'monal-feather': { textureKey: 'monal-feather', width: 16, height: 24, points: FEATHER_SCORE_BONUS },
  'dham-plate': { textureKey: 'dham-plate', width: 28, height: 24, points: DHAM_SCORE_BONUS },
  'golden-monal': { textureKey: 'golden-monal', width: 32, height: 28, points: GOLDEN_MONAL_SCORE },
  // Topi Vaapsi — dropped at death, reclaimed for apples (not score); spawned explicitly, never randomly
  'topi': { textureKey: 'topi', width: 20, height: 14, points: 0 },
};

const COLLECTIBLE_TYPES: CollectibleType[] = ['apple', 'apple', 'apple', 'monal-feather', 'monal-feather', 'dham-plate'];

export class Collectible extends Phaser.Physics.Arcade.Sprite {
  collectibleType: CollectibleType;
  pointValue: number;
  isGolden: boolean;

  /** `lift`: height above the road in px. Random (40-80) when left out; the daily road sets it. */
  constructor(scene: Phaser.Scene, x: number, type?: CollectibleType, lift?: number) {
    const chosenType = type || Phaser.Utils.Array.GetRandom(COLLECTIBLE_TYPES);
    const config = COLLECTIBLE_CONFIG[chosenType];
    const y = GROUND_Y - (lift ?? Phaser.Math.Between(40, 80));
    super(scene, x, y, config.textureKey);

    this.collectibleType = chosenType;
    this.pointValue = config.points;
    this.isGolden = chosenType === 'golden-monal';

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Display at original 1x size (texture is 2x for high-DPI)
    this.setDisplaySize(config.width, config.height);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    // Enlarge hitbox 30% for forgiving collisions + center on 2x texture
    const bw = Math.round(config.width * 1.3);
    const bh = Math.round(config.height * 1.3);
    const texW = config.width * ASSET_SCALE;
    const texH = config.height * ASSET_SCALE;
    body.setSize(bw, bh);
    body.setOffset((texW - bw) / 2, (texH - bh) / 2);
  }

  setSpeed(speed: number): void {
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(-speed);
  }
}
