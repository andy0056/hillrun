import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Course, generateCourse, courseSeed, COURSE_VERSION,
  profileSpeedAt, profileTimeAt, profileDistanceAt, minClearance, breatherEnd,
  OPENING_POTHOLES, NO_BELL_BEFORE, BUS_FROM_AT, TIER1_T, TIER2_T,
  PICKUP_LIFT, POWERUP_LIFT, FIRST_POWERUP_T, POWERUP_GAP_T, PICKUP_GAP_T,
  FIRST_OBSTACLE_T, EARLY_UNTIL_T, EARLY_GAP_T, GAP_T, BREATHER_CYCLE_T, BREATHER_FROM_T,
  BREATHER_LENGTH_T, BUS_GAP_T, GOLDEN_MONAL_CHANCE, FIRST_PICKUP_T,
} from '../src/sim/course.ts';
import type { CourseItem } from '../src/sim/course.ts';
import { hashString } from '../src/sim/rng.ts';
import { dayKeyOf, istDayFromKey } from '../src/sim/rastaDay.ts';

const SEED = courseSeed('2027-01-23');
// About 40 km: far longer than anyone runs
const LONG = 800000;

const obstaclesOf = (items: CourseItem[]) => items.filter(i => i.kind === 'obstacle' || i.kind === 'bus');

test('the same seed lays out the same road', () => {
  assert.deepEqual(generateCourse(SEED, LONG), generateCourse(SEED, LONG));
});

test('how the road is read does not change it', () => {
  const whole = generateCourse(SEED, 200000);
  // Read in uneven steps, the way a game frame loop with a look-ahead does
  const course = new Course(SEED);
  const stepped: CourseItem[] = [];
  for (let d = 0; d <= 200000; d += 7 + (d % 13)) stepped.push(...course.takeUntil(d));
  stepped.push(...course.takeUntil(200000));
  assert.deepEqual(stepped, whole);
  // Nothing is handed out twice
  assert.equal(course.takeUntil(200000).length, 0);
});

test('different days get different roads', () => {
  const a = generateCourse(courseSeed('2027-01-23'), 60000);
  const b = generateCourse(courseSeed('2027-01-24'), 60000);
  assert.notDeepEqual(a, b);
});

test('the seed names the version and the day', () => {
  assert.equal(courseSeed('2027-01-23'), `hillrun-rasta-v${COURSE_VERSION}-2027-01-23`);
});

test('v1 is frozen: the start of a known road never changes', () => {
  // If this fails, the generator changed. Bump COURSE_VERSION instead of
  // updating these numbers: shared links name a road by version and date.
  const start = generateCourse(courseSeed('2027-01-23'), 12000).slice(0, 14);
  assert.deepEqual(start, GOLDEN_2027_01_23);
});

test('v1 is frozen: whole roads never change', () => {
  // Fingerprints of the first 10 km (200,000 px) of known days, recorded from v1
  // on 15 Dec 2026. They cover every pattern, bus and power-up, so changing any
  // generator constant, chunk or list order fails here. Literal values on
  // purpose: do not compute them from the module under test. If this fails,
  // bump COURSE_VERSION instead of updating the numbers.
  const fingerprint = (day: string) => {
    const items = generateCourse(courseSeed(day), 200000);
    const text = items
      .map(i => `${i.kind}:${i.kind === 'bus' ? '' : i.type}:${i.at}:${'lift' in i ? i.lift : ''}`)
      .join('|');
    return [items.length, hashString(text)];
  };
  assert.deepEqual(fingerprint('2027-01-23'), [389, 1664412056]);
  assert.deepEqual(fingerprint('2027-03-06'), [396, 1902779856]);
  assert.deepEqual(fingerprint('2027-04-14'), [395, 3447744171]);
  // A rare rule (a bus just after 400 m, a borderline pattern roll) may not show
  // on three days, so also 60 days in a row from road #1
  const first = istDayFromKey('2027-01-23') as number;
  let count = 0;
  let combined = '';
  for (let d = first; d < first + 60; d++) {
    const [n, h] = fingerprint(dayKeyOf(d));
    count += n;
    combined += `${h},`;
  }
  assert.deepEqual([count, hashString(combined)], [23306, 1769533567]);
  // And in plain view, the first bus and power-up of road #1
  const road1 = generateCourse(courseSeed('2027-01-23'), 20000);
  assert.deepEqual(road1.find(i => i.kind === 'bus'), { kind: 'bus', at: 12229 });
  assert.deepEqual(road1.find(i => i.kind === 'powerup'), { kind: 'powerup', at: 12433, type: 'shawl', lift: 69 });
});

