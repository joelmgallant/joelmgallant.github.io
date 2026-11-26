// Seeds the board: config, the three heroes as they stood on 2026-11-26, and five candidate weeks.
// Only creates items that are missing, so re-running never overwrites live votes or progress.
// Usage: AWS_PROFILE=personal AWS_REGION=ca-central-1 node seed.mjs
import { createStore } from './src/store.mjs';

const store = createStore('dnd-party-up');
const steps = (built, joined) => ({ built, joined, playerConfirmed: false, joelConfirmed: false });

const ITEMS = {
  CONFIG: { heroesDue: '2026-12-04T03:59:00.000Z', prepDays: 4, lockedWeek: null, lockedSlot: null }, // Thu Dec 3, 23:59 Halifax
  'HERO#robyn': { characterName: 'Agatha', classLine: 'Dwarf Life Cleric 5', route: 'ddb', needsCheck: true,
    sheetUrl: 'https://www.dndbeyond.com/characters/166580058', steps: steps(true, true) },
  'HERO#alex': { characterName: null, classLine: null, route: null, sheetUrl: null, steps: steps(false, false) },
  'HERO#aileen': { characterName: 'Pobbly Wobbles', classLine: 'Gnome Druid 5', route: 'ddb',
    sheetUrl: 'https://www.dndbeyond.com/characters/173402551', steps: steps(true, false) },
  ...Object.fromEntries(['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11']
    .map((start) => [`WEEK#${start}`, { start, proposedBy: 'joel', votes: {} }])),
};

for (const [sk, fields] of Object.entries(ITEMS)) {
  console.log(`${(await store.create(sk, fields)) ? 'created' : 'kept   '} ${sk}`);
}
