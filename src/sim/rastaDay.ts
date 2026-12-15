// Which day's road, what it is called, and how a link names it.
// Pure module: callers pass the clock and the query string in.

import { COURSE_VERSION } from './course.ts';

const MS_PER_DAY = 86400000;
// Every player shares one "today": the calendar date in Indian Standard Time
// (UTC+5:30, no daylight saving), whatever zone the phone's clock is set to.
const IST_OFFSET_MS = 19800000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Whole days since 1 Jan 1970 on the IST calendar. */
export function istDayNumber(nowMs: number): number {
  return Math.floor((nowMs + IST_OFFSET_MS) / MS_PER_DAY);
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** "2026-12-15" */
export function dayKeyOf(istDay: number): string {
  const d = new Date(istDay * MS_PER_DAY);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** The IST day a "YYYY-MM-DD" key names, or null for anything that is not a real date. */
export function istDayFromKey(key: string | null | undefined): number | null {
  const m = key ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(key) : null;
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const date = Number(m[3]);
  const ms = Date.UTC(year, month, date);
  const d = new Date(ms);
  // Date.UTC rolls 30 Feb over into March; a key like that names no day
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month || d.getUTCDate() !== date) return null;
  return ms / MS_PER_DAY;
}

/** Road #1 is the soft-launch day. Roads before it go by their date. */
export const RASTA_DAY_ONE = '2027-01-23';

export function rastaNumber(istDay: number): number {
  return istDay - (istDayFromKey(RASTA_DAY_ONE) as number) + 1;
}

/** "15 Dec" */
export function shortDate(istDay: number): string {
  const d = new Date(istDay * MS_PER_DAY);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** A road's name that holds on any day: "Rasta #12", or "15 Dec ka Rasta"
 *  before road #1. Used in messages, which may be read the next day. */
export function rastaName(istDay: number): string {
  const n = rastaNumber(istDay);
  return n >= 1 ? `Rasta #${n}` : `${shortDate(istDay)} ka Rasta`;
}

/** "Aaj ka Rasta #12" for today's road, else its name (see rastaName).
 *  Before road #1 today's is "Aaj ka Rasta · 15 Dec". */
export function rastaTitle(istDay: number, today: number): string {
  if (istDay !== today) return rastaName(istDay);
  const n = rastaNumber(istDay);
  return n >= 1 ? `Aaj ka Rasta #${n}` : `Aaj ka Rasta · ${shortDate(istDay)}`;
}

/** Short name for the card: "RASTA #12" or "RASTA 15 DEC" (the card upper-cases it). */
export function rastaCardName(istDay: number): string {
  const n = rastaNumber(istDay);
  return n >= 1 ? `Rasta #${n}` : `Rasta ${shortDate(istDay)}`;
}

export interface RastaLink {
  istDay: number;
  /** The sender's distance in metres, when the link is a challenge */
  targetM: number | null;
}

/** Reads ?rasta=YYYY-MM-DD&v=1&m=1240. A link made on another road version
 *  describes a road this build cannot lay out, so it is ignored, and so is a
 *  link to a day after `today`: nobody gets to practise tomorrow's road. */
export function parseRastaLink(search: string, today: number): RastaLink | null {
  const params = new URLSearchParams(search);
  const istDay = istDayFromKey(params.get('rasta'));
  if (istDay === null || istDay > today) return null;
  const version = params.get('v');
  if (version !== null && version !== String(COURSE_VERSION)) return null;
  const m = params.get('m');
  const targetM = m !== null && /^\d{1,6}$/.test(m) ? Number(m) : 0;
  return { istDay, targetM: targetM > 0 ? targetM : null };
}

/** The query that names a road (and, with metres, a distance to beat). */
export function rastaQuery(istDay: number, metres: number | null): string {
  const base = `rasta=${dayKeyOf(istDay)}&v=${COURSE_VERSION}`;
  const m = metres === null ? 0 : Math.floor(metres);
  return m > 0 ? `${base}&m=${m}` : base;
}
