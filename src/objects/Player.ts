import Phaser from 'phaser';
import { JUMP_VELOCITY, GROUND_Y } from '../config';
import { SoundGenerator } from '../utils/SoundGenerator';

export class Player extends Phaser.Physics.Arcade.Sprite {
  constructor(scene: Phaser.Scene, x: number) {
    super(scene, x, GROUND_Y - 24, 'runner-run-1');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Display at original 1x size (texture is 2x for high-DPI)
    this.setDisplaySize(32, 48);

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);
    body.setSize(20, 44);
    body.setOffset(6, 4);

    // Create animations
    if (!scene.anims.exists('run')) {
      scene.anims.create({
        key: 'run',
        frames: [
          { key: 'runner-run-0' },
          { key: 'runner-run-1' },
          { key: 'runner-run-2' },
          { key: 'runner-run-1' },
        ],
        frameRate: 8,
        repeat: -1,
      });
    }
    if (!scene.anims.exists('jump')) {
      scene.anims.create({
        key: 'jump',
        frames: [{ key: 'runner-jump' }],
        frameRate: 1,
        repeat: 0,
      });
    }
    if (!scene.anims.exists('dead')) {
      scene.anims.create({
        key: 'dead',
        frames: [{ key: 'runner-dead' }],
        frameRate: 1,
        repeat: 0,
      });
    }

    this.play('run');
  }

  jump(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body.blocked.down || body.touching.down) {
      body.setVelocityY(JUMP_VELOCITY);
      this.play('jump');
      SoundGenerator.playJump();
    }
  }

  land(): void {
    this.play('run');
    SoundGenerator.playLand();
  }

  die(): void {
    this.play('dead');
    this.setTint(0xFF0000);
  }

  /** Update run animation speed based on game speed */
  updateRunSpeed(speed: number): void {
    if (this.anims.currentAnim?.key === 'run') {
      this.anims.msPerFrame = 1000 / (6 + (speed - 200) / 50);
    }
  }
}