test('v1 rules are as published', () => {
  // Some rules only rarely change a road (the bus threshold falls next to a
  // breather), so the fingerprints above can miss them. Literal values here.
  assert.equal(COURSE_VERSION, 1);
  assert.deepEqual(
    [FIRST_OBSTACLE_T, OPENING_POTHOLES, NO_BELL_BEFORE, EARLY_UNTIL_T, EARLY_GAP_T, GAP_T],
    [[3.0, 3.8], 3, 6, 8, [1.6, 2.6], [2.2, 2.7]],
  );
  assert.deepEqual(
    [BREATHER_CYCLE_T, BREATHER_FROM_T, BREATHER_LENGTH_T, TIER1_T, TIER2_T, BUS_FROM_AT, BUS_GAP_T],
    [12, 9.6, 3, 20.5, 45.5, 8000, [10, 18]],
  );
  assert.deepEqual(
    [GOLDEN_MONAL_CHANCE, FIRST_PICKUP_T, PICKUP_GAP_T, PICKUP_LIFT, FIRST_POWERUP_T, POWERUP_GAP_T, POWERUP_LIFT],
    [0.015, [3, 5], [2, 4], [40, 80], [21, 31], [20, 30], [50, 70]],
  );
  assert.equal(minClearance(500), 656);
  assert.equal(minClearance(100), 250);
});

test('items come in road order, at whole-pixel positions', () => {
  const items = generateCourse(SEED, LONG);
  for (let i = 1; i < items.length; i++) assert.ok(items[i].at >= items[i - 1].at, `out of order at ${i}`);
  for (const item of items) assert.ok(Number.isInteger(item.at), `fractional at ${item.at}`);
});

test('the road opens gently: potholes first, no bell early', () => {
  for (const day of ['2027-01-23', '2027-02-14', '2027-03-06', '2027-04-14', '2027-10-24']) {
    const obstacles = generateCourse(courseSeed(day), 20000).filter(i => i.kind === 'obstacle');
    obstacles.slice(0, OPENING_POTHOLES).forEach(o => assert.equal(o.kind === 'obstacle' && o.type, 'pothole'));
    obstacles.slice(0, NO_BELL_BEFORE).forEach(o => assert.notEqual(o.kind === 'obstacle' && o.type, 'temple-bell'));
    assert.ok(obstacles[0].at >= profileDistanceAt(3) - 1, 'first obstacle comes too soon');
  }
});

/** Splits obstacles into the groups they were laid out in: members of a pattern
 *  sit closer together than any two groups may. */
function groups(items: CourseItem[]): CourseItem[][] {
  const out: CourseItem[][] = [];
  for (const item of obstaclesOf(items)) {
    const last = out[out.length - 1];
    const prev = last?.[last.length - 1];
    if (prev && item.kind === 'obstacle' && prev.kind === 'obstacle'
      && item.at - last[0].at <= Math.round(1.0 * profileSpeedAt(last[0].at)) + 1
      && item.at - prev.at < minClearance(profileSpeedAt(prev.at)) - 1) {
      last.push(item);
    } else {
      out.push([item]);
    }
  }
  return out;
}

test('there is always room to land between groups', () => {
  for (let day = 0; day < 40; day++) {
    const seed = courseSeed(`2027-02-${String(1 + (day % 28)).padStart(2, '0')}-${day}`);
    const gs = groups(generateCourse(seed, 300000));
    for (let i = 1; i < gs.length; i++) {
      const prevLast = gs[i - 1][gs[i - 1].length - 1];
      const gap = gs[i][0].at - prevLast.at;
      assert.ok(gap >= minClearance(profileSpeedAt(prevLast.at)) - 1, `gap ${gap} too small after ${prevLast.at}`);
    }
  }
});

test('no group starts inside a breather', () => {
  for (const g of groups(generateCourse(SEED, LONG))) {
    assert.equal(breatherEnd(profileTimeAt(g[0].at)), null, `group starts in a breather at ${g[0].at}`);
  }
});

test('patterns only appear once the run has warmed up', () => {
  for (const g of groups(generateCourse(SEED, LONG))) {
    if (g.length > 1) assert.ok(profileTimeAt(g[0].at) >= TIER1_T - 0.01, `pattern too early at ${g[0].at}`);
  }
});

test('the bus waits for 400 m and always comes alone', () => {
  let buses = 0;
  for (let day = 1; day <= 20; day++) {
    const items = generateCourse(courseSeed(`2027-03-${String(day).padStart(2, '0')}`), 200000);
    for (const g of groups(items)) {
      if (g.some(i => i.kind === 'bus')) {
        buses++;
        assert.equal(g.length, 1, 'bus grouped with obstacles');
        assert.ok(g[0].at >= BUS_FROM_AT, `bus too early at ${g[0].at}`);
      }
    }
  }
  assert.ok(buses > 20, `only ${buses} buses in 20 days`);
});

