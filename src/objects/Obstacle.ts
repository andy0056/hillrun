import Phaser from 'phaser';
import { GROUND_Y } from '../config';

export type ObstacleType = 'pothole' | 'monkey' | 'cow' | 'yak' | 'landslide' | 'temple-bell';

const OBSTACLE_CONFIG: Record<ObstacleType, { width: number; height: number; groundOffset: number; elevated?: boolean }> = {
  pothole: { width: 40, height: 20, groundOffset: 10 },
  monkey: { width: 28, height: 36, groundOffset: 18 },
  cow: { width: 56, height: 40, groundOffset: 20 },
  yak: { width: 64, height: 44, groundOffset: 22 },
  landslide: { width: 44, height: 28, groundOffset: 14 },
  'temple-bell': { width: 24, height: 24, groundOffset: 0, elevated: true },
};

export class Obstacle extends Phaser.Physics.Arcade.Sprite {
  obstacleType: ObstacleType;

  constructor(scene: Phaser.Scene, x: number, type: ObstacleType) {
    const config = OBSTACLE_CONFIG[type];
    // Temple bell hangs in the air at jump height
    const y = config.elevated ? GROUND_Y - 60 : GROUND_Y - config.groundOffset;
    super(scene, x, y, type);

    this.obstacleType = type;
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Display at original 1x size (texture is 2x for high-DPI)
    this.setDisplaySize(config.width, config.height);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setSize(config.width * 0.9, config.height * 0.9);
  }

  setSpeed(speed: number): void {
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(-speed);
  }
}
