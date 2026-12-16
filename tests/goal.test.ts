import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextGoal, chaseGoal, nextRoadGoal } from '../src/sim/goal.ts';

const ZONES = [{ name: 'Shimla', at: 650 }, { name: 'Spiti', at: 1900 }];
const OUTFITS = [{ name: 'Kinnauri', at: 2000 }, { name: 'Gaddi', at: 5000 }];
const base = { friend: null, zones: ZONES, outfits: OUTFITS };

test('the nearest goal wins', () => {
  assert.deepEqual(nextGoal({ ...base, score: 530, best: 530 + 400 }), { kind: 'zone', name: 'Shimla', at: 650, left: 120 });
  assert.deepEqual(nextGoal({ ...base, score: 900, best: 940 }), { kind: 'best', name: 'best', at: 940, left: 41 });
  assert.deepEqual(nextGoal({ ...base, score: 1950, best: 700 }), { kind: 'outfit', name: 'Kinnauri', at: 2000, left: 50 });
});

test('a friend to beat comes first, and equalling them is beating them', () => {
  assert.equal(nextGoal({ ...base, score: 640, best: 700, friend: 1200 }).kind, 'friend');
  assert.equal(nextGoal({ ...base, score: 1199, best: 0, friend: 1200 }).left, 1);
  assert.notEqual(nextGoal({ ...base, score: 1200, best: 0, friend: 1200 }).kind, 'friend');
});

test('a first run has no best to beat, and there is always something left', () => {
  assert.equal(nextGoal({ ...base, score: 0, best: 0 }).name, 'Shimla');
  assert.deepEqual(nextGoal({ score: 8400, best: 8000, friend: null, zones: ZONES, outfits: [] }), { kind: 'round', name: '9000', at: 9000, left: 600 });
});

test('the number to chase is steady: friend, then own best, then the next valley', () => {
  assert.equal(chaseGoal({ ...base, score: 600, best: 1500, friend: null }).kind, 'best');
  assert.equal(chaseGoal({ ...base, score: 600, best: 1500, friend: 800 }).kind, 'friend');
  assert.equal(chaseGoal({ ...base, score: 900, best: 1500, friend: 800 }).kind, 'best');
  assert.equal(chaseGoal({ ...base, score: 1501, best: 1500, friend: null }).name, 'Spiti');
  assert.equal(chaseGoal({ ...base, score: 0, best: 0, friend: null }).name, 'Shimla');
  assert.equal(chaseGoal({ ...base, score: 9100, best: 9000, friend: null }).at, 10000);
});

test('daily road goals are whole metres', () => {
  assert.deepEqual(nextRoadGoal(177, 240), { at: 240, left: 63, round: false });
  assert.deepEqual(nextRoadGoal(240, 240), { at: 300, left: 60, round: true });
  assert.deepEqual(nextRoadGoal(0, null), { at: 100, left: 100, round: true });
  assert.deepEqual(nextRoadGoal(400, null), { at: 500, left: 100, round: true });
});
