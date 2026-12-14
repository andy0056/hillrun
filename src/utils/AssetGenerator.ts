import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT, ASSET_SCALE } from '../config';
import { CostumeManager, CostumeId } from './CostumeManager';

// ─── Vibrant Pixel Art Style ───
// Every sprite uses: outline → fill → shadow → highlight → detail
// Colors are saturated and vivid. Dark outlines (0x1A1A2E) on all gameplay sprites.
const OL = 0x1A1A2E; // outline color (dark navy-black)

// ─── Runner outfits ───
// One drawing routine serves every outfit. A costume only swaps colours and switches a few
// accessories on. It never moves geometry or resizes the canvas: collision bodies derive
// from texture size, so every frame of every costume must stay 32x48 like the default.
const RUNNER_W = 32;
const RUNNER_H = 48;
/** An outfit is one texture per suffix, keyed texture prefix + suffix. '' is the bare standing frame. */
const RUNNER_FRAME_SUFFIXES = ['', '-run-0', '-run-1', '-run-2', '-jump', '-dead', '-slide'];
const SKIN = 0xE8B888;
const SKIN_LIGHT = 0xF5CC9E;

type LegRects = Array<[number, number, number, number]>;

interface RunnerSpec {
  /** Coat strips, hem to shoulder: shade, mid, light */
  coat: [number, number, number];
  /** Shadow strip down the coat's right edge */
  coatShade: number;
  /** Waistband: base, top highlight */
  sash: [number, number];
  /** Stitch colours repeated along the waistband */
  sashThread: number[];
  /** Woven hem border: base and its two stitch colours. Omit for a plain hem */
  hem?: [number, number, number];
  /** Cap: shade, mid, light */
  cap: [number, number, number];
  /** Cap band: base, top highlight */
  capBand: [number, number];
  /** The default's slide frame has always used a brighter band base than its upright frames */
  capBandCrouched?: number;
  /** Stitch colours repeated along a round cap's band */
  capThread?: number[];
  legs: [number, number];
  shoes: [number, number];
  /** Flat-topped pahari cap instead of the peaked topi */
  roundCap?: boolean;
  /** Flower tucked into a round cap's band */
  capFlower?: boolean;
  /** Draw the waistband as a thick wound rope (uses the sash colours) */
  rope?: boolean;
  /** Shawl end over the shoulder: base and two motif colours */
  shawl?: [number, number, number];
  /** Walking staff: wood, highlight */
  staff?: [number, number];
  /** Fur cuff colour: turns the legs into tall boots */
  bootCuff?: number;
}

const RUNNER_DEFAULT: RunnerSpec = {
  coat: [0x1E4A8C, 0x2B5EA7, 0x3B7CD4],
  coatShade: 0x153A6C,
  sash: [0x8B0000, 0xAA2222],
  sashThread: [0xFFD700],
  hem: [0x228B22, 0xFFD700, 0xCC2222],
  cap: [0x8B1A1A, 0xD43B3B, 0xE84848],
  capBand: [0xCC9900, 0xFFEE44],
  capBandCrouched: 0xFFD700,
  legs: [0x2A1F18, 0x4A3828],
  shoes: [0x6B4422, 0x8B5A30],
};

// Typed by costume id, so adding a costume without artwork fails the type check.
const COSTUME_SPECS: Record<Exclude<CostumeId, 'default'>, RunnerSpec> = {
  // Round grey woollen cap with the green velvet band, grey-white woollen coat, patterned shawl
  kinnauri: {
    coat: [0x9A9AA4, 0xBABAC3, 0xDADAE0],
    coatShade: 0x7C7C87,
    sash: [0x7A2338, 0xA03450],
    sashThread: [],
    hem: [0x8E2B2B, 0x2E9E4F, 0xF2C230],
    cap: [0x6C6C76, 0x90909A, 0xB4B4BE],
    capBand: [0x1B7A3C, 0x38A85C],
    legs: [0x4A4A52, 0x6A6A74],
    shoes: [0x3B2A1E, 0x5A4030],
    roundCap: true,
    shawl: [0xB03030, 0x2E9E4F, 0xF2C230],
  },
  // White woollen chola, black dora wound at the waist, peaked woollen cap, shepherd's staff
  gaddi: {
    coat: [0xC8BFA8, 0xE2DAC6, 0xF4EEDF],
    coatShade: 0xA89F88,
    sash: [0x1C1C20, 0x4A4A54],
    sashThread: [],
    cap: [0xB5AB92, 0xDDD4BE, 0xF2ECDC],
    capBand: [0x8E2424, 0xC03A3A],
    legs: [0x5C5346, 0x7C7160],
    shoes: [0x4A3422, 0x6B4A30],
    rope: true,
    staff: [0x6B4A2A, 0x94703F],
  },
  // Long maroon-brown woollen gown, fur-trimmed cap, warm boots
  lahauli: {
    coat: [0x5A2222, 0x762E2E, 0x923C3C],
    coatShade: 0x431818,
    sash: [0xB8862B, 0xDDAE4A],
    sashThread: [],
    hem: [0x3C1414, 0xB8862B, 0x3C1414],
    cap: [0x4E2A20, 0x6E3C2E, 0x8C5040],
    capBand: [0xCDBB98, 0xEFE5CE],
    capThread: [0x9C8A66],
    legs: [0x7A5A3A, 0x9C7850],
    shoes: [0x3E2A1A, 0x5C4028],
    roundCap: true,
    bootCuff: 0xE6DCC4,
  },
  // Festive Kullvi dress: white chola, Kullu-pattern sash, Kullu topi with a flower
  nati: {
    coat: [0xCBD2E0, 0xE8ECF4, 0xFFFFFF],
    coatShade: 0xAAB3C6,
    sash: [0xC62828, 0xE84C3D],
    sashThread: [0xFFD700, 0x2E9E4F, 0xFFFFFF, 0x2B5EA7],
    hem: [0xC62828, 0xFFD700, 0x2E9E4F],
    cap: [0x55555F, 0x777782, 0x9999A4],
    capBand: [0xB71C1C, 0xE53935],
    capThread: [0xFFD700, 0x2E9E4F, 0xFFFFFF],
    legs: [0xC3C9D6, 0xEEF1F7],
    shoes: [0x6B4422, 0x8B5A30],
    roundCap: true,
    capFlower: true,
  },
};
const COSTUME_IDS = Object.keys(COSTUME_SPECS) as Array<Exclude<CostumeId, 'default'>>;

export class AssetGenerator {
  private static gfx(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
    return scene.make.graphics({ x: 0, y: 0, add: false } as any);
  }

  static generateAll(scene: Phaser.Scene): void {
    this.generateCoreSprites(scene);
    this.generateBackgrounds(scene);
    this.generateExtras(scene);
    this.finalizeTextures(scene);
  }

  static generateCoreSprites(scene: Phaser.Scene): void {
    this.generateRunners(scene);
    this.generateTopi(scene);
    this.generateCairn(scene);
    this.generateGround(scene);
    this.generatePothole(scene);
    this.generateMonkey(scene);
    this.generateCow(scene);
    this.generateYak(scene);
    this.generateLandslideRocks(scene);
    this.generateTempleBell(scene);
    this.generateBus(scene);
    this.generateApple(scene);
    this.generateMonalFeather(scene);
    this.generateDhamPlate(scene);
    this.generateGoldenMonal(scene);
    this.generateChaiTumbler(scene);
    this.generateSiddu(scene);
    this.generateDiya(scene);
    this.generateShawlPowerUp(scene);
    this.generateHadimbaPowerUp(scene);
    this.generateBijliPowerUp(scene);
    this.generateBeasPowerUp(scene);
  }

  static generateBackgrounds(scene: Phaser.Scene): void {
    this.generateKulluBorder(scene);
    this.generateNatiDancers(scene);
    this.generateSky(scene);
    this.generateMountainsFar(scene);
    this.generateMountainsNear(scene);
    this.generateTrees(scene);
    this.generateMountainsFarShimla(scene);
    this.generateMountainsNearShimla(scene);
    this.generateTreesShimla(scene);
    this.generateGroundShimla(scene);
    this.generateMountainsFarSpiti(scene);
    this.generateMountainsNearSpiti(scene);
    this.generateTreesSpiti(scene);
    this.generateGroundSpiti(scene);
  }

  static generateExtras(scene: Phaser.Scene): void {
    this.generateParticles(scene);
    this.generateWeatherParticles(scene);
    this.generateStarParticle(scene);
    this.generateCloud(scene);
    this.generateBirdSilhouette(scene);
  }

  static finalizeTextures(scene: Phaser.Scene): void {
    this.upscaleTextures(scene);
  }

  private static upscaleTextures(scene: Phaser.Scene): void {
    const S = ASSET_SCALE;
    const keys = [
      'runner', 'runner-run-0', 'runner-run-1', 'runner-run-2', 'runner-jump', 'runner-dead', 'runner-slide',
      'topi', 'cairn',
      'pothole', 'monkey', 'cow', 'yak', 'landslide', 'temple-bell', 'hrtc-bus',
      'apple', 'monal-feather', 'dham-plate', 'golden-monal',
      'chai-tumbler', 'siddu', 'diya',
      'shawl-powerup', 'hadimba-powerup', 'bijli-powerup', 'beas-powerup',
      'kullu-border', 'nati-dancer-0', 'nati-dancer-1',
      'ground', 'ground-shimla', 'ground-spiti',
      'particle-dust', 'particle-sparkle',
      // Costume runners get the same treatment as the default runner frames above
      ...COSTUME_IDS.flatMap(id => RUNNER_FRAME_SUFFIXES.map(suffix => CostumeManager.getTexturePrefix(id) + suffix)),
    ];
    for (const key of keys) {
      const tex = scene.textures.get(key);
      if (!tex || tex.key === '__MISSING') continue;
      const srcCanvas = tex.getSourceImage() as HTMLCanvasElement;
      if (!srcCanvas || !srcCanvas.width) continue;
      const origW = srcCanvas.width;
      const origH = srcCanvas.height;
      const upCanvas = document.createElement('canvas');
      upCanvas.width = origW * S;
      upCanvas.height = origH * S;
      // addCanvas() reads the whole canvas back (CanvasTexture keeps its ImageData). Without
      // willReadFrequently that is a GPU readback per texture, which was most of boot time.
      const ctx = upCanvas.getContext('2d', { willReadFrequently: true })!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(srcCanvas, 0, 0, origW * S, origH * S);
      scene.textures.remove(key);
      scene.textures.addCanvas(key, upCanvas);
    }
  }

  // ═══════════════════════════════════════════
  // TIER 1: PLAYER SPRITES
  // ═══════════════════════════════════════════

  /** The default runner, then one full frame set per costume under that costume's texture prefix */
  private static generateRunners(scene: Phaser.Scene): void {
    this.generateRunner(scene);
    this.generateRunnerSet(scene, CostumeManager.getTexturePrefix('default'), RUNNER_DEFAULT, false);
    for (const id of COSTUME_IDS) {
      this.generateRunnerSet(scene, CostumeManager.getTexturePrefix(id), COSTUME_SPECS[id], true);
    }
  }

