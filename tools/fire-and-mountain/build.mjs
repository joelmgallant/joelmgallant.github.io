// Validates months/YYYY-MM.json, haiku/YYYY-MM.json and games/YYYY-MM.json (subagent output), merges in sky
// data and the public half of each game, and writes one hashed file per day into static/fire-and-mountain/today/days/.
// rhythm.json decides which dates use the haiku day and which weekdays keep the Bonus Round. Also writes, for the
// Lambda, the games' secret half (exchange/games.json) and each day's title and haiku (exchange/daily.json), only
// when everything passes, so the site never gets a partial year. Writes build-report.json. Exits 1 on failure.
// Usage: node build.mjs [--partial]   (--partial: skip year-wide checks while months are missing)
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dayFileName } from '../../static/fire-and-mountain/today/today-core.mjs';
import { tarotLinks } from './lib/tarot-cards.mjs';
import { gameYearChecks, validateGamesMonth } from './lib/game-content.mjs';
import { haikuChecks, validateHaikuEntry } from './lib/haiku.mjs';
import { dailySummary, mergeDay } from './lib/day-merge.mjs';
import { bonusRoundOn, isHaikuDay } from './lib/rhythm.mjs';
import { validateMonth, yearChecks } from './lib/validate.mjs';

const here = (path) => new URL(path, import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(here(path), 'utf8'));
const sky = readJson('./sky.json');
const rhythm = readJson('./rhythm.json');
const cardNames = new Set(Object.keys(tarotLinks()));
const outDir = here('../../static/fire-and-mountain/today/days/');

const datesByMonth = new Map();
for (const date of Object.keys(sky)) {
  const month = date.slice(0, 7);
  datesByMonth.set(month, [...(datesByMonth.get(month) ?? []), date]);
}

const report = { months: {}, year: [], flaggedDates: [], haikuWarnings: [] };
const allGames = [];
const allLongForm = [];
const allHaiku = [];
const secretGame = ({ type, secret, options }) => ({ type, ...(secret ? { secret } : {}), ...(options ? { optionCount: options.length } : {}) });
const passedEntries = [];
let failed = false;

/** Haiku days for a month: [] when the rhythm has none, else validated entries or error strings. */
function loadHaiku(month, dates) {
  const expected = dates.filter((date) => isHaikuDay(date, rhythm));
  if (!expected.length) return { entries: [], errors: [] };
  const path = `./haiku/${month}.json`;
  if (!existsSync(here(path))) return { entries: [], errors: [`missing haiku file for ${expected.length} haiku day(s)`] };
  const entries = readJson(path);
  const found = entries.map((entry) => entry.date);
  const errors = [
    ...expected.filter((date) => !found.includes(date)).map((date) => `missing haiku date ${date}`),
    ...found.filter((date, index) => !expected.includes(date) || found.indexOf(date) !== index).map((date) => `unexpected or duplicate haiku date ${date}`),
    ...entries.flatMap((entry) => validateHaikuEntry(entry, cardNames)),
  ];
  return { entries, errors };
}

for (const [month, dates] of datesByMonth) {
  const sourcePath = here(`./months/${month}.json`);
  if (!existsSync(sourcePath)) { report.months[month] = ['missing month file']; failed = true; continue; }
  let entries;
  try { entries = JSON.parse(readFileSync(sourcePath, 'utf8')); } catch (error) {
    report.months[month] = [`invalid JSON: ${error.message}`]; failed = true; continue;
  }
  const errors = Array.isArray(entries) ? validateMonth(entries, dates, cardNames) : ['file must be a JSON array'];
  let haiku;
  try { haiku = loadHaiku(month, dates); } catch (error) { haiku = { entries: [], errors: [`haiku: invalid JSON: ${error.message}`] }; }
  errors.push(...haiku.errors);
  report.months[month] = errors;
  if (errors.length) { failed = true; continue; }
  const gamesPath = here(`./games/${month}.json`);
  const games = existsSync(gamesPath) ? JSON.parse(readFileSync(gamesPath, 'utf8')) : [];
  const gameErrors = validateGamesMonth(games, dates);
  if (gameErrors.length) { report.months[month] = gameErrors; failed = true; continue; }
  const gameByDate = new Map(games.map(({ date, game }) => [date, game]));
  const haikuByDate = new Map(haiku.entries.map((entry) => [entry.date, entry]));
  const longByDate = new Map(entries.map((entry) => [entry.date, entry]));
  allGames.push(...games.filter(({ date }) => bonusRoundOn(date, rhythm)));
  allLongForm.push(...entries);
  allHaiku.push(...haiku.entries);
  passedEntries.push(...[...dates].sort().map((date) => mergeDay({
    date, sky: sky[date], longForm: longByDate.get(date), haiku: haikuByDate.get(date),
    game: gameByDate.get(date), bonusOn: bonusRoundOn(date, rhythm),
  })));
}

if (!process.argv.includes('--partial')) {
  const { errors, flaggedDates } = yearChecks(allLongForm);
  const haikuResult = allHaiku.length ? haikuChecks(allHaiku) : { errors: [], warnings: [] };
  report.year = [...errors, ...haikuResult.errors, ...gameYearChecks(allGames)];
  report.flaggedDates = flaggedDates;
  report.haikuWarnings = haikuResult.warnings;
  if (report.year.length) failed = true;
}

if (!failed) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const entry of passedEntries) {
    writeFileSync(new URL(await dayFileName(entry.date), outDir), `${JSON.stringify(entry)}\n`);
  }
  const secrets = Object.fromEntries(allGames.map(({ date, game }) => [date, secretGame(game)]));
  writeFileSync(here('./exchange/games.json'), `${JSON.stringify(secrets, null, 1)}\n`);
  const daily = Object.fromEntries(passedEntries.map((entry) => [entry.date, dailySummary(entry)]));
  writeFileSync(here('./exchange/daily.json'), `${JSON.stringify(daily, null, 1)}\n`);
  console.log(`wrote ${passedEntries.length} day files (${allHaiku.length} haiku) to static/fire-and-mountain/today/days/, `
    + `${allGames.length} games to exchange/games.json and exchange/daily.json`);
}

writeFileSync(here('./build-report.json'), `${JSON.stringify(report, null, 1)}\n`);
for (const [month, errors] of Object.entries(report.months)) {
  console.log(`${month}: ${errors.length ? `${errors.length} error(s)` : 'ok'}`);
}
console.log(`entries passing: ${passedEntries.length}/${Object.keys(sky).length}`);
if (report.haikuWarnings.length) console.log(`haiku: ${report.haikuWarnings.length} syllable warning(s) to check by hand (build-report.json)`);
if (report.year.length) console.log(`year checks: ${report.year.length} problem(s), ${report.flaggedDates.length} date(s) flagged`);
console.log(failed ? 'BUILD FAILED (see build-report.json)' : 'BUILD OK');
process.exit(failed ? 1 : 0);
