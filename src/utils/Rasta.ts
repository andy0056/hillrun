// Aaj ka Rasta in the running game: which road a run is on, today's best on
// it, and the links that name it. The road itself is laid out by
// src/sim/course.ts; the dates and names come from src/sim/rastaDay.ts.

import { SITE_URL } from '../config';
import { storage } from './SafeStorage';
import type { ShareSource } from './Share';
import { dayKeyOf, istDayNumber, parseRastaLink, rastaQuery } from '../sim/rastaDay';
import type { RastaLink } from '../sim/rastaDay';

/** What a run is. Passed to every scene.start('GameScene', ...): Phaser keeps a
 *  scene's previous start data when it is restarted without any. */
export type RunSpec =
  | { mode: 'endless' }
  /** `targetM`: the challenger's distance to beat, if the run came from a link */
  | { mode: 'rasta'; istDay: number; targetM: number | null };

export const ENDLESS_RUN: RunSpec = { mode: 'endless' };

/** Reads the start data of a run, falling back to an endless run. */
export function runSpecFrom(data: unknown): RunSpec {
  const d = data as Partial<{ mode: string; istDay: number; targetM: number | null }> | undefined;
  if (d?.mode === 'rasta' && typeof d.istDay === 'number' && Number.isInteger(d.istDay)) {
    const targetM = typeof d.targetM === 'number' && d.targetM > 0 ? d.targetM : null;
    return { mode: 'rasta', istDay: d.istDay, targetM };
  }
  return ENDLESS_RUN;
}

/** Whole metres as players read them: "1,240" (Indian digit grouping). */
export function formatMetres(m: number): string {
  return Math.floor(m).toLocaleString('en-IN');
}

export function todayIstDay(): number {
  return istDayNumber(Date.now());
}

// A road link is for the run it starts. After that the menu is the normal one
// again (PLAY starts an endless run), and a reload or a visit days later does
// not drop the player back onto an old road.
let linkUsed = false;

/** The road a link in the address bar names, if any and not used yet. */
export function getRastaLink(): RastaLink | null {
  return linkUsed ? null : parseRastaLink(window.location.search, todayIstDay());
}

/** Marks the link as used and takes the road out of the address bar. */
export function useUpRastaLink(): void {
  linkUsed = true;
  try {
    const url = new URL(window.location.href);
    for (const key of ['rasta', 'v', 'm']) url.searchParams.delete(key);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // The link stays in the address bar; linkUsed still covers this visit
  }
}

export function buildRastaUrl(istDay: number, metres: number | null, source: ShareSource): string {
  return `${SITE_URL}/?${rastaQuery(istDay, metres)}&utm_source=${source}`;
}

// ─── Today's best ───
// Only today's road keeps a best: replaying an older road from a link is for
// the challenge alone. Any number of tries; the best one counts.
const BEST_KEY = 'hillrun-rasta-best';

interface StoredBest { day: string; m: number; runs: number }

function readBest(): StoredBest | null {
  try {
    const parsed = JSON.parse(storage.getItem(BEST_KEY) || 'null') as Partial<StoredBest> | null;
    if (parsed && typeof parsed.day === 'string' && typeof parsed.m === 'number' && typeof parsed.runs === 'number') {
      return { day: parsed.day, m: parsed.m, runs: parsed.runs };
    }
  } catch {
    // Unreadable: start afresh
  }
  return null;
}

/** Today's best distance (m) and number of runs on today's road, or null before the first. */
export function getTodayBest(): { m: number; runs: number } | null {
  const best = readBest();
  return best && best.day === dayKeyOf(todayIstDay()) ? { m: best.m, runs: best.runs } : null;
}

export interface RastaRecord {
  best: number;
  runs: number;
  /** This run beat the day's earlier runs (always true for the first run of the day) */
  newBest: boolean;
}

/** Records a finished run on `istDay`'s road. Only today's road is recorded. */
export function recordRastaRun(istDay: number, metres: number): RastaRecord | null {
  if (istDay !== todayIstDay()) return null;
  const day = dayKeyOf(istDay);
  const m = Math.floor(metres);
  const prev = readBest();
  const sameDay = prev !== null && prev.day === day;
  const newBest = !sameDay || m > prev.m;
  const record: StoredBest = {
    day,
    m: sameDay && !newBest ? prev.m : m,
    runs: sameDay ? prev.runs + 1 : 1,
  };
  storage.setItem(BEST_KEY, JSON.stringify(record));
  return { best: record.m, runs: record.runs, newBest };
}
