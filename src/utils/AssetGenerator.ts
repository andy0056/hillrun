import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config';

export class AssetGenerator {
  /** Create an offscreen graphics object (not added to display list) */
  private static gfx(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
    return scene.make.graphics({ x: 0, y: 0, add: false } as any);
  }

  static generateAll(scene: Phaser.Scene): void {
    this.generateRunner(scene);
    this.generateRunnerFrames(scene);
    this.generateGround(scene);
    this.generatePothole(scene);
    this.generateMonkey(scene);
    this.generateCow(scene);
    this.generateYak(scene);
    this.generateLandslideRocks(scene);
    this.generateTempleBell(scene);
    this.generateApple(scene);
    this.generateMonalFeather(scene);
    this.generateDhamPlate(scene);
    this.generateShawlPowerUp(scene);
    this.generateKulluBorder(scene);
    this.generateNatiDancers(scene);
    this.generateSky(scene);
    this.generateMountainsFar(scene);
    this.generateMountainsNear(scene);
    this.generateTrees(scene);
    // Zone 2: Shimla
    this.generateMountainsFarShimla(scene);
    this.generateMountainsNearShimla(scene);
    this.generateTreesShimla(scene);
    this.generateGroundShimla(scene);
    // Zone 3: Spiti
    this.generateMountainsFarSpiti(scene);
    this.generateMountainsNearSpiti(scene);
    this.generateTreesSpiti(scene);
    this.generateGroundSpiti(scene);
    this.generateParticles(scene);
  }

  private static generateRunner(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Body (blue kurta)
    g.fillStyle(0x2B5EA7);
    g.fillRect(6, 16, 20, 24);
    // Legs
    g.fillStyle(0x3B3024);
    g.fillRect(8, 40, 7, 8);
    g.fillRect(17, 40, 7, 8);
    // Head
    g.fillStyle(0xD4A574);
    g.fillCircle(16, 12, 9);
    // Himachali topi (red/maroon cap)
    g.fillStyle(0xA52A2A);
    g.fillTriangle(7, 12, 16, 0, 25, 12);
    // Eyes
    g.fillStyle(0x000000);
    g.fillCircle(13, 11, 1.5);
    g.fillCircle(19, 11, 1.5);
    g.generateTexture('runner', 32, 48);
    g.destroy();
  }

  /** Helper to draw the runner body (shared between all frames) */
  private static drawRunnerBody(g: Phaser.GameObjects.Graphics, eyeStyle: 'normal' | 'x' = 'normal'): void {
    // Body (blue kurta)
    g.fillStyle(0x2B5EA7);
    g.fillRect(6, 16, 20, 24);
    // Head
    g.fillStyle(0xD4A574);
    g.fillCircle(16, 12, 9);
    // Himachali topi (red/maroon cap)
    g.fillStyle(0xA52A2A);
    g.fillTriangle(7, 12, 16, 0, 25, 12);
    // Eyes
    if (eyeStyle === 'normal') {
      g.fillStyle(0x000000);
      g.fillCircle(13, 11, 1.5);
      g.fillCircle(19, 11, 1.5);
    } else {
      // X-eyes for dead state
      g.lineStyle(2, 0x000000);
      g.beginPath();
      g.moveTo(11.5, 9.5); g.lineTo(14.5, 12.5);
      g.moveTo(14.5, 9.5); g.lineTo(11.5, 12.5);
      g.moveTo(17.5, 9.5); g.lineTo(20.5, 12.5);
      g.moveTo(20.5, 9.5); g.lineTo(17.5, 12.5);
      g.strokePath();
    }
  }

