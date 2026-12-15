import { SITE_URL, CREATOR_NAME, CREATOR_URL } from '../config';
import { logEvent } from './Analytics';

/** How a challenge link left the game; it becomes the link's utm_source. */
export type ShareSource = 'wa' | 'share' | 'copy' | 'card' | 'x';

/** Which rung of the share ladder ran. */
export type ShareMethod = 'files' | 'text' | 'wa_link';

export interface ShareResult {
  method: ShareMethod;
  status: 'done' | 'cancelled';
}

export type SaveMethod = 'download' | 'sheet' | 'unsupported';

export interface ShareRequest {
  /** Which button was tapped. Analytics only. */
  channel: string;
  score: number;
  /** Builds the message around a challenge URL; the rung that runs decides the URL's utm_source. */
  text: (url: string) => string;
  /** The link to send, by how it leaves. Defaults to the endless-run challenge link for `score`. */
  buildUrl?: (source: ShareSource) => string;
  /** Pre-rendered PNG. Leave out (or null) if it is not ready: the ladder then starts at text. */
  card?: { blob: Blob; filename: string } | null;
}

// ─── Share copy ───
// Every line a player sends or sees printed on a card lives here. Latin-script
// Hinglish, warm, no deity references. Keep the URL alone on the last line.
export const SHARE_COPY = {
  /** Plain brag and dare. */
  score: (score: number, url: string): string =>
    `Maine Hill Run mein ${score} banaye! \u{1F3D4}\uFE0F Himachal ka apna game.\nHimmat hai to hara ke dikha \u{1F447}\n${url}`,

  /** The player came in through a challenge link and beat that score. */
  beatChallenge: (score: number, challenge: number, url: string): string =>
    `${challenge} ka challenge tod diya! \u{1F4AA} Hill Run mein maine ${score} banaye \u{1F3D4}\uFE0F\nAb tu hara ke dikha \u{1F447}\n${url}`,

  /** Goes out with the Khatam card. */
  khatam: (caption: string, score: number, url: string): string =>
    `${caption}\nHill Run mein ${score} pe khapp ho gyi \u{1F605} Tu kitna door jayega? \u{1F447}\n${url}`,

  /** A run on the daily road. `road`: "Aaj ka Rasta #12" (or the dated name
   *  before road #1); the line names the road so friends play the same one. */
  rasta: (road: string, metres: string, url: string): string =>
    `${road}: maine ${metres} m tak bhaga \u{1F3D4}\uFE0F\nWahi rasta, sabke liye same. Tu kitna door jayega? \u{1F447}\n${url}`,

  /** A run on the daily road that beat the challenger's distance from their link. */
  rastaBeat: (road: string, metres: string, target: string, url: string): string =>
    `${road}: tera ${target} m paar kar diya \u{1F4AA} Maine ${metres} m bhaga \u{1F3D4}\uFE0F\nAb tu wahi rasta khel ke dikha \u{1F447}\n${url}`,

  /** From the menu, before (or between) runs. With a best score it doubles as a
   *  challenge: the link carries that score, so friends land on "Beat N!". */
  invite: (best: number, url: string): string =>
    best > 0
      ? `Main Hill Run khel raha hoon, mera best ${best} hai \u{1F3D4}\uFE0F Himachal ka apna game, free hai.\nHimmat hai to hara ke dikha \u{1F447}\n${url}`
      : `Hill Run khelo: Himachal ka apna game \u{1F3D4}\uFE0F HRTC bus, yak aur landslide se bacho.\nFree hai, seedha browser mein \u{1F447}\n${url}`,

  /** Small credit line printed on both cards. */
  cardCredit: `Made by ${CREATOR_NAME}`,

  /** One-line dare printed on the score card. */
  cardDare: 'Himmat hai to hara ke dikha!',

  /** Small line above the address in both cards' footers. */
  cardInvite: 'Free hai \u00B7 seedha browser mein khelo',
};

export function buildChallengeUrl(score: number, source: ShareSource): string {
  return `${SITE_URL}/?challenge=${Math.max(0, Math.floor(score))}&utm_source=${source}`;
}

/** The menu's invite link: a challenge to the player's best if they have one. */
export function buildInviteUrl(best: number, source: ShareSource): string {
  return best > 0
    ? `${buildChallengeUrl(best, source)}&utm_campaign=invite`
    : `${SITE_URL}/?utm_source=${source}&utm_campaign=invite`;
}

