// Self-check one haiku month file (writer subagents run this). Usage: node validate-haiku.mjs 2026-12
import { readFileSync } from 'node:fs';
import { tarotLinks } from './lib/tarot-cards.mjs';
import { haikuChecks, validateHaikuEntry } from './lib/haiku.mjs';
import { isHaikuDay } from './lib/rhythm.mjs';

const month = process.argv[2];
const here = (path) => new URL(path, import.meta.url);
const sky = JSON.parse(readFileSync(here('./sky.json'), 'utf8'));
const rhythm = JSON.parse(readFileSync(here('./rhythm.json'), 'utf8'));
const expected = Object.keys(sky).filter((date) => date.startsWith(month) && isHaikuDay(date, rhythm));
const entries = JSON.parse(readFileSync(here(`./haiku/${month}.json`), 'utf8'));
const cardNames = new Set(Object.keys(tarotLinks()));

const dates = entries.map((entry) => entry.date);
const errors = [
  ...expected.filter((date) => !dates.includes(date)).map((date) => `missing date ${date}`),
  ...dates.filter((date, index) => !expected.includes(date) || dates.indexOf(date) !== index).map((date) => `unexpected or duplicate date ${date}`),
  ...entries.flatMap((entry) => validateHaikuEntry(entry, cardNames)),
];
const { errors: crossErrors, warnings } = haikuChecks(entries);
errors.push(...crossErrors);
for (const warning of warnings) console.log(`warn  ${warning}`);
for (const error of errors) console.log(`ERROR ${error}`);
console.log(`${month}: ${entries.length}/${expected.length} days, ${errors.length} error(s), ${warnings.length} syllable warning(s)`);
process.exit(errors.length ? 1 : 0);
