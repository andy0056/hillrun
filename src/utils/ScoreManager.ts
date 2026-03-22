const BEST_SCORE_KEY = 'hillrun-best';

let currentScore = 0;
let appleCount = 0;

export const ScoreManager = {
  getScore(): number {
    return Math.floor(currentScore);
  },

  addScore(points: number): void {
    currentScore += points;
  },

  resetScore(): void {
    currentScore = 0;
    appleCount = 0;
  },

  getBestScore(): number {
    const stored = localStorage.getItem(BEST_SCORE_KEY);
    return stored ? parseInt(stored, 10) : 0;
  },

  saveBestScore(): void {
    const score = this.getScore();
    if (score > this.getBestScore()) {
      localStorage.setItem(BEST_SCORE_KEY, score.toString());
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
