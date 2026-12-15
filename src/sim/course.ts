// Aaj ka Rasta: one road a day, the same for every player in Himachal.
//
// Pure module: no Phaser, no DOM, no clock. Give it the same seed and it lays
// out the same road, item for item, on any phone.
//
// The road is laid out by distance, not by time. Spawn timers would make the
// road depend on frame rate, on power-ups that change speed, and on how long
// the revive prompt was up; a position along the road does not. Every item
// carries `at`: how far the runner has travelled (in game px, 20 px = 1 m) at
// the moment they meet it.
//
// VERSIONING: once a version has shipped, nothing below may change in a way
// that moves, adds, removes or retypes an item, or yesterday's challenge links
// would open a different road. Change the generator only together with
// COURSE_VERSION. The frozen-road tests in tests/course.test.ts (fingerprints of
// the first 10 km of three days) fail if v1 drifts.

import { rngStream } from './rng.ts';
import type { Rng } from './rng.ts';

export const COURSE_VERSION = 1;

export type CourseObstacleType = 'pothole' | 'monkey' | 'cow' | 'yak' | 'landslide' | 'temple-bell';
export type CoursePickupType = 'apple' | 'monal-feather' | 'dham-plate' | 'golden-monal';
export type CoursePowerUpType = 'shawl' | 'hadimba-sprint' | 'bijli-lightning' | 'beas-healing';

export type CourseItem =
  | { kind: 'obstacle'; at: number; type: CourseObstacleType }
  /** The oncoming HRTC bus; `at` is where it meets the runner. */
  | { kind: 'bus'; at: number }
  /** `lift`: px above the road surface */
  | { kind: 'pickup'; at: number; type: CoursePickupType; lift: number }
  | { kind: 'powerup'; at: number; type: CoursePowerUpType; lift: number };

/** The seed for a day's road. `dayKey` is the IST date, "YYYY-MM-DD". */
export function courseSeed(dayKey: string): string {
  return `hillrun-rasta-v${COURSE_VERSION}-${dayKey}`;
}

// ─── Speed profile (frozen for v1) ───
// Gaps are designed in seconds and turned into px at the speed a run has at
// that point of the road: the game's ramp from 200 to 500 px/s at 18 px/s²
// (0.3 px/s per 60 fps frame). Copied here rather than read from config.ts so
// that retuning the game later cannot move a published road.
const V0 = 200;
const V_MAX = 500;
const ACCEL = 18;
const RAMP_END_T = (V_MAX - V0) / ACCEL;
const RAMP_END_D = V0 * RAMP_END_T + 0.5 * ACCEL * RAMP_END_T * RAMP_END_T;

/** Speed (px/s) of a run that has covered `d` px with no power-ups. */
export function profileSpeedAt(d: number): number {
  return d >= RAMP_END_D ? V_MAX : Math.sqrt(V0 * V0 + 2 * ACCEL * Math.max(0, d));
}

/** Seconds that run takes to cover `d` px. */
export function profileTimeAt(d: number): number {
  return d >= RAMP_END_D ? RAMP_END_T + (d - RAMP_END_D) / V_MAX : (profileSpeedAt(d) - V0) / ACCEL;
}

/** Distance (px) that run covers in `t` seconds. */
export function profileDistanceAt(t: number): number {
  return t >= RAMP_END_T ? RAMP_END_D + (t - RAMP_END_T) * V_MAX : V0 * t + 0.5 * ACCEL * t * t;
}

// ─── Obstacles (frozen for v1) ───
// Same patterns and tiers as the endless Road Director, in "meet time": the
// seconds into a run at which the runner reaches the obstacle.
interface ChunkDef {
  readonly obstacles: ReadonlyArray<{ readonly type: CourseObstacleType; readonly dt: number }>;
}

const DOUBLE_CHUNKS: readonly ChunkDef[] = [
  { obstacles: [{ type: 'pothole', dt: 0 }, { type: 'pothole', dt: 0.5 }] },
  { obstacles: [{ type: 'cow', dt: 0 }, { type: 'yak', dt: 0.6 }] },
  { obstacles: [{ type: 'monkey', dt: 0 }, { type: 'temple-bell', dt: 0.5 }] },
  { obstacles: [{ type: 'landslide', dt: 0 }, { type: 'landslide', dt: 0.55 }] },
  { obstacles: [{ type: 'temple-bell', dt: 0 }, { type: 'cow', dt: 0.55 }] },
  { obstacles: [{ type: 'pothole', dt: 0 }, { type: 'monkey', dt: 0.45 }] },
];

