import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haikuChecks, syllableWarnings, validateHaikuEntry } from '../lib/haiku.mjs';

const CARDS = new Set(['Knight of Wands', 'The Sun']);

function goodDay(date = '2026-12-10', overrides = {}) {
  return {
    format: 'haiku',
    date,
    title: `The Day of the Kettle ${date}`.split(' ').slice(0, 5).join(' '),
    sky: ['Thin moon in trench coat', `Scorpio dims every light ${date}`, 'Mars adores secrets'],
    joel: { haiku: ['The cabin back room', `one old project waits for you ${date}`, 'keep it, or just bow'],
      emblem: 'cabin', stone: 'diamond', element: 'heart' },
    nancy: { haiku: ['Scorpio whispers', `the Wood Rat hears the real words ${date}`, 'answer what they meant'],
      emblem: 'wood-rat', stone: 'onyx', element: 'earth' },
    together: { mood: 'courage', text: `Tell each other one small true thing before the kettle sings ${date}` },
    pick: { prompt: `Tonight's small true thing is about ${date}`, options: ['a memory', 'a tiny worry', 'a ridiculous dream', 'something I made'] },
    des: false,
    ...overrides,
  };
}

test('a well-formed haiku day has no errors', () => {
  assert.deepEqual(validateHaikuEntry(goodDay(), CARDS), []);
});

test('haiku must have exactly three non-empty lines', () => {
  const day = goodDay();
  day.joel.haiku = ['only', 'two'];
  assert.match(validateHaikuEntry(day, CARDS).join('\n'), /joel\.haiku: must be 3 lines/);
});

test('vocab, together length and pick shape are enforced', () => {
  const day = goodDay();
  day.nancy.emblem = 'fire-tiger';
  day.together.text = 'too short';
  day.pick.options = ['one', 'two', 'two'];
  const errors = validateHaikuEntry(day, CARDS).join('\n');
  assert.match(errors, /nancy\.emblem/);
  assert.match(errors, /together\.text: 2 words/);
  assert.match(errors, /pick\.options: must be exactly 4 different options/);
});

test('never-list, unknown cards and more than one card mention fail', () => {
  const day = goodDay();
  day.sky[0] = 'the hospital moon';
  day.joel.haiku[1] = 'ask the [[Knight of Wands]] twice';
  day.nancy.haiku[1] = 'and [[The Sun]] and [[The Fool]]';
  const errors = validateHaikuEntry(day, CARDS).join('\n');
  assert.match(errors, /banned topic "hospital"/);
  assert.match(errors, /unknown tarot card "The Fool"/);
  assert.match(errors, /at most one card mention/);
});

test('DES flag must agree with the text', () => {
  assert.match(validateHaikuEntry(goodDay('2026-12-10', { des: true }), CARDS).join('\n'), /flagged true/);
  const day = goodDay();
  day.together.text = "Two red mittens on one bench. Don't even scream, just take a photo";
  assert.match(validateHaikuEntry(day, CARDS).join('\n'), /des is false/);
});

test('gift is optional but must be well formed', () => {
  assert.deepEqual(validateHaikuEntry(goodDay('2026-12-22', { gift: { to: 'nancy', haiku: ['a', 'b', 'c'] } }), CARDS), []);
  assert.match(validateHaikuEntry(goodDay('2026-12-22', { gift: { to: 'bob', haiku: ['a'] } }), CARDS).join('\n'), /gift/);
});

test('syllableWarnings flags lines that are not 5-7-5', () => {
  const day = goodDay();
  day.sky = ['Thin moon in trench coat', 'Scorpio dims every light', 'Mars adores secrets'];
  day.joel.haiku = ['The cabin back room', 'one old project is waiting for you', 'keep it, or just bow'];
  day.nancy.haiku = ['Scorpio whispers', 'the Wood Rat hears the real words', 'answer what they meant'];
  const warnings = syllableWarnings(day);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /2026-12-10 joel\.haiku\.1: 9 syllables \(want 7\)/);
});

test('haikuChecks catches repeated lines, stone streaks and DES frequency', () => {
  const days = ['2026-12-10', '2026-12-11', '2026-12-12'].map((date) => goodDay(date));
  days[1].sky[0] = days[0].sky[0];
  const { errors } = haikuChecks(days, { desMin: 1, desMax: 2 });
  const text = errors.join('\n');
  assert.match(text, /2026-12-11 repeats line "thin moon in trench coat" from 2026-12-10/);
  assert.match(text, /joel stone "diamond" three days running ending 2026-12-12/);
  assert.match(text, /0 DES days \(allowed 1-2\)/);
});
