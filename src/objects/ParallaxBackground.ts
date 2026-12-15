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

/** One scrolling strip: where it sits, its depth, and its speed as a fraction of the road's */
interface LayerDef { key: keyof ZoneConfig; y: number; h: number; depth: number; rate: number }

const LAYERS: LayerDef[] = [
  { key: 'mountainsFar', y: GROUND_Y - 200, h: 200, depth: -4, rate: 0.1 },
  { key: 'mountainsNear', y: GROUND_Y - 160, h: 160, depth: -3, rate: 0.3 },
  { key: 'trees', y: GROUND_Y - 100, h: 120, depth: -2, rate: 0.5 },
  // rate 1: the road moves exactly with the obstacles standing on it
  { key: 'ground', y: GROUND_Y, h: GAME_HEIGHT - GROUND_Y, depth: -1, rate: 1 },
];

const CROSSFADE_MS = 1500;

export class ParallaxBackground {
  private scene: Phaser.Scene;
  private sky: Phaser.GameObjects.TileSprite;
  /** Current zone's strips, in LAYERS order */
  private layers: Phaser.GameObjects.TileSprite[];
  /** The previous zone's strips while they fade out; they keep scrolling so nothing freezes */
  private fading: Array<{ sprite: Phaser.GameObjects.TileSprite; rate: number }> = [];
  private currentZone: number = 0;

  // Cloud layer
  private clouds: Phaser.GameObjects.Sprite[] = [];

  // Atmospheric depth fog
  private depthFog: Phaser.GameObjects.Rectangle;

