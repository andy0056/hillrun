import { COMBO_MAX_MULTIPLIER, MAX_SPEED } from '../config';
import { ScoreManager } from './ScoreManager';
import { storage } from './SafeStorage';

// ─── Challenge Definitions ───

export interface ChallengeDefinition {
  id: number;
  devta: string;
  title: string;
  description: string;
  icon: string;
  target: number;
  checkType: 'apples' | 'feathers' | 'dham' | 'nearMiss' | 'slides' | 'obstaclesPassed' | 'combo' | 'zone' | 'speed' | 'reviveAndScore' | 'endApples' | 'noShield';
}

const CHALLENGES: ChallengeDefinition[] = [
  { id: 0, devta: 'Hadimba Devi', title: 'Run without shields', description: 'Score 500 without shawl', icon: '\u{1F9E3}', target: 500, checkType: 'noShield' },
  { id: 1, devta: 'Bijli Mahadev', title: 'Close calls', description: '3 near-miss dodges', icon: '\u26A1', target: 3, checkType: 'nearMiss' },
  { id: 2, devta: 'Vyas Rishi', title: 'Orchard harvest', description: 'Collect 15 apples', icon: '\u{1F34E}', target: 15, checkType: 'apples' },
  { id: 3, devta: 'Raghunath Ji', title: 'Combo master', description: 'Hit a 5x combo', icon: '\u{1F525}', target: COMBO_MAX_MULTIPLIER, checkType: 'combo' },
  { id: 4, devta: 'Manu Rishi', title: 'Feather finder', description: 'Collect 5 feathers', icon: '\u{1FAB6}', target: 5, checkType: 'feathers' },
  { id: 5, devta: 'Jamlu Devta', title: 'Spiti bound', description: 'Reach Spiti Valley', icon: '\u{1F319}', target: 2, checkType: 'zone' },
  { id: 6, devta: 'Sheshnag', title: 'Under the bells', description: 'Slide under 5 bells', icon: '\u{1F514}', target: 5, checkType: 'slides' },
  { id: 7, devta: 'Parashar Rishi', title: 'Full speed', description: 'Reach max speed', icon: '\u23F1\uFE0F', target: MAX_SPEED, checkType: 'speed' },
  { id: 8, devta: 'Bhima Kali', title: 'Dham feast', description: 'Collect 3 dham plates', icon: '\u{1F37D}\uFE0F', target: 3, checkType: 'dham' },
  { id: 9, devta: 'Shiva', title: 'Survivor', description: 'Revive & score 1000+', icon: '\u{1F64F}', target: 1000, checkType: 'reviveAndScore' },
  { id: 10, devta: 'Renuka Ji', title: 'Full basket', description: 'Finish with 30+ apples', icon: '\u{1F34E}', target: 30, checkType: 'endApples' },
  { id: 11, devta: 'Indrunag', title: 'Clean run', description: 'Pass 20 obstacles unhit', icon: '\u{1F6E1}\uFE0F', target: 20, checkType: 'obstaclesPassed' },
];

const COMPLETED_KEY = 'hillrun-daily-completed';
const STREAK_KEY = 'hillrun-daily-streak';
const STREAK_DATE_KEY = 'hillrun-daily-streak-date';
const STREAK_SHIELD_KEY = 'hillrun-streak-shield';
const MOHRA_COLLECTION_KEY = 'hillrun-mohra-collection';

export type StreakMilestone = 3 | 7 | 14;

// ─── Daily Selection (deterministic from date) ───

// Every player shares one "today": the calendar date in Indian Standard Time
// (UTC+5:30, no daylight saving), whatever zone the device clock is set to.
const MS_PER_DAY = 86400000;
const IST_OFFSET_MS = 5.5 * 3600000;

// 31 Dec 2025. Counted from here, the day count equals the day-of-year all through
// 2026, so the rotation is the one IST players already had under the old
// day-of-year formula. Unlike that formula it does not restart on 1 January
// (which used to jump from index 5 on 31 Dec to index 1 on 1 Jan).
const ROTATION_EPOCH_DAY = Date.UTC(2025, 11, 31) / MS_PER_DAY;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Whole days since 1 Jan 1970 on the IST calendar */
function getIstDay(): number {
  return Math.floor((Date.now() + IST_OFFSET_MS) / MS_PER_DAY);
}

function dayIndexFor(istDay: number): number {
  const n = CHALLENGES.length;
  return (((istDay - ROTATION_EPOCH_DAY) % n) + n) % n;
}

// Stored dates keep the Date.toDateString() shape ("Tue Dec 08 2026") that earlier
// builds wrote from the device clock, so a completion or streak saved before this
// change still matches on a phone set to IST. Only the calendar behind it changed.
function dayKey(istDay: number): string {
  const d = new Date(istDay * MS_PER_DAY);
  const date = String(d.getUTCDate()).padStart(2, '0');
  return `${WEEKDAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${date} ${d.getUTCFullYear()}`;
}

