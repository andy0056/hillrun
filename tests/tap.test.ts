import { test } from 'node:test';
import assert from 'node:assert/strict';
import { midAirTap, landsSoon, secondJumpSpeed, timeToLand, blocksTakeoff, dropIsClear } from '../src/sim/tap.ts';
import type { Ahead, Flight } from '../src/sim/tap.ts';

const P = { gravity: 800, jump: 400, secondJump: 240 };
/** A first jump, `ms` before it lands */
const beforeLanding = (ms: number): Flight => {
  const t = 1 - ms / 1000;
  return { height: 400 * t - 400 * t * t, up: 400 - 800 * t };
};

test('the flight helpers agree with a one second jump', () => {
  assert.ok(Math.abs(timeToLand({ height: 0, up: 400 }, 800) - 1) < 1e-9);
  assert.ok(Math.abs(timeToLand(beforeLanding(100), 800) - 0.1) < 1e-9);
});

test('a second jump always adds height, however soon it comes', () => {
  for (const up of [400, 350, 240, 100, 1]) {
    assert.ok(secondJumpSpeed(up, 240) > up);
    const gain = (secondJumpSpeed(up, 240) ** 2 - up ** 2) / 1600;
    assert.ok(Math.abs(gain - 36) < 1e-9);
  }
  assert.equal(secondJumpSpeed(-200, 240), 240);
});

test('a tap just before touchdown waits for the ground and becomes a full jump', () => {
  assert.equal(midAirTap(beforeLanding(100), [], P), 'land');
  assert.equal(midAirTap(beforeLanding(20), [], P), 'land');
  // The obstacle the player is jumping for: a small hop from here would land on it
  const cow: Ahead = { from: 0.45, to: 0.55, clear: 29 };
  assert.equal(midAirTap(beforeLanding(100), [cow], P), 'land');
});

test('a tap earlier than that is the second jump', () => {
  assert.equal(midAirTap(beforeLanding(200), [], P), 'second');
  assert.equal(midAirTap(beforeLanding(700), [], P), 'second');
});

test('about to come down on something: the second jump saves the runner', () => {
  const under: Ahead = { from: 0.03, to: 0.12, clear: 26 };
  assert.equal(midAirTap(beforeLanding(110), [under], P), 'second');
});

test('when neither plan gets past everything, the one that lasts longer is taken', () => {
  // Coming down on a cow with a yak right behind: the hop clears the cow and buys time
  const cow: Ahead = { from: 0.03, to: 0.12, clear: 29 };
  const yak: Ahead = { from: 0.5, to: 0.6, clear: 32 };
  assert.equal(midAirTap(beforeLanding(117), [cow, yak], P), 'second');
  // Feet already inside the safety margin: waiting cannot be better than trying
  assert.equal(midAirTap(beforeLanding(90), [{ from: 0, to: 0.1, clear: 34 }], P), 'second');
  // One frame from the road with a yak 0.1 s away: the full jump gets over it by a hair,
  // the hop from down here does not (this ended a run that should have gone on)
  const late: Ahead = { from: 0.106, to: 0.184, clear: 31.9 };
  assert.equal(midAirTap({ height: 6.4, up: -373 }, [late], P), 'land');
});

test('every tap that is told to wait is one that landing will honour', () => {
  for (let ms = 1; ms < 400; ms++) {
    const f = beforeLanding(ms);
    assert.equal(midAirTap(f, [], P) === 'land', landsSoon(f, P.gravity), `${ms} ms`);
  }
});

test('a tap during a slide waits while a bell is overhead or about to be', () => {
  const bell = (from: number): Ahead => ({ from, to: from + 0.06, clear: 27.4 });
  assert.equal(blocksTakeoff([bell(-0.03)], P), true);
  assert.equal(blocksTakeoff([bell(0.03)], P), true);
  assert.equal(blocksTakeoff([bell(-0.07)], P), false);
  assert.equal(blocksTakeoff([bell(0.3)], P), false);
  assert.equal(blocksTakeoff([bell(0.95)], P), false);
  assert.equal(blocksTakeoff([], P), false);
});

test('a swipe in the air drops only when nothing is underneath', () => {
  const apex: Flight = { height: 100, up: 0 };
  assert.equal(dropIsClear(apex, [], 650, 800), true);
  assert.equal(dropIsClear(apex, [{ from: 0.05, to: 0.2, clear: 29 }], 650, 800), false);
  assert.equal(dropIsClear(apex, [{ from: 0.4, to: 0.5, clear: 27.4 }], 650, 800), true);
  // Nearly past already: the runner is still high above it
  assert.equal(dropIsClear(apex, [{ from: -0.1, to: 0.02, clear: 29 }], 650, 800), true);
});

test('a swipe in the air does not drop in front of what the jump is getting over', () => {
  // 0.1 s into a jump over a monkey 0.17 s away; a drop would land just before it
  const f: Flight = { height: 36, up: 320 };
  const monkey: Ahead = { from: 0.17, to: 0.25, clear: 28 };
  assert.equal(dropIsClear(f, [monkey], 650, 800), false);
  // The same jump would not clear it anyway: down is better, there is time to act
  assert.equal(dropIsClear({ height: 20, up: -200 }, [monkey], 650, 800), true);
  // A bell only needs the slide to have started
  assert.equal(dropIsClear({ height: 60, up: 250 }, [{ ...monkey, from: 0.2, bell: true }], 650, 800), true);
});

test('the look-ahead counts steps as the game does: a plain jump lands on step 60', () => {
  // 7 steps before that landing, a pothole that only a hop from here gets over: waiting
  // would take off one step too late
  const pothole: Ahead = { from: 0.146, to: 0.221, clear: 14.5 };
  assert.equal(midAirTap({ height: 106 / 3, up: -920 / 3 }, [pothole], P), 'second');
});
