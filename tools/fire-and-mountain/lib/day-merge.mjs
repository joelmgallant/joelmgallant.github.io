// Pure helpers for build.mjs: assemble one published day file, and the summary the daily push job needs.
const plain = (text) => text.replace(/\[\[([^\]]+)\]\]/g, '$1');
const publicGame = ({ secret, source, ...rest }) => rest;

/** A haiku source day's `sky` lines are published as `skyHaiku`, because `sky` holds the moon data. */
function haikuContent({ date, sky, ...rest }) {
  return { skyHaiku: sky, ...rest };
}

/** The published day: the haiku day when there is one, else the long-form day; the game only on Bonus Round days. */
export function mergeDay({ date, sky, longForm, haiku, game, bonusOn }) {
  const { date: _date, ...content } = haiku ? { date, ...haikuContent(haiku) } : longForm;
  return { date, sky, ...content, ...(game && bonusOn ? { game: publicGame(game) } : {}) };
}

/** What the Lambda's daily push needs from a day: its title, plus each person's haiku on haiku days. */
export function dailySummary(entry) {
  const summary = { title: entry.title };
  if (entry.format === 'haiku') {
    for (const person of ['joel', 'nancy']) summary[person] = entry[person].haiku.map(plain);
  }
  return summary;
}
