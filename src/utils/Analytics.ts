import { track } from '@vercel/analytics';
import { storage } from './SafeStorage';

type EventProps = Record<string, string | number | boolean | null>;

/**
 * Fire-and-forget product event.
 *
 * Events are aggregate counters only: never pass a player identifier, a name, a
 * precise score or anything else that could single a person out. Use the bucket
 * helpers below for numbers. (India's DPDP Act bars behavioural tracking of
 * under-18s, and this game cannot tell who is a minor.)
 *
 * Put the two properties that matter most first. Vercel documents a limit of two per
 * event on its Pro plan; in December 2026 the dashboard still showed all seven of
 * run_end's, so the rest are sent as well.
 */
export function logEvent(name: string, props?: EventProps): void {
  try {
    track(name, props);
  } catch {
    // Analytics must never break the game.
  }
}

export function scoreBucket(score: number): string {
  if (score < 100) return '0-99';
  if (score < 500) return '100-499';
  if (score < 1000) return '500-999';
  if (score < 2000) return '1k-2k';
  if (score < 5000) return '2k-5k';
  return '5k+';
}

export function durationBucket(seconds: number): string {
  if (seconds < 10) return '0-9s';
  if (seconds < 30) return '10-29s';
  if (seconds < 60) return '30-59s';
  if (seconds < 120) return '1-2m';
  if (seconds < 300) return '2-5m';
  return '5m+';
}

const firedOnce = new Set<string>();

/** Same as logEvent, but at most once per page load for a given event name. */
export function logEventOnce(name: string, props?: EventProps): void {
  if (firedOnce.has(name)) return;
  firedOnce.add(name);
  logEvent(name, props);
}

// ─── Do people play again? ───
// The day of the last visit and the number of runs are kept on the device. Only the
// broad groups below are ever sent.
const LAST_DAY_KEY = 'hillrun-last-day';
const RUNS_KEY = 'hillrun-runs';

function storedNumber(key: string): number | null {
  const n = parseInt(storage.getItem(key) ?? '', 10);
  return Number.isFinite(n) ? n : null;
}

/** How long ago this device last opened the game, and how much it has played. `newcomer`:
 *  it has never finished a run. Remembers today, so the first call of a visit counts. */
export function visitProps(today: number, newcomer: boolean): { last: string; runs: string } {
  const lastDay = storedNumber(LAST_DAY_KEY);
  storage.setItem(LAST_DAY_KEY, String(today));
  return { last: lastVisitBucket(lastDay === null ? null : today - lastDay, newcomer), runs: runsBucket(storedNumber(RUNS_KEY) ?? 0) };
}

export function lastVisitBucket(daysAgo: number | null, newcomer: boolean): string {
  // Played before these were kept: a returning player, but not since when
  if (daysAgo === null) return newcomer ? 'never' : 'unknown';
  if (daysAgo <= 0) return 'same day';
  if (daysAgo === 1) return 'yesterday';
  return daysAgo < 7 ? '2-6 days' : '7+ days';
}

function runsBucket(runs: number): string {
  if (runs === 0) return '0';
  if (runs < 3) return '1-2';
  if (runs < 10) return '3-9';
  return runs < 50 ? '10-49' : '50+';
}

let runsThisVisit = 0;

/** Counts a run that is starting. Returns which run of this visit it is, in groups. */
export function countRun(): string {
  storage.setItem(RUNS_KEY, String((storedNumber(RUNS_KEY) ?? 0) + 1));
  runsThisVisit++;
  if (runsThisVisit < 3) return String(runsThisVisit);
  if (runsThisVisit < 6) return '3-5';
  return runsThisVisit < 11 ? '6-10' : '11+';
}
