import Phaser from 'phaser';
import type { ObstacleType } from './objects/Obstacle';

// Game dimensions (portrait mobile-first)
export const GAME_WIDTH = 360;
export const GAME_HEIGHT = 640;

// Physics
export const GROUND_Y = 500;
export const GRAVITY = 800;
export const JUMP_VELOCITY = -400;

// Elevated obstacles hang at GROUND_Y minus this — low enough that a standing
// player's body overlaps it, high enough that a sliding player clears it.
// Measured in the running game AFTER a physics step (bodies are rescaled to the
// sprite's 0.5 display scale on their first step, so a freshly-constructed body
// reads twice its real size): standing body top = 478, sliding body top = 489,
// bell body = [sprite.y - 5.4, sprite.y + 5.4], so its bottom is at 483.4.
// At rest, offsets 18-26 satisfy both conditions. The player's squash tweens also
// rescale the body: a standing top can drop to 482.4 during the landing squash and
// a sliding top can rise to 486.8 if the player taps mid-slide. That narrows the
// always-correct range to 19-22. 22 keeps the most room for a slide (5.6px at rest,
// 3.4px worst case) while a standing player is still always hit (5.4px at rest,
// 1.0px worst case) — raising it further lets a just-landed player walk under.
// The earlier value of 13 put the bell's bottom at 492.4, inside the slide body.
export const TEMPLE_BELL_Y_OFFSET = 22;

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

// ─── Pahadi Road Director: authored obstacle patterns ───
// dt is the time (seconds) after the chunk's first obstacle — converted to a
// pixel offset at spawn time using the CURRENT speed, so a pattern's reaction
// window stays constant in seconds regardless of how fast the run has gotten.
export interface ChunkObstacleDef { type: ObstacleType; dt: number; }
export interface ChunkDef { name: string; obstacles: ChunkObstacleDef[]; }

export const DOUBLE_CHUNKS: ChunkDef[] = [
  { name: 'PWD Special', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'pothole', dt: 0.5 }] },
  { name: 'Cattle Jam', obstacles: [{ type: 'cow', dt: 0 }, { type: 'yak', dt: 0.6 }] },
  { name: 'Bandar Bridge', obstacles: [{ type: 'monkey', dt: 0 }, { type: 'temple-bell', dt: 0.5 }] },
  { name: 'Double Landslide', obstacles: [{ type: 'landslide', dt: 0 }, { type: 'landslide', dt: 0.55 }] },
  { name: 'Bell then Beast', obstacles: [{ type: 'temple-bell', dt: 0 }, { type: 'cow', dt: 0.55 }] },
  { name: 'Pothole Pair', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'monkey', dt: 0.45 }] },
];

// The Chai Stall — persistent apple wallet shop
export const CHAI_STALL_KADAK_CHAI_COST = 30;   // next-run speed head-start + brief shield
export const CHAI_STALL_SIDDU_COST = 50;        // one extra revive slot this run
export const CHAI_STALL_STREAK_DIYA_COST = 100; // protects the daily streak once
export const CHAI_STALL_COSTUME_UNLOCK_COST = 500; // alternate apple-based unlock, per costume
export const KADAK_CHAI_START_SPEED = 300;
export const KADAK_CHAI_SHIELD_DURATION = 2000; // ms
export const KADAK_CHAI_FLAG_KEY = 'hillrun-buff-kadak-chai';
export const SIDDU_FLAG_KEY = 'hillrun-buff-siddu';

// Dev Sabha — daily streak milestone rewards
export const STREAK_MILESTONE_3_APPLES = 30;
export const STREAK_TRAIL_FLAG_KEY = 'hillrun-buff-trail14';
export const STREAK_TRAIL_INTERVAL = 250; // ms between sparkle bursts while the 14-day trail is active

// Horn Please: HRTC Express — a rare, independently-timed moving obstacle
export const BUS_EVENT_SCORE_THRESHOLD = 400;
export const BUS_EVENT_MIN = 10000;      // ms between eligibility checks
export const BUS_EVENT_MAX = 18000;
export const BUS_HORN_LEAD_TIME = 1200;  // ms the horn plays before the bus is visible
export const BUS_SPEED_MULTIPLIER = 1.4;

