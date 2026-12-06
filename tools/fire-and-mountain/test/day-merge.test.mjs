import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailySummary, mergeDay } from '../lib/day-merge.mjs';

const SKY = { phase: 'new', phaseName: 'New Moon', moonSign: 'Capricorn', illumination: 0.02 };
const LONG = { date: '2026-12-14', title: 'Long Day', skyStory: 'story', des: false };
const HAIKU = { format: 'haiku', date: '2026-12-14', title: 'Haiku Day', sky: ['a', 'b', 'c'],
  joel: { haiku: ['j1', 'j2', 'j3'] }, nancy: { haiku: ['n1', 'n2', 'n3'] }, des: false };
const GAME = { type: 'wrong', intro: 'hi', secret: { x: 1 }, source: 'src' };

test('mergeDay prefers the haiku day and keeps the sky', () => {
  const day = mergeDay({ date: '2026-12-14', sky: SKY, longForm: LONG, haiku: HAIKU, game: GAME, bonusOn: true });
  assert.equal(day.title, 'Haiku Day');
  assert.equal(day.format, 'haiku');
  assert.deepEqual(day.sky, SKY);
  assert.deepEqual(day.skyHaiku, ['a', 'b', 'c']);
  assert.deepEqual(Object.keys(day).slice(0, 2), ['date', 'sky']);
});

test('mergeDay keeps only the public half of a game, and drops it on rest days', () => {
  const on = mergeDay({ date: '2026-12-14', sky: SKY, longForm: LONG, haiku: null, game: GAME, bonusOn: true });
  assert.deepEqual(on.game, { type: 'wrong', intro: 'hi' });
  assert.equal(on.title, 'Long Day');
  const off = mergeDay({ date: '2026-12-14', sky: SKY, longForm: LONG, haiku: HAIKU, game: GAME, bonusOn: false });
  assert.equal('game' in off, false);
});

test('dailySummary gives the push job a title and each person\'s haiku', () => {
  assert.deepEqual(dailySummary(HAIKU), { title: 'Haiku Day', joel: ['j1', 'j2', 'j3'], nancy: ['n1', 'n2', 'n3'] });
  assert.deepEqual(dailySummary(LONG), { title: 'Long Day' });
});

test('dailySummary strips tarot brackets from haiku lines', () => {
  const day = { ...HAIKU, joel: { haiku: ['ask the [[Knight of Wands]]', 'b', 'c'] } };
  assert.equal(dailySummary(day).joel[0], 'ask the Knight of Wands');
});