  /** Generate animation frames: run-0, run-1, run-2, jump, dead */
  private static generateRunnerFrames(scene: Phaser.Scene): void {
    // Frame 0: left leg forward, right leg back
    const g0 = this.gfx(scene);
    this.drawRunnerBody(g0);
    g0.fillStyle(0x3B3024);
    g0.fillRect(5, 40, 7, 8);   // left leg forward
    g0.fillRect(20, 38, 7, 10);  // right leg back (slightly higher)
    g0.generateTexture('runner-run-0', 32, 48);
    g0.destroy();

    // Frame 1: legs together (neutral — same as original 'runner')
    const g1 = this.gfx(scene);
    this.drawRunnerBody(g1);
    g1.fillStyle(0x3B3024);
    g1.fillRect(8, 40, 7, 8);
    g1.fillRect(17, 40, 7, 8);
    g1.generateTexture('runner-run-1', 32, 48);
    g1.destroy();

    // Frame 2: right leg forward, left leg back (mirror of 0)
    const g2 = this.gfx(scene);
    this.drawRunnerBody(g2);
    g2.fillStyle(0x3B3024);
    g2.fillRect(5, 38, 7, 10);   // left leg back
    g2.fillRect(20, 40, 7, 8);   // right leg forward
    g2.generateTexture('runner-run-2', 32, 48);
    g2.destroy();

    // Jump frame: arms raised, legs tucked
    const gj = this.gfx(scene);
    this.drawRunnerBody(gj);
    // Arms raised
    gj.fillStyle(0xD4A574);
    gj.fillRect(2, 10, 5, 4);   // left arm up
    gj.fillRect(25, 10, 5, 4);  // right arm up
    // Legs tucked (shorter, higher)
    gj.fillStyle(0x3B3024);
    gj.fillRect(9, 40, 6, 6);
    gj.fillRect(17, 40, 6, 6);
    gj.generateTexture('runner-jump', 32, 48);
    gj.destroy();

    // Dead frame: X-eyes
    const gd = this.gfx(scene);
    this.drawRunnerBody(gd, 'x');
    gd.fillStyle(0x3B3024);
    gd.fillRect(8, 40, 7, 8);
    gd.fillRect(17, 40, 7, 8);
    gd.generateTexture('runner-dead', 32, 48);
    gd.destroy();
  }

  /** Particle textures for effects */
  private static generateParticles(scene: Phaser.Scene): void {
    // Dust particle (brown/tan)
    const gd = this.gfx(scene);
    gd.fillStyle(0xD2B48C);
    gd.fillRect(0, 0, 4, 4);
    gd.generateTexture('particle-dust', 4, 4);
    gd.destroy();

    // Sparkle particle (gold)
    const gs = this.gfx(scene);
    gs.fillStyle(0xFFD700);
    gs.fillRect(0, 0, 4, 4);
    gs.generateTexture('particle-sparkle', 4, 4);
    gs.destroy();
  }

  private static generateGround(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Road surface
    g.fillStyle(0x6B6B6B);
    g.fillRect(0, 0, 64, 32);
    // Road top edge
    g.fillStyle(0x4A4A4A);
    g.fillRect(0, 0, 64, 4);
    // Road markings
    g.fillStyle(0xFFFFFF);
    g.fillRect(10, 14, 12, 3);
    g.fillRect(42, 14, 12, 3);
    g.generateTexture('ground', 64, 32);
    g.destroy();
  }

  private static generatePothole(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    g.fillStyle(0x2A2A2A);
    g.fillEllipse(20, 10, 36, 16);
    g.fillStyle(0x1A1A1A);
    g.fillEllipse(20, 10, 24, 10);
    g.generateTexture('pothole', 40, 20);
    g.destroy();
  }

  private static generateMonkey(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Body
    g.fillStyle(0x8B5E3C);
    g.fillEllipse(14, 20, 20, 24);
    // Head
    g.fillStyle(0x8B5E3C);
    g.fillCircle(14, 7, 7);
    // Face
    g.fillStyle(0xD4A574);
    g.fillCircle(14, 8, 4);
    // Eyes
    g.fillStyle(0x000000);
    g.fillCircle(12, 7, 1);
    g.fillCircle(16, 7, 1);
    // Tail
    g.lineStyle(2, 0x8B5E3C);
    g.beginPath();
    g.moveTo(22, 18);
    g.lineTo(26, 12);
    g.lineTo(24, 6);
    g.strokePath();
    g.generateTexture('monkey', 28, 36);
    g.destroy();
  }

  private static generateCow(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Body
    g.fillStyle(0xF5F5DC);
    g.fillRect(8, 10, 40, 20);
    // Head
    g.fillStyle(0x8B7355);
    g.fillRect(0, 8, 14, 16);
    // Legs
    g.fillStyle(0xD2B48C);
    g.fillRect(12, 30, 6, 10);
    g.fillRect(38, 30, 6, 10);
    // Eye
    g.fillStyle(0x000000);
    g.fillCircle(5, 14, 1.5);
    // Horns
    g.lineStyle(2, 0x8B7355);
    g.beginPath();
    g.moveTo(3, 8);
    g.lineTo(0, 3);
    g.moveTo(11, 8);
    g.lineTo(14, 3);
    g.strokePath();
    g.generateTexture('cow', 56, 40);
    g.destroy();
  }

