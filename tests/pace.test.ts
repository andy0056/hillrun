import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speedAt, nextSpeed, minGapPx, gapPx, START_SPEED, TOP_SPEED } from '../src/sim/pace.ts';

test('speed builds over two and a half minutes, not seventeen seconds', () => {
  assert.equal(speedAt(0), START_SPEED);
  assert.ok(Math.abs(speedAt(17) - 279) < 1, `17 s: ${speedAt(17)}`);
  assert.ok(Math.abs(speedAt(45) - 369) < 1, `45 s: ${speedAt(45)}`);
  assert.ok(speedAt(160) < TOP_SPEED);
  assert.equal(speedAt(167), TOP_SPEED);
  assert.equal(speedAt(1000), TOP_SPEED);
});

test('speed does not depend on the frame rate', () => {
  for (const fps of [20, 30, 60, 120]) {
    let v = START_SPEED;
    for (let i = 0; i < 45 * fps; i++) v = nextSpeed(v, 1 / fps);
    assert.ok(Math.abs(v - speedAt(45)) < 1e-6, `${fps} fps: ${v}`);
  }
});

test('a boosted start is never slowed down, and nothing passes the top speed', () => {
  assert.ok(nextSpeed(300, 1) > 300);
  assert.equal(nextSpeed(TOP_SPEED, 5), TOP_SPEED);
});

// The zones are score thresholds and the score is mostly distance, so the curve and
// the thresholds have to move together.
test('Shimla and Spiti are still reached at about 45 and 105 seconds on distance alone', () => {
  const at: number[] = [];
  let v = START_SPEED; let score = 0; let t = 0;
  for (const threshold of [650, 1900]) {
    while (score < threshold) { v = nextSpeed(v, 1 / 60); score += (1 / 60) * 10 * (v / START_SPEED); t += 1 / 60; }
    at.push(t);
  }
  assert.ok(at[0] > 40 && at[0] < 48, `Shimla at ${at[0].toFixed(1)} s`);
  assert.ok(at[1] > 98 && at[1] < 110, `Spiti at ${at[1].toFixed(1)} s`);
});

test('the gap after a pattern always leaves a full jump and is never on a fixed beat', () => {
  for (let v = START_SPEED; v <= TOP_SPEED; v += 10) {
    const short = gapPx(v, () => 0) / v;
    const long = gapPx(v, () => 0.999999) / v;
    assert.ok(gapPx(v, () => 0) >= minGapPx(v));
    assert.ok(short >= 1.6, `${v}: ${short}`);
    assert.ok(long <= 2.9, `${v}: ${long}`);
    assert.ok(long - short > 0.75);
  }
});
