import Phaser from 'phaser';
import { GRAVITY, JUMP_VELOCITY, DOUBLE_JUMP_VELOCITY, DROP_VELOCITY, GROUND_Y, SLIDE_DURATION, SLIDE_BODY_HEIGHT } from '../config';
import { SoundGenerator } from '../utils/SoundGenerator';
import { CostumeManager } from '../utils/CostumeManager';
import { Ahead, JumpPhysics, blocksTakeoff, dropIsClear, landsSoon, midAirTap, secondJumpSpeed } from '../sim/tap';

const DEFAULT_TEXTURE_PREFIX = 'runner';

type RunnerAction = 'run' | 'jump' | 'dead' | 'slide';

const PHYSICS: JumpPhysics = { gravity: GRAVITY, jump: -JUMP_VELOCITY, secondJump: -DOUBLE_JUMP_VELOCITY };

// A slide goes on this long (s) past its end if a bell is about to reach the runner:
// it must never stand them up right into one.
const SLIDE_BELL_GRACE = 0.08;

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

  // ─── Taps and swipes ───
  // A tap or swipe is never thrown away because of what the runner happens to be
  // doing. What cannot be done this instant is kept, and done at the first moment
  // it can be (see updateMoves and land).

  // A tap made just before touchdown, waiting for it
  private jumpOnLanding = false;
  // A tap made during a slide, waiting for the bell overhead to pass
  private tapAfterBell = false;
  // A swipe made in the air: slide on touchdown, and drop there once nothing is below
  private slideOnLanding = false;

  private get onGround(): boolean {
    const body = this.body as Phaser.Physics.Arcade.Body;
    return body.blocked.down || body.touching.down;
  }

  /** Feet above the road (px) and upward speed (px/s) */
  private get flight(): { height: number; up: number } {
    const body = this.body as Phaser.Physics.Arcade.Body;
    return { height: Math.max(0, GROUND_Y - body.bottom), up: -body.velocity.y };
  }

  /** A tap. `ahead`: what is on the road in front of the runner. */
  tap(ahead: readonly Ahead[]): void {
    if (this._isSliding) {
      if (blocksTakeoff(ahead.filter(a => a.bell), PHYSICS)) this.tapAfterBell = true;
      else this.jump();
      return;
    }
    if (this.onGround) {
      this.jump();
      return;
    }
    // A tap after a swipe takes the swipe back
    this.slideOnLanding = false;
    if (!this.hasDoubleJumped && midAirTap(this.flight, ahead, PHYSICS) === 'second') this.jump();
    else if (landsSoon(this.flight, GRAVITY)) this.jumpOnLanding = true;
  }

  /** A swipe down. In the air it is a quick way back to the road, then a slide. */
  swipeDown(ahead: readonly Ahead[]): void {
    this.jumpOnLanding = false;
    this.tapAfterBell = false;
    if (this.onGround) {
      this.slide();
      return;
    }
    this.slideOnLanding = true;
    this.dropIfClear(ahead);
  }

  private dropIfClear(ahead: readonly Ahead[]): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body.velocity.y >= DROP_VELOCITY) return;
    if (dropIsClear(this.flight, ahead, DROP_VELOCITY, GRAVITY)) body.setVelocityY(DROP_VELOCITY);
  }

  /** Every frame: finishes the slide, and does the taps and swipes that had to wait. */
  updateMoves(delta: number, ahead: readonly Ahead[]): void {
    if (this._isSliding) {
      const bells = ahead.filter(a => a.bell);
      if (this.tapAfterBell && !blocksTakeoff(bells, PHYSICS)) {
        this.jump();
        return;
      }
      this.slideTimer -= delta;
      if (this.slideTimer <= 0 && !bells.some(b => b.from < SLIDE_BELL_GRACE && b.to > 0)) this.endSlide();
    } else if (this.slideOnLanding && !this.onGround) {
      this.dropIfClear(ahead);
    }
  }

  /** Forgets anything still waiting (a revive starts clean) */
  clearHeldMoves(): void {
    this.jumpOnLanding = false;
    this.tapAfterBell = false;
    this.slideOnLanding = false;
  }

  /** The jump itself: off the road, out of a slide, or a second one in the air. */
  jump(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    // Two taps in one frame: already taking off
    if (this.onGround && body.velocity.y < 0) return;
    if (this._isSliding) this.endSlide();
    this.tapAfterBell = false;
    this.jumpOnLanding = false;

    if (this.onGround) {
      body.setVelocityY(JUMP_VELOCITY);
      this.play(this.animFor('jump'));
      this.hasDoubleJumped = false;
      SoundGenerator.playJump();
    } else if (!this.hasDoubleJumped) {
      body.setVelocityY(-secondJumpSpeed(this.flight.up, PHYSICS.secondJump));
      this.hasDoubleJumped = true;
      SoundGenerator.playDoubleJump();
    } else {
      return;
    }
    this.squashJump();
  }

  private slide(): void {
    // A second swipe starts the slide over: the first one may have come too early
    this.slideTimer = SLIDE_DURATION;
    if (this._isSliding) return;
    const body = this.body as Phaser.Physics.Arcade.Body;

    this._isSliding = true;

    // Shrink collision body — keep feet at ground level
    body.setSize(24, SLIDE_BODY_HEIGHT);
    body.setOffset(4, 48 - SLIDE_BODY_HEIGHT); // Offset to keep at ground

    this.play(this.animFor('slide'));
    this.resetScale(); // Keep display size, the sprite itself looks crouched
  }

  private endSlide(): void {
    this._isSliding = false;
    this.slideTimer = 0;
    this.lastSlideEndAt = this.scene.time.now;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(24, 44);
    body.setOffset(4, 4);
    this.play(this.animFor('run'));
  }

  private lastSlideEndAt = -Infinity;
  private lastLandingAt = -Infinity;

  /** What the runner was doing, for working out why they were hit */
  get situation(): { airborne: boolean; up: number; sliding: boolean; sinceLanding: number; sinceSlide: number; usedSecondJump: boolean } {
    const { height, up } = this.flight;
    const now = this.scene.time.now;
    return {
      airborne: height > 1,
      up,
      sliding: this._isSliding,
      sinceLanding: now - this.lastLandingAt,
      sinceSlide: now - this.lastSlideEndAt,
      usedSecondJump: this.hasDoubleJumped,
    };
  }

  get isSliding(): boolean {
    return this._isSliding;
  }

  /** Touchdown: goes straight into the slide or the jump that was waiting for it. */
  land(): void {
    const jumpNow = this.jumpOnLanding;
    const slideNow = this.slideOnLanding;
    this.lastLandingAt = this.scene.time.now;
    this.clearHeldMoves();
    if (this._isSliding) return; // Don't interrupt slide
    if (slideNow) {
      this.slide();
    } else if (jumpNow) {
      this.jump();
    } else {
      this.play(this.animFor('run'));
      this.squashLand();
      SoundGenerator.playLand();
    }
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
  private squashJump(): void {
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
  private squashLand(): void {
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
