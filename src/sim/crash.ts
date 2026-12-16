// Why a run ended: what the player did, not just what they hit. Game Over turns it
// into one tip, so it has to be right more than it has to be clever.

export type CrashReason =
  | 'early'         // jumped, and came down on it or just in front of it
  | 'late'          // jumped, but was still going up when it arrived
  | 'no-jump'       // ran into something that has to be jumped
  | 'slid'          // slid into something that has to be jumped
  | 'no-slide'      // ran into a bell
  | 'bell-jump'     // jumped into a bell
  | 'slide-early';  // slid, but stood up again before the bell had passed

export interface CrashFacts {
  bell: boolean;
  airborne: boolean;
  /** Upward speed (px/s); negative when falling */
  up: number;
  sliding: boolean;
  /** A finger is down but has not lifted yet, so its tap had not counted */
  pressing: boolean;
  /** Milliseconds since each last happened in this run (Infinity if it has not) */
  sinceLanding: number;
  sinceSlide: number;
}

// Back on the road this recently: the jump was meant for this obstacle
const SHORT_LANDING_MS = 450;
// Stood up from a slide this recently: the slide was meant for this bell
const SHORT_SLIDE_MS = 700;

export function crashReason(f: CrashFacts): CrashReason {
  if (f.bell) {
    if (f.airborne) return 'bell-jump';
    return f.sinceSlide <= SHORT_SLIDE_MS ? 'slide-early' : 'no-slide';
  }
  if (f.sliding) return 'slid';
  if (f.airborne) return f.up > 0 ? 'late' : 'early';
  if (f.pressing) return 'late';
  return f.sinceLanding <= SHORT_LANDING_MS ? 'early' : 'no-jump';
}

/** Two or three words for the crash itself, next to the ring */
export const CRASH_LABELS: Record<CrashReason, string> = {
  early: 'Too early!',
  late: 'Too late!',
  'no-jump': 'Tap to jump!',
  slid: 'Jump this one!',
  'no-slide': 'Swipe down!',
  'bell-jump': 'Slide, don’t jump!',
  'slide-early': 'Slid too early!',
};

/** One line for Game Over. `usedSecondJump`: the second tap was already spent. */
export function crashTip(reason: CrashReason, obstacle: string, usedSecondJump: boolean): string {
  switch (reason) {
    case 'early':
      return usedSecondJump
        ? 'Thoda jaldi jump kiya. Paas aane do, phir tap!'
        : 'Thoda jaldi jump kiya. Hawa mein ek aur tap = double jump!';
    case 'late':
      return obstacle === 'hrtc-bus'
        ? 'Thoda late! Bus tez aati hai, dikhte hi tap karo.'
        : 'Thoda late! Ek pal pehle tap karo.';
    case 'no-jump':
      return obstacle === 'hrtc-bus'
        ? 'Horn matlab bus aa rahi hai. Dikhte hi tap karo!'
        : `${OBSTACLE_NAMES[obstacle] ?? 'Aage kuch'} dikhe toh tap = jump!`;
    case 'slid':
      return 'Slide sirf bell ke liye hai. Yahan tap = jump!';
    case 'no-slide':
      return 'Bell ke neeche se nikalna hai: swipe down = slide!';
    case 'bell-jump':
      return 'Bell aaye toh jump nahi: swipe down karke slide!';
    case 'slide-early':
      return 'Slide thoda jaldi kiya. Bell paas aane do, phir swipe!';
  }
}

const OBSTACLE_NAMES: Record<string, string> = {
  pothole: 'Pothole',
  monkey: 'Bandar',
  cow: 'Gaay',
  yak: 'Yak',
  landslide: 'Landslide',
};