export const TRIPLE_CHUNKS: ChunkDef[] = [
  { name: 'Convoy', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'pothole', dt: 0.4 }, { type: 'pothole', dt: 0.8 }] },
  { name: 'Full Jam', obstacles: [{ type: 'cow', dt: 0 }, { type: 'pothole', dt: 0.45 }, { type: 'yak', dt: 0.9 }] },
  { name: 'Slide Sandwich', obstacles: [{ type: 'pothole', dt: 0 }, { type: 'temple-bell', dt: 0.4 }, { type: 'pothole', dt: 0.8 }] },
  { name: 'Triple Threat', obstacles: [{ type: 'monkey', dt: 0 }, { type: 'landslide', dt: 0.4 }, { type: 'monkey', dt: 0.8 }] },
  { name: 'Bell Gauntlet', obstacles: [{ type: 'temple-bell', dt: 0 }, { type: 'pothole', dt: 0.45 }, { type: 'temple-bell', dt: 0.9 }] },
  { name: 'Chaos Convoy', obstacles: [{ type: 'landslide', dt: 0 }, { type: 'cow', dt: 0.5 }, { type: 'pothole', dt: 1.0 }] },
];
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

// Milestone encouragement messages (Himachali flavor)
export const MILESTONES: Array<{ score: number; text: string }> = [
  { score: 250, text: 'Shabash, ara! \u{1F3D4}\uFE0F' },
  { score: 500, text: 'Oye hoye, badiya! \u{1F985}' },
  { score: 1000, text: 'Pahadi Pro, bhaiji! \u{1F389}' },
  { score: 2000, text: 'Pahad jaisa dum! \u{1F4AA}' },
  { score: 3000, text: 'Khapp! Unstoppable! \u{1F525}' },
];

// Near-miss detection
export const NEAR_MISS_THRESHOLD = 15;   // px gap to count as near-miss
export const NEAR_MISS_COOLDOWN = 3000;  // ms between near-miss bubbles

// Speech bubble text pools (Himachali slang & lingo)
// House rule for every line here and in DEATH_CAPTIONS: a devta is only ever the
// giver of a blessing, never the punchline, an obstacle or a prize, and never
// compared with another. No jokes about cows as sacred, beef, or people dying in
// bus accidents and landslides.
export const BUBBLE_POOLS = {
  gameStart: [
    'Chal bhaiji, chal! \u{1F3D4}\uFE0F',
    'Jai Himachal! Let\'s go!',
    'Oye, pahadon mein swagat! \u{1F64F}',
    'Devta ki jai! \u{1F64F}',
    'Ara, record todna hai!',
  ],
  apple: [
    'Shimla apple! \u{1F34E}',
    'Oye hoye, tasty!',
    'Ek aur, ara!',
    'Apple season hai!',
    'Kya baat!',
  ],
  feather: [
    'Monal feather! \u{1FAB6}',
    'Pahadon ki shaan!',
    'Sundara! \u2728',
  ],
  dham: [
    'Dham! Rajma chawal! \u{1F37D}\uFE0F',
    'Khana lajawab!',
    'Pahadi dham, shabash!',
  ],
  goldenMonal: [
    'GOLDEN MONAL! Oye hoye! \u{1F3C6}',
    'Devta ka aashirwad! \u2728',
    'Ara, lottery lag gayi!',
  ],
  comboHigh: [
    'Kya baat hai! \u{1F525}',
    'Shabash bhaiji! \u{1F525}',
    'Thus reh, I\'m on fire!',
    'Gazab, ara! \u{1F4A5}',
  ],
  comboMax: [
    'KHAPP HO GYI! MAX! \u{1F525}',
    'Devta bless kar rahe hain!',
    'Ghussi nahi, sach mein x5!',
  ],
  nearMiss: [
    'Oye! Baal baal bache!',
    'Devta ne bacha liya! \u{1F64F}',
    'Thus reh dil, thus reh!',
    'Khapp! Close one, ara!',
  ],
  shawl: [
    'Kullu ki shawl, full safe! \u{1F9E3}',
    'Ara, koi nahi rok sakta!',
  ],
  sprint: [
    'Hadimba Devi ka aashirwad! \u{1F64F}',
    'Bhaiji, speed mode ON!',
  ],
  // No deity is named here on purpose: this power-up zaps obstacles, and a
  // lightning-strike mechanic (or a shock joke) is no place for Bijli Mahadev's name.
  lightning: [
    'Bijli chamki, raasta saaf! \u26A1',
    'Ab takkar se darr nahi! \u2728',
  ],
  healing: [
    'Beas nadi ka paani! \u{1F4A7}',
    'Healing mode, thus reh...',
  ],
  zoneShimla: [
    'Shimla Ridge pe aaye! \u{1F3D9}\uFE0F',
    'Mall Road, here we come!',
  ],
  zoneSpiti: [
    'Spiti Valley! Moon pe aa gaye! \u{1F319}',
    'Julley, Spiti! \u{1F3D4}\uFE0F',
  ],
  death: [
    'Oye, khapp ho gyi! \u{1F635}',
    'Ara, phir se try kar!',
    'Koi na, agli baar pakka!',
    'Bas bas, ek aur chance!',
  ],
  revive: [
    'Devta ne suna! Phir se! \u{1F64F}',
    'Ara, second chance!',
    'Pahadi haar nahi maante! \u{1F4AA}',
  ],
  topiReturn: [
    'Meri topi wapis! \u{1F3A9}',
    'Ara, topi mil gayi!',
    'Khoyi hui izzat, wapis! \u{1F64C}',
  ],
};