  private static generateApple(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Apple body
    g.fillStyle(0xDC143C);
    g.fillCircle(10, 13, 9);
    // Highlight
    g.fillStyle(0xFF6B6B);
    g.fillCircle(7, 10, 3);
    // Stem
    g.lineStyle(2, 0x228B22);
    g.beginPath();
    g.moveTo(10, 4);
    g.lineTo(10, 1);
    g.strokePath();
    // Leaf
    g.fillStyle(0x228B22);
    g.fillEllipse(14, 3, 6, 3);
    g.generateTexture('apple', 20, 22);
    g.destroy();
  }

  private static generateSky(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Gradient sky
    for (let y = 0; y < GAME_HEIGHT; y++) {
      const t = y / GAME_HEIGHT;
      const r = Math.floor(135 + t * 80);
      const green = Math.floor(206 + t * 30);
      const b = Math.floor(235 + t * 10);
      g.fillStyle(Phaser.Display.Color.GetColor(Math.min(r, 255), Math.min(green, 255), Math.min(b, 255)));
      g.fillRect(0, y, GAME_WIDTH, 1);
    }
    g.generateTexture('sky', GAME_WIDTH, GAME_HEIGHT);
    g.destroy();
  }

  private static generateMountainsFar(scene: Phaser.Scene): void {
    const w = 960;
    const h = 120;
    const g = this.gfx(scene);
    g.fillStyle(0x7B8FA1);
    // Draw mountain peaks
    const peaks = [80, 200, 320, 440, 560, 680, 800, 920];
    for (const px of peaks) {
      const peakH = 40 + Math.random() * 60;
      g.fillTriangle(px - 60, h, px, h - peakH, px + 60, h);
    }
    // Snow caps
    g.fillStyle(0xE8E8E8);
    for (const px of peaks) {
      const peakH = 40 + Math.random() * 60;
      g.fillTriangle(px - 15, h - peakH + 20, px, h - peakH, px + 15, h - peakH + 20);
    }
    g.generateTexture('mountains-far', w, h);
    g.destroy();
  }

  private static generateMountainsNear(scene: Phaser.Scene): void {
    const w = 960;
    const h = 100;
    const g = this.gfx(scene);
    g.fillStyle(0x4A7C59);
    const peaks = [60, 160, 280, 380, 500, 620, 740, 860];
    for (const px of peaks) {
      const peakH = 30 + Math.random() * 50;
      g.fillTriangle(px - 50, h, px, h - peakH, px + 50, h);
    }
    g.generateTexture('mountains-near', w, h);
    g.destroy();
  }

  private static generateTrees(scene: Phaser.Scene): void {
    const w = 960;
    const h = 80;
    const g = this.gfx(scene);
    for (let i = 0; i < 16; i++) {
      const tx = 30 + i * 60;
      // Trunk
      g.fillStyle(0x5C3A1E);
      g.fillRect(tx - 2, h - 25, 4, 25);
      // Foliage (pine tree shape)
      g.fillStyle(0x2D5A27);
      g.fillTriangle(tx - 12, h - 20, tx, h - 50, tx + 12, h - 20);
      g.fillTriangle(tx - 10, h - 35, tx, h - 58, tx + 10, h - 35);
    }
    g.generateTexture('trees', w, h);
    g.destroy();
  }

  // === NEW OBSTACLES ===

  private static generateYak(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Massive dark body
    g.fillStyle(0x2C1A0E);
    g.fillRect(8, 8, 48, 24);
    // Long shaggy hair hanging down
    g.fillStyle(0x1A0F08);
    g.fillRect(10, 28, 12, 12);
    g.fillRect(26, 30, 10, 10);
    g.fillRect(42, 28, 12, 12);
    // Head
    g.fillStyle(0x3D2817);
    g.fillRect(0, 6, 14, 18);
    // Horns (curved upward)
    g.lineStyle(3, 0xD2B48C);
    g.beginPath();
    g.moveTo(3, 6); g.lineTo(0, 0);
    g.moveTo(11, 6); g.lineTo(14, 0);
    g.strokePath();
    // Eye
    g.fillStyle(0xFFFFFF);
    g.fillCircle(5, 12, 2);
    g.fillStyle(0x000000);
    g.fillCircle(5, 12, 1);
    // Legs (thick)
    g.fillStyle(0x2C1A0E);
    g.fillRect(14, 36, 8, 8);
    g.fillRect(42, 36, 8, 8);
    g.generateTexture('yak', 64, 44);
    g.destroy();
  }