  // The bare 'runner' key is an older, plainer standing frame that no scene shows.
  // It is left exactly as it was so the default set stays pixel-identical.
  private static generateRunner(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Outline body
    g.fillStyle(OL);
    g.fillRect(5, 15, 22, 26);
    // Kurta — 3-strip gradient
    g.fillStyle(0x1E4A8C);
    g.fillRect(6, 16, 20, 24);
    g.fillStyle(0x2B5EA7);
    g.fillRect(6, 16, 20, 16);
    g.fillStyle(0x3B7CD4);
    g.fillRect(6, 16, 20, 8);
    // Outline legs
    g.fillStyle(OL);
    g.fillRect(7, 39, 9, 9); g.fillRect(16, 39, 9, 9);
    // Legs
    g.fillStyle(0x2A1F18);
    g.fillRect(8, 40, 7, 8); g.fillRect(17, 40, 7, 8);
    // Leg highlight
    g.fillStyle(0x4A3828);
    g.fillRect(8, 40, 3, 6); g.fillRect(17, 40, 3, 6);
    // Outline head
    g.fillStyle(OL);
    g.fillCircle(16, 12, 10);
    // Head
    g.fillStyle(0xE8B888);
    g.fillCircle(16, 12, 9);
    // Rosy cheeks
    g.fillStyle(0xE8A0A0);
    g.fillCircle(11, 14, 2); g.fillCircle(21, 14, 2);
    // Outline topi
    g.fillStyle(OL);
    g.fillTriangle(6, 13, 16, -1, 26, 13);
    // Topi — gradient
    g.fillStyle(0x8B1A1A);
    g.fillTriangle(7, 12, 16, 0, 25, 12);
    g.fillStyle(0xD43B3B);
    g.fillTriangle(10, 12, 16, 3, 16, 12);
    // Gold band
    g.fillStyle(0xFFD700);
    g.fillRect(8, 10, 16, 2);
    g.fillStyle(0xFFEE44);
    g.fillRect(8, 10, 16, 1);
    // Eyes — white sclera + pupil + highlight
    g.fillStyle(0xFFFFFF);
    g.fillCircle(13, 11, 2); g.fillCircle(19, 11, 2);
    g.fillStyle(0x111111);
    g.fillCircle(13, 11, 1.2); g.fillCircle(19, 11, 1.2);
    g.fillStyle(0xFFFFFF);
    g.fillRect(12, 10, 1, 1); g.fillRect(18, 10, 1, 1);
    g.generateTexture('runner', 32, 48);
    g.destroy();
  }

  /**
   * Draws every frame of one outfit: `prefix` + each of RUNNER_FRAME_SUFFIXES.
   * `standingFrame` adds the bare `prefix` key, which the default gets from generateRunner.
   */
  private static generateRunnerSet(scene: Phaser.Scene, prefix: string, spec: RunnerSpec, standingFrame: boolean): void {
    const frame = (suffix: string, draw: (g: Phaser.GameObjects.Graphics) => void) => {
      const g = this.gfx(scene);
      draw(g);
      g.generateTexture(prefix + suffix, RUNNER_W, RUNNER_H);
      g.destroy();
    };
    const standing: LegRects = [[8, 40, 7, 8], [17, 40, 7, 8]];

    if (standingFrame) {
      frame('', g => {
        this.drawRunnerBody(g, spec);
        this.drawRunnerLegs(g, spec, standing);
      });
    }

    // Frame 0
    frame('-run-0', g => {
      this.drawRunnerBody(g, spec);
      this.drawRunnerLegs(g, spec, [[5, 40, 7, 8], [20, 38, 7, 10]]);
    });

    // Frame 1
    frame('-run-1', g => {
      this.drawRunnerBody(g, spec);
      this.drawRunnerLegs(g, spec, standing);
    });

    // Frame 2
    frame('-run-2', g => {
      this.drawRunnerBody(g, spec);
      this.drawRunnerLegs(g, spec, [[5, 38, 7, 10], [20, 40, 7, 8]]);
    });

    // Jump frame
    frame('-jump', g => {
      this.drawRunnerBody(g, spec);
      // Arms raised — outlined
      g.fillStyle(OL);
      g.fillRect(1, 9, 7, 6); g.fillRect(24, 9, 7, 6);
      g.fillStyle(SKIN);
      g.fillRect(2, 10, 5, 4); g.fillRect(25, 10, 5, 4);
      g.fillStyle(SKIN_LIGHT);
      g.fillRect(2, 10, 5, 2); g.fillRect(25, 10, 5, 2);
      this.drawRunnerLegs(g, spec, [[9, 40, 6, 6], [17, 40, 6, 6]]);
    });

    // Dead frame
    frame('-dead', g => {
      this.drawRunnerBody(g, spec, 'x');
      this.drawRunnerLegs(g, spec, standing);
    });

    // Slide frame
    frame('-slide', g => this.drawRunnerSlide(g, spec));
  }

  /** 1px stitches on every third pixel of a row, cycling through the given colours */
  private static stitchRow(g: Phaser.GameObjects.Graphics, colours: number[], fromX: number, toX: number, y: number): void {
    if (colours.length === 0) return;
    for (let x = fromX, i = 0; x < toX; x += 3, i++) {
      g.fillStyle(colours[i % colours.length]);
      g.fillRect(x, y, 1, 1);
    }
  }

  private static drawRunnerBody(g: Phaser.GameObjects.Graphics, spec: RunnerSpec, eyeStyle: 'normal' | 'x' = 'normal'): void {
    if (spec.staff) {
      // Carried on the trailing (left) side so it does not poke ahead of the body toward obstacles
      g.fillStyle(OL);
      g.fillRect(1, 5, 4, 43);
      g.fillStyle(spec.staff[0]);
      g.fillRect(2, 6, 2, 42);
      g.fillStyle(spec.staff[1]);
      g.fillRect(2, 6, 1, 42);
    }
    // Body outline
    g.fillStyle(OL);
    g.fillRect(5, 15, 22, 26);
    // Coat gradient (dark bottom → light top)
    g.fillStyle(spec.coat[0]);
    g.fillRect(6, 16, 20, 24);
    g.fillStyle(spec.coat[1]);
    g.fillRect(6, 16, 20, 16);
    g.fillStyle(spec.coat[2]);
    g.fillRect(6, 16, 20, 8);
    // Right edge shadow
    g.fillStyle(spec.coatShade);
    g.fillRect(24, 16, 2, 24);
    // V-neckline
    g.fillStyle(SKIN);
    g.fillTriangle(12, 16, 16, 20, 20, 16);
    if (spec.rope) {
      // Rope belt: wound round the waist many times, so it sits deeper than a cloth sash
      g.fillStyle(OL);
      g.fillRect(5, 25, 22, 8);
      g.fillStyle(spec.sash[0]);
      g.fillRect(6, 26, 20, 6);
      g.fillStyle(spec.sash[1]);
      for (let y = 26; y < 32; y += 2) g.fillRect(6, y, 20, 1);
    } else {
      // Waist sash
      g.fillStyle(OL);
      g.fillRect(5, 27, 22, 5);
      g.fillStyle(spec.sash[0]);
      g.fillRect(6, 28, 20, 3);
      g.fillStyle(spec.sash[1]);
      g.fillRect(6, 28, 20, 1);
      // Thread on sash
      this.stitchRow(g, spec.sashThread, 7, 25, 29);
    }
    if (spec.shawl) {
      // Shawl end hanging from the shoulder, woven motifs down its length
      g.fillStyle(OL);
      g.fillRect(5, 16, 6, 20);
      g.fillStyle(spec.shawl[0]);
      g.fillRect(6, 16, 4, 19);
      for (let y = 21, i = 0; y < 34; y += 2, i++) {
        g.fillStyle(spec.shawl[1 + (i % 2)]);
        g.fillRect(7, y, 2, 1);
      }
    }
    if (spec.hem) {
      // Woven border at hem
      g.fillStyle(OL);
      g.fillRect(5, 36, 22, 4);
      g.fillStyle(spec.hem[0]);
      g.fillRect(6, 37, 20, 2);
      g.fillStyle(spec.hem[1]);
      for (let x = 7; x < 25; x += 3) { g.fillRect(x, 37, 1, 1); g.fillRect(x + 1, 38, 1, 1); }
      g.fillStyle(spec.hem[2]);
      for (let x = 8; x < 25; x += 3) g.fillRect(x, 37, 1, 1);
    }
    // Head outline
    g.fillStyle(OL);
    g.fillCircle(16, 12, 10);
    // Head
    g.fillStyle(SKIN);
    g.fillCircle(16, 12, 9);
    // Forehead highlight
    g.fillStyle(SKIN_LIGHT);
    g.fillCircle(16, 9, 5);
    // Rosy cheeks
    g.fillStyle(0xE8A0A0);
    g.fillCircle(11, 14, 2); g.fillCircle(21, 14, 2);
    // Eyebrows
    g.fillStyle(0x3B2010);
    g.fillRect(11, 8, 4, 1); g.fillRect(17, 8, 4, 1);
    this.drawRunnerCap(g, spec, false);
    // Eyes
    if (eyeStyle === 'normal') {
      // White sclera
      g.fillStyle(0xFFFFFF);
      g.fillCircle(13, 11, 2.2); g.fillCircle(19, 11, 2.2);
      // Dark pupil
      g.fillStyle(0x111111);
      g.fillCircle(14, 11, 1.3); g.fillCircle(20, 11, 1.3);
      // Highlight dot
      g.fillStyle(0xFFFFFF);
      g.fillRect(13, 10, 1, 1); g.fillRect(19, 10, 1, 1);
      // Smile
      g.lineStyle(1, 0x8B4513);
      g.beginPath();
      g.arc(16, 14, 3, 0.2, Math.PI - 0.2);
      g.strokePath();
    } else {
      // X-eyes
      g.lineStyle(2, 0xCC0000);
      g.beginPath();
      g.moveTo(11.5, 9.5); g.lineTo(14.5, 12.5);
      g.moveTo(14.5, 9.5); g.lineTo(11.5, 12.5);
      g.moveTo(17.5, 9.5); g.lineTo(20.5, 12.5);
      g.moveTo(20.5, 9.5); g.lineTo(17.5, 12.5);
      g.strokePath();
    }
  }

