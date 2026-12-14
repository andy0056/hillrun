import { logEvent, logEventOnce } from './Analytics';

// "Install the game" support. Chromium browsers (Android Chrome, Edge, Samsung
// Internet) fire `beforeinstallprompt` when the site is installable; we hold that
// event and replay it when the player taps an install button. iOS has no such
// event: there the menu can only show an "Add to Home Screen" hint.

/** Chromium-only event, not part of lib.dom.d.ts. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  readonly userChoice?: Promise<{ outcome?: string } | undefined>;
}

type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

/** How long promptInstall() waits for the tap to finish before giving up. */
const GESTURE_WAIT_MS = 2000;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let initialised = false;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach(cb => {
    try {
      cb();
    } catch {
      // One broken listener must not stop the rest.
    }
  });
}

/** Call once at startup, before the game is created: the browser can fire the event early. */
export function initInstallPrompt(): void {
  if (initialised || typeof window === 'undefined') return;
  initialised = true;
  try {
    window.addEventListener('beforeinstallprompt', (e: Event) => {
      // Stops Chrome's own mini-infobar; the menu decides when to offer the install.
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      // Chrome can fire this again after a dismissal; count availability once per visit.
      logEventOnce('install_available');
      notify();
    });
    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      logEvent('app_installed');
      notify();
    });
    // Installing can flip an open tab into standalone, which changes canPromptInstall().
    if (typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(display-mode: standalone)');
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', notify);
      else if (typeof mq.addListener === 'function') mq.addListener(notify);
    }
  } catch {
    // No install support here; every query below simply answers "no".
  }
}

/** True only while a deferred prompt event is held and the game is not already installed and open. */
export function canPromptInstall(): boolean {
  return deferredPrompt !== null && !isStandalone();
}

/**
 * Shows the browser's install dialog. Call it from a tap handler. The held event is
 * single-use, so it is cleared here; listen with onInstallAvailabilityChange() to
 * learn if the browser offers a new one.
 */
export function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const evt = deferredPrompt;
  if (!evt || isStandalone()) return Promise.resolve('unavailable');
  deferredPrompt = null;
  notify();

  return new Promise<InstallOutcome>(resolve => {
    runWithUserActivation(
      () => {
        showPrompt(evt).then(resolve);
      },
      () => {
        // prompt() was never called, so the event is still good: hand it back.
        if (!deferredPrompt) {
          deferredPrompt = evt;
          notify();
        }
        resolve('unavailable');
      },
    );
  });
}

/**
 * Chrome rejects prompt() unless the page has "transient user activation". Phaser's
 * 'pointerdown' on a phone comes from touchstart, which does not grant it; lifting
 * the finger (pointerup / touchend) does. So if activation is missing, wait briefly
 * for the tap to complete instead of failing on exactly the phones we care about.
 */
function runWithUserActivation(run: () => void, giveUp: () => void): void {
  let activation: { isActive: boolean } | undefined;
  try {
    activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  } catch {
    activation = undefined;
  }
  // Browsers without the API cannot be asked; let prompt() decide.
  if (!activation || activation.isActive) {
    run();
    return;
  }

  const gesture = activation;
  const events = ['pointerup', 'touchend', 'mouseup', 'click', 'keydown'];
  let settled = false;
  const finish = (ok: boolean): void => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    events.forEach(name => window.removeEventListener(name, onInput, true));
    if (ok) run();
    else giveUp();
  };
  const onInput = (): void => {
    if (gesture.isActive) finish(true);
  };
  const timer = setTimeout(() => finish(false), GESTURE_WAIT_MS);
  events.forEach(name => window.addEventListener(name, onInput, true));
}

async function showPrompt(evt: BeforeInstallPromptEvent): Promise<InstallOutcome> {
  try {
    logEvent('install_prompt');
    // No await before this call: it has to run inside the tap that triggered it.
    const shown = evt.prompt();
    await shown;
    const choice = await evt.userChoice;
    const accepted = !!choice && choice.outcome === 'accepted';
    logEvent(accepted ? 'install_accepted' : 'install_dismissed');
    return accepted ? 'accepted' : 'dismissed';
  } catch {
    return 'unavailable';
  }
}

/** Running as an installed app: display-mode standalone/fullscreen, or iOS's navigator.standalone. */
export function isStandalone(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') {
      if (window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
    }
    return (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

/**
 * iPhone/iPad Safari itself, where Share > "Add to Home Screen" exists. False inside
 * other iOS browsers and in-app browsers (Instagram, Facebook, WhatsApp...), and
 * false once installed. Pair with !isStandalone() before showing a hint.
 */
export function isIosSafari(): boolean {
  try {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    // iPadOS 13+ calls itself a Mac; a real Mac has no multi-touch screen.
    const isIos = /iPhone|iPad|iPod/.test(ua)
      || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
    if (!isIos) return false;
    // Every iOS browser is WebKit underneath, so the other shells are told apart by their own tokens.
    if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|GSA\/|Brave/.test(ua)) return false;
    if (/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Twitter|LinkedInApp|Line\/|MicroMessenger|TikTok|musical_ly|Pinterest/.test(ua)) return false;
    // In-app web views and installed web apps drop "Version/x Safari/y"; Safari keeps both.
    return /Version\//.test(ua) && /Safari\//.test(ua);
  } catch {
    return false;
  }
}

/** Calls `cb` whenever canPromptInstall() may have changed. Returns an unsubscribe function. */
export function onInstallAvailabilityChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
