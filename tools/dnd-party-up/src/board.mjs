// Turns the stored items into what one viewer may see: alt submissions stay with their sender and the DM.
import { DM, PLAYERS, inWeek } from './core.mjs';

const DEFAULT_CONFIG = { heroesDue: null, prepDays: 4, lockedWeek: null, lockedSlot: null };
const DEFAULT_STEPS = { built: false, joined: false, playerConfirmed: false, joelConfirmed: false };

const fileEntry = (key) => ({ key, name: key.split('/').pop() });

function heroView(item, person, viewer) {
  const { sk, alt, ...hero } = item ?? {};
  const view = { characterName: null, classLine: null, sheetUrl: null, route: null, ...hero, steps: { ...DEFAULT_STEPS, ...(hero.steps ?? {}) } };
  if (alt && (viewer === person || viewer === DM)) view.alt = { ...alt, files: (alt.files ?? []).map(fileEntry) };
  else if (alt?.sentAt) view.alt = { sentAt: alt.sentAt }; // others learn only that something was sent
  return view;
}

const byId = (first, second) => first.id.localeCompare(second.id);

/** The board for one viewer, without signed URLs (the handler adds those for the DM). */
export function shapeBoard(items, viewer) {
  const bySk = new Map(items.map((item) => [item.sk, item]));
  const { sk, ...config } = bySk.get('CONFIG') ?? {};
  const weeks = items.filter((item) => item.sk.startsWith('WEEK#'))
    .map(({ sk: key, ...week }) => ({ id: key.slice(5), votes: {}, ...week })).sort(byId);
  const lockedWeek = config.lockedWeek ?? null;
  const slots = !lockedWeek ? [] : items.filter((item) => item.sk.startsWith('SLOT#') && inWeek(new Date(item.startUtc), lockedWeek))
    .map(({ sk: key, ...slot }) => ({ id: key.slice(5), votes: {}, ...slot })).sort(byId);
  return {
    me: viewer,
    isDm: viewer === DM,
    config: { ...DEFAULT_CONFIG, ...config },
    heroes: Object.fromEntries(PLAYERS.map((person) => [person, heroView(bySk.get(`HERO#${person}`), person, viewer)])),
    weeks,
    slots,
  };
}

/** Adds short-lived download links to every alt file (DM view only). */
export async function signFiles(board, media) {
  if (!board.isDm) return board;
  for (const hero of Object.values(board.heroes)) {
    if (!hero.alt) continue;
    hero.alt.files = await Promise.all(hero.alt.files.map(async (file) => ({ ...file, url: await media.getUrl(file.key) })));
  }
  return board;
}