/** The challenge message: the "beat it" variant when the player has just beaten a challenge score. */
export function challengeShareText(score: number, url: string, beatenChallenge: number | null): string {
  return beatenChallenge !== null
    ? SHARE_COPY.beatChallenge(score, beatenChallenge, url)
    : SHARE_COPY.score(score, url);
}

// ─── Browser detection ───

function userAgent(): string {
  return typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '';
}

export function isAndroid(): boolean {
  return /Android/i.test(userAgent());
}

function isIOS(): boolean {
  // iPadOS reports a desktop Mac user agent; touch points give it away.
  return /iPad|iPhone|iPod/.test(userAgent())
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/**
 * Phones and tablets. The system share sheet is only used there: desktop Chrome,
 * Edge and Safari have navigator.share too, but their OS picker rarely lists
 * WhatsApp, so a desktop player gets the wa.me link (WhatsApp Web) instead.
 */
export function hasShareSheet(): boolean {
  return (isAndroid() || isIOS()) && typeof navigator.share === 'function';
}

/** Facebook, Instagram and Line in-app browsers, plus any Android WebView ("; wv)"). */
export function isInAppBrowser(): boolean {
  const ua = userAgent();
  return /FBAN|FBAV|Instagram|\bLine\//.test(ua) || ua.includes('; wv)');
}

/**
 * An intent:// URL that reopens the current page in Chrome, for Android in-app
 * browsers (their WebView has no Web Share and cannot save files). Null off
 * Android. If Chrome is missing, the fallback keeps the player on this page
 * rather than bouncing them to the Play Store.
 */
export function chromeIntentUrl(): string | null {
  if (!isAndroid()) return null;
  const { protocol, host, pathname, search } = window.location;
  const scheme = protocol.replace(':', '');
  if (scheme !== 'https' && scheme !== 'http') return null;
  const page = `${host}${pathname}${search}`;
  const fallback = encodeURIComponent(`${scheme}://${page}`);
  return `intent://${page}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
}

/** Hands the current page over to Chrome. Returns false where that is not possible. */
export function openInChrome(): boolean {
  const url = chromeIntentUrl();
  if (!url) return false;
  logEvent('share_tap', { channel: 'open_chrome' });
  window.location.href = url;
  return true;
}

// ─── Share ladder ───

function errorName(err: unknown): string {
  return typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : '';
}

/** The blob as a File, or null if this browser cannot share files. */
function shareableFile(blob: Blob, filename: string): File | null {
  if (!hasShareSheet() || typeof navigator.canShare !== 'function') return null;
  try {
    const file = new File([blob], filename, { type: blob.type || 'image/png' });
    return navigator.canShare({ files: [file] }) ? file : null;
  } catch {
    return null;
  }
}

export function canShareImage(blob: Blob, filename: string): boolean {
  return shareableFile(blob, filename) !== null;
}

/** Opens `url` in a new tab, or in this one where a new tab is not possible. */
function openExternal(url: string): void {
  let opened: Window | null = null;
  // An in-app WebView ignores window.open or opens a dead blank view, so there
  // this page itself goes to the link (Back returns to the game).
  if (!isInAppBrowser()) {
    try {
      opened = window.open(url, '_blank');
    } catch {
      opened = null;
    }
  }
  if (opened) {
    // The opened page gets no handle back to the game
    try { opened.opener = null; } catch { /* cross-origin already */ }
  } else {
    window.location.href = url;
  }
}

function openWhatsApp(text: string): void {
  openExternal('https://wa.me/?text=' + encodeURIComponent(text));
}

/** Desktop has no share sheet: post the message to X instead. Call from a pointerup handler. */
export function postToX(text: string): void {
  logEvent('share_tap', { channel: 'x' });
  openExternal('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text));
  logEvent('share_done', { method: 'x_link' });
}

/** The credit line's link. Call from a pointerup handler. */
export function openCreatorSite(where: string): void {
  logEvent('credit_tap', { where });
  openExternal(CREATOR_URL);
}

/**
 * Sends the challenge by the best route this browser has:
 *   1. the card as a PNG file plus the message, through the system share sheet
 *   2. the message alone through the share sheet
 *   3. a wa.me link
 * Desktop browsers go straight to 3. On iOS the 'whatsapp' channel starts at 2:
 * WhatsApp for iOS keeps only the image when a file and text arrive together,
 * which would drop the challenge link, and the link is the whole point.
 *
 * MUST be called synchronously from a pointerup (touchend / mouseup) handler:
 * navigator.share and window.open are refused once the user activation is gone,
 * which is also why the card has to be rendered beforehand. Do not put an await
 * in front of this call.
 */
export function shareChallenge(req: ShareRequest): Promise<ShareResult> {
  logEvent('share_tap', { channel: req.channel });
  const buildUrl = req.buildUrl ?? ((source: ShareSource) => buildChallengeUrl(req.score, source));

  const viaWhatsAppLink = (): ShareResult => {
    openWhatsApp(req.text(buildUrl('wa')));
    logEvent('share_done', { method: 'wa_link' });
    return { method: 'wa_link', status: 'done' };
  };

  const viaSheet = (method: 'files' | 'text', data: ShareData): Promise<ShareResult> => {
    let pending: Promise<void>;
    try {
      pending = navigator.share(data);
    } catch (err) {
      pending = Promise.reject(err);
    }
    return pending.then(
      (): ShareResult => {
        logEvent('share_done', { method });
        return { method, status: 'done' };
      },
      (err: unknown): ShareResult => {
        const name = errorName(err);
        // Closing the sheet is a choice, not a failure.
        if (name === 'AbortError') {
          logEvent('share_cancel');
          return { method, status: 'cancelled' };
        }
        logEvent('share_error', { method });
        // A sheet from an earlier tap is still open; a second route would only pile on.
        if (name === 'InvalidStateError') return { method, status: 'cancelled' };
        return viaWhatsAppLink();
      },
    );
  };

  // The URL rides inside `text` with no separate `url` field: Android Chrome
  // joins `url` onto `text`, which would print the link twice.
  const linkMustSurvive = req.channel === 'whatsapp' && isIOS();
  const file = req.card && !linkMustSurvive ? shareableFile(req.card.blob, req.card.filename) : null;
  if (file) {
    return viaSheet('files', { files: [file], text: req.text(buildUrl('card')) });
  }
  if (hasShareSheet()) {
    return viaSheet('text', { text: req.text(buildUrl('share')) });
  }
  return Promise.resolve(viaWhatsAppLink());
}

// ─── Copy link ───

function copyWithTextarea(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  // Read-only and off-screen: no keyboard pops up and the page does not jump.
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  let ok = false;
  try {
    ta.select();
    ta.setSelectionRange(0, text.length);
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

/** Copies the link; resolves false if neither clipboard route worked. Call from a pointerup handler. */
export function copyLink(url: string): Promise<boolean> {
  logEvent('share_tap', { channel: 'copy' });

  const report = (ok: boolean): boolean => {
    logEvent(ok ? 'share_done' : 'share_error', { method: 'copy' });
    return ok;
  };

  // navigator.clipboard is missing in WebViews and on plain http.
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(url).then(
      () => report(true),
      () => report(copyWithTextarea(url)),
    );
  }
  return Promise.resolve(report(copyWithTextarea(url)));
}

// ─── Save image ───

/**
 * Saves a card to the device. iOS has no real download for a blob, so there the
 * share sheet (which offers "Save Image") stands in; an in-app browser that can
 * do neither reports 'unsupported' so the caller can point the player at Chrome.
 * Call from a pointerup handler.
 */
export function saveImage(blob: Blob, filename: string, channel: string): SaveMethod {
  logEvent('share_tap', { channel });

  const file = shareableFile(blob, filename);
  if (file && (isIOS() || isInAppBrowser())) {
    let pending: Promise<void>;
    try {
      pending = navigator.share({ files: [file] });
    } catch (err) {
      pending = Promise.reject(err);
    }
    pending.then(
      () => logEvent('share_done', { method: 'save_sheet' }),
      (err: unknown) => {
        if (errorName(err) === 'AbortError') logEvent('share_cancel');
        else logEvent('share_error', { method: 'save_sheet' });
      },
    );
    return 'sheet';
  }

  if (isInAppBrowser()) {
    logEvent('share_error', { method: 'download' });
    return 'unsupported';
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoking in the same tick can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  logEvent('share_done', { method: 'download' });
  return 'download';
}