const TRIPLE_CHUNKS: readonly ChunkDef[] = [
  { obstacles: [{ type: 'pothole', dt: 0 }, { type: 'pothole', dt: 0.4 }, { type: 'pothole', dt: 0.8 }] },
  { obstacles: [{ type: 'cow', dt: 0 }, { type: 'pothole', dt: 0.45 }, { type: 'yak', dt: 0.9 }] },
  { obstacles: [{ type: 'pothole', dt: 0 }, { type: 'temple-bell', dt: 0.4 }, { type: 'pothole', dt: 0.8 }] },
  { obstacles: [{ type: 'monkey', dt: 0 }, { type: 'landslide', dt: 0.4 }, { type: 'monkey', dt: 0.8 }] },
  { obstacles: [{ type: 'temple-bell', dt: 0 }, { type: 'pothole', dt: 0.45 }, { type: 'temple-bell', dt: 0.9 }] },
  { obstacles: [{ type: 'landslide', dt: 0 }, { type: 'cow', dt: 0.5 }, { type: 'pothole', dt: 1.0 }] },
];

const SINGLE_TYPES: readonly CourseObstacleType[] = ['pothole', 'monkey', 'cow', 'yak', 'landslide', 'temple-bell'];
const JUMP_TYPES: readonly CourseObstacleType[] = SINGLE_TYPES.filter(t => t !== 'temple-bell');

/** Meet time of the first obstacle, seconds */
export const FIRST_OBSTACLE_T: readonly [number, number] = [3.0, 3.8];
/** The road opens gently for everyone, newcomers from a link included */
export const OPENING_POTHOLES = 3;
export const NO_BELL_BEFORE = 6;
/** Start-to-start seconds between groups: a little looser while the run is slow */
export const EARLY_UNTIL_T = 8;
export const EARLY_GAP_T: readonly [number, number] = [1.6, 2.6];
export const GAP_T: readonly [number, number] = [2.2, 2.7];
/** Least room after a group's last obstacle: the endless game's getMinGap() */
export function minClearance(speed: number): number {
  return Math.max(250, 1.2 * speed + 56);
}
/** Every 12 s of meet time, 3 s without a new group starting */
export const BREATHER_CYCLE_T = 12;
export const BREATHER_FROM_T = 9.6;
export const BREATHER_LENGTH_T = 3;
/** Pattern tiers by meet time */
export const TIER1_T = 20.5;
export const TIER2_T = 45.5;
/** The bus comes once a run has covered 400 m, every 10 to 18 s */
export const BUS_FROM_AT = 8000;
export const BUS_GAP_T: readonly [number, number] = [10, 18];

/** End of the breather the meet time `t` falls in, or null outside breathers */
export function breatherEnd(t: number): number | null {
  const k = Math.floor((t - BREATHER_FROM_T) / BREATHER_CYCLE_T);
  if (k < 0) return null;
  const start = BREATHER_FROM_T + k * BREATHER_CYCLE_T;
  return t < start + BREATHER_LENGTH_T ? start + BREATHER_LENGTH_T : null;
}

class ObstacleTrack {
  private readonly rng: Rng;
  private readonly busRng: Rng;
  private readonly queue: CourseItem[] = [];
  /** Static obstacles placed so far (the bus is not counted) */
  private placed = 0;
  private lastStart = -1;
  private lastAt = -1;
  private nextBusT: number;

  constructor(seedText: string) {
    this.rng = rngStream(seedText, 'obstacles');
    this.busRng = rngStream(seedText, 'bus');
    this.nextBusT = this.busRng.range(BUS_GAP_T[0], BUS_GAP_T[1]);
  }

  drain(until: number, out: CourseItem[]): void {
    for (;;) {
      if (this.queue.length === 0) this.generateGroup();
      if (this.queue[0].at > until) return;
      out.push(this.queue.shift() as CourseItem);
    }
  }

  private nextStart(): number {
    let at: number;
    if (this.lastAt < 0) {
      at = profileDistanceAt(this.rng.range(FIRST_OBSTACLE_T[0], FIRST_OBSTACLE_T[1]));
    } else {
      const lastStartT = profileTimeAt(this.lastStart);
      const [lo, hi] = lastStartT < EARLY_UNTIL_T ? EARLY_GAP_T : GAP_T;
      at = profileDistanceAt(lastStartT + this.rng.range(lo, hi));
      at = Math.max(at, this.lastAt + minClearance(profileSpeedAt(this.lastAt)));
    }
    const resume = breatherEnd(profileTimeAt(at));
    // Rounded up, so the whole-pixel position cannot land back inside the breather
    if (resume !== null) return Math.ceil(profileDistanceAt(resume) + 1e-6);
    return Math.round(at);
  }

