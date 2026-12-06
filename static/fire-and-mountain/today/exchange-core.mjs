// Pure logic for The Exchange panel. No DOM access; unit-tested in tools/fire-and-mountain/test.
const NAMES = { joel: 'Joel', nancy: 'Nancy' };
const NICKNAMES = { joel: 'Tiger', nancy: 'Mountain' };

export const nickname = (person) => NICKNAMES[person];
export const otherName = (person) => NAMES[person === 'joel' ? 'nancy' : 'joel'];

// Keys are 32 bytes in base64url (43 characters). Messaging apps decorate links: trailing punctuation,
// tracking tags like &fbclid=…, or a whole l.facebook.com redirect with the link percent-encoded inside.
const JOIN = /#join=([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/;
const BARE_KEY = /^([A-Za-z0-9_-]{43})$/;
const decoded = (text) => { try { return decodeURIComponent(text); } catch { return text; } };

/** The personal key from a `#join=<key>` location hash (extra tracking tags allowed), or null. */
export function parseJoinKey(hash) {
  const match = JOIN.exec(decoded(hash ?? ''));
  return match && match.index === 0 ? match[1] : null;
}

/** Key from a pasted invite link, a whole pasted message holding one, or a bare key. */
export function parsePastedLink(text) {
  const trimmed = (text ?? '').trim();
  return JOIN.exec(decoded(trimmed))?.[1] ?? BARE_KEY.exec(trimmed)?.[1] ?? null;
}

/** True inside an Android app's built-in browser (Messenger, Facebook, Instagram, any webview): it keeps
 * its own storage, so joining there would not reach Chrome or the installed app. */
export const isAndroidInAppBrowser = (userAgent) => /Android/.test(userAgent) && /FB_IAB|FBAN|FBAV|Instagram|; wv\)/.test(userAgent);

/** An Android intent link that reopens `href` (hash included) in Chrome, falling back to `href` itself. */
export function chromeIntentUrl(href) {
  const url = new URL(href);
  return `intent://${url.host}${url.pathname}${url.search}${url.hash}#Intent;scheme=${url.protocol.slice(0, -1)};package=com.android.chrome;`
    + `S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

/** Only Apple home-screen apps need a pasted link: they have their own storage and links never open in them. */
export const needsPaste = (userAgent, standalone) => standalone && /iPhone|iPad|iPod|Macintosh/.test(userAgent);

/** Which panel to show: none, offline, unanswered, waiting, revealed or closed. */
export function panelState({ hasKey, error, response }) {
  if (!hasKey) return 'none';
  if (error || !response) return 'offline';
  if (response.revealed) return response.me && response.them.answer ? 'revealed' : 'closed';
  if (!response.open) return 'closed';
  return response.me ? 'waiting' : 'unanswered';
}

const LINES = {
  unanswered: [
    "Today's round, {me}. No conferring, no peeking, no refunds.",
    'The buzzer is warm. The stage is yours, {me}.',
    'Contestant {me}, step up to the podium. Answer like nobody is grading. (Saturn is grading.)',
    "Clock's ticking, {me}. Well, it isn't. But act like it is.",
  ],
  waiting: [
    "Locked in. {other}'s still thinking. Don't rush a {otherSign}.",
    'Your answer is in the vault. {other} has not hit the buzzer yet.',
    "Sealed and sitting pretty. Now we wait for {other}. Hum the waiting music.",
    "Final answer received. {other}'s up next. No hints. We see you.",
  ],
  revealed: [
    'BOTH ANSWERS ARE IN. Let us see what you have got…',
    'The envelopes, please!',
    'Drumroll for the Fire and the Mountain…',
  ],
  match: [
    'Same answer. Don\'t even scream.',
    'Identical. The universe is showing off again.',
    'A perfect match. Somewhere, a candle just flickered on purpose.',
  ],
  closed: [
    "This round's over. The cards have moved on.",
    'Buzzer silent. Here is what made it in before the lights went down.',
  ],
};

const SIGNS = { joel: 'Aries', nancy: 'Capricorn' };

function seedFor(text) {
  let hash = 0;
  for (const character of text) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash;
}

/** A host line for a panel state, stable for a given date and person. */
export function hostLine(state, person, date) {
  const options = LINES[state] ?? LINES.closed;
  const other = person === 'joel' ? 'nancy' : 'joel';
  const line = options[seedFor(`${state}:${person}:${date}`) % options.length];
  return line.replaceAll('{me}', NICKNAMES[person]).replaceAll('{other}', NAMES[other]).replaceAll('{otherSign}', SIGNS[other]);
}

/** The best supported recording type; the upload type is what the API stores. */
export function pickRecordingType(isTypeSupported) {
  if (isTypeSupported('audio/webm;codecs=opus')) return { recorderType: 'audio/webm;codecs=opus', uploadType: 'audio/webm' };
  if (isTypeSupported('audio/webm')) return { recorderType: 'audio/webm', uploadType: 'audio/webm' };
  if (isTypeSupported('audio/mp4')) return { recorderType: 'audio/mp4', uploadType: 'audio/mp4' };
  return null;
}

/** Dimensions that fit the long side within maxSide, never enlarging. */
export function scaledSize(width, height, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** True for a haiku-day answer (a pick and a guess). */
export const isPickAnswer = (answer) => Number.isInteger(answer?.pick) && Number.isInteger(answer?.guess);

/** One line on who guessed whose pick, from `person`'s side; null unless both answers are picks. */
export function guessVerdict(person, mine, theirs) {
  if (!isPickAnswer(mine) || !isPickAnswer(theirs)) return null;
  const other = otherName(person);
  const iRead = mine.guess === theirs.pick;
  const theyRead = theirs.guess === mine.pick;
  if (iRead && theyRead) return "You read each other's minds. 🎯🎯";
  if (iRead) return `You read ${other} like a book. 🎯`;
  if (theyRead) return `${other} read you like a book. 🎯`;
  return 'Nobody guessed right. Two mysteries, one Exchange. 🌫️';
}
