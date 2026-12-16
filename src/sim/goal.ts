// The one thing to aim for next: shown as a number to chase during a run and as a
// "120 more to Shimla" line on Game Over.

export interface GoalStep {
  name: string;
  at: number;
}

export interface GoalInput {
  score: number;
  /** The player's own best before this run */
  best: number;
  /** A friend's score, when the run came from their link */
  friend: number | null;
  zones: readonly GoalStep[];
  /** Outfits that are still locked */
  outfits: readonly GoalStep[];
}

export interface Goal {
  kind: 'friend' | 'best' | 'zone' | 'outfit' | 'round';
  name: string;
  /** The number to chase */
  at: number;
  /** Points still missing (at least 1) */
  left: number;
}

// With everything reached, the next round number keeps something ahead
const ROUND_STEP = 1000;

/** A friend's score comes first, until it is beaten; then whatever is nearest. */
export function nextGoal(i: GoalInput): Goal {
  // A challenge counts as beaten on equalling it, as on Game Over
  if (i.friend !== null && i.score < i.friend) {
    return { kind: 'friend', name: 'friend', at: i.friend, left: i.friend - i.score };
  }
  const goals: Goal[] = [];
  // A new best needs one point more than the old one
  if (i.best > 0 && i.score <= i.best) {
    goals.push({ kind: 'best', name: 'best', at: i.best, left: i.best + 1 - i.score });
  }
  const steps = (kind: Goal['kind'], list: readonly GoalStep[]): void => {
    for (const s of list) if (i.score < s.at) goals.push({ kind, name: s.name, at: s.at, left: s.at - i.score });
  };
  steps('zone', i.zones);
  steps('outfit', i.outfits);
  // sort() keeps equal entries in order, so the player's own best wins a tie
  return goals.sort((a, b) => a.left - b.left)[0] ?? roundGoal(i.score);
}

function roundGoal(score: number): Goal {
  const at = (Math.floor(score / ROUND_STEP) + 1) * ROUND_STEP;
  return { kind: 'round', name: String(at), at, left: at - score };
}

/** The number to chase during a run. One steady target rather than the nearest of
 *  many: a friend's score, then the player's own best, then the next valley. */
export function chaseGoal(i: GoalInput): Goal {
  const own = nextGoal({ ...i, zones: [], outfits: [] });
  return own.kind === 'round' ? nextGoal({ ...i, best: 0, friend: null, outfits: [] }) : own;
}

/** Daily road, in whole metres: the distance to beat, or the next round hundred once it is beaten. */
export function nextRoadGoal(metres: number, target: number | null): { at: number; left: number; round: boolean } {
  if (target !== null && metres < target) return { at: target, left: target - metres, round: false };
  const at = (Math.floor(metres / 100) + 1) * 100;
  return { at, left: at - metres, round: true };
}
