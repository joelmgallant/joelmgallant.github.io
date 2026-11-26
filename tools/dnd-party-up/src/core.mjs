// Pure rules for the Party Up API: identity, Halifax dates, and validation of votes, proposals, heroes and config.
import { createHash, timingSafeEqual } from 'node:crypto';

export const DM = 'joel';
export const PLAYERS = ['robyn', 'alex', 'aileen'];
export const PEOPLE = [DM, ...PLAYERS];
export const VOTES = ['yes', 'maybe', 'no'];
export const ROUTES = ['ddb', 'alt'];
export const MAX_ALT_TEXT = 5000;
export const MAX_ALT_LINKS = 5;
export const MAX_ALT_FILES = 5;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_NAME = 60;
export const MAX_URL = 2000;
const PLAYER_STEPS = ['built', 'joined', 'playerConfirmed'];
const UPLOAD_TYPES = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/gif': 'gif', 'application/pdf': 'pdf',
};
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function hashKey(key) {
  return createHash('sha256').update(key).digest('hex');
}

/** Which person a key belongs to, comparing SHA-256 hashes in constant time. */
export function personForKey(key, hashes) {
  if (typeof key !== 'string' || !key) return null;
  const candidate = Buffer.from(hashKey(key), 'hex');
  for (const person of PEOPLE) {
    const expected = Buffer.from(hashes[person] ?? '', 'hex');
    if (expected.length === candidate.length && timingSafeEqual(expected, candidate)) return person;
  }
  return null;
}

const dateIn = (timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const halifaxFormat = dateIn('America/Halifax');
const vancouverFormat = dateIn('America/Vancouver');

/** The calendar date in Halifax for an instant, as YYYY-MM-DD. */
export const halifaxDate = (instant) => halifaxFormat.format(instant);

/** Whether an instant falls in the Monday-to-Sunday week in Halifax or in Vancouver (a late Sunday out west is Monday here). */
export function inWeek(instant, week) {
  const last = addDays(week, 6);
  return [halifaxFormat, vancouverFormat].some((format) => {
    const day = format.format(instant);
    return day >= week && day <= last;
  });
}

export function addDays(isoDate, days) {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

const isRealDate = (value) => {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const isInstant = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /T/.test(value);
const isHttpUrl = (value) => {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
};

export function validateVote({ kind, id, value } = {}) {
  if (!['week', 'slot'].includes(kind)) return 'kind must be week or slot';
  if (kind === 'week' ? !isRealDate(id) : !isInstant(id)) return 'id is not a known week or slot';
  if (!VOTES.includes(value)) return `value must be one of ${VOTES.join(', ')}`;
  return null;
}

/** A week is named by its Monday and can be proposed until it has ended (Halifax). */
export function validateWeekProposal(start, today) {
  if (!isRealDate(start)) return 'start must be a date (YYYY-MM-DD)';
  if (new Date(`${start}T00:00:00Z`).getUTCDay() !== 1) return 'weeks start on a Monday';
  if (addDays(start, 6) < today) return 'that week is in the past';
  return null;
}

export function validateSlotProposal({ startUtc, hours } = {}, lockedWeek) {
  if (!isInstant(startUtc)) return 'startUtc must be an ISO date-time';
  const start = new Date(startUtc);
  if (start.getUTCMinutes() % 15 || start.getUTCSeconds() || start.getUTCMilliseconds()) return 'start on a 15 minutes boundary';
  if (!Number.isInteger(hours) || hours < 1 || hours > 8) return 'hours must be a whole number from 1 to 8';
  if (!inWeek(start, lockedWeek)) return 'that time is outside the locked week';
  return null;
}

function validateAlt(alt, person) {
  if (typeof alt !== 'object' || alt === null) return 'alt must be an object';
  if (alt.text !== undefined && (typeof alt.text !== 'string' || alt.text.length > MAX_ALT_TEXT)) return `alt text must be at most ${MAX_ALT_TEXT} characters`;
  const links = alt.links ?? [];
  if (!Array.isArray(links) || links.length > MAX_ALT_LINKS) return `at most ${MAX_ALT_LINKS} links`;
  if (!links.every(isHttpUrl)) return 'links must be http or https URLs';
  if (!links.every((link) => link.length <= MAX_URL)) return `links must be at most ${MAX_URL} characters`;
  const files = alt.files ?? [];
  if (!Array.isArray(files) || files.length > MAX_ALT_FILES) return `at most ${MAX_ALT_FILES} files`;
  if (!files.every((key) => typeof key === 'string' && key.startsWith(`alt/${person}/`) && !key.includes('..'))) return 'files must be your own uploads';
  return null;
}

/** What a player may change on their own hero card. */
export function validateHeroUpdate(body = {}, person) {
  if (!PLAYERS.includes(person)) return 'only players have hero cards';
  const { steps, route, sheetUrl, alt } = body;
  const fields = ['steps', 'route', 'sheetUrl', 'alt', 'characterName', 'classLine'];
  if (fields.every((field) => body[field] === undefined)) return 'nothing to update';
  for (const field of ['characterName', 'classLine']) {
    const value = body[field];
    if (value !== undefined && value !== null && (typeof value !== 'string' || value.trim().length > MAX_NAME)) return `${field} must be text of at most ${MAX_NAME} characters`;
  }
  if (steps !== undefined) {
    if (typeof steps !== 'object' || steps === null) return 'steps must be an object';
    for (const [name, value] of Object.entries(steps)) {
      if (!PLAYER_STEPS.includes(name)) return `you can't set ${name}`;
      if (typeof value !== 'boolean') return `${name} must be true or false`;
    }
  }
  if (route !== undefined && route !== null && !ROUTES.includes(route)) return 'route must be ddb, alt or null';
  if (sheetUrl !== undefined && sheetUrl !== null && (!isHttpUrl(sheetUrl) || sheetUrl.length > MAX_URL)) return `sheetUrl must be an http or https URL of at most ${MAX_URL} characters`;
  if (alt !== undefined) return validateAlt(alt, person);
  return null;
}

/** The fields to write for a validated hero update; steps merge onto the existing ones. */
export function heroPatch(existing = {}, body, now) {
  const stamp = now.toISOString();
  const patch = { updatedAt: stamp };
  if (body.steps) patch.steps = { ...(existing.steps ?? {}), ...body.steps };
  if (body.route !== undefined) patch.route = body.route;
  if (body.sheetUrl !== undefined) patch.sheetUrl = body.sheetUrl;
  for (const field of ['characterName', 'classLine']) {
    if (body[field] !== undefined) patch[field] = body[field] === null ? null : body[field].trim() || null;
  }
  if (body.alt) {
    patch.alt = { text: (body.alt.text ?? '').trim(), links: body.alt.links ?? [], files: body.alt.files ?? [], sentAt: stamp };
  }
  return patch;
}

export function validateConfig({ heroesDue, prepDays } = {}) {
  if (heroesDue === undefined && prepDays === undefined) return 'nothing to update';
  if (heroesDue !== undefined && !isInstant(heroesDue)) return 'heroesDue must be an ISO date-time';
  if (prepDays !== undefined && (!Number.isInteger(prepDays) || prepDays < 0 || prepDays > 21)) return 'prepDays must be a whole number from 0 to 21';
  return null;
}

export const uploadExtension = (contentType) => UPLOAD_TYPES[contentType] ?? null;