  /** `crouched` is the slide frame, where the head sits lower and smaller */
  private static drawRunnerCap(g: Phaser.GameObjects.Graphics, spec: RunnerSpec, crouched: boolean): void {
    if (spec.roundCap) {
      // Flat-topped pahari cap: wool crown above a turned-up band
      const [left, top, width, crownH, bandH] = crouched ? [9, 17, 14, 3, 2] : [7, 0, 18, 4, 3];
      const bandY = top + crownH + 1;
      g.fillStyle(OL);
      g.fillRect(left, top, width, crownH + 2);
      g.fillRect(left - 1, top + crownH, width + 2, bandH + 2);
      g.fillStyle(spec.cap[1]);
      g.fillRect(left + 1, top + 1, width - 2, crownH);
      g.fillStyle(spec.cap[0]);
      g.fillRect(left + width - 4, top + 1, 3, crownH);
      g.fillStyle(spec.cap[2]);
      g.fillRect(left + 1, top + 1, width - 5, 1);
      g.fillStyle(spec.capBand[0]);
      g.fillRect(left, bandY, width, bandH);
      g.fillStyle(spec.capBand[1]);
      g.fillRect(left, bandY, width, 1);
      this.stitchRow(g, spec.capThread ?? [], left + 2, left + width - 1, bandY + 1);
      if (spec.capFlower) {
        // A marigold tucked into the band
        const fx = left + width - 6;
        const fy = top + crownH - 1;
        g.fillStyle(0xFF8F00);
        g.fillRect(fx + 1, fy, 1, 3); g.fillRect(fx, fy + 1, 3, 1);
        g.fillStyle(0xFFE04A);
        g.fillRect(fx + 1, fy + 1, 1, 1);
      }
      return;
    }
    if (crouched) {
      // Topi
      g.fillStyle(OL);
      g.fillTriangle(8, 28, 16, 18, 24, 28);
      g.fillStyle(spec.cap[0]);
      g.fillTriangle(9, 27, 16, 19, 23, 27);
      g.fillStyle(spec.cap[1]);
      g.fillTriangle(12, 27, 16, 21, 16, 27);
      g.fillStyle(spec.capBandCrouched ?? spec.capBand[0]);
      g.fillRect(10, 25, 12, 2);
      g.fillStyle(spec.capBand[1]);
      g.fillRect(10, 25, 12, 1);
      return;
    }
    // Topi outline
    g.fillStyle(OL);
    g.fillTriangle(6, 13, 16, -1, 26, 13);
    // Topi gradient
    g.fillStyle(spec.cap[0]);
    g.fillTriangle(7, 12, 16, 0, 25, 12);
    g.fillStyle(spec.cap[1]);
    g.fillTriangle(10, 12, 16, 3, 16, 12);
    // Topi highlight edge
    g.fillStyle(spec.cap[2]);
    g.fillTriangle(12, 12, 16, 5, 16, 12);
    // Band
    g.fillStyle(spec.capBand[0]);
    g.fillRect(8, 10, 16, 2);
    g.fillStyle(spec.capBand[1]);
    g.fillRect(8, 10, 16, 1);
  }

  private static drawRunnerLegs(g: Phaser.GameObjects.Graphics, spec: RunnerSpec, positions: LegRects): void {
    // Outline
    g.fillStyle(OL);
    positions.forEach(([x, y, w, h]) => g.fillRect(x - 1, y - 1, w + 2, h + 2));
    // Dark leg
    g.fillStyle(spec.legs[0]);
    positions.forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
    // Leg highlight (left side)
    g.fillStyle(spec.legs[1]);
    positions.forEach(([x, y, w, h]) => g.fillRect(x, y, 3, h - 2));
    if (spec.bootCuff !== undefined) {
      // Fur cuff turns the leg into a tall boot
      g.fillStyle(spec.bootCuff);
      positions.forEach(([x, y, w]) => g.fillRect(x, y, w, 2));
    }
    // Jutti with curled toe
    g.fillStyle(OL);
    positions.forEach(([x, y, w, h]) => g.fillRect(x - 1, y + h - 3, w + 3, 4));
    g.fillStyle(spec.shoes[0]);
    positions.forEach(([x, y, w, h]) => g.fillRect(x, y + h - 2, w + 1, 2));
    g.fillStyle(spec.shoes[1]);
    positions.forEach(([x, y, w, h]) => g.fillRect(x, y + h - 2, w, 1));
  }

  private static drawRunnerSlide(g: Phaser.GameObjects.Graphics, spec: RunnerSpec): void {
    if (spec.staff) {
      g.fillStyle(OL);
      g.fillRect(1, 19, 4, 29);
      g.fillStyle(spec.staff[0]);
      g.fillRect(2, 20, 2, 28);
      g.fillStyle(spec.staff[1]);
      g.fillRect(2, 20, 1, 28);
    }
    // Body outline
    g.fillStyle(OL);
    g.fillRect(3, 29, 26, 14);
    // Coat crouched — gradient
    g.fillStyle(spec.coat[0]);
    g.fillRect(4, 30, 24, 12);
    g.fillStyle(spec.coat[1]);
    g.fillRect(4, 30, 24, 8);
    g.fillStyle(spec.coat[2]);
    g.fillRect(4, 30, 24, 4);
    // V-neckline
    g.fillStyle(SKIN);
    g.fillTriangle(10, 30, 16, 33, 22, 30);
    if (spec.rope) {
      g.fillStyle(OL);
      g.fillRect(3, 34, 26, 5);
      g.fillStyle(spec.sash[0]);
      g.fillRect(4, 35, 24, 3);
      g.fillStyle(spec.sash[1]);
      g.fillRect(4, 35, 24, 1); g.fillRect(4, 37, 24, 1);
    } else {
      // Sash
      g.fillStyle(OL);
      g.fillRect(3, 35, 26, 4);
      g.fillStyle(spec.sash[0]);
      g.fillRect(4, 36, 24, 2);
      g.fillStyle(spec.sash[1]);
      g.fillRect(4, 36, 24, 1);
    }
    if (spec.shawl) {
      g.fillStyle(OL);
      g.fillRect(3, 30, 6, 11);
      g.fillStyle(spec.shawl[0]);
      g.fillRect(4, 30, 4, 10);
      for (let y = 31, i = 0; y < 39; y += 2, i++) {
        g.fillStyle(spec.shawl[1 + (i % 2)]);
        g.fillRect(5, y, 2, 1);
      }
    }
    if (spec.hem) {
      // Woven border
      g.fillStyle(spec.hem[0]);
      g.fillRect(4, 40, 24, 2);
      g.fillStyle(spec.hem[1]);
      for (let x = 6; x < 26; x += 3) g.fillRect(x, 40, 1, 1);
    }
    // Head outline
    g.fillStyle(OL);
    g.fillCircle(16, 27, 8);
    // Head
    g.fillStyle(SKIN);
    g.fillCircle(16, 27, 7);
    g.fillStyle(SKIN_LIGHT);
    g.fillCircle(16, 25, 4);
    this.drawRunnerCap(g, spec, true);
    // Eyes
    g.fillStyle(0xFFFFFF);
    g.fillCircle(13, 26, 2); g.fillCircle(19, 26, 2);
    g.fillStyle(0x111111);
    g.fillCircle(14, 26, 1); g.fillCircle(20, 26, 1);
    g.fillStyle(0xFFFFFF);
    g.fillRect(13, 25, 1, 1); g.fillRect(19, 25, 1, 1);
    // Legs extended — outlined
    g.fillStyle(OL);
    g.fillRect(1, 41, 16, 7); g.fillRect(17, 41, 12, 7);
    g.fillStyle(spec.legs[0]);
    g.fillRect(2, 42, 14, 5); g.fillRect(18, 42, 10, 5);
    g.fillStyle(spec.legs[1]);
    g.fillRect(2, 42, 14, 2); g.fillRect(18, 42, 10, 2);
    // Jutti
    g.fillStyle(OL);
    g.fillRect(0, 44, 7, 4); g.fillRect(23, 44, 6, 4);
    g.fillStyle(spec.shoes[0]);
    g.fillRect(1, 45, 5, 2); g.fillRect(24, 45, 4, 2);
    g.fillStyle(spec.shoes[1]);
    g.fillRect(1, 45, 5, 1); g.fillRect(24, 45, 4, 1);
  }

  /** Standalone topi (cap) — extracted from generateRunner's head decoration, for Topi Vaapsi */
  private static generateTopi(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Outline
    g.fillStyle(OL);
    g.fillTriangle(2, 15, 12, 1, 22, 15);
    // Fill — gradient
    g.fillStyle(0x8B1A1A);
    g.fillTriangle(3, 14, 12, 2, 21, 14);
    g.fillStyle(0xD43B3B);
    g.fillTriangle(6, 14, 12, 5, 12, 14);
    // Gold band
    g.fillStyle(0xFFD700);
    g.fillRect(4, 12, 16, 2);
    g.fillStyle(0xFFEE44);
    g.fillRect(4, 12, 16, 1);
    g.generateTexture('topi', 24, 16);
    g.destroy();
  }

  /** Stone cairn + Spiti-style prayer flags — marks the player's best-score distance mid-run */
  private static generateCairn(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Flag pole, planted into the stone pile below
    g.fillStyle(OL);
    g.fillRect(17, 2, 5, 46);
    g.fillStyle(0x5A4430);
    g.fillRect(18, 3, 3, 44);
    // Rope
    g.lineStyle(1, 0x5A4430);
    g.beginPath(); g.moveTo(19, 8); g.lineTo(6, 12); g.strokePath();
    g.beginPath(); g.moveTo(20, 8); g.lineTo(34, 12); g.strokePath();
    // Prayer flags (5 traditional colors, matching the Spiti background pattern)
    const colors = [0x3355CC, 0xEEEEEE, 0xCC2222, 0x22AA22, 0xDDAA00];
    for (let f = 0; f < 5; f++) {
      g.fillStyle(colors[f]);
      const fx = 4 + f * 7;
      const fy = 8 + f;
      g.fillRect(fx, fy, 6, 7);
      g.fillStyle(0x000000, 0.12);
      g.fillRect(fx, fy + 5, 6, 2);
    }
    // Cairn stones — stacked, largest at base, each outline→fill→highlight
    g.fillStyle(OL);
    g.fillEllipse(19, 48, 30, 16);
    g.fillStyle(0x7A7A7A);
    g.fillEllipse(19, 48, 27, 13);
    g.fillStyle(0x999999);
    g.fillEllipse(15, 45, 12, 7);

    g.fillStyle(OL);
    g.fillEllipse(19, 38, 22, 13);
    g.fillStyle(0x8A8A8A);
    g.fillEllipse(19, 38, 19, 10);
    g.fillStyle(0xAAAAAA);
    g.fillEllipse(15, 35, 9, 5);

    g.fillStyle(OL);
    g.fillEllipse(19, 29, 16, 10);
    g.fillStyle(0x6B6B6B);
    g.fillEllipse(19, 29, 13, 7);
    g.fillStyle(0x999999);
    g.fillEllipse(16, 27, 7, 4);

    g.generateTexture('cairn', 40, 56);
    g.destroy();
  }

  // ═══════════════════════════════════════════
  // TIER 2: OBSTACLES
  // ═══════════════════════════════════════════

  private static generatePothole(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Outer crack ring
    g.fillStyle(0x3A3A3A);
    g.fillEllipse(20, 10, 38, 18);
    // Broken road edge
    g.fillStyle(0x555555);
    g.fillEllipse(20, 10, 34, 15);
    // Depth shadow
    g.fillStyle(0x1A1A1A);
    g.fillEllipse(20, 11, 26, 12);
    // Deep center
    g.fillStyle(0x0A0A0A);
    g.fillEllipse(20, 11, 16, 8);
    // Crack lines
    g.lineStyle(1, 0x2A2A2A);
    g.beginPath();
    g.moveTo(5, 8); g.lineTo(12, 10);
    g.moveTo(35, 7); g.lineTo(28, 10);
    g.moveTo(20, 2); g.lineTo(20, 6);
    g.strokePath();
    // Debris pebbles
    g.fillStyle(0x666666);
    g.fillRect(4, 4, 2, 2); g.fillRect(34, 5, 2, 2); g.fillRect(18, 2, 2, 1);
    g.generateTexture('pothole', 40, 20);
    g.destroy();
  }

