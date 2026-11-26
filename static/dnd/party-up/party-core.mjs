// Pure rules for the Party Up page: tallies, the prep window, time zones, and blame-free hero status.
export const PEOPLE = ['joel', 'robyn', 'alex', 'aileen'];
export const PLAYERS = ['robyn', 'alex', 'aileen'];
export const NAMES = { joel: 'Joel', robyn: 'Robyn', alex: 'Alex', aileen: 'Aileen' };
export const HALIFAX = 'America/Halifax';
export const VANCOUVER = 'America/Vancouver';
const CITY = { [HALIFAX]: 'Halifax', [VANCOUVER]: 'Vancouver' };
const DAY_MS = 86_400_000;

export function parseJoinKey(hash) {
  const match = /^#join=([A-Za-z0-9_-]+)$/.exec(hash ?? '');
  return match ? match[1] : null;
}

export const canMake = (item) => PEOPLE.filter((person) => ['yes', 'maybe'].includes(item.votes?.[person])).length;
export const yesCount = (item) => PEOPLE.filter((person) => item.votes?.[person] === 'yes').length;
export const hasVoted = (items, person) => items.some((item) => item.votes?.[person]);

// --- time zones ------------------------------------------------------------
export const zoneFor = (person) => (person === 'robyn' ? VANCOUVER : HALIFAX);
export const otherZone = (zone) => (zone === VANCOUVER ? HALIFAX : VANCOUVER);
export const cityOf = (zone) => CITY[zone];
const tidy = (text) => text.replace(/[  ]/g, ' ');

export function inZone(iso, zone) {
  const instant = new Date(iso);
  return {
    day: tidy(new Intl.DateTimeFormat('en-CA', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(instant)),
    time: tidy(new Intl.DateTimeFormat('en-CA', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(instant)),
  };
}

/** Minutes the zone is ahead of UTC at an instant (negative in the Americas). */
function offsetMinutes(time, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  }).formatToParts(new Date(time)).map((part) => [part.type, part.value]));
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((wall - Math.floor(time / 60_000) * 60_000) / 60_000);
}

/** The UTC instant (ISO) for a wall-clock date and HH:MM in a zone, daylight saving included. */
export function wallTimeToUtc(date, time, zone) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - offsetMinutes(guess, zone) * 60_000;
  const settled = guess - offsetMinutes(first, zone) * 60_000;
  return new Date(settled).toISOString();
}

export function weekLabel(start) {
  const first = new Date(`${start}T00:00:00Z`);
  const last = new Date(first.getTime() + 6 * DAY_MS);
  const month = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short' }).format(date).replace('.', '');
  return first.getUTCMonth() === last.getUTCMonth()
    ? `${month(first)} ${first.getUTCDate()} – ${last.getUTCDate()}`
    : `${month(first)} ${first.getUTCDate()} – ${month(last)} ${last.getUTCDate()}`;
}

// --- deadline and prep window ---------------------------------------------------
export const prepEnds = ({ heroesDue, prepDays }) => (heroesDue ? new Date(Date.parse(heroesDue) + prepDays * DAY_MS) : null);

export function tooSoonToPrep(item, config) {
  const end = prepEnds(config);
  return Boolean(end) && Date.parse(wallTimeToUtc(item.start, '00:00', HALIFAX)) < end.getTime();
}

/** The week to beat: most people can make it, then most yes votes, never inside the prep window. */
export function leader(weeks, config) {
  const ranked = weeks.filter((item) => !tooSoonToPrep(item, config) && canMake(item) > 0)
    .sort((first, second) => canMake(second) - canMake(first) || yesCount(second) - yesCount(first) || first.id.localeCompare(second.id));
  return ranked[0] ?? null;
}

export const daysLeft = (heroesDue, now) => Math.floor((Date.parse(heroesDue) - now.getTime()) / DAY_MS);

export function readiness(heroes) {
  const all = Object.values(heroes);
  return { confirmed: all.filter((hero) => hero.steps?.joelConfirmed).length, total: all.length };
}

// --- heroes (never name or blame anyone who's behind) -------------------------------
export function heroStamp(hero) {
  const { built, joelConfirmed } = hero.steps ?? {};
  if (joelConfirmed) return 'Locked in';
  if (built) return 'Nearly there';
  return hero.route ? 'In the works' : 'New hero';
}

export function heroSteps(hero, name = 'The player') {
  const steps = hero.steps ?? {};
  const signOff = { label: 'Joel signs off', done: Boolean(steps.joelConfirmed), by: 'dm' };
  if (hero.route === 'alt') {
    return [{ label: 'Sending Joel notes', done: true, by: 'player' }, { label: 'Notes sent to Joel', done: Boolean(hero.alt?.sentAt), by: 'player' }, signOff];
  }
  if (!hero.route && !steps.built) {
    return [{ label: 'Pick a route', done: false, by: 'player' }, { label: 'Built on D&D Beyond, or sent to Joel', done: false, by: 'player' }, signOff];
  }
  return [
    { label: 'On D&D Beyond', done: Boolean(steps.built), by: 'player' },
    { label: 'In the campaign', done: Boolean(steps.joined), by: 'player' },
    ...(hero.needsCheck ? [{ label: `${name} confirms the sheet is current`, done: Boolean(steps.playerConfirmed), by: 'player' }] : []),
    signOff,
  ];
}

/** What everyone else sees on a card: progress, never a nag. */
export function statusLine(hero) {
  const steps = hero.steps ?? {};
  if (steps.joelConfirmed) return 'Locked in. See you at the table.';
  if (hero.route === 'alt') return hero.alt?.sentAt ? 'Notes are with Joel.' : 'Putting notes together for Joel.';
  if (!steps.built) return hero.route === 'ddb' ? 'Building on D&D Beyond.' : 'A new face for the party.';
  if (!steps.joined) return "Sheet's built. Joining the campaign next.";
  if (hero.needsCheck && !steps.playerConfirmed) return 'On the table already. A quick once-over to go.';
  return "All set. Joel's giving it a read.";
}

// --- calendar ---------------------------------------------------------------------
const icsStamp = (time) => new Date(time).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function icsFor({ startUtc, hours }, title, now = new Date()) {
  const start = Date.parse(startUtc);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//joelmgallant.com//party-up//EN', 'BEGIN:VEVENT',
    `UID:${icsStamp(start)}@party-up.joelmgallant.com`, `DTSTAMP:${icsStamp(now.getTime())}`,
    `DTSTART:${icsStamp(start)}`, `DTEND:${icsStamp(start + hours * 3_600_000)}`, `SUMMARY:${title}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escapes text for HTML content and quoted attributes. */
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ENTITIES[char]);
