import Phaser from 'phaser';
import { GROUND_Y } from '../config';

export class Apple extends Phaser.Physics.Arcade.Sprite {
  constructor(scene: Phaser.Scene, x: number) {
    const y = GROUND_Y - Phaser.Math.Between(40, 80);
    super(scene, x, y, 'apple');

    scene.add.existing(this);
    scene.physics.add.existing(this);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setSize(24, 26);
  }

  setSpeed(speed: number): void {
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(-speed);
  }
}
