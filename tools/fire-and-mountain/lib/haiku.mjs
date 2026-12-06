// Content checks for haiku-format days (the 2026-12 pilot). Pure functions: entries in, error strings out.
// Syllable counts are warnings only: English syllable counting is fuzzy, so a person checks each flagged line.
import { syllable } from 'syllable';
import { ELEMENTS, EMBLEMS, MOODS, STONES } from './vocab.mjs';
import { BANNED, isDesText, wordCount } from './validate.mjs';

const CARD_TOKEN = /\[\[([^\]]+)\]\]/g;
const PEOPLE = ['joel', 'nancy'];
const PATTERN = [5, 7, 5];
const GIFT_TO = ['joel', 'nancy', 'both'];
const LIMITS = { title: [2, 6], together: [8, 20], prompt: [3, 14], option: [1, 5], line: [1, 9] };

const plain = (text) => text.replace(CARD_TOKEN, '$1');

/** Every haiku in an entry as [path, lines] pairs. */
function haikus(entry) {
  const list = [['sky', entry.sky], ['joel.haiku', entry.joel?.haiku], ['nancy.haiku', entry.nancy?.haiku]];
  if (entry.gift) list.push(['gift.haiku', entry.gift.haiku]);
  return list;
}

/** Every free-text field as [path, text] pairs. */
function textFields(entry) {
  const fields = [['title', entry.title], ['together.text', entry.together?.text], ['pick.prompt', entry.pick?.prompt]];
  (entry.pick?.options ?? []).forEach((option, index) => fields.push([`pick.options.${index}`, option]));
  for (const [path, lines] of haikus(entry)) {
    if (Array.isArray(lines)) lines.forEach((line, index) => fields.push([`${path}.${index}`, line]));
  }
  return fields;
}

function checkWords(errors, path, text, [min, max]) {
  const count = typeof text === 'string' ? wordCount(text) : 0;
  if (count < min || count > max) errors.push(`${path}: ${count} words (allowed ${min}-${max})`);
}

function checkEnum(errors, path, value, allowed) {
  if (!allowed.includes(value)) errors.push(`${path}: "${value}" is not one of ${allowed.join(', ')}`);
}

function checkHaiku(errors, path, lines) {
  if (!Array.isArray(lines) || lines.length !== 3 || !lines.every((line) => typeof line === 'string' && line.trim())) {
    errors.push(`${path}: must be 3 lines`);
    return;
  }
  lines.forEach((line, index) => checkWords(errors, `${path}.${index}`, line, LIMITS.line));
}

function checkPick(errors, pick) {
  checkWords(errors, 'pick.prompt', pick?.prompt, LIMITS.prompt);
  const options = pick?.options;
  const distinct = Array.isArray(options) && new Set(options.map((option) => String(option).trim().toLowerCase())).size === 4;
  if (!distinct || options.length !== 4) { errors.push('pick.options: must be exactly 4 different options'); return; }
  options.forEach((option, index) => checkWords(errors, `pick.options.${index}`, option, LIMITS.option));
}

/** Errors for one haiku day; cardNames is a Set of valid tarot card names. */
export function validateHaikuEntry(entry, cardNames) {
  const errors = [];
  if (entry.format !== 'haiku') errors.push('format: must be "haiku"');
  const fields = textFields(entry);
  let cardMentions = 0;
  for (const [path, text] of fields) {
    if (typeof text !== 'string' || !text.trim()) { errors.push(`${path}: missing`); continue; }
    for (const [, card] of text.matchAll(CARD_TOKEN)) {
      cardMentions += 1;
      if (!cardNames.has(card)) errors.push(`${path}: unknown tarot card "${card}"`);
    }
    const withoutCards = text.replace(CARD_TOKEN, '');
    for (const pattern of BANNED) {
      const match = withoutCards.match(pattern);
      if (match) errors.push(`${path}: banned topic "${match[0]}"`);
    }
  }
  if (cardMentions > 1) errors.push(`at most one card mention a day (found ${cardMentions})`);
  checkWords(errors, 'title', entry.title, LIMITS.title);
  for (const [path, lines] of haikus(entry)) checkHaiku(errors, path, lines);
  for (const person of PEOPLE) {
    const card = entry[person] ?? {};
    checkEnum(errors, `${person}.emblem`, card.emblem, EMBLEMS[person]);
    checkEnum(errors, `${person}.stone`, card.stone, STONES);
    checkEnum(errors, `${person}.element`, card.element, ELEMENTS);
  }
  checkEnum(errors, 'together.mood', entry.together?.mood, MOODS);
  checkWords(errors, 'together.text', entry.together?.text, LIMITS.together);
  checkPick(errors, entry.pick);
  if (entry.gift !== undefined) checkEnum(errors, 'gift.to', entry.gift?.to, GIFT_TO);

  const mentionsDes = fields.some(([, text]) => typeof text === 'string' && isDesText(text));
  if (typeof entry.des !== 'boolean') errors.push('des: must be true or false');
  else if (entry.des && !mentionsDes) errors.push('des: flagged true but text never says DES / ΔΕΣ / don\'t even scream');
  else if (!entry.des && mentionsDes) errors.push('des: text says DES but des is false');
  return errors.map((error) => `${entry.date ?? '?'} ${error}`);
}

/** Lines whose syllable count is not 5-7-5, as warning strings. */
export function syllableWarnings(entry) {
  const warnings = [];
  for (const [path, lines] of haikus(entry)) {
    if (!Array.isArray(lines) || lines.length !== 3) continue;
    lines.forEach((line, index) => {
      const count = syllable(plain(String(line)));
      if (count !== PATTERN[index]) warnings.push(`${entry.date} ${path}.${index}: ${count} syllables (want ${PATTERN[index]}) "${line}"`);
    });
  }
  return warnings;
}

const normalize = (text) => plain(String(text)).toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean).join(' ');

/** Cross-day checks: no repeated haiku line or pick prompt, no 3-day stone/element streaks, DES about 1 day in 7. */
export function haikuChecks(entries, { desMin, desMax } = {}) {
  const errors = [];
  const sorted = [...entries].sort((first, second) => first.date.localeCompare(second.date));
  const seen = new Map();
  const remember = (text, date, label) => {
    const key = normalize(text);
    const earlier = seen.get(key);
    if (earlier && earlier !== date) errors.push(`${date} repeats ${label} "${key}" from ${earlier}`);
    else seen.set(key, date);
  };
  for (const entry of sorted) {
    for (const [, lines] of haikus(entry)) for (const line of lines ?? []) remember(line, entry.date, 'line');
    remember(entry.pick?.prompt ?? '', entry.date, 'pick prompt');
  }
  for (const person of PEOPLE) {
    for (const key of ['stone', 'element']) {
      for (let index = 2; index < sorted.length; index += 1) {
        const values = sorted.slice(index - 2, index + 1).map((entry) => entry[person]?.[key]);
        if (values.every((value) => value === values[0])) {
          errors.push(`${person} ${key} "${values[0]}" three days running ending ${sorted[index].date}`);
        }
      }
    }
  }
  const min = desMin ?? Math.floor(entries.length / 9);
  const max = desMax ?? Math.ceil(entries.length / 5);
  const desDays = entries.filter((entry) => entry.des === true).length;
  if (desDays < min || desDays > max) errors.push(`${desDays} DES days (allowed ${min}-${max})`);
  return { errors, warnings: sorted.flatMap(syllableWarnings) };
}