  private static generateLandslideRocks(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Pile of boulders
    g.fillStyle(0x7A7A7A);
    g.fillCircle(22, 20, 12);
    g.fillStyle(0x8B8B8B);
    g.fillCircle(12, 16, 8);
    g.fillStyle(0x6B6B6B);
    g.fillCircle(34, 18, 9);
    g.fillStyle(0x9A9A9A);
    g.fillCircle(20, 10, 6);
    g.fillStyle(0x5A5A5A);
    g.fillCircle(30, 8, 5);
    // Dirt/dust at base
    g.fillStyle(0x8B7355);
    g.fillRect(4, 24, 36, 4);
    g.generateTexture('landslide', 44, 28);
    g.destroy();
  }

  private static generateTempleBell(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Hanging rope
    g.lineStyle(2, 0x8B7355);
    g.beginPath();
    g.moveTo(12, 0); g.lineTo(12, 6);
    g.strokePath();
    // Bell body (brass/gold)
    g.fillStyle(0xCD9B1D);
    g.fillTriangle(2, 8, 12, 4, 22, 8);
    g.fillRect(2, 8, 20, 10);
    // Bell rim (wider)
    g.fillStyle(0xB8860B);
    g.fillRect(0, 18, 24, 4);
    // Clapper
    g.fillStyle(0x8B7355);
    g.fillCircle(12, 20, 2);
    g.generateTexture('temple-bell', 24, 24);
    g.destroy();
  }

  // === NEW COLLECTIBLES ===

  private static generateMonalFeather(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Feather quill (iridescent green/copper like Monal plumage)
    g.lineStyle(2, 0x8B7355);
    g.beginPath();
    g.moveTo(8, 22); g.lineTo(8, 2);
    g.strokePath();
    // Feather barbs — metallic green
    g.fillStyle(0x228B22);
    g.fillEllipse(8, 8, 12, 8);
    // Copper/gold shimmer overlay
    g.fillStyle(0xCD7F32);
    g.fillEllipse(8, 6, 8, 5);
    // Iridescent tip
    g.fillStyle(0x006400);
    g.fillEllipse(8, 3, 4, 4);
    g.generateTexture('monal-feather', 16, 24);
    g.destroy();
  }

  private static generateDhamPlate(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Leaf plate (green-brown)
    g.fillStyle(0x6B8E23);
    g.fillEllipse(14, 12, 26, 16);
    // Leaf veins
    g.lineStyle(1, 0x556B2F);
    g.beginPath();
    g.moveTo(4, 12); g.lineTo(24, 12);
    g.moveTo(14, 4); g.lineTo(14, 20);
    g.strokePath();
    // Food portions (rice, dal, rajmah)
    g.fillStyle(0xFFF8DC); // rice
    g.fillCircle(10, 9, 4);
    g.fillStyle(0xDAA520); // dal
    g.fillCircle(18, 9, 3);
    g.fillStyle(0x8B0000); // rajmah
    g.fillCircle(14, 15, 3);
    g.generateTexture('dham-plate', 28, 24);
    g.destroy();
  }

  // === POWER-UP ===

  private static generateShawlPowerUp(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Folded Kullu shawl (red body with geometric border)
    g.fillStyle(0xCC2222);
    g.fillRect(2, 4, 20, 16);
    // Green/gold border pattern (zigzag)
    g.fillStyle(0x228B22);
    g.fillRect(2, 4, 20, 3);
    g.fillRect(2, 17, 20, 3);
    // Gold accents
    g.fillStyle(0xFFD700);
    for (let x = 3; x < 22; x += 4) {
      g.fillRect(x, 5, 2, 1);
      g.fillRect(x, 18, 2, 1);
    }
    // Shimmer highlight
    g.fillStyle(0xFF6666);
    g.fillRect(6, 8, 8, 2);
    g.generateTexture('shawl-powerup', 24, 24);
    g.destroy();
  }

  // === KULLU BORDER ===

  private static generateKulluBorder(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    const w = 64;
    const h = 8;
    // Base stripe (red)
    g.fillStyle(0xA52A2A);
    g.fillRect(0, 0, w, h);
    // Geometric diamond pattern
    for (let x = 0; x < w; x += 16) {
      // Green diamonds
      g.fillStyle(0x228B22);
      g.fillTriangle(x + 4, 0, x + 8, 4, x + 4, h);
      g.fillTriangle(x + 12, 0, x + 8, 4, x + 12, h);
      // Gold dots
      g.fillStyle(0xFFD700);
      g.fillCircle(x + 8, 4, 1.5);
      g.fillCircle(x, 4, 1);
      g.fillCircle(x + 16, 4, 1);
    }
    g.generateTexture('kullu-border', w, h);
    g.destroy();
  }

