import { track } from '@vercel/analytics';

type EventProps = Record<string, string | number | boolean | null>;

/**
 * Fire-and-forget product event.
 *
 * Events are aggregate counters only: never pass a player identifier, a name, a
 * precise score or anything else that could single a person out. Use the bucket
 * helpers below for numbers. (India's DPDP Act bars behavioural tracking of
 * under-18s, and this game cannot tell who is a minor.)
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