  private static generateMonkey(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Body outline
    g.fillStyle(OL);
    g.fillEllipse(14, 20, 22, 26);
    // Body — fur gradient
    g.fillStyle(0x6B3E1C);
    g.fillEllipse(14, 20, 20, 24);
    g.fillStyle(0x8B5E3C);
    g.fillEllipse(14, 18, 16, 18);
    // Belly patch
    g.fillStyle(0xC4956A);
    g.fillEllipse(14, 22, 10, 12);
    // Head outline
    g.fillStyle(OL);
    g.fillCircle(14, 7, 8);
    // Head
    g.fillStyle(0x8B5E3C);
    g.fillCircle(14, 7, 7);
    // Face — lighter
    g.fillStyle(0xDDB896);
    g.fillCircle(14, 8, 5);
    // Brow ridge
    g.fillStyle(0x6B3E1C);
    g.fillRect(9, 4, 10, 2);
    // Eyes — white + pupil + highlight
    g.fillStyle(0xFFFFFF);
    g.fillCircle(11, 7, 2); g.fillCircle(17, 7, 2);
    g.fillStyle(0x111111);
    g.fillCircle(12, 7, 1.2); g.fillCircle(18, 7, 1.2);
    g.fillStyle(0xFFFFFF);
    g.fillRect(11, 6, 1, 1); g.fillRect(17, 6, 1, 1);
    // Nose
    g.fillStyle(0x8B5E3C);
    g.fillCircle(14, 9, 1.5);
    g.fillStyle(0x444444);
    g.fillRect(13, 9, 1, 1); g.fillRect(15, 9, 1, 1);
    // Mouth
    g.lineStyle(1, 0x6B3E1C);
    g.beginPath();
    g.arc(14, 11, 2, 0, Math.PI);
    g.strokePath();
    // Tail — spiral outline + fill
    g.lineStyle(3, OL);
    g.beginPath();
    g.moveTo(22, 18); g.lineTo(26, 12); g.lineTo(25, 5); g.lineTo(23, 4);
    g.strokePath();
    g.lineStyle(2, 0x8B5E3C);
    g.beginPath();
    g.moveTo(22, 18); g.lineTo(26, 12); g.lineTo(25, 5); g.lineTo(23, 4);
    g.strokePath();
    g.generateTexture('monkey', 28, 36);
    g.destroy();
  }

  private static generateCow(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Body outline
    g.fillStyle(OL);
    g.fillRect(7, 9, 42, 22);
    // White body
    g.fillStyle(0xFAFAFA);
    g.fillRect(8, 10, 40, 20);
    // Body highlight (top)
    g.fillStyle(0xFFFFFF);
    g.fillRect(8, 10, 40, 6);
    // Body shadow (bottom)
    g.fillStyle(0xDDDDDD);
    g.fillRect(8, 26, 40, 4);
    // Brown patches (Holstein)
    g.fillStyle(0x6B4422);
    g.fillEllipse(20, 18, 14, 10);
    g.fillEllipse(38, 16, 10, 8);
    g.fillStyle(0x7B5432);
    g.fillEllipse(20, 17, 10, 6);
    // Head outline
    g.fillStyle(OL);
    g.fillRect(-1, 7, 16, 18);
    // Head
    g.fillStyle(0x7B5432);
    g.fillRect(0, 8, 14, 16);
    g.fillStyle(0x8B6442);
    g.fillRect(0, 8, 14, 8);
    // Ear
    g.fillStyle(OL);
    g.fillRect(-2, 6, 5, 5);
    g.fillStyle(0x8B6442);
    g.fillRect(-1, 7, 3, 3);
    // Snout
    g.fillStyle(0xC4956A);
    g.fillRect(0, 18, 10, 6);
    g.fillStyle(0x333333);
    g.fillCircle(3, 20, 1); g.fillCircle(7, 20, 1);
    // Eye
    g.fillStyle(0xFFFFFF);
    g.fillCircle(5, 13, 2.5);
    g.fillStyle(0x111111);
    g.fillCircle(5, 13, 1.5);
    g.fillStyle(0xFFFFFF);
    g.fillRect(4, 12, 1, 1);
    // Horns — gradient
    g.lineStyle(3, OL);
    g.beginPath();
    g.moveTo(3, 8); g.lineTo(0, 2);
    g.moveTo(11, 8); g.lineTo(14, 2);
    g.strokePath();
    g.lineStyle(2, 0xD2B48C);
    g.beginPath();
    g.moveTo(3, 8); g.lineTo(0, 2);
    g.moveTo(11, 8); g.lineTo(14, 2);
    g.strokePath();
    // Flower garland hint
    g.fillStyle(0xFF6688);
    g.fillCircle(2, 14, 1.5); g.fillCircle(6, 16, 1.5); g.fillCircle(10, 14, 1.5);
    // Legs — outlined
    g.fillStyle(OL);
    g.fillRect(11, 29, 8, 11); g.fillRect(37, 29, 8, 11);
    g.fillStyle(0xDDCCBB);
    g.fillRect(12, 30, 6, 10); g.fillRect(38, 30, 6, 10);
    // Hooves
    g.fillStyle(0x333333);
    g.fillRect(12, 38, 6, 2); g.fillRect(38, 38, 6, 2);
    g.generateTexture('cow', 56, 40);
    g.destroy();
  }

  private static generateYak(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Body outline
    g.fillStyle(OL);
    g.fillRect(7, 7, 50, 26);
    // Body — dark brown
    g.fillStyle(0x1A0A00);
    g.fillRect(8, 8, 48, 24);
    // Body highlight (top ridge)
    g.fillStyle(0x3C2A1E);
    g.fillRect(8, 8, 48, 8);
    // Shaggy fur strips (overlapping)
    g.fillStyle(0x0E0600);
    g.fillRect(10, 28, 14, 14); g.fillRect(26, 30, 12, 12); g.fillRect(42, 28, 14, 14);
    // Fur texture highlights
    g.fillStyle(0x2A1808);
    g.fillRect(10, 28, 14, 4); g.fillRect(26, 30, 12, 3); g.fillRect(42, 28, 14, 4);
    // Head outline
    g.fillStyle(OL);
    g.fillRect(-1, 5, 16, 20);
    // Head
    g.fillStyle(0x2D1A0E);
    g.fillRect(0, 6, 14, 18);
    g.fillStyle(0x3D2817);
    g.fillRect(0, 6, 14, 10);
    // Horns — gradient (outline → bone → tip)
    g.lineStyle(4, OL);
    g.beginPath();
    g.moveTo(3, 6); g.lineTo(-1, -1);
    g.moveTo(11, 6); g.lineTo(15, -1);
    g.strokePath();
    g.lineStyle(3, 0xD2B48C);
    g.beginPath();
    g.moveTo(3, 6); g.lineTo(-1, -1);
    g.moveTo(11, 6); g.lineTo(15, -1);
    g.strokePath();
    g.lineStyle(1, 0xE8D8C0);
    g.beginPath();
    g.moveTo(3, 6); g.lineTo(0, 1);
    g.moveTo(11, 6); g.lineTo(14, 1);
    g.strokePath();
    // Fierce red eyes
    g.fillStyle(0xFF0000);
    g.fillCircle(5, 12, 2.5);
    g.fillStyle(0xFFFF00);
    g.fillCircle(5, 12, 1.2);
    g.fillStyle(0x111111);
    g.fillCircle(5, 12, 0.8);
    // Nostrils
    g.fillStyle(0x111111);
    g.fillCircle(3, 18, 1); g.fillCircle(7, 18, 1);
    // Legs outline
    g.fillStyle(OL);
    g.fillRect(13, 35, 10, 9); g.fillRect(41, 35, 10, 9);
    g.fillStyle(0x1A0A00);
    g.fillRect(14, 36, 8, 8); g.fillRect(42, 36, 8, 8);
    // Hooves
    g.fillStyle(0x333333);
    g.fillRect(14, 42, 8, 2); g.fillRect(42, 42, 8, 2);
    g.generateTexture('yak', 64, 44);
    g.destroy();
  }

  private static generateLandslideRocks(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Dirt/dust base
    g.fillStyle(0x6B5535);
    g.fillRect(2, 22, 40, 6);
    // Small pebbles
    g.fillStyle(0x888888);
    g.fillCircle(6, 25, 1.5); g.fillCircle(15, 24, 1); g.fillCircle(30, 25, 1.5);
    g.fillCircle(38, 24, 1); g.fillCircle(22, 26, 1);
    // Boulder 1 (big, center) — outline → fill → shadow → highlight
    g.fillStyle(OL);
    g.fillCircle(22, 18, 13);
    g.fillStyle(0x6B6B6B);
    g.fillCircle(22, 18, 12);
    g.fillStyle(0x555555);
    g.fillCircle(24, 21, 8);
    g.fillStyle(0x888888);
    g.fillCircle(19, 15, 6);
    // Crack
    g.lineStyle(1, 0x444444);
    g.beginPath(); g.moveTo(18, 14); g.lineTo(24, 22); g.strokePath();
    // Boulder 2 (left)
    g.fillStyle(OL);
    g.fillCircle(10, 15, 9);
    g.fillStyle(0x7A7A7A);
    g.fillCircle(10, 15, 8);
    g.fillStyle(0x999999);
    g.fillCircle(8, 13, 4);
    // Boulder 3 (right)
    g.fillStyle(OL);
    g.fillCircle(35, 16, 10);
    g.fillStyle(0x5A5A5A);
    g.fillCircle(35, 16, 9);
    g.fillStyle(0x777777);
    g.fillCircle(33, 13, 5);
    // Boulder 4 (top)
    g.fillStyle(OL);
    g.fillCircle(20, 8, 7);
    g.fillStyle(0x8A8A8A);
    g.fillCircle(20, 8, 6);
    g.fillStyle(0xAAAAAA);
    g.fillCircle(18, 6, 3);
    // Boulder 5 (top-right)
    g.fillStyle(OL);
    g.fillCircle(31, 7, 6);
    g.fillStyle(0x6B6B6B);
    g.fillCircle(31, 7, 5);
    g.fillStyle(0x888888);
    g.fillCircle(29, 5, 3);
    g.generateTexture('landslide', 44, 28);
    g.destroy();
  }