  // Environmental details
  private birdTimer: Phaser.Time.TimerEvent | null = null;
  private gliderSkyTint = 0xffffff;
  private gliders = new Set<Phaser.GameObjects.Image>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.sky = scene.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'sky').setOrigin(0, 0).setDepth(-5);
    this.layers = LAYERS.map(def => this.makeLayer(def, ZONES[0][def.key]));

    // Atmospheric depth fog between far and near mountains
    this.depthFog = scene.add.rectangle(
      GAME_WIDTH / 2, GROUND_Y - 200 + 60,
      GAME_WIDTH, 120,
      0xCCDDEE, 0
    ).setOrigin(0.5, 0.5).setDepth(-3.5);
    scene.tweens.add({ targets: this.depthFog, alpha: 0.1, duration: 2000 });

    // Spawn initial clouds
    this.spawnClouds();

    // Bird silhouettes in Kullu (zone 0)
    this.scheduleBird();

    // Paragliders over Kullu and Shimla: the first comes early so it is seen
    this.scheduleParaglider(2500 + Math.random() * 2500);
  }

  /** Every 16-26 s a paraglider sets off across the sky, far off and slow (a crossing takes 24-32 s). */
  private scheduleParaglider(delay: number): void {
    this.scene.time.delayedCall(delay, () => {
      if (this.currentZone <= 1) this.launchParaglider();
      this.scheduleParaglider(16000 + Math.random() * 10000);
    });
  }

  private launchParaglider(): void {
    if (!this.scene.textures.exists('paraglider')) return;
    const scale = 0.75 + Math.random() * 0.35;
    const y = 80 + Math.random() * 130;
    const glider = this.scene.add.image(GAME_WIDTH + 24, y, 'paraglider')
      .setDepth(-4.4)
      .setScale(scale / ASSET_SCALE)
      .setAngle(-3)
      .setTint(this.gliderSkyTint);
    this.gliders.add(glider);
    // Gentle bob and sway while it glides across
    this.scene.tweens.add({
      targets: glider,
      y: y + 6,
      angle: 3,
      duration: 2600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.scene.tweens.add({
      targets: glider,
      x: -24,
      duration: 24000 + Math.random() * 8000,
      ease: 'Linear',
      onComplete: () => {
        this.gliders.delete(glider);
        this.scene.tweens.killTweensOf(glider);
        glider.destroy();
      },
    });
  }

  /**
   * Builds one strip. Textures may be painted at 1x or 2x their logical size, so the
   * tile scale fits the texture's height to the strip: the art always shows at its
   * logical size, just sharper when it was painted at 2x.
   */
  private makeLayer(def: LayerDef, textureKey: string): Phaser.GameObjects.TileSprite {
    const layer = this.scene.add.tileSprite(0, def.y, GAME_WIDTH, def.h, textureKey)
      .setOrigin(0, 0).setDepth(def.depth);
    // (a TileSprite's own .frame is its internal canvas, so ask the texture manager)
    const s = def.h / this.scene.textures.getFrame(textureKey).height;
    return layer.setTileScale(s, s);
  }

  /** Moves a strip left by worldDx world units. tilePositionX counts texture pixels. */
  private scroll(layer: Phaser.GameObjects.TileSprite, worldDx: number): void {
    layer.tilePositionX += worldDx / layer.tileScaleX;
  }

  private spawnClouds(): void {
    // 3-4 clouds at random positions across the sky
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const cloud = this.scene.add.sprite(
        Math.random() * GAME_WIDTH,
        40 + Math.random() * 120,
        'cloud'
      ).setDepth(-4.5)
        .setAlpha(0.5 + Math.random() * 0.3)
        .setScale(0.8 + Math.random() * 0.6);
      this.clouds.push(cloud);
    }
  }

  private scheduleBird(): void {
    // Only in Kullu (zone 0)
    this.birdTimer = this.scene.time.addEvent({
      delay: 15000 + Math.random() * 10000,
      callback: () => {
        if (this.currentZone !== 0) return;
        const bird = this.scene.add.sprite(
          GAME_WIDTH + 10,
          60 + Math.random() * 100,
          'bird-silhouette'
        ).setDepth(-3.5).setScale(1.5);
        this.scene.tweens.add({
          targets: bird,
          x: -20,
          y: bird.y + (Math.random() * 30 - 15),
          duration: 6000 + Math.random() * 3000,
          ease: 'Linear',
          onComplete: () => bird.destroy(),
        });
      },
      loop: true,
    });
  }

  update(speed: number, delta: number): void {
    // world units the road (and every obstacle on it) moved this frame
    const dx = speed * (delta / 1000);
    LAYERS.forEach((def, i) => this.scroll(this.layers[i], dx * def.rate));
    for (const f of this.fading) this.scroll(f.sprite, dx * f.rate);

    // Clouds scroll independently (slower = depth illusion)
    const cloudSpeed = dx * 0.05;
    this.clouds.forEach(cloud => {
      cloud.x -= cloudSpeed;
      // Wrap around
      if (cloud.x < -40) {
        cloud.x = GAME_WIDTH + 40;
        cloud.y = 40 + Math.random() * 120;
      }
    });
  }

  /** Apply day cycle tint to sky and clouds */
  updateSkyTint(tint: number): void {
    this.sky.setTint(tint);
    this.clouds.forEach(c => c.setTint(tint));
    // Gliders take the time of day too: the ones in the air and the ones to come
    // (they fly above the day-cycle overlay, so its wash never reaches them)
    this.gliderSkyTint = tint;
    this.gliders.forEach(g => g.setTint(tint));
  }

  /** Update depth fog color based on day phase */
  updateFogTint(phase: string): void {
    switch (phase) {
      case 'day':
        this.depthFog.setFillStyle(0xCCDDEE);
        break;
      case 'golden':
        this.depthFog.setFillStyle(0xFFBB77);
        break;
      case 'night':
        this.depthFog.setFillStyle(0x1A2344);
        break;
    }
  }

  /** Get far mountains reference for speed-reactive opacity */
  getMountainsFar(): Phaser.GameObjects.TileSprite {
    return this.layers[0];
  }

  /** Transition to a new zone with crossfade */
  setZone(zone: number): void {
    if (zone === this.currentZone || zone < 0 || zone >= ZONES.length) return;
    this.currentZone = zone;
    const config = ZONES[zone];

    // Crossfade: create new layers on top, fade them in while the old ones fade out
    const oldLayers = this.layers;
    this.layers = LAYERS.map((def, i) => {
      const layer = this.makeLayer(def, config[def.key]).setAlpha(0);
      // Same world offset as the outgoing strip, so the swap does not jump
      const old = oldLayers[i];
      layer.tilePositionX = (old.tilePositionX * old.tileScaleX) / layer.tileScaleX;
      return layer;
    });

    const outgoing = oldLayers.map((sprite, i) => ({ sprite, rate: LAYERS[i].rate }));
    this.fading.push(...outgoing);

    this.scene.tweens.add({
      targets: this.layers,
      alpha: 1,
      duration: CROSSFADE_MS,
      ease: 'Linear',
    });
    this.scene.tweens.add({
      targets: oldLayers,
      alpha: 0,
      duration: CROSSFADE_MS,
      ease: 'Linear',
      onComplete: () => {
        this.fading = this.fading.filter(f => !outgoing.includes(f));
        oldLayers.forEach(l => l.destroy());
      },
    });
  }
}