  // === NATI DANCERS ===

  private static generateNatiDancers(scene: Phaser.Scene): void {
    // Frame 0: arms up
    const g0 = this.gfx(scene);
    // Body
    g0.fillStyle(0xCC2222); // red traditional dress
    g0.fillRect(4, 8, 8, 12);
    // Head
    g0.fillStyle(0xD4A574);
    g0.fillCircle(8, 5, 4);
    // Topi
    g0.fillStyle(0x228B22);
    g0.fillTriangle(4, 5, 8, 0, 12, 5);
    // Arms up (linked dance position)
    g0.fillStyle(0xD4A574);
    g0.fillRect(0, 6, 4, 2);
    g0.fillRect(12, 6, 4, 2);
    // Legs
    g0.fillStyle(0x3B3024);
    g0.fillRect(5, 20, 3, 4);
    g0.fillRect(8, 20, 3, 4);
    g0.generateTexture('nati-dancer-0', 16, 24);
    g0.destroy();

    // Frame 1: arms slightly lower, shifted
    const g1 = this.gfx(scene);
    g1.fillStyle(0xCC2222);
    g1.fillRect(4, 9, 8, 12);
    g1.fillStyle(0xD4A574);
    g1.fillCircle(8, 6, 4);
    g1.fillStyle(0x228B22);
    g1.fillTriangle(4, 6, 8, 1, 12, 6);
    g1.fillStyle(0xD4A574);
    g1.fillRect(0, 8, 4, 2);
    g1.fillRect(12, 8, 4, 2);
    g1.fillStyle(0x3B3024);
    g1.fillRect(4, 21, 3, 3);
    g1.fillRect(9, 21, 3, 3);
    g1.generateTexture('nati-dancer-1', 16, 24);
    g1.destroy();
  }

  // === ZONE 2: SHIMLA ===

  private static generateMountainsFarShimla(scene: Phaser.Scene): void {
    const w = 960; const h = 120;
    const g = this.gfx(scene);
    g.fillStyle(0x5B7B99); // Bluer mountains
    const peaks = [80, 200, 320, 440, 560, 680, 800, 920];
    for (const px of peaks) {
      const peakH = 50 + Math.random() * 55;
      g.fillTriangle(px - 55, h, px, h - peakH, px + 55, h);
    }
    // Snow caps
    g.fillStyle(0xE8E8E8);
    for (const px of peaks) {
      const peakH = 50 + Math.random() * 55;
      g.fillTriangle(px - 12, h - peakH + 18, px, h - peakH, px + 12, h - peakH + 18);
    }
    // Shimla building silhouettes
    g.fillStyle(0x4A6680);
    g.fillRect(150, h - 30, 12, 30);
    g.fillRect(160, h - 22, 10, 22);
    g.fillRect(400, h - 28, 14, 28);
    g.fillRect(650, h - 24, 10, 24);
    g.fillRect(660, h - 32, 12, 32);
    // Church spire
    g.fillTriangle(155, h - 30, 156, h - 40, 157, h - 30);
    g.generateTexture('mountains-far-shimla', w, h);
    g.destroy();
  }

  private static generateMountainsNearShimla(scene: Phaser.Scene): void {
    const w = 960; const h = 100;
    const g = this.gfx(scene);
    g.fillStyle(0x3A6B49); // Darker green (deodar forests)
    const peaks = [60, 160, 280, 380, 500, 620, 740, 860];
    for (const px of peaks) {
      const peakH = 35 + Math.random() * 45;
      g.fillTriangle(px - 45, h, px, h - peakH, px + 45, h);
    }
    g.generateTexture('mountains-near-shimla', w, h);
    g.destroy();
  }

  private static generateTreesShimla(scene: Phaser.Scene): void {
    const w = 960; const h = 80;
    const g = this.gfx(scene);
    for (let i = 0; i < 20; i++) {
      const tx = 24 + i * 48;
      // Deodar trees — taller, denser
      g.fillStyle(0x4A3520);
      g.fillRect(tx - 2, h - 30, 4, 30);
      g.fillStyle(0x1A4A20); // darker green
      g.fillTriangle(tx - 14, h - 22, tx, h - 55, tx + 14, h - 22);
      g.fillTriangle(tx - 12, h - 38, tx, h - 65, tx + 12, h - 38);
      g.fillTriangle(tx - 8, h - 50, tx, h - 70, tx + 8, h - 50);
    }
    g.generateTexture('trees-shimla', w, h);
    g.destroy();
  }

