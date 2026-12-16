// How fast an endless run goes, and how far apart its obstacles are.
//
// The daily road (sim/course.ts) has its own frozen copy of the old straight-line
// ramp and fixed spacing: everyone must meet the same road, so nothing here may
// ever be used for it.

export const START_SPEED = 200;
export const TOP_SPEED = 500;

// The speed eases towards EASE_TARGET and is cut off at TOP_SPEED. The target sits
// a little above the top so the top is really reached (after about 2 min 46 s)
// instead of being crept up on forever.
const EASE_TARGET = 520;
const EASE_SECONDS = 60;

/** The speed `dtSeconds` later. Exact for any frame length, and from any starting
 *  speed (Kadak Chai starts a run at 300). */
export function nextSpeed(speed: number, dtSeconds: number): number {
  const eased = EASE_TARGET - (EASE_TARGET - speed) * Math.exp(-dtSeconds / EASE_SECONDS);
  return Math.min(TOP_SPEED, Math.max(speed, eased));
}

/** The speed `t` seconds into an ordinary run. */
export function speedAt(t: number): number {
  return nextSpeed(START_SPEED, t);
}

// ─── Spacing ───

/** Road (px) a player needs between the end of one pattern and the start of the
 *  next: one whole jump (1 s) plus a moment to look up. */
export function minGapPx(speed: number): number {
  return Math.max(250, speed * 1.2 + 56);
}

// On top of that, a random stretch of road, in seconds at the current speed. It is
// what keeps obstacles off a fixed beat.
export const EXTRA_GAP_MIN_T = 0.4;
export const EXTRA_GAP_MAX_T = 1.2;

/** Road (px) from the last obstacle of one pattern to the first of the next. */
export function gapPx(speed: number, random: () => number): number {
  return minGapPx(speed) + (EXTRA_GAP_MIN_T + (EXTRA_GAP_MAX_T - EXTRA_GAP_MIN_T) * random()) * speed;
}