function parseDayKey(key: string | null): number | null {
  const m = key ? /^[A-Za-z]{3} ([A-Za-z]{3}) (\d{1,2}) (\d{4})$/.exec(key) : null;
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]);
  if (month < 0) return null;
  return Date.UTC(Number(m[3]), month, Number(m[2])) / MS_PER_DAY;
}

function getDayIndex(): number {
  return dayIndexFor(getIstDay());
}

export function getDailyChallenge(): ChallengeDefinition {
  return CHALLENGES[getDayIndex()];
}

export function getAllChallenges(): ChallengeDefinition[] {
  return CHALLENGES;
}

export function getTomorrowChallenge(): ChallengeDefinition {
  return CHALLENGES[(getDayIndex() + 1) % CHALLENGES.length];
}

/** Hours/minutes until tomorrow's devta challenge unlocks (midnight IST) */
export function getTimeUntilNextChallenge(): { hours: number; minutes: number } {
  const ms = MS_PER_DAY - ((Date.now() + IST_OFFSET_MS) % MS_PER_DAY);
  return { hours: Math.floor(ms / 3600000), minutes: Math.floor((ms % 3600000) / 60000) };
}

export function isDailyChallengeCompleted(): boolean {
  return storage.getItem(COMPLETED_KEY) === dayKey(getIstDay());
}

function getStoredStreak(): number {
  const streak = parseInt(storage.getItem(STREAK_KEY) || '0', 10);
  return streak > 0 ? streak : 0;
}

/** The streak as it stands today: 0 once it can no longer be continued */
export function getDailyStreak(): number {
  const lastDay = parseDayKey(storage.getItem(STREAK_DATE_KEY));
  if (lastDay === null) return 0;
  // Days since the last completion: 0 is today and 1 is yesterday, both still
  // alive. 2 means one day was missed, which only an unused Streak Diya can cover.
  const gap = getIstDay() - lastDay;
  if (gap <= 1 || (gap === 2 && hasStreakShield())) return getStoredStreak();
  return 0;
}

// Streak Diya (Chai Stall purchase) — protects the streak through one missed day
export function hasStreakShield(): boolean {
  return storage.getItem(STREAK_SHIELD_KEY) === '1';
}

export function grantStreakShield(): void {
  storage.setItem(STREAK_SHIELD_KEY, '1');
}

// ─── Dev Sabha: devta mohra collection ───

export function getMohraCollection(): boolean[] {
  const raw = storage.getItem(MOHRA_COLLECTION_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === CHALLENGES.length) return parsed;
    } catch {
      // corrupt/old value — fall through to a fresh array
    }
  }
  return new Array(CHALLENGES.length).fill(false);
}

function markMohraCollected(dayIndex: number): void {
  const mohras = getMohraCollection();
  mohras[dayIndex] = true;
  storage.setItem(MOHRA_COLLECTION_KEY, JSON.stringify(mohras));
}

export function allMohrasCollected(): boolean {
  return getMohraCollection().every(Boolean);
}

/** Records the challenge of the given IST day (the day the run started on) as done */
function markDailyComplete(istDay: number): { streak: number; milestoneHit: StreakMilestone | null; allMohrasJustCollected: boolean } {
  const key = dayKey(istDay);
  const lastDay = parseDayKey(storage.getItem(STREAK_DATE_KEY));
  const currentStreak = getStoredStreak();
  const gap = lastDay === null ? null : istDay - lastDay;

  let newStreak: number;
  let streakGrew = true;
  if (gap !== null && gap <= 0) {
    // This day is already on the streak (a second tab, or a clock set back):
    // nothing to add, and no milestone reward to pay out twice.
    newStreak = Math.max(currentStreak, 1);
    streakGrew = false;
  } else if (gap === 1) {
    newStreak = currentStreak + 1;
  } else if (gap === 2 && currentStreak > 0 && hasStreakShield()) {
    // Exactly one day was missed: the Streak Diya covers it and is used up
    storage.removeItem(STREAK_SHIELD_KEY);
    newStreak = currentStreak + 1;
  } else {
    // First completion ever, or more than one day missed. A Diya cannot save
    // anything here, so it is kept for a streak it can.
    newStreak = 1;
  }

  storage.setItem(COMPLETED_KEY, key);
  storage.setItem(STREAK_KEY, newStreak.toString());
  storage.setItem(STREAK_DATE_KEY, key);

  const wasAllCollected = allMohrasCollected();
  markMohraCollected(dayIndexFor(istDay));
  const allMohrasJustCollected = !wasAllCollected && allMohrasCollected();

  const milestoneHit: StreakMilestone | null = !streakGrew ? null :
    newStreak === 3 ? 3 : newStreak === 7 ? 7 : newStreak === 14 ? 14 : null;

  return { streak: newStreak, milestoneHit, allMohrasJustCollected };
}

// ─── Per-Run Tracker ───

export class DailyChallengeTracker {
  // The IST day this run started on. The challenge and its reward stay tied to it,
  // so a run still going at midnight is not credited with the next day's blessing.
  private istDay: number;
  private challenge: ChallengeDefinition;
  private completed = false;
  private alreadyDone: boolean;
  // What saving the completion reported; set the moment the challenge is completed
  private saved: { milestoneHit: StreakMilestone | null; allMohrasJustCollected: boolean } | null = null;

