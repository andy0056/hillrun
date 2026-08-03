import { COMBO_MAX_MULTIPLIER, MAX_SPEED } from '../config';
import { ScoreManager } from './ScoreManager';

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
  { id: 1, devta: 'Bijli Mahadev', title: 'Lightning reflexes', description: '3 near-miss dodges', icon: '\u26A1', target: 3, checkType: 'nearMiss' },
  { id: 2, devta: 'Beas Kund', title: 'River collector', description: 'Collect 15 apples', icon: '\u{1F34E}', target: 15, checkType: 'apples' },
  { id: 3, devta: 'Ragunath Ji', title: 'Combo master', description: 'Hit a 5x combo', icon: '\u{1F525}', target: COMBO_MAX_MULTIPLIER, checkType: 'combo' },
  { id: 4, devta: 'Manu Rishi', title: 'Feather hunter', description: 'Collect 5 feathers', icon: '\u{1FAB6}', target: 5, checkType: 'feathers' },
  { id: 5, devta: 'Jamlu Devta', title: 'Spiti bound', description: 'Reach Spiti Valley', icon: '\u{1F319}', target: 2, checkType: 'zone' },
  { id: 6, devta: 'Sheshnag', title: 'Slide king', description: 'Slide under 5 bells', icon: '\u{1F514}', target: 5, checkType: 'slides' },
  { id: 7, devta: 'Parashar Rishi', title: 'Speed demon', description: 'Reach max speed', icon: '\u{1F3CE}\uFE0F', target: MAX_SPEED, checkType: 'speed' },
  { id: 8, devta: 'Bhima Kali', title: 'Dham feast', description: 'Collect 3 dham plates', icon: '\u{1F37D}\uFE0F', target: 3, checkType: 'dham' },
  { id: 9, devta: 'Shiva', title: 'Survivor', description: 'Revive & score 1000+', icon: '\u{1F64F}', target: 1000, checkType: 'reviveAndScore' },
  { id: 10, devta: 'Renuka Ji', title: 'Apple hoarder', description: 'Finish with 30+ apples', icon: '\u{1F34E}', target: 30, checkType: 'endApples' },
  { id: 11, devta: 'Indrunag', title: 'Untouchable', description: 'Pass 20 obstacles unhit', icon: '\u{1F6E1}\uFE0F', target: 20, checkType: 'obstaclesPassed' },
];

const COMPLETED_KEY = 'hillrun-daily-completed';
const STREAK_KEY = 'hillrun-daily-streak';
const STREAK_DATE_KEY = 'hillrun-daily-streak-date';
const STREAK_SHIELD_KEY = 'hillrun-streak-shield';
const MOHRA_COLLECTION_KEY = 'hillrun-mohra-collection';

export type StreakMilestone = 3 | 7 | 14;

// ─── Daily Selection (deterministic from date) ───

function getDayIndex(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor(((now as any) - (start as any)) / 86400000);
  return dayOfYear % CHALLENGES.length;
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

/** Hours/minutes until tomorrow's devta challenge unlocks (local midnight) */
export function getTimeUntilNextChallenge(): { hours: number; minutes: number } {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
  const ms = midnight.getTime() - now.getTime();
  return { hours: Math.floor(ms / 3600000), minutes: Math.floor((ms % 3600000) / 60000) };
}

export function isDailyChallengeCompleted(): boolean {
  return localStorage.getItem(COMPLETED_KEY) === new Date().toDateString();
}

export function getDailyStreak(): number {
  return parseInt(localStorage.getItem(STREAK_KEY) || '0', 10);
}

// Streak Diya (Chai Stall purchase) — protects the streak through one missed day
export function hasStreakShield(): boolean {
  return localStorage.getItem(STREAK_SHIELD_KEY) === '1';
}

export function grantStreakShield(): void {
  localStorage.setItem(STREAK_SHIELD_KEY, '1');
}

// ─── Dev Sabha: devta mohra collection ───

export function getMohraCollection(): boolean[] {
  const raw = localStorage.getItem(MOHRA_COLLECTION_KEY);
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
  localStorage.setItem(MOHRA_COLLECTION_KEY, JSON.stringify(mohras));
}

export function allMohrasCollected(): boolean {
  return getMohraCollection().every(Boolean);
}

function markDailyComplete(): { streak: number; milestoneHit: StreakMilestone | null; allMohrasJustCollected: boolean } {
  const today = new Date().toDateString();
  const lastDate = localStorage.getItem(STREAK_DATE_KEY);

  // Check if yesterday was completed for streak
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const wasYesterday = lastDate === yesterday.toDateString();

  const currentStreak = getDailyStreak();
  let newStreak: number;
  if (wasYesterday) {
    newStreak = currentStreak + 1;
  } else if (hasStreakShield()) {
    // Missed a day, but the Streak Diya protects it once
    localStorage.removeItem(STREAK_SHIELD_KEY);
    newStreak = currentStreak + 1;
  } else {
    newStreak = 1;
  }

  localStorage.setItem(COMPLETED_KEY, today);
  localStorage.setItem(STREAK_KEY, newStreak.toString());
  localStorage.setItem(STREAK_DATE_KEY, today);

  const wasAllCollected = allMohrasCollected();
  markMohraCollected(getDayIndex());
  const allMohrasJustCollected = !wasAllCollected && allMohrasCollected();

  const milestoneHit: StreakMilestone | null =
    newStreak === 3 ? 3 : newStreak === 7 ? 7 : newStreak === 14 ? 14 : null;

  return { streak: newStreak, milestoneHit, allMohrasJustCollected };
}

// ─── Per-Run Tracker ───

export class DailyChallengeTracker {
  private challenge: ChallengeDefinition;
  private completed = false;
  private alreadyDone: boolean;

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
    this.challenge = getDailyChallenge();
    this.alreadyDone = isDailyChallengeCompleted();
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
    if (current >= target) {
      this.completed = true;
    }
  }

  /** Call on game over to check end-of-run conditions + persist */
  finalizeRun(): { completed: boolean; milestoneHit: StreakMilestone | null; allMohrasJustCollected: boolean } {
    if (this.alreadyDone) return { completed: false, milestoneHit: null, allMohrasJustCollected: false };

    // Check end-of-run conditions
    const c = this.challenge;
    if (c.checkType === 'endApples') {
      const { current, target } = this.getProgress();
      if (current >= target) this.completed = true;
    }
    if (c.checkType === 'noShield' && !this.usedShield) {
      const { current, target } = this.getProgress();
      if (current >= target) this.completed = true;
    }

    if (this.completed) {
      const { milestoneHit, allMohrasJustCollected } = markDailyComplete();
      return { completed: true, milestoneHit, allMohrasJustCollected };
    }
    return { completed: false, milestoneHit: null, allMohrasJustCollected: false };
  }
}
