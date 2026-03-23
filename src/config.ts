import Phaser from 'phaser';

// Game dimensions (portrait mobile-first)
export const GAME_WIDTH = 360;
export const GAME_HEIGHT = 640;

// Physics
export const GROUND_Y = 500;
export const GRAVITY = 800;
export const JUMP_VELOCITY = -400;

// Speed
export const INITIAL_SPEED = 200;
export const SPEED_INCREMENT = 0.3;
export const MAX_SPEED = 500;

// Spawning
export const OBSTACLE_SPAWN_MIN = 1200;
export const OBSTACLE_SPAWN_MAX = 2200;

// Minimum gap between obstacles (derived from jump physics)
// Vulnerability window = 0.462s + 0.1s safety buffer, rounded to 0.6s
export const MIN_OBSTACLE_GAP_TIME = 1.2;
export const MIN_SPAWN_INTERVAL = 1200;
export const APPLE_SPAWN_MIN = 2000;
export const APPLE_SPAWN_MAX = 4000;

// Scoring
export const APPLE_SCORE_BONUS = 50;
export const FEATHER_SCORE_BONUS = 75;
export const DHAM_SCORE_BONUS = 100;

// Speed milestones
export const SPEED_MILESTONE_INTERVAL = 100;

// Combo system
export const COMBO_TIMEOUT = 3000;       // ms before combo resets
export const COMBO_MAX_MULTIPLIER = 5;

// Shield power-up
export const SHIELD_DURATION = 8000;     // ms
export const POWERUP_SPAWN_MIN = 20000;  // ms
export const POWERUP_SPAWN_MAX = 30000;  // ms

// Zone system (score thresholds)
export const ZONE_2_THRESHOLD = 1000;    // Shimla Ridge
export const ZONE_3_THRESHOLD = 2500;    // Spiti Valley

// Score celebrations
export const SCORE_CELEBRATION_INTERVAL = 500;

// Double jump & slide
export const DOUBLE_JUMP_VELOCITY = -240;
export const SLIDE_DURATION = 400;
export const SLIDE_BODY_HEIGHT = 22;

// Revive system
export const REVIVE_COST = 20;
export const REVIVE_INVINCIBILITY = 2000;

// Devta Blessings (power-up variants)
export const SPRINT_DURATION = 3000;
export const LIGHTNING_CHARGES = 3;
export const HEALING_DURATION = 5000;
export const HEALING_SPEED_MULT = 0.5;

// Golden Monal
export const GOLDEN_MONAL_CHANCE = 0.015;
export const GOLDEN_MONAL_SCORE = 500;

// Day cycle
export const DAY_PHASE_END = 60000;
export const GOLDEN_HOUR_END = 90000;

// Costume unlock thresholds
export const COSTUME_KINNAURI_THRESHOLD = 2000;
export const COSTUME_GADDI_THRESHOLD = 5000;
export const COSTUME_LAHAULI_THRESHOLD = 8000;

// First-run experience
export const FIRST_OBSTACLE_DELAY = 3500;   // ms before first obstacle on first run
export const FIRST_RUN_APPLES = 10;         // welcome gift apples

// Milestone encouragement messages
export const MILESTONES: Array<{ score: number; text: string }> = [
  { score: 250, text: 'Nice start! \u{1F3D4}\uFE0F' },
  { score: 500, text: 'Getting good! \u{1F985}' },
  { score: 1000, text: 'Pahadi Pro! \u{1F389}' },
  { score: 2000, text: 'Legendary! \u26A1' },
  { score: 3000, text: 'Unstoppable! \u{1F525}' },
];

// Text resolution (renders text at native device DPI for sharpness)
export const TEXT_RESOLUTION = Math.min(window.devicePixelRatio || 1, 3);

// Asset upscale factor (sprites generated at Nx for high-DPI crispness)
export const ASSET_SCALE = 2;

// Challenge system (viral sharing)
export function getChallengeScore(): number | null {
  const params = new URLSearchParams(window.location.search);
  const c = params.get('challenge');
  if (!c) return null;
  const score = parseInt(c, 10);
  return isNaN(score) || score <= 0 ? null : score;
}

export function createGameConfig(scenes: Phaser.Types.Scenes.SceneType[]): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#87CEEB',
    antialias: true,
    roundPixels: false,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: GRAVITY },
        debug: false,
      },
    },
    scene: scenes,
  };
}
