import Phaser from 'phaser';
import { GROUND_Y, ASSET_SCALE } from '../config';

export type PowerUpType = 'shawl' | 'hadimba-sprint' | 'bijli-lightning' | 'beas-healing';

const POWERUP_CONFIG: Record<PowerUpType, { textureKey: string }> = {
  'shawl': { textureKey: 'shawl-powerup' },
  'hadimba-sprint': { textureKey: 'hadimba-powerup' },
  'bijli-lightning': { textureKey: 'bijli-powerup' },
  'beas-healing': { textureKey: 'beas-powerup' },
};

const POWERUP_TYPES: PowerUpType[] = ['shawl', 'hadimba-sprint', 'bijli-lightning', 'beas-healing'];

export class PowerUp extends Phaser.Physics.Arcade.Sprite {
  powerUpType: PowerUpType;

  /** `lift`: height above the road in px. Random (50-70) when left out; the daily road sets it. */
  constructor(scene: Phaser.Scene, x: number, type?: PowerUpType, lift?: number) {
    const chosenType = type || Phaser.Utils.Array.GetRandom(POWERUP_TYPES);
    const config = POWERUP_CONFIG[chosenType];
    const y = GROUND_Y - (lift ?? Phaser.Math.Between(50, 70));
    super(scene, x, y, config.textureKey);

    this.powerUpType = chosenType;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Display at original 1x size (texture is 2x for high-DPI)
    this.setDisplaySize(24, 24);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    // Enlarge hitbox + center on 2x texture
    const bSize = 30;
    const texSize = 24 * ASSET_SCALE;
    body.setSize(bSize, bSize);
    body.setOffset((texSize - bSize) / 2, (texSize - bSize) / 2);
  }

  setSpeed(speed: number): void {
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(-speed);
  }
}