  private static generateTempleBell(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Rope — outline + fill
    g.lineStyle(3, OL);
    g.beginPath(); g.moveTo(12, 0); g.lineTo(12, 6); g.strokePath();
    g.lineStyle(2, 0x6B5535);
    g.beginPath(); g.moveTo(12, 0); g.lineTo(12, 6); g.strokePath();
    // Rope knot
    g.fillStyle(0x6B5535);
    g.fillCircle(12, 6, 2);
    // Bell body outline
    g.fillStyle(OL);
    g.fillTriangle(1, 9, 12, 3, 23, 9);
    g.fillRect(1, 9, 22, 11);
    g.fillRect(-1, 18, 26, 5);
    // Bell body — brass gradient (dark → bright → dark)
    g.fillStyle(0x9A7A10);
    g.fillTriangle(2, 8, 12, 4, 22, 8);
    g.fillRect(2, 8, 20, 10);
    g.fillStyle(0xDDB520);
    g.fillRect(2, 8, 20, 6);
    g.fillStyle(0xFFDD44);
    g.fillRect(4, 8, 16, 3);
    // Bell rim
    g.fillStyle(0x8B6A10);
    g.fillRect(0, 18, 24, 4);
    g.fillStyle(0xBB9A20);
    g.fillRect(0, 18, 24, 2);
    // Ridge lines
    g.lineStyle(1, 0x8B6A10);
    g.beginPath(); g.moveTo(2, 12); g.lineTo(22, 12); g.strokePath();
    g.beginPath(); g.moveTo(2, 15); g.lineTo(22, 15); g.strokePath();
    // Metallic gleam
    g.fillStyle(0xFFFFFF, 0.3);
    g.fillRect(6, 9, 3, 5);
    // Clapper
    g.fillStyle(OL);
    g.fillCircle(12, 20, 2.5);
    g.fillStyle(0x8B7355);
    g.fillCircle(12, 20, 2);
    g.fillStyle(0xAA9365);
    g.fillCircle(11, 19, 1);
    g.generateTexture('temple-bell', 24, 24);
    g.destroy();
  }

  private static generateBus(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Body outline
    g.fillStyle(OL);
    g.fillRect(1, 9, 54, 24);
    // Body — cream base
    g.fillStyle(0xF0EAD6);
    g.fillRect(2, 10, 52, 22);
    // Cream highlight (upper strip)
    g.fillStyle(0xFFFDF5);
    g.fillRect(2, 10, 52, 4);
    // Green livery band (lower half — HRTC colors)
    g.fillStyle(0x1E7A3C);
    g.fillRect(2, 24, 52, 8);
    g.fillStyle(0x2A9950);
    g.fillRect(2, 24, 52, 3);
    // Windows — row of tinted panes
    g.fillStyle(OL);
    g.fillRect(5, 13, 40, 10);
    g.fillStyle(0x4A90C4);
    for (let i = 0; i < 6; i++) g.fillRect(6 + i * 6.6, 14, 5, 8);
    g.fillStyle(0x7BB8E0);
    for (let i = 0; i < 6; i++) g.fillRect(6 + i * 6.6, 14, 5, 3);
    // Windshield (front)
    g.fillStyle(OL);
    g.fillRect(47, 12, 7, 12);
    g.fillStyle(0x6BAEDD);
    g.fillRect(48, 13, 5, 10);
    // Roof
    g.fillStyle(OL);
    g.fillRect(3, 6, 50, 5);
    g.fillStyle(0x1E7A3C);
    g.fillRect(4, 7, 48, 3);
    // Roof carrier rail + stacked luggage
    g.fillStyle(0x3A2A1A);
    g.fillRect(6, 4, 44, 2);
    g.fillStyle(0x8B4513);
    g.fillRect(10, 0, 8, 5);
    g.fillStyle(0xA0522D);
    g.fillRect(10, 0, 8, 2);
    g.fillStyle(0xCC3333);
    g.fillRect(22, 1, 7, 4);
    g.fillStyle(0xDD5555);
    g.fillRect(22, 1, 7, 1.5);
    g.fillStyle(0x3355AA);
    g.fillRect(33, 0, 9, 5);
    g.fillStyle(0x4A6FCC);
    g.fillRect(33, 0, 9, 2);
    // Bumper shadow
    g.fillStyle(0x333333);
    g.fillRect(2, 32, 52, 3);
    // Wheels
    g.fillStyle(OL);
    g.fillCircle(14, 35, 4.5); g.fillCircle(44, 35, 4.5);
    g.fillStyle(0x1A1A1A);
    g.fillCircle(14, 35, 3.5); g.fillCircle(44, 35, 3.5);
    g.fillStyle(0x777777);
    g.fillCircle(14, 35, 1.5); g.fillCircle(44, 35, 1.5);
    // Headlight
    g.fillStyle(0xFFEE88);
    g.fillCircle(53, 27, 2);
    g.generateTexture('hrtc-bus', 56, 40);
    g.destroy();
  }

  // ═══════════════════════════════════════════
  // TIER 3: COLLECTIBLES
  // ═══════════════════════════════════════════

  private static generateApple(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Shadow underneath
    g.fillStyle(0x000000, 0.15);
    g.fillEllipse(10, 20, 14, 4);
    // Apple outline
    g.fillStyle(OL);
    g.fillCircle(10, 13, 10);
    // Apple body — deep red gradient
    g.fillStyle(0xB80020);
    g.fillCircle(10, 13, 9);
    g.fillStyle(0xDD1133);
    g.fillCircle(10, 12, 7);
    g.fillStyle(0xFF2244);
    g.fillCircle(9, 11, 4);
    // White specular highlight
    g.fillStyle(0xFFFFFF, 0.6);
    g.fillCircle(7, 9, 2.5);
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillCircle(7, 8, 1);
    // Stem outline + fill
    g.lineStyle(3, OL);
    g.beginPath(); g.moveTo(10, 5); g.lineTo(11, 1); g.strokePath();
    g.lineStyle(2, 0x5C3A1E);
    g.beginPath(); g.moveTo(10, 5); g.lineTo(11, 1); g.strokePath();
    // Leaf — outline + fill + vein
    g.fillStyle(OL);
    g.fillEllipse(15, 3, 8, 5);
    g.fillStyle(0x228B22);
    g.fillEllipse(15, 3, 6, 3);
    g.fillStyle(0x33AA33);
    g.fillEllipse(15, 2, 4, 2);
    g.lineStyle(0.5, 0x1A6B1A);
    g.beginPath(); g.moveTo(12, 3); g.lineTo(18, 3); g.strokePath();
    g.generateTexture('apple', 20, 22);
    g.destroy();
  }

  private static generateMonalFeather(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Quill outline + fill
    g.lineStyle(3, OL);
    g.beginPath(); g.moveTo(8, 22); g.lineTo(8, 2); g.strokePath();
    g.lineStyle(2, 0x7B6345);
    g.beginPath(); g.moveTo(8, 22); g.lineTo(8, 2); g.strokePath();
    g.lineStyle(1, 0x9B8365);
    g.beginPath(); g.moveTo(8, 22); g.lineTo(8, 6); g.strokePath();
    // Feather barbs — 3-color iridescent
    g.fillStyle(OL);
    g.fillEllipse(8, 8, 14, 10);
    g.fillStyle(0x006400);
    g.fillEllipse(8, 8, 12, 8);
    g.fillStyle(0x228B22);
    g.fillEllipse(8, 7, 10, 7);
    // Copper shimmer
    g.fillStyle(0xCD7F32);
    g.fillEllipse(8, 6, 7, 5);
    // Iridescent blue-green tip
    g.fillStyle(0x005588);
    g.fillEllipse(8, 3, 5, 4);
    g.fillStyle(0x228888);
    g.fillEllipse(8, 3, 3, 3);
    // Barbule texture lines
    g.lineStyle(0.5, 0x004400);
    for (let y = 4; y < 12; y += 2) {
      g.beginPath(); g.moveTo(3, y); g.lineTo(8, y - 1); g.lineTo(13, y); g.strokePath();
    }
    g.generateTexture('monal-feather', 16, 24);
    g.destroy();
  }

  private static generateDhamPlate(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Leaf plate outline
    g.fillStyle(OL);
    g.fillEllipse(14, 12, 28, 18);
    // Leaf plate
    g.fillStyle(0x5A7A18);
    g.fillEllipse(14, 12, 26, 16);
    g.fillStyle(0x6B8E23);
    g.fillEllipse(14, 11, 22, 13);
    // Leaf veins
    g.lineStyle(1, 0x446610);
    g.beginPath();
    g.moveTo(3, 12); g.lineTo(25, 12);
    g.moveTo(14, 4); g.lineTo(14, 20);
    g.moveTo(6, 6); g.lineTo(22, 18);
    g.moveTo(6, 18); g.lineTo(22, 6);
    g.strokePath();
    // Serrated edge hint
    g.lineStyle(0.5, 0x446610);
    for (let a = 0; a < Math.PI * 2; a += 0.4) {
      const ex = 14 + Math.cos(a) * 12;
      const ey = 12 + Math.sin(a) * 7;
      g.beginPath(); g.moveTo(ex, ey); g.lineTo(14 + Math.cos(a) * 11, 12 + Math.sin(a) * 6); g.strokePath();
    }
    // Rice — individual grain texture
    g.fillStyle(0xFFF8DC);
    g.fillCircle(9, 8, 4);
    g.fillStyle(0xFFEEBB);
    for (let i = 0; i < 5; i++) {
      g.fillRect(7 + (i % 3) * 2, 6 + Math.floor(i / 3) * 2, 1, 2);
    }
    // Dal with surface shine
    g.fillStyle(0xDAA520);
    g.fillCircle(19, 8, 3);
    g.fillStyle(0xEEB830);
    g.fillCircle(18, 7, 1.5);
    // Rajmah beans — individual dots
    g.fillStyle(0x8B0000);
    g.fillCircle(14, 16, 3);
    g.fillStyle(0xAA1111);
    g.fillCircle(13, 14, 1); g.fillCircle(15, 15, 1);
    g.fillCircle(14, 17, 1); g.fillCircle(12, 16, 1); g.fillCircle(16, 16, 1);
    g.generateTexture('dham-plate', 28, 24);
    g.destroy();
  }

  private static generateChaiTumbler(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Steam wisps
    g.lineStyle(1, 0xDDDDDD, 0.6);
    g.beginPath(); g.moveTo(4, 6); g.lineTo(3, 3); g.lineTo(5, 0); g.strokePath();
    g.beginPath(); g.moveTo(10, 6); g.lineTo(11, 3); g.lineTo(9, 0); g.strokePath();
    // Kulhad — blocky taper, wide top narrow base (clay chai cup)
    g.fillStyle(OL);
    g.fillRect(1, 8, 12, 3);
    g.fillRect(2, 11, 10, 4);
    g.fillRect(3, 15, 8, 4);
    g.fillRect(4, 19, 6, 3);
    g.fillStyle(0xB86B3A);
    g.fillRect(2, 9, 10, 2);
    g.fillRect(3, 12, 8, 3);
    g.fillRect(4, 16, 6, 3);
    g.fillRect(5, 20, 4, 1);
    g.fillStyle(0xCC8850);
    g.fillRect(2, 9, 4, 2);
    g.fillRect(3, 12, 3, 3);
    // Chai surface (dark rim at the top of the cup interior)
    g.fillStyle(0x4A2A12);
    g.fillRect(3, 9, 8, 1);
    g.generateTexture('chai-tumbler', 14, 22);
    g.destroy();
  }

