// What a tap or a swipe should do when the runner is not simply running.
//
// A tap just before touchdown is nearly always the next jump, asked for a moment
// early. Spent on the second jump it gives a small hop that lands on the obstacle
// the player was jumping for. Held for the landing, it gives the full jump they
// meant. But when the runner is about to come down ON something, the second jump is
// what saves them. So: try both against what is really ahead and do the one that
// works.

/** Anything on the road ahead, as the runner meets it */
export interface Ahead {
  /** Seconds from now until its hitbox starts and stops overlapping the runner's */
  from: number;
  to: number;
  /** How high the runner's feet must be to clear it (px above the road) */
  clear: number;
  /** A bell: slid under, not jumped */
  bell?: boolean;
}

/** A runner in the air */
export interface Flight {
  /** Feet above the road (px) */
  height: number;
  /** Upward speed (px/s); negative when falling */
  up: number;
}

export interface JumpPhysics {
  gravity: number;
  jump: number;
  secondJump: number;
}

/** A tap this long before touchdown may wait for the ground */
const EARLY_TAP_MS = 130;

// Coming down for a bell, the slide has to have started (s) before it arrives: a frame or two
const SLIDE_START = 0.034;

// Room to spare (px) before a jump counts as clearing something: the runner's outline
// stretches a little as they jump and land
const MARGIN = 2;

// The game's physics moves in fixed steps. Looking ahead in the same steps gives the
// same answer it will: the curve of a jump is several pixels off near the road.
const STEP = 1 / 60;

/** Upward speed after the second jump. It adds the same height whenever it is used:
 *  a quick double tap goes higher, it never cuts the rise short. */
export function secondJumpSpeed(up: number, secondJump: number): number {
  return up > 0 ? Math.sqrt(up * up + secondJump * secondJump) : secondJump;
}

/** Seconds until the feet touch the road */
export function timeToLand(f: Flight, gravity: number): number {
  return (f.up + Math.sqrt(f.up * f.up + 2 * gravity * Math.max(0, f.height))) / gravity;
}

/** True when touchdown is so close that a tap now is meant for the next jump. Asked once,
 *  when the tap comes: a tap that is kept is never thrown away later. */
export function landsSoon(f: Flight, gravity: number): boolean {
  return timeToLand(f, gravity) * 1000 <= EARLY_TAP_MS;
}

/** How high the feet are after each step, up to touchdown: from there the player can act
 *  again. `jumpOnLanding`: goes on through a jump (this fast) from that touchdown. */
function path(f: Flight, gravity: number, jumpOnLanding: number = 0): number[] {
  const heights: number[] = [];
  let { height, up } = f;
  let next = jumpOnLanding;
  for (;;) {
    up -= gravity * STEP;
    height += up * STEP;
    heights.push(Math.max(0, height));
    // Past the road, not only touching it: a plain jump comes down to exactly 0 first,
    // and the game counts the landing one step later
    if (height > -1e-6) continue;
    if (!next) return heights;
    height = 0;
    up = next;
    next = 0;
  }
}

/** Seconds until a runner on this path hits something; Infinity if they never do. */
function firstHit(heights: readonly number[], ahead: readonly Ahead[], margin: number = MARGIN): number {
  const i = heights.findIndex((height, step) => {
    const t = (step + 1) * STEP;
    return ahead.some(a => a.from < t && t < a.to && height < a.clear + margin);
  });
  return i < 0 ? Infinity : (i + 1) * STEP;
}

/** 'land': keep the tap and jump on touchdown. 'second': use the second jump now. */
export function midAirTap(f: Flight, ahead: readonly Ahead[], p: JumpPhysics): 'land' | 'second' {
  if (!landsSoon(f, p.gravity)) return 'second';
  const wait = path(f, p.gravity, p.jump);
  if (firstHit(wait, ahead) === Infinity) return 'land';
  const hop = path({ height: f.height, up: secondJumpSpeed(f.up, p.secondJump) }, p.gravity);
  if (firstHit(hop, ahead) === Infinity) return 'second';
  // Neither has room to spare: then whatever lasts longer, down to the last pixel
  return firstHit(hop, ahead, 0) >= firstHit(wait, ahead, 0) ? 'second' : 'land';
}

/** True when jumping right now would run the take-off into something: used while
 *  sliding, where standing up under a bell is what must not happen. */
export function blocksTakeoff(ahead: readonly Ahead[], p: JumpPhysics): boolean {
  const jump = path({ height: 0, up: p.jump }, p.gravity);
  return firstHit(jump.slice(0, jump.length / 2), ahead) !== Infinity;
}

/** True when dropping to the road right now would not land on anything, or in front of
 *  something that the jump under way gets over: then it is better done just after. */
export function dropIsClear(f: Flight, ahead: readonly Ahead[], dropSpeed: number, gravity: number): boolean {
  const drop = path({ height: f.height, up: Math.min(f.up, -dropSpeed) }, gravity);
  if (firstHit(drop, ahead) !== Infinity) return false;
  const lands = drop.length * STEP;
  const jump = path(f, gravity);
  const jumpEnds = Math.min(firstHit(jump, ahead), jump.length * STEP);
  return !ahead.some(a => a.from >= lands && a.to < jumpEnds && (!a.bell || a.from < lands + SLIDE_START));
}