test('pickups and power-ups sit in reach and keep their rhythm', () => {
  const items = generateCourse(SEED, LONG);
  const pickups = items.filter(i => i.kind === 'pickup');
  const powerups = items.filter(i => i.kind === 'powerup');
  for (const p of pickups) {
    assert.ok(p.kind === 'pickup' && p.lift >= PICKUP_LIFT[0] && p.lift <= PICKUP_LIFT[1]);
  }
  for (const p of powerups) {
    assert.ok(p.kind === 'powerup' && p.lift >= POWERUP_LIFT[0] && p.lift <= POWERUP_LIFT[1]);
  }
  const firstPowerT = profileTimeAt(powerups[0].at);
  assert.ok(firstPowerT >= FIRST_POWERUP_T[0] - 0.01 && firstPowerT <= FIRST_POWERUP_T[1] + 0.01);
  for (let i = 1; i < powerups.length; i++) {
    const dt = profileTimeAt(powerups[i].at) - profileTimeAt(powerups[i - 1].at);
    assert.ok(dt >= POWERUP_GAP_T[0] - 0.01 && dt <= POWERUP_GAP_T[1] + 0.01, `power-up gap ${dt}`);
  }
  for (let i = 1; i < pickups.length; i++) {
    const dt = profileTimeAt(pickups[i].at) - profileTimeAt(pickups[i - 1].at);
    assert.ok(dt >= PICKUP_GAP_T[0] - 0.01 && dt <= PICKUP_GAP_T[1] + 0.01, `pickup gap ${dt}`);
  }
});

test('every kind of obstacle, pickup and power-up turns up', () => {
  const items = generateCourse(SEED, LONG);
  const seen = new Set(items.map(i => (i.kind === 'bus' ? 'bus' : `${i.kind}:${i.type}`)));
  for (const t of ['pothole', 'monkey', 'cow', 'yak', 'landslide', 'temple-bell']) assert.ok(seen.has(`obstacle:${t}`), t);
  for (const t of ['apple', 'monal-feather', 'dham-plate']) assert.ok(seen.has(`pickup:${t}`), t);
  for (const t of ['shawl', 'hadimba-sprint', 'bijli-lightning', 'beas-healing']) assert.ok(seen.has(`powerup:${t}`), t);
  assert.ok(seen.has('bus'));
});

test('the speed profile is consistent with itself', () => {
  for (const d of [0, 100, 1000, 3000, 5800, 5900, 10000, 50000]) {
    assert.ok(Math.abs(profileDistanceAt(profileTimeAt(d)) - d) < 1e-6, `round trip at ${d}`);
  }
  assert.equal(profileSpeedAt(0), 200);
  assert.equal(profileSpeedAt(100000), 500);
  // 300 px/s of ramp at 18 px/s² takes 16.7 s
  assert.ok(Math.abs(profileTimeAt(profileDistanceAt(16.6667)) - 16.6667) < 1e-6);
});

test('difficulty stays close to the endless game', () => {
  // The endless game meets about one obstacle group every 2.2-2.6 s once at speed.
  const gs = groups(generateCourse(SEED, LONG)).filter(g => profileTimeAt(g[0].at) > 20);
  const span = profileTimeAt(gs[gs.length - 1][0].at) - profileTimeAt(gs[0][0].at);
  const perGroup = span / (gs.length - 1);
  assert.ok(perGroup > 2.3 && perGroup < 3.2, `one group every ${perGroup.toFixed(2)} s`);
});

// Recorded from v1 on 15 Dec 2026; see the frozen-road test above.
const GOLDEN_2027_01_23: CourseItem[] = [
  { kind: 'obstacle', at: 726, type: 'pothole' },
  { kind: 'pickup', at: 968, type: 'apple', lift: 66 },
  { kind: 'obstacle', at: 1274, type: 'pothole' },
  { kind: 'pickup', at: 1973, type: 'monal-feather', lift: 43 },
  { kind: 'obstacle', at: 2019, type: 'pothole' },
  { kind: 'obstacle', at: 2680, type: 'landslide' },
  { kind: 'pickup', at: 3343, type: 'dham-plate', lift: 72 },
  { kind: 'obstacle', at: 3949, type: 'landslide' },
  { kind: 'pickup', at: 4603, type: 'apple', lift: 74 },
  { kind: 'obstacle', at: 5033, type: 'cow' },
  { kind: 'obstacle', at: 6148, type: 'yak' },
  { kind: 'pickup', at: 6333, type: 'dham-plate', lift: 57 },
  { kind: 'obstacle', at: 7457, type: 'cow' },
  { kind: 'pickup', at: 8026, type: 'apple', lift: 69 },
];