  private static generateSiddu(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Outline
    g.fillStyle(OL);
    g.fillEllipse(10, 9, 18, 12);
    // Bread body
    g.fillStyle(0xD9A868);
    g.fillEllipse(10, 9, 16, 10);
    g.fillStyle(0xE8C088);
    g.fillEllipse(10, 7, 12, 6);
    // Split-top crease (classic siddu look)
    g.lineStyle(1, 0xB88848);
    g.beginPath(); g.moveTo(5, 6); g.lineTo(15, 6); g.strokePath();
    g.beginPath(); g.moveTo(6, 9); g.lineTo(14, 9); g.strokePath();
    // Steam wisp
    g.lineStyle(1, 0xDDDDDD, 0.5);
    g.beginPath(); g.moveTo(10, 2); g.lineTo(9, -1); g.lineTo(11, -4); g.strokePath();
    g.generateTexture('siddu', 20, 16);
    g.destroy();
  }

  private static generateDiya(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Clay base outline + fill
    g.fillStyle(OL);
    g.fillEllipse(8, 14, 14, 7);
    g.fillStyle(0xB86B3A);
    g.fillEllipse(8, 14, 12, 5);
    g.fillStyle(0xCC8850);
    g.fillEllipse(6, 12, 6, 3);
    // Oil well
    g.fillStyle(0x8B4A22);
    g.fillEllipse(8, 11, 8, 3);
    g.fillStyle(0x5A2E12);
    g.fillEllipse(8, 11, 5, 1.5);
    // Wick
    g.fillStyle(0x3A2A1A);
    g.fillRect(7, 6, 2, 5);
    // Flame — 3-layer
    g.fillStyle(0xCC4400);
    g.fillTriangle(5, 6, 8, -2, 11, 6);
    g.fillStyle(0xFF8800);
    g.fillTriangle(6, 6, 8, 0, 10, 6);
    g.fillStyle(0xFFDD44);
    g.fillTriangle(7, 6, 8, 2, 9, 6);
    g.generateTexture('diya', 16, 18);
    g.destroy();
  }

  private static generateGoldenMonal(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Tail feathers (behind body) — 3 flowing feathers
    g.fillStyle(OL);
    g.fillTriangle(3, 11, -2, 24, 9, 19);
    g.fillTriangle(5, 13, -1, 27, 11, 21);
    g.fillTriangle(2, 9, -2, 19, 8, 17);
    g.fillStyle(0xCC9900);
    g.fillTriangle(4, 12, 0, 22, 8, 18);
    g.fillStyle(0x1E8B40);
    g.fillTriangle(6, 14, 0, 26, 10, 20);
    g.fillStyle(0xDDAA00);
    g.fillTriangle(3, 10, 0, 18, 7, 16);
    // Body outline
    g.fillStyle(OL);
    g.fillEllipse(14, 14, 20, 16);
    // Body — metallic gold gradient
    g.fillStyle(0xCC9900);
    g.fillEllipse(14, 14, 18, 14);
    g.fillStyle(0xEEBB22);
    g.fillEllipse(14, 13, 14, 10);
    g.fillStyle(0xFFDD44);
    g.fillEllipse(14, 12, 8, 6);
    // Wing detail
    g.fillStyle(0xBB8800);
    g.fillEllipse(12, 15, 12, 8);
    g.lineStyle(0.5, 0x886600);
    g.beginPath(); g.moveTo(8, 13); g.lineTo(16, 17); g.strokePath();
    g.beginPath(); g.moveTo(8, 15); g.lineTo(16, 19); g.strokePath();
    // Head outline
    g.fillStyle(OL);
    g.fillCircle(24, 8, 6);
    // Head — iridescent green
    g.fillStyle(0x1A8B3C);
    g.fillCircle(24, 8, 5);
    g.fillStyle(0x2ECC71);
    g.fillCircle(24, 7, 3);
    // Crest plume
    g.fillStyle(OL);
    g.fillTriangle(21, 3, 23, -1, 25, 4);
    g.fillStyle(0xFFAA00);
    g.fillTriangle(22, 3, 23, 0, 24, 4);
    g.fillStyle(0xFFDD44);
    g.fillTriangle(22, 3, 23, 1, 24, 4);
    // Eye
    g.fillStyle(0xFFFFFF);
    g.fillCircle(26, 7, 1.8);
    g.fillStyle(0x111111);
    g.fillCircle(26, 7, 1);
    g.fillStyle(0xFFFFFF);
    g.fillRect(25, 6, 1, 1);
    // Beak
    g.fillStyle(OL);
    g.fillTriangle(28, 8, 32, 7, 28, 10);
    g.fillStyle(0xFF6600);
    g.fillTriangle(29, 8, 32, 7, 29, 10);
    g.fillStyle(0xFF8833);
    g.fillTriangle(29, 8, 31, 7, 29, 9);
    // Shimmer highlight on body
    g.fillStyle(0xFFFFFF, 0.3);
    g.fillEllipse(16, 11, 6, 4);
    g.generateTexture('golden-monal', 32, 28);
    g.destroy();
  }

  // ═══════════════════════════════════════════
  // TIER 4: POWER-UPS
  // ═══════════════════════════════════════════

  private static generateShawlPowerUp(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Outline
    g.fillStyle(OL);
    g.fillRect(1, 3, 22, 18);
    // Shawl body — rich red
    g.fillStyle(0xAA1111);
    g.fillRect(2, 4, 20, 16);
    g.fillStyle(0xCC2222);
    g.fillRect(2, 4, 20, 10);
    g.fillStyle(0xDD3333);
    g.fillRect(2, 4, 20, 5);
    // Fabric fold shadow
    g.fillStyle(0x881111);
    g.fillRect(12, 8, 2, 10);
    // Kullu border (top + bottom)
    g.fillStyle(OL);
    g.fillRect(1, 3, 22, 4); g.fillRect(1, 17, 22, 4);
    g.fillStyle(0x228B22);
    g.fillRect(2, 4, 20, 2); g.fillRect(2, 18, 20, 2);
    // Gold zigzag
    g.fillStyle(0xFFD700);
    for (let x = 3; x < 21; x += 3) {
      g.fillRect(x, 4, 1, 1); g.fillRect(x + 1, 5, 1, 1);
      g.fillRect(x, 18, 1, 1); g.fillRect(x + 1, 19, 1, 1);
    }
    // Red dots in border
    g.fillStyle(0xCC2222);
    for (let x = 4; x < 21; x += 4) {
      g.fillRect(x, 5, 1, 1); g.fillRect(x, 19, 1, 1);
    }
    // Weave crosshatch hint
    g.lineStyle(0.5, 0x991111, 0.3);
    for (let x = 4; x < 20; x += 3) {
      g.beginPath(); g.moveTo(x, 7); g.lineTo(x + 2, 15); g.strokePath();
      g.beginPath(); g.moveTo(x + 2, 7); g.lineTo(x, 15); g.strokePath();
    }
    g.generateTexture('shawl-powerup', 24, 24);
    g.destroy();
  }

  private static generateHadimbaPowerUp(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Diamond outline
    g.fillStyle(OL);
    g.fillTriangle(12, -1, -1, 12, 12, 25);
    g.fillTriangle(12, -1, 25, 12, 12, 25);
    // Diamond fill — dark red
    g.fillStyle(0x990000);
    g.fillTriangle(12, 0, 0, 12, 12, 24);
    g.fillTriangle(12, 0, 24, 12, 12, 24);
    g.fillStyle(0xBB0000);
    g.fillTriangle(12, 2, 3, 12, 12, 22);
    g.fillTriangle(12, 2, 21, 12, 12, 22);
    // Ornate border
    g.lineStyle(1, 0xFFD700);
    g.beginPath();
    g.moveTo(12, 1); g.lineTo(23, 12); g.lineTo(12, 23); g.lineTo(1, 12); g.closePath();
    g.strokePath();
    // 3-layer flame (red → orange → yellow core)
    g.fillStyle(0xCC2200);
    g.fillTriangle(6, 20, 12, 4, 18, 20);
    g.fillStyle(0xFF6600);
    g.fillTriangle(8, 20, 12, 6, 16, 20);
    g.fillStyle(0xFFDD00);
    g.fillTriangle(10, 20, 12, 10, 14, 20);
    // Flame glow
    g.fillStyle(0xFFFFFF, 0.3);
    g.fillTriangle(11, 18, 12, 12, 13, 18);
    g.generateTexture('hadimba-powerup', 24, 24);
    g.destroy();
  }

  private static generateBijliPowerUp(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Storm circle outline
    g.fillStyle(OL);
    g.fillCircle(12, 12, 12);
    // Storm circle — gradient
    g.fillStyle(0x222233);
    g.fillCircle(12, 12, 11);
    g.fillStyle(0x333344);
    g.fillCircle(12, 12, 8);
    // Electric blue rim
    g.lineStyle(1.5, 0x4488FF);
    g.beginPath();
    g.arc(12, 12, 10, 0, Math.PI * 2);
    g.strokePath();
    // Lightning bolt — glow aura
    g.fillStyle(0xFFFF88, 0.3);
    g.fillTriangle(15, 1, 7, 13, 15, 11);
    g.fillTriangle(9, 13, 17, 11, 9, 23);
    // Lightning bolt — bright yellow
    g.fillStyle(0xFFDD00);
    g.fillTriangle(14, 2, 8, 12, 14, 10);
    g.fillTriangle(10, 14, 16, 12, 10, 22);
    // White center highlight
    g.fillStyle(0xFFFFFF, 0.6);
    g.fillTriangle(13, 4, 10, 11, 13, 10);
    g.fillTriangle(11, 15, 14, 13, 11, 20);
    g.generateTexture('bijli-powerup', 24, 24);
    g.destroy();
  }

  private static generateBeasPowerUp(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Droplet outline
    g.fillStyle(OL);
    g.fillCircle(12, 15, 10);
    g.fillTriangle(4, 11, 12, 1, 20, 11);
    // Droplet — blue gradient
    g.fillStyle(0x1A6BAA);
    g.fillCircle(12, 15, 9);
    g.fillTriangle(5, 11, 12, 2, 19, 11);
    g.fillStyle(0x2E8BD4);
    g.fillCircle(12, 14, 7);
    g.fillTriangle(6, 10, 12, 3, 18, 10);
    g.fillStyle(0x55AADD);
    g.fillCircle(12, 13, 4);
    // Refraction highlight
    g.fillStyle(0xBBDDFF);
    g.fillCircle(9, 11, 3);
    // White shine
    g.fillStyle(0xFFFFFF, 0.7);
    g.fillCircle(9, 9, 2);
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillCircle(8, 8, 1);
    // Ripple rings at bottom
    g.lineStyle(1, 0x1A6BAA, 0.5);
    g.beginPath(); g.arc(12, 21, 5, 0.3, Math.PI - 0.3); g.strokePath();
    g.beginPath(); g.arc(12, 23, 7, 0.5, Math.PI - 0.5); g.strokePath();
    g.generateTexture('beas-powerup', 24, 24);
    g.destroy();
  }

