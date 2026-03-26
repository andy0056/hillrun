import Phaser from 'phaser';
import { JUMP_VELOCITY, DOUBLE_JUMP_VELOCITY, GROUND_Y, SLIDE_DURATION, SLIDE_BODY_HEIGHT } from '../config';
import { SoundGenerator } from '../utils/SoundGenerator';

export class Player extends Phaser.Physics.Arcade.Sprite {
  private hasDoubleJumped: boolean = false;
  private _isSliding: boolean = false;
  private slideTimer: number = 0;
  private baseScaleX: number = 1;
  private baseScaleY: number = 1;

  constructor(scene: Phaser.Scene, x: number, texturePrefix: string = 'runner') {
    super(scene, x, GROUND_Y - 24, `${texturePrefix}-run-1`);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Display at original 1x size (texture is 2x for high-DPI)
    this.setDisplaySize(32, 48);
    this.baseScaleX = this.scaleX;
    this.baseScaleY = this.scaleY;

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);
    body.setSize(24, 44);
    body.setOffset(4, 4);

    // Create animations
    if (!scene.anims.exists('run')) {
      scene.anims.create({
        key: 'run',
        frames: [
          { key: `${texturePrefix}-run-0` },
          { key: `${texturePrefix}-run-1` },
          { key: `${texturePrefix}-run-2` },
          { key: `${texturePrefix}-run-1` },
        ],
        frameRate: 8,
        repeat: -1,
      });
    }
    if (!scene.anims.exists('jump')) {
      scene.anims.create({
        key: 'jump',
        frames: [{ key: `${texturePrefix}-jump` }],
        frameRate: 1,
        repeat: 0,
      });
    }
    if (!scene.anims.exists('dead')) {
      scene.anims.create({
        key: 'dead',
        frames: [{ key: `${texturePrefix}-dead` }],
        frameRate: 1,
        repeat: 0,
      });
    }
    if (!scene.anims.exists('slide')) {
      scene.anims.create({
        key: 'slide',
        frames: [{ key: `${texturePrefix}-slide` }],
        frameRate: 1,
        repeat: 0,
      });
    }

    this.play('run');
  }

  jump(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const isOnGround = body.blocked.down || body.touching.down;

    if (this._isSliding) return; // Can't jump while sliding

    if (isOnGround) {
      body.setVelocityY(JUMP_VELOCITY);
      this.play('jump');
      this.hasDoubleJumped = false;
      SoundGenerator.playJump();
    } else if (!this.hasDoubleJumped) {
      // Double jump (60% of normal jump)
      body.setVelocityY(DOUBLE_JUMP_VELOCITY);
      this.hasDoubleJumped = true;
      SoundGenerator.playJump();
    }
  }

  slide(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const isOnGround = body.blocked.down || body.touching.down;

    if (!isOnGround || this._isSliding) return;

    this._isSliding = true;
    this.slideTimer = SLIDE_DURATION;

    // Shrink collision body — keep feet at ground level
    body.setSize(24, SLIDE_BODY_HEIGHT);
    body.setOffset(4, 48 - SLIDE_BODY_HEIGHT); // Offset to keep at ground

    this.play('slide');
    this.setDisplaySize(32, 48); // Keep display size, the sprite itself looks crouched
  }

  updateSlide(delta: number): void {
    if (!this._isSliding) return;
    this.slideTimer -= delta;
    if (this.slideTimer <= 0) {
      this.endSlide();
    }
  }

  private endSlide(): void {
    this._isSliding = false;
    this.slideTimer = 0;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(24, 44);
    body.setOffset(4, 4);
    this.play('run');
  }

  get isSliding(): boolean {
    return this._isSliding;
  }

  land(): void {
    if (this._isSliding) return; // Don't interrupt slide
    this.play('run');
    SoundGenerator.playLand();
  }

  die(): void {
    if (this._isSliding) this.endSlide();
    this.play('dead');
    this.setTint(0xFF0000);
  }

  /** Update run animation speed based on game speed */
  updateRunSpeed(speed: number): void {
    if (this.anims.currentAnim?.key === 'run') {
      this.anims.msPerFrame = 1000 / (6 + (speed - 200) / 50);
    }
  }

  /** Kill any active scale tweens and reset to 1.0 */
  private resetScale(): void {
    this.scene.tweens.killTweensOf(this);
    this.setScale(this.baseScaleX, this.baseScaleY);
  }

  /** Squash-stretch on jump launch */
  squashJump(): void {
    this.resetScale();
    this.scene.tweens.add({
      targets: this,
      scaleY: this.baseScaleY * 1.2,
      scaleX: this.baseScaleX * 0.85,
      duration: 80,
      ease: 'Quad.easeOut',
      yoyo: true,
      onComplete: () => this.setScale(this.baseScaleX, this.baseScaleY),
    });
  }

  /** Squash on landing */
  squashLand(): void {
    this.resetScale();
    this.scene.tweens.add({
      targets: this,
      scaleY: this.baseScaleY * 0.8,
      scaleX: this.baseScaleX * 1.15,
      duration: 100,
      ease: 'Quad.easeOut',
      yoyo: true,
      onComplete: () => this.setScale(this.baseScaleX, this.baseScaleY),
    });
  }

  /** Brief pop on collectible pickup */
  popCollect(): void {
    this.resetScale();
    this.scene.tweens.add({
      targets: this,
      scaleX: this.baseScaleX * 1.15,
      scaleY: this.baseScaleY * 1.15,
      duration: 80,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => this.setScale(this.baseScaleX, this.baseScaleY),
    });
  }
}
