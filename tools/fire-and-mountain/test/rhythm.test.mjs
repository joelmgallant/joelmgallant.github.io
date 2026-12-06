import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bonusRoundOn, isHaikuDay } from '../lib/rhythm.mjs';

const RHYTHM = {
  haiku: [{ from: '2026-12-10', to: '2027-01-21' }],
  bonusRound: [{ from: '2026-12-10', to: '2027-01-21', days: ['sat', 'sun'] }],
};

test('isHaikuDay follows the date ranges, inclusive', () => {
  assert.equal(isHaikuDay('2026-12-09', RHYTHM), false);
  assert.equal(isHaikuDay('2026-12-10', RHYTHM), true);
  assert.equal(isHaikuDay('2027-01-21', RHYTHM), true);
  assert.equal(isHaikuDay('2027-01-22', RHYTHM), false);
});

test('bonusRoundOn: weekends only inside a rule, every day outside any rule', () => {
  assert.equal(bonusRoundOn('2026-12-12', RHYTHM), true); // Saturday
  assert.equal(bonusRoundOn('2026-12-13', RHYTHM), true); // Sunday
  assert.equal(bonusRoundOn('2026-12-14', RHYTHM), false); // Monday
  assert.equal(bonusRoundOn('2026-12-08', RHYTHM), true); // before the pilot (Tuesday)
  assert.equal(bonusRoundOn('2027-01-26', RHYTHM), true); // after the pilot (Tuesday)
});

test('an empty rhythm changes nothing', () => {
  assert.equal(isHaikuDay('2026-12-12', {}), false);
  assert.equal(bonusRoundOn('2026-12-14', {}), true);
});
