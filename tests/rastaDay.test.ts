import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  istDayNumber, dayKeyOf, istDayFromKey, rastaNumber, rastaTitle, rastaCardName,
  parseRastaLink, rastaQuery, RASTA_DAY_ONE,
} from '../src/sim/rastaDay.ts';
import { COURSE_VERSION } from '../src/sim/course.ts';

const day = (key: string) => istDayFromKey(key) as number;
// A "today" later than every road named in these tests
const LATER = day('2030-01-01');

test('the day turns over at midnight IST, not UTC', () => {
  // 18:30 UTC is midnight in India
  assert.equal(dayKeyOf(istDayNumber(Date.UTC(2026, 11, 14, 18, 29, 59))), '2026-12-14');
  assert.equal(dayKeyOf(istDayNumber(Date.UTC(2026, 11, 14, 18, 30, 0))), '2026-12-15');
  assert.equal(dayKeyOf(istDayNumber(Date.UTC(2026, 11, 15, 2, 0, 0))), '2026-12-15');
});

test('day keys round-trip and reject days that do not exist', () => {
  for (const key of ['2026-12-15', '2027-01-01', '2028-02-29', '2027-12-31']) {
    assert.equal(dayKeyOf(day(key)), key);
  }
  for (const bad of ['2027-02-29', '2026-13-01', '2026-00-10', '2026-12-32', '2026-1-5', '15-12-2026', '', null, 'rasta']) {
    assert.equal(istDayFromKey(bad), null, String(bad));
  }
});

test('roads are numbered from the soft launch, named by date before it', () => {
  const one = day(RASTA_DAY_ONE);
  assert.equal(rastaNumber(one), 1);
  assert.equal(rastaTitle(one + 11, one + 11), 'Aaj ka Rasta #12');
  assert.equal(rastaTitle(one + 11, one + 12), 'Rasta #12');
  assert.equal(rastaTitle(day('2026-12-15'), day('2026-12-15')), 'Aaj ka Rasta · 15 Dec');
  assert.equal(rastaTitle(day('2026-12-15'), day('2026-12-16')), '15 Dec ka Rasta');
  assert.equal(rastaCardName(one + 11), 'Rasta #12');
  assert.equal(rastaCardName(day('2026-12-15')), 'Rasta 15 Dec');
});

test('a challenge link names the road and the distance to beat', () => {
  const d = day('2027-03-06');
  const query = rastaQuery(d, 1240.7);
  assert.equal(query, `rasta=2027-03-06&v=${COURSE_VERSION}&m=1240`);
  assert.deepEqual(parseRastaLink(`?${query}&utm_source=wa`, LATER), { istDay: d, targetM: 1240 });
  assert.deepEqual(parseRastaLink(`?${rastaQuery(d, null)}`, LATER), { istDay: d, targetM: null });
  assert.equal(rastaQuery(d, 0), `rasta=2027-03-06&v=${COURSE_VERSION}`);
});

test('links that cannot name this road are ignored', () => {
  assert.equal(parseRastaLink('', LATER), null);
  assert.equal(parseRastaLink('?challenge=1240', LATER), null);
  assert.equal(parseRastaLink('?rasta=2027-02-30&m=10', LATER), null);
  assert.equal(parseRastaLink(`?rasta=2027-03-06&v=${COURSE_VERSION + 1}&m=10`, LATER), null);
  // Without a version the link is read as this one
  assert.deepEqual(parseRastaLink('?rasta=2027-03-06&m=10', LATER), { istDay: day('2027-03-06'), targetM: 10 });
  // A distance that is not a plain positive number is dropped, the road kept
  for (const m of ['-5', '0', '1e9', 'abc', '12.5', '99999999']) {
    assert.deepEqual(parseRastaLink(`?rasta=2027-03-06&m=${m}`, LATER), { istDay: day('2027-03-06'), targetM: null }, m);
  }
});

test('a link cannot open a road before its day', () => {
  const today = day('2027-03-06');
  assert.deepEqual(parseRastaLink('?rasta=2027-03-06&m=10', today), { istDay: today, targetM: 10 });
  assert.deepEqual(parseRastaLink('?rasta=2027-03-05', today), { istDay: today - 1, targetM: null });
  assert.equal(parseRastaLink('?rasta=2027-03-07&m=10', today), null);
});
