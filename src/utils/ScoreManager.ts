const BEST_SCORE_KEY = 'hillrun-best';

let currentScore = 0;

export const ScoreManager = {
  getScore(): number {
    return Math.floor(currentScore);
  },

  addScore(points: number): void {
    currentScore += points;
  },

  resetScore(): void {
    currentScore = 0;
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
};