  // ═══════════════════════════════════════════
  // TIER 5: BACKGROUNDS
  // ═══════════════════════════════════════════

  private static generateGround(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Road surface
    g.fillStyle(0x5A5A5A);
    g.fillRect(0, 0, 64, 32);
    // Surface texture grain
    g.fillStyle(0x636363);
    for (let x = 0; x < 64; x += 4) for (let y = 4; y < 28; y += 4) g.fillRect(x + (y % 8 ? 2 : 0), y, 1, 1);
    // Road top edge — darker curb
    g.fillStyle(0x3A3A3A);
    g.fillRect(0, 0, 64, 4);
    g.fillStyle(0x4A4A4A);
    g.fillRect(0, 2, 64, 2);
    // Road markings — outlined
    g.fillStyle(0xDDDDDD);
    g.fillRect(10, 14, 12, 3); g.fillRect(42, 14, 12, 3);
    g.fillStyle(0xFFFFFF);
    g.fillRect(10, 14, 12, 2); g.fillRect(42, 14, 12, 2);
    g.generateTexture('ground', 64, 32);
    g.destroy();
  }

  private static generateSky(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    for (let y = 0; y < GAME_HEIGHT; y++) {
      const t = y / GAME_HEIGHT;
      const r = Math.floor(100 + t * 115);
      const green = Math.floor(180 + t * 56);
      const b = Math.floor(230 + t * 15);
      g.fillStyle(Phaser.Display.Color.GetColor(Math.min(r, 255), Math.min(green, 255), Math.min(b, 255)));
      g.fillRect(0, y, GAME_WIDTH, 1);
    }
    g.generateTexture('sky', GAME_WIDTH, GAME_HEIGHT);
    g.destroy();
  }

  private static generateMountainsFar(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 200;
    const g = this.gfx(scene);
    const peakCount = 8;
    const peaks = Array.from({ length: peakCount }, (_, i) => Math.floor((i + 0.5) * w / peakCount));
    // Mountains with shadow side
    for (const px of peaks) {
      const peakH = 70 + Math.random() * 100;
      // Shadow side (right)
      g.fillStyle(0x5A6A80);
      g.fillTriangle(px, h - peakH, px + 80, h, px, h);
      // Lit side (left)
      g.fillStyle(0x7B8FA1);
      g.fillTriangle(px - 80, h, px, h - peakH, px, h);
    }
    // Snow caps with shading
    for (const px of peaks) {
      const peakH = 70 + Math.random() * 100;
      g.fillStyle(0xDDDDDD);
      g.fillTriangle(px - 20, h - peakH + 25, px, h - peakH, px + 20, h - peakH + 25);
      g.fillStyle(0xF5F5F5);
      g.fillTriangle(px - 14, h - peakH + 18, px, h - peakH, px + 5, h - peakH + 18);
    }
    // Ridge lines between peaks
    g.lineStyle(1, 0x6A7A90, 0.5);
    for (let i = 0; i < peakCount - 1; i++) {
      const p1 = peaks[i]; const p2 = peaks[i + 1];
      g.beginPath(); g.moveTo(p1 + 40, h - 30); g.lineTo((p1 + p2) / 2, h - 15); g.lineTo(p2 - 40, h - 35); g.strokePath();
    }
    g.generateTexture('mountains-far', w, h);
    g.destroy();
  }

  private static generateMountainsNear(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 160;
    const g = this.gfx(scene);
    const peakCount = 8;
    const peaks = Array.from({ length: peakCount }, (_, i) => Math.floor((i + 0.5) * w / peakCount));
    for (const px of peaks) {
      const peakH = 50 + Math.random() * 80;
      g.fillStyle(0x3A6040);
      g.fillTriangle(px, h - peakH, px + 65, h, px, h);
      g.fillStyle(0x4A7C59);
      g.fillTriangle(px - 65, h, px, h - peakH, px, h);
      // Altitude color band
      g.fillStyle(0x5A8C69);
      g.fillTriangle(px - 30, h - peakH + 20, px, h - peakH, px + 30, h - peakH + 20);
    }
    g.generateTexture('mountains-near', w, h);
    g.destroy();
  }

  private static generateTrees(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 120;
    const g = this.gfx(scene);
    for (let i = 0; i < 16; i++) {
      const tx = 22 + i * Math.floor(w / 16);
      // Ground shadow
      g.fillStyle(0x000000, 0.1);
      g.fillEllipse(tx, h - 3, 20, 4);
      // Trunk — bark texture
      g.fillStyle(0x3A220E);
      g.fillRect(tx - 3, h - 38, 6, 38);
      g.fillStyle(0x5C3A1E);
      g.fillRect(tx - 2, h - 38, 4, 38);
      // Bark lines
      g.lineStyle(0.5, 0x3A220E, 0.5);
      for (let y = h - 36; y < h; y += 6) {
        g.beginPath(); g.moveTo(tx - 2, y); g.lineTo(tx + 2, y + 3); g.strokePath();
      }
      // Foliage — layered with highlight tips
      // Layer 1 (bottom, widest)
      g.fillStyle(0x1A4A18);
      g.fillTriangle(tx - 18, h - 28, tx, h - 55, tx + 18, h - 28);
      g.fillStyle(0x2D5A27);
      g.fillTriangle(tx - 16, h - 30, tx, h - 55, tx + 10, h - 30);
      // Layer 2 (middle)
      g.fillStyle(0x1A4A18);
      g.fillTriangle(tx - 14, h - 48, tx, h - 75, tx + 14, h - 48);
      g.fillStyle(0x2D5A27);
      g.fillTriangle(tx - 12, h - 50, tx, h - 75, tx + 8, h - 50);
      // Highlight tips
      g.fillStyle(0x3D7A37);
      g.fillTriangle(tx - 2, h - 55, tx, h - 55, tx + 2, h - 52);
      g.fillTriangle(tx - 2, h - 75, tx, h - 75, tx + 2, h - 72);
    }
    g.generateTexture('trees', w, h);
    g.destroy();
  }

  // Zone 2: Shimla
  private static generateMountainsFarShimla(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 200;
    const g = this.gfx(scene);
    const peakCount = 8;
    const peaks = Array.from({ length: peakCount }, (_, i) => Math.floor((i + 0.5) * w / peakCount));
    for (const px of peaks) {
      const peakH = 80 + Math.random() * 90;
      g.fillStyle(0x4A6278);
      g.fillTriangle(px, h - peakH, px + 70, h, px, h);
      g.fillStyle(0x5B7B99);
      g.fillTriangle(px - 70, h, px, h - peakH, px, h);
    }
    g.fillStyle(0xDDDDDD);
    for (const px of peaks) {
      const peakH = 80 + Math.random() * 90;
      g.fillTriangle(px - 16, h - peakH + 22, px, h - peakH, px + 16, h - peakH + 22);
    }
    // Building silhouettes — outlined
    g.fillStyle(0x3A5570);
    g.fillRect(120, h - 42, 16, 42); g.fillRect(134, h - 32, 14, 32);
    g.fillRect(320, h - 38, 18, 38); g.fillRect(500, h - 34, 14, 34); g.fillRect(514, h - 44, 16, 44);
    // Windows
    g.fillStyle(0x667788);
    g.fillRect(123, h - 38, 3, 3); g.fillRect(129, h - 38, 3, 3);
    g.fillRect(123, h - 30, 3, 3); g.fillRect(129, h - 30, 3, 3);
    // Church spire
    g.fillStyle(0x3A5570);
    g.fillTriangle(127, h - 42, 128, h - 56, 129, h - 42);
    g.generateTexture('mountains-far-shimla', w, h);
    g.destroy();
  }

  private static generateMountainsNearShimla(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 160;
    const g = this.gfx(scene);
    const peakCount = 8;
    const peaks = Array.from({ length: peakCount }, (_, i) => Math.floor((i + 0.5) * w / peakCount));
    for (const px of peaks) {
      const peakH = 55 + Math.random() * 75;
      g.fillStyle(0x2A5B39);
      g.fillTriangle(px, h - peakH, px + 60, h, px, h);
      g.fillStyle(0x3A6B49);
      g.fillTriangle(px - 60, h, px, h - peakH, px, h);
    }
    g.generateTexture('mountains-near-shimla', w, h);
    g.destroy();
  }

  private static generateTreesShimla(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 120;
    const g = this.gfx(scene);
    for (let i = 0; i < 16; i++) {
      const tx = 22 + i * Math.floor(w / 16);
      // Trunk
      g.fillStyle(0x3A2510);
      g.fillRect(tx - 3, h - 42, 6, 42);
      g.fillStyle(0x4A3520);
      g.fillRect(tx - 2, h - 42, 4, 42);
      // Deodar — 3 tiers, darker green
      g.fillStyle(0x0E3A10);
      g.fillTriangle(tx - 20, h - 30, tx, h - 68, tx + 20, h - 30);
      g.fillStyle(0x1A4A20);
      g.fillTriangle(tx - 16, h - 32, tx, h - 68, tx + 10, h - 32);
      g.fillStyle(0x0E3A10);
      g.fillTriangle(tx - 16, h - 50, tx, h - 82, tx + 16, h - 50);
      g.fillStyle(0x1A4A20);
      g.fillTriangle(tx - 12, h - 52, tx, h - 82, tx + 8, h - 52);
      g.fillStyle(0x0E3A10);
      g.fillTriangle(tx - 11, h - 68, tx, h - 95, tx + 11, h - 68);
      g.fillStyle(0x1A4A20);
      g.fillTriangle(tx - 8, h - 70, tx, h - 95, tx + 6, h - 70);
    }
    g.generateTexture('trees-shimla', w, h);
    g.destroy();
  }

  private static generateGroundShimla(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    g.fillStyle(0x4A4A4A);
    g.fillRect(0, 0, 64, 32);
    // Cobblestone hint
    g.fillStyle(0x555555);
    for (let x = 0; x < 64; x += 6) for (let y = 4; y < 28; y += 5) {
      g.fillRect(x + (y % 10 ? 3 : 0), y, 4, 3);
    }
    // Brick curb
    g.fillStyle(0x6B3010);
    g.fillRect(0, 0, 64, 4);
    g.fillStyle(0x8B4513);
    g.fillRect(0, 1, 64, 2);
    // Markings
    g.fillStyle(0xDDDDDD);
    g.fillRect(10, 14, 12, 2); g.fillRect(42, 14, 12, 2);
    g.generateTexture('ground-shimla', 64, 32);
    g.destroy();
  }

