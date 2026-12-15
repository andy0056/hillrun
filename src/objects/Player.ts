import Phaser from 'phaser';
import { JUMP_VELOCITY, DOUBLE_JUMP_VELOCITY, GROUND_Y, SLIDE_DURATION, SLIDE_BODY_HEIGHT } from '../config';
import { SoundGenerator } from '../utils/SoundGenerator';
import { CostumeManager } from '../utils/CostumeManager';

const DEFAULT_TEXTURE_PREFIX = 'runner';

type RunnerAction = 'run' | 'jump' | 'dead' | 'slide';


// A tap this long before touchdown, with both jumps used up, jumps on landing
const JUMP_BUFFER_MS = 130;
export class Player extends Phaser.Physics.Arcade.Sprite {
  private hasDoubleJumped: boolean = false;
  private _isSliding: boolean = false;
  private slideTimer: number = 0;
  private baseScaleX: number = 1;
  private baseScaleY: number = 1;
  private readonly texturePrefix: string;

  /**
   * Animation key for an outfit. The default runner keeps the bare keys ('run', 'jump',
   * 'dead', 'slide') that other scenes play by name. A costume's keys are its texture
   * prefix + '-' + action, e.g. 'runner-gaddi-run'.
   */
  static animKey(texturePrefix: string, action: RunnerAction): string {
    return texturePrefix === DEFAULT_TEXTURE_PREFIX ? action : `${texturePrefix}-${action}`;
  }

  /**
   * Registers an outfit's four animations if they are not there yet. Animations are
   * game-wide and each outfit has its own keys, so changing costume between runs just
   * plays a different set: nothing is ever rebuilt or left pointing at the old frames.
   */
  static ensureAnimations(scene: Phaser.Scene, texturePrefix: string): void {
    const runKey = Player.animKey(texturePrefix, 'run');
    if (!scene.anims.exists(runKey)) {
      scene.anims.create({
        key: runKey,
        // Six-frame stride in play order (see src/art/runnerArt.ts for the key numbering):
        // near foot strikes, sinks, pushes off; far foot strikes, sinks, pushes off
        frames: [
          { key: `${texturePrefix}-run-0` },
          { key: `${texturePrefix}-run-1` },
          { key: `${texturePrefix}-run-3` },
          { key: `${texturePrefix}-run-2` },
          { key: `${texturePrefix}-run-4` },
          { key: `${texturePrefix}-run-5` },
        ],
        frameRate: 13,
        repeat: -1,
      });
    }
    const singleFrame: RunnerAction[] = ['jump', 'dead', 'slide'];
    for (const action of singleFrame) {
      const key = Player.animKey(texturePrefix, action);
      if (!scene.anims.exists(key)) {
        scene.anims.create({
          key,
          frames: [{ key: `${texturePrefix}-${action}` }],
          frameRate: 1,
          repeat: 0,
        });
      }
    }
  }

  /** A prefix whose frames were never generated would render as a blank box: use the default runner */
  private static usablePrefix(scene: Phaser.Scene, texturePrefix: string): string {
    return scene.textures.exists(`${texturePrefix}-run-1`) ? texturePrefix : DEFAULT_TEXTURE_PREFIX;
  }

  constructor(scene: Phaser.Scene, x: number, texturePrefix: string = CostumeManager.getTexturePrefix()) {
    super(scene, x, GROUND_Y - 24, `${Player.usablePrefix(scene, texturePrefix)}-run-1`);
    this.texturePrefix = Player.usablePrefix(scene, texturePrefix);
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

    // The bare 'run' / 'jump' / 'slide' keys are played by name elsewhere (the tutorial),
    // so they are always built from the default frames, whatever is being worn.
    Player.ensureAnimations(scene, DEFAULT_TEXTURE_PREFIX);
    Player.ensureAnimations(scene, this.texturePrefix);

    this.play(this.animFor('run'));
  }

  private animFor(action: RunnerAction): string {
    return Player.animKey(this.texturePrefix, action);
  }

  private jumpBufferedAt = -Infinity;

  jump(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const isOnGround = body.blocked.down || body.touching.down;

    if (this._isSliding) return; // Can't jump while sliding

    if (isOnGround) {
      body.setVelocityY(JUMP_VELOCITY);
      this.play(this.animFor('jump'));
      this.hasDoubleJumped = false;
      SoundGenerator.playJump();
    } else if (!this.hasDoubleJumped) {
      // Double jump (60% of normal jump)
      body.setVelocityY(DOUBLE_JUMP_VELOCITY);
      this.hasDoubleJumped = true;
      SoundGenerator.playJump();
    } else {
      // Both jumps spent: remember the tap, so one made just before touchdown still counts
      this.jumpBufferedAt = this.scene.time.now;
    }
  }

  /** True once if a spent-jump tap came within JUMP_BUFFER_MS of this landing */
  consumeBufferedJump(): boolean {
    const buffered = this.scene.time.now - this.jumpBufferedAt <= JUMP_BUFFER_MS;
    this.jumpBufferedAt = -Infinity;
    return buffered;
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

    this.play(this.animFor('slide'));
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
    this.play(this.animFor('run'));
  }

  get isSliding(): boolean {
    return this._isSliding;
  }

  land(): void {
    if (this._isSliding) return; // Don't interrupt slide
    this.play(this.animFor('run'));
    SoundGenerator.playLand();
  }

  die(): void {
    if (this._isSliding) this.endSlide();
    this.play(this.animFor('dead'));
    this.setTint(0xFF0000);
  }

  /** Update run animation speed based on game speed */
  updateRunSpeed(speed: number): void {
    if (this.anims.currentAnim?.key === this.animFor('run')) {
      // Six frames per stride now (was four): 12 fps at the start, 18 at top speed
      this.anims.msPerFrame = 1000 / (12 + (speed - 200) / 50);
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
