import Phaser from 'phaser';
import { GROUND_Y, TEMPLE_BELL_Y_OFFSET } from '../config';

export type ObstacleType = 'pothole' | 'monkey' | 'cow' | 'yak' | 'landslide' | 'temple-bell' | 'hrtc-bus';

const OBSTACLE_CONFIG: Record<ObstacleType, { width: number; height: number; groundOffset: number; elevated?: boolean }> = {
  pothole: { width: 40, height: 20, groundOffset: 10 },
  monkey: { width: 28, height: 36, groundOffset: 18 },
  cow: { width: 56, height: 40, groundOffset: 20 },
  yak: { width: 64, height: 44, groundOffset: 22 },
  landslide: { width: 44, height: 28, groundOffset: 14 },
  'temple-bell': { width: 24, height: 24, groundOffset: 0, elevated: true },
  'hrtc-bus': { width: 56, height: 40, groundOffset: 20 },
};

export class Obstacle extends Phaser.Physics.Arcade.Sprite {
  private static nextId = 0;
  readonly id: number;
  obstacleType: ObstacleType;
  /** Independent speed multiplier — e.g. the HRTC bus closes faster than world scroll */
  speedMultiplier: number = 1;

  constructor(scene: Phaser.Scene, x: number, type: ObstacleType) {
    const config = OBSTACLE_CONFIG[type];
    // Temple bell hangs low enough to require a slide
    const y = config.elevated ? GROUND_Y - TEMPLE_BELL_Y_OFFSET : GROUND_Y - config.groundOffset;
    super(scene, x, y, type);

    this.id = Obstacle.nextId++;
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
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(-speed * this.speedMultiplier);
  }
}
