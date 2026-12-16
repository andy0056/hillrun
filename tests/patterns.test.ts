import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOUBLE_CHUNKS, TRIPLE_CHUNKS } from '../src/sim/patterns.ts';
import type { ChunkDef } from '../src/sim/patterns.ts';
import { speedAt, TOP_SPEED } from '../src/sim/pace.ts';
import { secondJumpSpeed } from '../src/sim/tap.ts';

// Hitboxes as the running game has them, after a physics step: width, and the height
// the runner's feet need. Sprites are drawn at half their texture size, so these are
// 0.45 of the sizes in objects/Obstacle.ts.
const HITBOX: Record<string, { w: number; clear: number }> = {
  pothole: { w: 18, clear: 14.5 },
  monkey: { w: 12.6, clear: 26.1 },
  cow: { w: 25.2, clear: 29 },
  yak: { w: 28.8, clear: 31.9 },
  landslide: { w: 19.8, clear: 20.3 },
  'temple-bell': { w: 10.8, clear: 27.4 },
};
const RUNNER_W = 12;
const G = 800, JUMP = 400, SECOND = 240, SLIDE_STEPS = 24, FPS = 60, DT = 1 / FPS;

/** Can the pattern be passed if every obstacle takes up `margin` seconds more road on both sides? */
function passable(chunk: ChunkDef, speed: number, margin: number): boolean {
  const LEAD = 0.5;
  const spans = chunk.obstacles.map(o => {
    const box = HITBOX[o.type];
    const at = LEAD + o.dt;
    const half = (box.w + RUNNER_W) / 2 / speed + margin;
    return { from: at - half, to: at + half, clear: box.clear, bell: o.type === 'temple-bell' };
  });
  const end = Math.ceil((spans[spans.length - 1].to + 0.05) * FPS);
  const seen = new Set<string>();

  const hit = (step: number, h: number, sliding: boolean): boolean =>
    spans.some(s => step * DT >= s.from && step * DT <= s.to && h < s.clear && !(s.bell && sliding && h === 0));

  const go = (step: number, h: number, up: number, second: boolean, slide: number): boolean => {
    if (hit(step, h, slide > 0)) return false;
    if (step >= end) return true;
    const key = `${step}|${h.toFixed(1)}|${up.toFixed(0)}|${second}|${slide}`;
    if (seen.has(key)) return false;
    seen.add(key);
    const fly = (height: number, speedUp: number, left: boolean): boolean => {
      const v = speedUp - G * DT;
      const nh = height + v * DT;
      return nh <= 0 ? go(step + 1, 0, 0, true, 0) : go(step + 1, nh, v, left, 0);
    };
    if (h === 0) {
      return go(step + 1, 0, 0, true, Math.max(0, slide - 1)) || fly(0, JUMP, true) || (slide === 0 && go(step + 1, 0, 0, true, SLIDE_STEPS));
    }
    return fly(h, up, second) || (second && fly(h, secondJumpSpeed(up, SECOND), false));
  };
  return go(0, 0, 0, true, 0);
}

/** The most timing slack (ms each way, on every input) the pattern leaves */
function slack(chunk: ChunkDef, speed: number): number {
  let best = -1;
  for (let ms = 0; ms <= 500; ms += 5) {
    if (!passable(chunk, speed, ms / 1000)) break;
    best = ms;
  }
  return best;
}

// Patterns of two start 20 s into a run and patterns of three 45 s in (utils/RoadDirector.ts)
const cases: Array<[ChunkDef, number]> = [
  ...DOUBLE_CHUNKS.map(c => [c, speedAt(20)] as [ChunkDef, number]),
  ...TRIPLE_CHUNKS.map(c => [c, speedAt(45)] as [ChunkDef, number]),
];

test('every pattern can be passed with room to spare at every speed it can come at', () => {
  for (const [chunk, from] of cases) {
    const atTop = slack(chunk, TOP_SPEED);
    for (let v = Math.floor(from); v <= TOP_SPEED; v += 30) {
      const ms = slack(chunk, v);
      if (process.env.SHOW) console.log(chunk.name.padEnd(18), v, ms, 'top', atTop);
      assert.ok(ms >= 40, `${chunk.name} at ${v} px/s leaves only ${ms} ms`);
    }
  }
});

test('the check itself can tell a pattern that cannot be passed', () => {
  // A wall of cows longer than any jump, and a bell right where a jump must land
  const wall: ChunkDef = { name: 'wall', obstacles: Array.from({ length: 12 }, (_, i) => ({ type: 'cow' as const, dt: i * 0.15 })) };
  assert.equal(slack(wall, 400), -1);
  // Two cows half a second apart leave no room for a wide margin, but can be passed
  const tight: ChunkDef = { name: 'tight', obstacles: [{ type: 'yak', dt: 0 }, { type: 'temple-bell', dt: 0.75 }, { type: 'yak', dt: 1.1 }] };
  assert.ok(slack(tight, 400) < slack({ name: 'one', obstacles: [{ type: 'yak', dt: 0 }] }, 400));
});
