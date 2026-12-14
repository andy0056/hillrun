import { storage } from './SafeStorage';

const BEST_SCORE_KEY = 'hillrun-best';
const BEST_DISTANCE_KEY = 'hillrun-best-distance';
const WALLET_KEY = 'hillrun-wallet-apples';

let currentScore = 0;
let appleCount = 0;

export const ScoreManager = {
  getScore(): number {
    return Math.floor(currentScore);
  },

  addScore(points: number): void {
    currentScore += points;
  },

  /** Moves this run's apples into the persistent wallet and zeroes the run count.
   *  Safe to call more than once — a second call has nothing left to move. */
  bankApples(): void {
    if (appleCount > 0) {
      this.saveWalletApples(this.getWalletApples() + appleCount);
    }
    appleCount = 0;
  },

  /** Clears run-local state for a new run (banking anything a finished run left behind) */
  resetScore(): void {
    this.bankApples();
    currentScore = 0;
  },

  // Chai Stall — persistent apple wallet (survives across runs, unlike the in-run apple count above)
  getWalletApples(): number {
    const stored = storage.getItem(WALLET_KEY);
    return stored ? parseInt(stored, 10) : 0;
  },

  saveWalletApples(n: number): void {
    storage.setItem(WALLET_KEY, Math.max(0, Math.floor(n)).toString());
  },

  spendWalletApples(n: number): boolean {
    const wallet = this.getWalletApples();
    if (wallet >= n) {
      this.saveWalletApples(wallet - n);
      return true;
    }
    return false;
  },

  getBestScore(): number {
    const stored = storage.getItem(BEST_SCORE_KEY);
    return stored ? parseInt(stored, 10) : 0;
  },

  getBestDistance(): number {
    const stored = storage.getItem(BEST_DISTANCE_KEY);
    return stored ? parseFloat(stored) : 0;
  },

  /** Saves the best score, and — when this run is a new best — the distance it took to reach it */
  saveBestScore(distance?: number): void {
    const score = this.getScore();
    if (score > this.getBestScore()) {
      storage.setItem(BEST_SCORE_KEY, score.toString());
      if (distance !== undefined) {
        storage.setItem(BEST_DISTANCE_KEY, distance.toString());
      }
    }
  },

  // Apple tracking for revive system
  addApples(n: number): void {
    appleCount += n;
  },

  getApples(): number {
    return appleCount;
  },

  spendApples(n: number): boolean {
    if (appleCount >= n) {
      appleCount -= n;
      return true;
    }
    return false;
  },
};