  private generateGroup(): void {
    const start = this.nextStart();
    const t = profileTimeAt(start);

    if (t >= this.nextBusT) {
      this.nextBusT = t + this.busRng.range(BUS_GAP_T[0], BUS_GAP_T[1]);
      if (start >= BUS_FROM_AT) {
        this.queue.push({ kind: 'bus', at: start });
        this.lastStart = start;
        this.lastAt = start;
        return;
      }
    }

    const chunk = this.pickChunk(t);
    if (chunk && (this.placed >= NO_BELL_BEFORE || !chunk.obstacles.some(o => o.type === 'temple-bell'))) {
      const speed = profileSpeedAt(start);
      for (const member of chunk.obstacles) {
        this.queue.push({ kind: 'obstacle', at: start + Math.round(member.dt * speed), type: member.type });
      }
      this.placed += chunk.obstacles.length;
      this.lastStart = start;
      this.lastAt = this.queue[this.queue.length - 1].at;
      return;
    }

    const type = this.placed < OPENING_POTHOLES
      ? 'pothole'
      : this.rng.pick(this.placed < NO_BELL_BEFORE ? JUMP_TYPES : SINGLE_TYPES);
    this.queue.push({ kind: 'obstacle', at: start, type });
    this.placed++;
    this.lastStart = start;
    this.lastAt = start;
  }

  private pickChunk(t: number): ChunkDef | null {
    if (t < TIER1_T) return null;
    const roll = this.rng.next();
    if (t < TIER2_T) return roll < 0.55 ? this.rng.pick(DOUBLE_CHUNKS) : null;
    if (roll < 0.35) return this.rng.pick(TRIPLE_CHUNKS);
    if (roll < 0.7) return this.rng.pick(DOUBLE_CHUNKS);
    return null;
  }
}

// ─── Pickups and power-ups (frozen for v1) ───
const PICKUP_WEIGHTED: readonly CoursePickupType[] = ['apple', 'apple', 'apple', 'monal-feather', 'monal-feather', 'dham-plate'];
export const GOLDEN_MONAL_CHANCE = 0.015;
export const FIRST_PICKUP_T: readonly [number, number] = [3, 5];
export const PICKUP_GAP_T: readonly [number, number] = [2, 4];
export const PICKUP_LIFT: readonly [number, number] = [40, 80];

const POWERUP_TYPES: readonly CoursePowerUpType[] = ['shawl', 'hadimba-sprint', 'bijli-lightning', 'beas-healing'];
export const FIRST_POWERUP_T: readonly [number, number] = [21, 31];
export const POWERUP_GAP_T: readonly [number, number] = [20, 30];
export const POWERUP_LIFT: readonly [number, number] = [50, 70];

// (Plain fields, not constructor parameter properties: Node runs the tests by
// stripping types, and it cannot strip those.)
class TimedTrack {
  private readonly rng: Rng;
  private readonly gap: readonly [number, number];
  private readonly make: (rng: Rng, at: number) => CourseItem;
  private readonly queue: CourseItem[] = [];
  private nextT: number;

  constructor(
    seedText: string,
    system: string,
    first: readonly [number, number],
    gap: readonly [number, number],
    make: (rng: Rng, at: number) => CourseItem,
  ) {
    this.rng = rngStream(seedText, system);
    this.gap = gap;
    this.make = make;
    this.nextT = this.rng.range(first[0], first[1]);
  }

  drain(until: number, out: CourseItem[]): void {
    for (;;) {
      if (this.queue.length === 0) {
        this.queue.push(this.make(this.rng, Math.round(profileDistanceAt(this.nextT))));
        this.nextT += this.rng.range(this.gap[0], this.gap[1]);
      }
      if (this.queue[0].at > until) return;
      out.push(this.queue.shift() as CourseItem);
    }
  }
}

const KIND_ORDER: Record<CourseItem['kind'], number> = { obstacle: 0, bus: 1, pickup: 2, powerup: 3 };

/** A day's road, handed out front to back as the runner reaches it. */
export class Course {
  private readonly tracks: Array<{ drain(until: number, out: CourseItem[]): void }>;

  constructor(seedText: string) {
    this.tracks = [
      new ObstacleTrack(seedText),
      new TimedTrack(seedText, 'pickups', FIRST_PICKUP_T, PICKUP_GAP_T, (rng, at) => ({
        kind: 'pickup',
        at,
        type: rng.chance(GOLDEN_MONAL_CHANCE) ? 'golden-monal' : rng.pick(PICKUP_WEIGHTED),
        lift: rng.int(PICKUP_LIFT[0], PICKUP_LIFT[1]),
      })),
      new TimedTrack(seedText, 'powerups', FIRST_POWERUP_T, POWERUP_GAP_T, (rng, at) => ({
        kind: 'powerup',
        at,
        type: rng.pick(POWERUP_TYPES),
        lift: rng.int(POWERUP_LIFT[0], POWERUP_LIFT[1]),
      })),
    ];
  }

  /** Every item not handed out yet whose `at` is at most `until`, in road order. */
  takeUntil(until: number): CourseItem[] {
    const out: CourseItem[] = [];
    for (const track of this.tracks) track.drain(until, out);
    return out.sort((a, b) => a.at - b.at || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  }
}

/** The first `length` px of a road, all at once. */
export function generateCourse(seedText: string, length: number): CourseItem[] {
  return new Course(seedText).takeUntil(length);
}