  private static generateGroundShimla(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Colonial-era road — darker gray with brick edges
    g.fillStyle(0x5A5A5A);
    g.fillRect(0, 0, 64, 32);
    g.fillStyle(0x8B4513); // brick edge
    g.fillRect(0, 0, 64, 3);
    g.fillStyle(0xFFFFFF);
    g.fillRect(10, 14, 12, 3);
    g.fillRect(42, 14, 12, 3);
    g.generateTexture('ground-shimla', 64, 32);
    g.destroy();
  }

  // === ZONE 3: SPITI ===

  private static generateMountainsFarSpiti(scene: Phaser.Scene): void {
    const w = 960; const h = 120;
    const g = this.gfx(scene);
    g.fillStyle(0x8B7D6B); // Barren brown/tan
    const peaks = [80, 200, 320, 440, 560, 680, 800, 920];
    for (const px of peaks) {
      const peakH = 55 + Math.random() * 50;
      g.fillTriangle(px - 65, h, px, h - peakH, px + 65, h);
    }
    // Prominent snow caps
    g.fillStyle(0xF0F0F0);
    for (const px of peaks) {
      const peakH = 55 + Math.random() * 50;
      g.fillTriangle(px - 20, h - peakH + 22, px, h - peakH, px + 20, h - peakH + 22);
    }
    g.generateTexture('mountains-far-spiti', w, h);
    g.destroy();
  }

  private static generateMountainsNearSpiti(scene: Phaser.Scene): void {
    const w = 960; const h = 100;
    const g = this.gfx(scene);
    g.fillStyle(0x9B8B6B); // Sandy desert hills
    const peaks = [60, 160, 280, 380, 500, 620, 740, 860];
    for (const px of peaks) {
      const peakH = 30 + Math.random() * 40;
      g.fillTriangle(px - 50, h, px, h - peakH, px + 50, h);
    }
    // Rocky texture — darker patches
    g.fillStyle(0x7A6B5B);
    for (let i = 0; i < 10; i++) {
      const rx = Math.random() * w;
      const ry = h - 15 + Math.random() * 10;
      g.fillCircle(rx, ry, 3 + Math.random() * 4);
    }
    g.generateTexture('mountains-near-spiti', w, h);
    g.destroy();
  }

  private static generateTreesSpiti(scene: Phaser.Scene): void {
    const w = 960; const h = 80;
    const g = this.gfx(scene);
    // Sparse scrubby vegetation — just a few small bushes
    for (let i = 0; i < 6; i++) {
      const tx = 80 + i * 160;
      g.fillStyle(0x6B7B3A); // olive/dry green
      g.fillEllipse(tx, h - 8, 16, 10);
      g.fillStyle(0x5A6B30);
      g.fillEllipse(tx + 8, h - 6, 10, 8);
    }
    // Prayer flags between poles (Spiti element)
    for (let i = 0; i < 3; i++) {
      const px = 60 + i * 300;
      g.fillStyle(0x8B7355);
      g.fillRect(px, h - 40, 2, 40);
      g.fillRect(px + 40, h - 40, 2, 40);
      // Flags (5 colors: blue, white, red, green, yellow)
      const colors = [0x4169E1, 0xFFFFFF, 0xCC2222, 0x228B22, 0xFFD700];
      for (let f = 0; f < 5; f++) {
        g.fillStyle(colors[f]);
        g.fillRect(px + 4 + f * 7, h - 38 + f * 2, 6, 6);
      }
    }
    g.generateTexture('trees-spiti', w, h);
    g.destroy();
  }

  private static generateGroundSpiti(scene: Phaser.Scene): void {
    const g = this.gfx(scene);
    // Dusty mountain road — lighter, sandy
    g.fillStyle(0x8B7D6B);
    g.fillRect(0, 0, 64, 32);
    g.fillStyle(0x7A6B5B);
    g.fillRect(0, 0, 64, 3);
    // No lane markings — rugged mountain road
    // Occasional stones
    g.fillStyle(0x6B5B4B);
    g.fillCircle(20, 16, 2);
    g.fillCircle(50, 20, 1.5);
    g.generateTexture('ground-spiti', 64, 32);
    g.destroy();
  }
}