// Topi Vaapsi — reward for reclaiming the topi dropped at your last death spot
export const TOPI_RETURN_APPLES = 15;

// Daily challenge reward
export const DAILY_CHALLENGE_REWARD = 50;  // bonus apples for completing daily challenge

// Freeze-frame death captions (funny Himachali per obstacle type)
export const DEATH_CAPTIONS: Record<string, string[]> = {
  pothole: [
    'Road Works Dept. sends regards \u{1F573}\uFE0F',
    'Bhaiji, yeh pothole toh famous hai!',
    'HP PWD was here... \u{1F605}',
  ],
  monkey: [
    'Bandar ne badla le liya! \u{1F412}',
    'Shimla ke bandar > tourists',
    'Oye! Monkey business! \u{1F435}',
  ],
  cow: [
    'Gaay hili nahi, bhaiji! \u{1F404}',
    'Gaay ko koi jaldi nahi, ara! \u{1F605}',
    'HP Highway Special! \u{1F42E}',
  ],
  yak: [
    'Yak attack! Khapp ho gyi! \u{1F9AC}',
    'Spiti ka yak, no mercy!',
    'Yak ka mood off tha, bhaiji! \u{1F624}',
  ],
  landslide: [
    'Road band, bhaiji! \u{1FAA8}',
    'Pahadh toot gaya, ara!',
    'Landslide season, bhaiji! \u26F0\uFE0F',
  ],
  'temple-bell': [
    'Temple bell ne baja diya! \u{1F514}',
    'Should\'ve slid, bhaiji!',
    'Jhuk ke nikalna tha, ara!',
  ],
  'hrtc-bus': [
    'HRTC never late for you, bhaiji! \u{1F68C}',
    'Conductor bola: horn toh bajaya tha!',
    'Bus pass? No, this is a KO pass! \u{1F605}',
  ],
};

// Text resolution (renders text at native device DPI for sharpness)
export const TEXT_RESOLUTION = Math.min(window.devicePixelRatio || 1, 3);

// Type: the phone's own heavy, rounded faces (SF Pro Rounded on iPhone, Roboto Black on
// Android, Segoe UI Black on Windows), nothing to download. Arial Black is the last resort.
export const FONT_DISPLAY = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, -apple-system, "Segoe UI", Roboto, "Arial Black", Arial, sans-serif';
export const FONT_BODY = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

// Asset upscale factor (sprites generated at Nx for high-DPI crispness)
export const ASSET_SCALE = 2;

// The world is always GAME_WIDTH x GAME_HEIGHT units, but on high-density screens the
// canvas has RENDER_SCALE device pixels per unit and every camera zooms by the same
// factor (see utils/View.ts). Without this a 360-wide canvas is stretched about 3x on a
// phone and every sprite goes soft or blocky. Capped at 2: 3x would quadruple fill cost
// again for little visible gain on a 6-inch screen. A phone that could not hold a smooth
// frame rate at 2x is remembered (utils/FrameProbe.ts) and gets 1x from its next launch.
export const RENDER_1X_KEY = 'hillrun-render-1x';
function chooseRenderScale(): number {
  if (typeof window === 'undefined' || (window.devicePixelRatio || 1) < 1.5) return 1;
  try {
    if (window.localStorage.getItem(RENDER_1X_KEY) === '1') return 1;
  } catch {
    // Storage blocked: assume the phone copes
  }
  return 2;
}
export const RENDER_SCALE = chooseRenderScale();

// Canonical public address. The apex hillrun.fun 307-redirects to www, so every
// link the game hands out uses the www host to spare players and link-preview
// scrapers the extra hop. SITE_DISPLAY is the short form printed on share cards.
export const SITE_URL = 'https://www.hillrun.fun';
export const SITE_DISPLAY = 'hillrun.fun';

// The game's maker, credited quietly on the menu, the game-over screen, the share
// cards and the link preview. The credit links to their site; nothing is forced.
export const CREATOR_NAME = 'Anirudh Thakur';
export const CREATOR_URL = 'https://anirudhthakur.work';

// The distance score ticks 10 points a second at the starting speed of 200 px/s,
// i.e. one point per 20 px. Calling 20 px a metre keeps distances printed on
// cards and on the daily road on the same scale as the score.
export const PX_PER_METRE = 20;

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
    width: GAME_WIDTH * RENDER_SCALE,
    height: GAME_HEIGHT * RENDER_SCALE,
    backgroundColor: '#87CEEB',
    // Smooth, illustrated art: filtered textures, not nearest-neighbour pixels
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
