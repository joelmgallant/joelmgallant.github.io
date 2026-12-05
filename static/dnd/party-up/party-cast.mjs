// Fixed facts about the table that the backend doesn't store: portraits, link tiles, and outside links.
export const CAMPAIGN_INVITE = 'https://www.dndbeyond.com/campaigns/join/81593351863192733';
export const DDB_BUILDER = 'https://www.dndbeyond.com/characters/builder';
export const TABLE_URL = 'https://www.dndbeyond.com/games/8159335';
export const PHB_URL = 'https://www.dndbeyond.com/sources/dnd/phb-2024';

const SHELF_ICON = '<svg viewBox="0 0 46 46" aria-hidden="true"><rect x="4" y="6" width="38" height="9" fill="#f3efe2" stroke="#2f5d3a" stroke-width="2"/><rect x="4" y="18.5" width="38" height="9" fill="#0e1430" stroke="#d8b25a"/><rect x="4" y="31" width="38" height="9" fill="#f5eedb" stroke="#5c3f2b" stroke-width="2"/></svg>';
const EYE_ICON = '<svg viewBox="0 0 100 100" aria-hidden="true"><g stroke="#d8b25a" stroke-width="1.6" fill="none" opacity=".8"><path d="M8 50 L28 33 L50 26 L72 33 L92 50 L72 67 L50 74 L28 67 Z"/><path d="M50 39 L61 50 L50 61 L39 50 Z"/></g><g fill="#ece4cf"><circle cx="8" cy="50" r="3"/><circle cx="50" cy="26" r="3"/><circle cx="92" cy="50" r="3"/><circle cx="50" cy="74" r="3"/><circle cx="28" cy="33" r="2.4"/><circle cx="72" cy="33" r="2.4"/><circle cx="72" cy="67" r="2.4"/><circle cx="28" cy="67" r="2.4"/></g><circle cx="50" cy="50" r="5.5" fill="#d8b25a"/></svg>';

export const D20 = `<svg class="d20" viewBox="0 0 100 100" aria-hidden="true">
  <defs><pattern id="dots-b" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.25" fill="#7B6CD9"/></pattern></defs>
  <polygon points="50,6 88,28 88,72 50,94 12,72 12,28" fill="url(#dots-b)" stroke="#161616" stroke-width="3" stroke-linejoin="round"/>
  <polygon points="50,24 73,64 27,64" fill="#F2EBD9" stroke="#161616" stroke-width="3" stroke-linejoin="round"/>
  <path d="M50 6 L50 24 M88 28 L73 64 M12 28 L27 64 M50 94 L73 64 M50 94 L27 64 M12 72 L27 64 M88 72 L73 64 M12 28 L50 24 L88 28" stroke="#161616" stroke-width="2.5" fill="none"/>
  <text x="50" y="57" text-anchor="middle" font-family="Big Shoulders Display, Impact, sans-serif" font-weight="900" font-size="17" fill="#FF6C2F">20</text>
</svg>`;

const TILES = {
  cookbook: { href: '../agatha/', cls: 'cookbook', icon: '<img src="../img/agatha-small.jpg" alt="">', title: 'Her cookbook', sub: 'turn, numbers, spells' },
  field: { href: '../druid-1-to-5/', cls: 'field', icon: '<img src="../img/pobbly-wobbles-small.jpg" alt="">', title: 'Druid, <i>1 to 5</i>', sub: 'field notes' },
  shelf: { href: '../', cls: 'shelf', icon: SHELF_ICON, title: 'Character pages', sub: 'the whole shelf' },
  chart: { href: '../arcane-trio/', cls: 'chart', icon: EYE_ICON, title: 'Three Spellcasters', sub: 'a star chart' },
};

/** Portrait (or null for the d20 placeholder) and reference tiles per player. */
export const CAST = {
  robyn: { portrait: { src: '../img/agatha-small.jpg', alt: 'Agatha, riso collage portrait' }, tiles: [TILES.cookbook] },
  alex: { portrait: { src: '../img/goliath-rogue-small.jpg', alt: 'A giant walking off with a city gate on his back, riso collage portrait' }, tiles: [TILES.shelf, TILES.chart] },
  aileen: { portrait: { src: '../img/pobbly-wobbles-small.jpg', alt: 'Pobbly Wobbles, riso collage portrait' }, tiles: [TILES.field] },
};

/** A slow 30 s loop through six face masks (4 s each, 1 s crossfades); the poster (first frame) doubles as the still fallback. */
export const DM_PORTRAIT = {
  video: '../img/dungeon-master-cycle.mp4',
  poster: '../img/dungeon-master-cycle-poster.jpg',
  label: 'The Dungeon Master: Joel in an orange hood, his face a mask that slowly changes, with eight masks orbiting his head',
  alt: 'The Dungeon Master: Joel in an orange hood, his face a grinning mask, with masks orbiting his head',
};