  // Counters
  private apples = 0;
  private feathers = 0;
  private dham = 0;
  private nearMisses = 0;
  private slides = 0;
  private obstaclesPassed = 0;
  private maxCombo = 0;
  private maxZone = 0;
  private maxSpeed = 0;
  private usedShield = false;
  private usedRevive = false;

  constructor() {
    this.istDay = getIstDay();
    this.challenge = CHALLENGES[dayIndexFor(this.istDay)];
    this.alreadyDone = storage.getItem(COMPLETED_KEY) === dayKey(this.istDay);
  }

  get isAlreadyDone(): boolean {
    return this.alreadyDone;
  }

  get isComplete(): boolean {
    return this.completed;
  }

  get challengeInfo(): ChallengeDefinition {
    return this.challenge;
  }

  trackCollectible(type: string): void {
    if (type === 'apple') this.apples++;
    else if (type === 'monal-feather') this.feathers++;
    else if (type === 'dham-plate') this.dham++;
    this.checkCompletion();
  }

  trackNearMiss(): void {
    this.nearMisses++;
    this.checkCompletion();
  }

  trackSlide(): void {
    this.slides++;
    this.checkCompletion();
  }

  trackObstaclePassed(): void {
    this.obstaclesPassed++;
    this.checkCompletion();
  }

  trackCombo(combo: number): void {
    if (combo > this.maxCombo) this.maxCombo = combo;
    this.checkCompletion();
  }

  trackZone(zone: number): void {
    if (zone > this.maxZone) this.maxZone = zone;
    this.checkCompletion();
  }

  trackSpeed(speed: number): void {
    if (speed > this.maxSpeed) this.maxSpeed = speed;
    this.checkCompletion();
  }

  trackPowerUp(type: string): void {
    if (type === 'shawl') this.usedShield = true;
  }

  trackRevive(): void {
    this.usedRevive = true;
  }

  /** Get progress as { current, target } for HUD display */
  getProgress(): { current: number; target: number } {
    const c = this.challenge;
    switch (c.checkType) {
      case 'apples': return { current: this.apples, target: c.target };
      case 'feathers': return { current: this.feathers, target: c.target };
      case 'dham': return { current: this.dham, target: c.target };
      case 'nearMiss': return { current: this.nearMisses, target: c.target };
      case 'slides': return { current: this.slides, target: c.target };
      case 'obstaclesPassed': return { current: this.obstaclesPassed, target: c.target };
      case 'combo': return { current: this.maxCombo, target: c.target };
      case 'zone': return { current: this.maxZone, target: c.target };
      case 'speed': return { current: Math.floor(this.maxSpeed), target: c.target };
      case 'reviveAndScore': return { current: this.usedRevive ? ScoreManager.getScore() : 0, target: c.target };
      case 'endApples': return { current: ScoreManager.getApples(), target: c.target };
      case 'noShield': return { current: this.usedShield ? 0 : ScoreManager.getScore(), target: c.target };
      default: return { current: 0, target: 1 };
    }
  }

  private checkCompletion(): void {
    if (this.completed || this.alreadyDone) return;
    const { current, target } = this.getProgress();
    if (current >= target) this.complete();
  }

  /** Saved at once rather than at game over: a player who sees "COMPLETE!" and
   *  then closes the tab mid-run has still earned the day and kept the streak. */
  private complete(): void {
    if (this.completed) return;
    this.completed = true;
    const { milestoneHit, allMohrasJustCollected } = markDailyComplete(this.istDay);
    this.saved = { milestoneHit, allMohrasJustCollected };
  }

  /** The streak milestone this run's completion reached. Handed out once, so its
   *  reward is paid once whether it is collected mid-run or at game over. */
  takeMilestone(): StreakMilestone | null {
    if (!this.saved) return null;
    const hit = this.saved.milestoneHit;
    this.saved.milestoneHit = null;
    return hit;
  }

  /** Call on game over: checks the end-of-run conditions and reports the result */
  finalizeRun(): { completed: boolean; milestoneHit: StreakMilestone | null; allMohrasJustCollected: boolean } {
    if (this.alreadyDone) return { completed: false, milestoneHit: null, allMohrasJustCollected: false };

    // Check end-of-run conditions
    const c = this.challenge;
    if (c.checkType === 'endApples') {
      const { current, target } = this.getProgress();
      if (current >= target) this.complete();
    }
    if (c.checkType === 'noShield' && !this.usedShield) {
      const { current, target } = this.getProgress();
      if (current >= target) this.complete();
    }

    if (this.completed) {
      return {
        completed: true,
        milestoneHit: this.takeMilestone(),
        allMohrasJustCollected: this.saved?.allMohrasJustCollected ?? false,
      };
    }
    return { completed: false, milestoneHit: null, allMohrasJustCollected: false };
  }
}
