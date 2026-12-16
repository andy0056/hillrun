import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crashReason, crashTip, CRASH_LABELS } from '../src/sim/crash.ts';
import type { CrashFacts, CrashReason } from '../src/sim/crash.ts';

const run: CrashFacts = { bell: false, airborne: false, up: 0, sliding: false, pressing: false, sinceLanding: Infinity, sinceSlide: Infinity };
const why = (f: Partial<CrashFacts>): CrashReason => crashReason({ ...run, ...f });

test('things to jump', () => {
  assert.equal(why({}), 'no-jump');
  assert.equal(why({ pressing: true }), 'late');
  assert.equal(why({ airborne: true, up: 300 }), 'late');
  assert.equal(why({ airborne: true, up: -200 }), 'early');
  assert.equal(why({ sinceLanding: 80 }), 'early');
  // Already pressing for this one: the last jump has nothing to do with it
  assert.equal(why({ sinceLanding: 300, pressing: true }), 'late');
  assert.equal(why({ sinceLanding: 2000 }), 'no-jump');
  assert.equal(why({ sliding: true }), 'slid');
});

test('bells', () => {
  assert.equal(why({ bell: true }), 'no-slide');
  assert.equal(why({ bell: true, airborne: true, up: 100 }), 'bell-jump');
  assert.equal(why({ bell: true, sinceSlide: 100 }), 'slide-early');
  assert.equal(why({ bell: true, sinceSlide: 3000 }), 'no-slide');
});

test('every reason has a label and a tip that fits on one line', () => {
  for (const reason of Object.keys(CRASH_LABELS) as CrashReason[]) {
    assert.ok(CRASH_LABELS[reason].length <= 18);
    for (const what of ['pothole', 'monkey', 'cow', 'yak', 'landslide', 'temple-bell', 'hrtc-bus']) {
      for (const second of [true, false]) {
        const tip = crashTip(reason, what, second);
        assert.ok(tip.length > 10 && tip.length <= 58, `${tip.length}: ${tip}`);
      }
    }
  }
});