  // Zone 3: Spiti
  private static generateMountainsFarSpiti(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 200;
    const g = this.gfx(scene);
    const peakCount = 8;
    const peaks = Array.from({ length: peakCount }, (_, i) => Math.floor((i + 0.5) * w / peakCount));
    for (const px of peaks) {
      const peakH = 90 + Math.random() * 80;
      g.fillStyle(0x6B5D4B);
      g.fillTriangle(px, h - peakH, px + 85, h, px, h);
      g.fillStyle(0x8B7D6B);
      g.fillTriangle(px - 85, h, px, h - peakH, px, h);
    }
    g.fillStyle(0xDDDDDD);
    for (const px of peaks) {
      const peakH = 90 + Math.random() * 80;
      g.fillTriangle(px - 25, h - peakH + 28, px, h - peakH, px + 25, h - peakH + 28);
      g.fillStyle(0xF5F5F5);
      g.fillTriangle(px - 15, h - peakH + 18, px, h - peakH, px + 5, h - peakH + 18);
    }
    g.generateTexture('mountains-far-spiti', w, h);
    g.destroy();
  }

  private static generateMountainsNearSpiti(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 160;
    const g = this.gfx(scene);
    const peakCount = 8;
    const peaks = Array.from({ length: peakCount }, (_, i) => Math.floor((i + 0.5) * w / peakCount));
    for (const px of peaks) {
      const peakH = 50 + Math.random() * 70;
      g.fillStyle(0x7A6B5B);
      g.fillTriangle(px, h - peakH, px + 65, h, px, h);
      g.fillStyle(0x9B8B6B);
      g.fillTriangle(px - 65, h, px, h - peakH, px, h);
    }
    // Rocky texture
    g.fillStyle(0x6A5B4B);
    for (let i = 0; i < 12; i++) {
      const rx = Math.random() * w;
      const ry = h - 20 + Math.random() * 15;
      g.fillCircle(rx, ry, 3 + Math.random() * 5);
    }
    g.generateTexture('mountains-near-spiti', w, h);
    g.destroy();
  }

  private static generateTreesSpiti(scene: Phaser.Scene): void {
    const w = 2 * GAME_WIDTH; const h = 120;
    const g = this.gfx(scene);
    // Sparse scrubby bushes
    for (let i = 0; i < 8; i++) {
      const tx = 45 + i * Math.floor(w / 8);
      g.fillStyle(0x5A6B28);
      g.fillEllipse(tx, h - 12, 22, 16);
      g.fillStyle(0x6B7B3A);
      g.fillEllipse(tx, h - 13, 18, 12);
      g.fillStyle(0x7B8B4A);
      g.fillEllipse(tx - 2, h - 14, 10, 8);
      g.fillStyle(0x4A5B20);
      g.fillEllipse(tx + 10, h - 10, 16, 12);
    }
    // Prayer flags (Spiti element)
    for (let i = 0; i < 3; i++) {
      const px = 40 + i * Math.floor(w / 3);
      // Poles
      g.fillStyle(0x5A4430);
      g.fillRect(px, h - 62, 3, 62); g.fillRect(px + 50, h - 62, 3, 62);
      // Rope line
      g.lineStyle(1, 0x5A4430);
      g.beginPath(); g.moveTo(px + 1, h - 60); g.lineTo(px + 51, h - 60); g.strokePath();
      // Flags (5 traditional colors)
      const colors = [0x3355CC, 0xEEEEEE, 0xCC2222, 0x22AA22, 0xDDAA00];
      for (let f = 0; f < 5; f++) {
        g.fillStyle(colors[f]);
        const fx = px + 4 + f * 9;
        const fy = h - 58 + f * 2;
        g.fillRect(fx, fy, 8, 10);
        // Flag shading
        g.fillStyle(0x000000, 0.1);
        g.fillRect(fx, fy + 7, 8, 3);
      }
    }
    g.generateTexture('trees-spiti', w, h);
    g.destroy();
  }

  private static generateGroundSpiti(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    g.fillStyle(0x7A6D5B);
    g.fillRect(0, 0, 64, 32);
    // Dirt texture
    g.fillStyle(0x8B7D6B);
    for (let x = 0; x < 64; x += 5) for (let y = 3; y < 28; y += 5) g.fillRect(x + (y % 10 ? 2 : 0), y, 2, 2);
    // Edge
    g.fillStyle(0x5A4D3B);
    g.fillRect(0, 0, 64, 3);
    // Scattered stones
    g.fillStyle(0x555040);
    g.fillCircle(12, 12, 2.5); g.fillCircle(40, 18, 2); g.fillCircle(55, 10, 1.5);
    g.fillStyle(0x666055);
    g.fillCircle(12, 11, 1.5); g.fillCircle(40, 17, 1);
    g.generateTexture('ground-spiti', 64, 32);
    g.destroy();
  }

  // ═══════════════════════════════════════════
  // TIER 6: DETAILS & PARTICLES
  // ═══════════════════════════════════════════

  private static generateKulluBorder(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    const w = 64; const h = 8;
    // Base
    g.fillStyle(0x8B1A1A);
    g.fillRect(0, 0, w, h);
    g.fillStyle(0xAA2222);
    g.fillRect(0, 1, w, 6);
    // Diamond + zigzag + dot pattern
    for (let x = 0; x < w; x += 16) {
      // Green diamonds
      g.fillStyle(0x228B22);
      g.fillTriangle(x + 4, 0, x + 8, 4, x + 4, h);
      g.fillTriangle(x + 12, 0, x + 8, 4, x + 12, h);
      // Gold highlights in diamonds
      g.fillStyle(0xFFD700);
      g.fillCircle(x + 8, 4, 1.5);
      g.fillStyle(0xFFEE44);
      g.fillCircle(x + 8, 3, 1);
      // Gold edge dots
      g.fillStyle(0xFFD700);
      g.fillCircle(x, 4, 1.2); g.fillCircle(x + 16, 4, 1.2);
      // Yellow zigzag accents
      g.fillStyle(0xFFDD00);
      g.fillRect(x + 1, 1, 2, 1); g.fillRect(x + 1, 6, 2, 1);
      g.fillRect(x + 13, 1, 2, 1); g.fillRect(x + 13, 6, 2, 1);
    }
    g.generateTexture('kullu-border', w, h);
    g.destroy();
  }

  private static generateNatiDancers(scene: Phaser.Scene): void {
    const drawDancer = (g: Phaser.GameObjects.Graphics, armY: number, bodyY: number, legOff: number) => {
      // Body outline
      g.fillStyle(OL);
      g.fillRect(3, bodyY - 1, 10, 14);
      // Red dress — gradient
      g.fillStyle(0xAA1111);
      g.fillRect(4, bodyY, 8, 12);
      g.fillStyle(0xCC2222);
      g.fillRect(4, bodyY, 8, 7);
      g.fillStyle(0xDD3333);
      g.fillRect(4, bodyY, 8, 3);
      // Embroidery hint
      g.fillStyle(0xFFD700);
      g.fillRect(6, bodyY + 4, 4, 1);
      g.fillRect(5, bodyY + 8, 6, 1);
      // Head outline
      g.fillStyle(OL);
      g.fillCircle(8, bodyY - 3, 5);
      // Head
      g.fillStyle(0xE8B888);
      g.fillCircle(8, bodyY - 3, 4);
      // Topi
      g.fillStyle(OL);
      g.fillTriangle(3, bodyY - 3, 8, bodyY - 9, 13, bodyY - 3);
      g.fillStyle(0x1A7A1A);
      g.fillTriangle(4, bodyY - 3, 8, bodyY - 8, 12, bodyY - 3);
      g.fillStyle(0x228B22);
      g.fillTriangle(6, bodyY - 3, 8, bodyY - 6, 8, bodyY - 3);
      // Eyes
      g.fillStyle(0x111111);
      g.fillCircle(6, bodyY - 3, 0.8); g.fillCircle(10, bodyY - 3, 0.8);
      // Arms
      g.fillStyle(OL);
      g.fillRect(-1, armY - 1, 6, 4); g.fillRect(11, armY - 1, 6, 4);
      g.fillStyle(0xE8B888);
      g.fillRect(0, armY, 4, 2); g.fillRect(12, armY, 4, 2);
      // Legs
      g.fillStyle(OL);
      g.fillRect(4, bodyY + 12, 4, 5); g.fillRect(8 + legOff, bodyY + 12, 4, 4);
      g.fillStyle(0x2A1F18);
      g.fillRect(5, bodyY + 12, 2, 4); g.fillRect(9 + legOff, bodyY + 12, 2, 3);
    };

    const g0 = this.gfx(scene);
    drawDancer(g0, 6, 8, 0);
    g0.generateTexture('nati-dancer-0', 16, 24);
    g0.destroy();

    const g1 = this.gfx(scene);
    drawDancer(g1, 8, 9, -1);
    g1.generateTexture('nati-dancer-1', 16, 24);
    g1.destroy();
  }

  private static generateParticles(scene: Phaser.Scene): void {
    const gd = this.gfx(scene);
    gd.fillStyle(0xD2B48C);
    gd.fillRect(0, 0, 4, 4);
    gd.fillStyle(0xE8C8A0);
    gd.fillRect(0, 0, 2, 2);
    gd.generateTexture('particle-dust', 4, 4);
    gd.destroy();

    const gs = this.gfx(scene);
    gs.fillStyle(0xFFDD00);
    gs.fillRect(0, 0, 4, 4);
    gs.fillStyle(0xFFFF88);
    gs.fillRect(1, 0, 2, 1); gs.fillRect(0, 1, 1, 2); gs.fillRect(3, 1, 1, 2); gs.fillRect(1, 3, 2, 1);
    gs.generateTexture('particle-sparkle', 4, 4);
    gs.destroy();
  }

  private static generateWeatherParticles(scene: Phaser.Scene): void {
    const gr = this.gfx(scene);
    gr.fillStyle(0x4488BB);
    gr.fillRect(0, 0, 2, 6);
    gr.fillStyle(0x66AADD);
    gr.fillRect(0, 0, 1, 4);
    gr.generateTexture('particle-rain', 2, 6);
    gr.destroy();

    const gs = this.gfx(scene);
    gs.fillStyle(0xEEEEFF);
    gs.fillCircle(2, 2, 2);
    gs.fillStyle(0xFFFFFF);
    gs.fillCircle(1, 1, 1);
    gs.generateTexture('particle-snow', 4, 4);
    gs.destroy();
  }

  private static generateStarParticle(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    g.fillStyle(0xFFFFDD);
    g.fillRect(0, 0, 2, 2);
    g.generateTexture('particle-star', 2, 2);
    g.destroy();
  }

  private static generateCloud(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Underside shadow
    g.fillStyle(0xDDDDEE, 0.4);
    g.fillCircle(22, 14, 10); g.fillCircle(37, 13, 13); g.fillCircle(52, 15, 10);
    // Main cloud body
    g.fillStyle(0xFFFFFF, 0.7);
    g.fillCircle(20, 12, 10); g.fillCircle(35, 10, 14); g.fillCircle(50, 13, 11);
    // Highlights
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillCircle(28, 7, 8); g.fillCircle(42, 6, 9);
    g.generateTexture('cloud', 64, 24);
    g.destroy();
  }

  private static generateBirdSilhouette(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    g.lineStyle(1.5, 0x222233, 0.8);
    g.beginPath();
    g.moveTo(0, 4); g.lineTo(4, 0); g.lineTo(8, 4);
    g.strokePath();
    g.generateTexture('bird-silhouette', 8, 5);
    g.destroy();
  }
}
