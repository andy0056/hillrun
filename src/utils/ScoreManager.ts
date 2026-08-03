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

  /** Banks this run's apples into the persistent wallet, then clears run-local state */
  resetScore(): void {
    this.saveWalletApples(this.getWalletApples() + appleCount);
    currentScore = 0;
    appleCount = 0;
  },

  // Chai Stall — persistent apple wallet (survives across runs, unlike the in-run apple count above)
  getWalletApples(): number {
    const stored = localStorage.getItem(WALLET_KEY);
    return stored ? parseInt(stored, 10) : 0;
  },

  saveWalletApples(n: number): void {
    localStorage.setItem(WALLET_KEY, Math.max(0, Math.floor(n)).toString());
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
    const stored = localStorage.getItem(BEST_SCORE_KEY);
    return stored ? parseInt(stored, 10) : 0;
  },

  getBestDistance(): number {
    const stored = localStorage.getItem(BEST_DISTANCE_KEY);
    return stored ? parseFloat(stored) : 0;
  },

  /** Saves the best score, and — when this run is a new best — the distance it took to reach it */
  saveBestScore(distance?: number): void {
    const score = this.getScore();
    if (score > this.getBestScore()) {
      localStorage.setItem(BEST_SCORE_KEY, score.toString());
      if (distance !== undefined) {
        localStorage.setItem(BEST_DISTANCE_KEY, distance.toString());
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
