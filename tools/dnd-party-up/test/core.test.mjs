import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PEOPLE, PLAYERS, hashKey, personForKey, halifaxDate, addDays, validateVote, validateWeekProposal,
  validateSlotProposal, validateHeroUpdate, heroPatch, validateConfig, uploadExtension,
} from '../src/core.mjs';

const HASHES = Object.fromEntries(PEOPLE.map((person) => [person, hashKey(`${person}-key`)]));

test('people: Joel is the DM, three players', () => {
  assert.deepEqual(PEOPLE, ['joel', 'robyn', 'alex', 'aileen']);
  assert.deepEqual(PLAYERS, ['robyn', 'alex', 'aileen']);
});

test('personForKey matches each hashed key and rejects others', () => {
  for (const person of PEOPLE) assert.equal(personForKey(`${person}-key`, HASHES), person);
  assert.equal(personForKey('nope', HASHES), null);
  assert.equal(personForKey('', HASHES), null);
  assert.equal(personForKey(undefined, HASHES), null);
  assert.equal(personForKey('robyn-key', { ...HASHES, robyn: undefined }), null);
});

test('halifaxDate uses Halifax local time, not UTC', () => {
  assert.equal(halifaxDate(new Date('2026-12-04T02:30:00Z')), '2026-12-03'); // 22:30 AST
  assert.equal(halifaxDate(new Date('2026-12-04T04:30:00Z')), '2026-12-04');
  assert.equal(addDays('2026-12-28', 6), '2027-01-03');
});

test('validateVote checks kind, id shape and value', () => {
  assert.equal(validateVote({ kind: 'week', id: '2026-12-14', value: 'yes' }), null);
  assert.equal(validateVote({ kind: 'slot', id: '2026-12-19T23:00:00.000Z', value: 'maybe' }), null);
  assert.match(validateVote({ kind: 'week', id: '2026-12-14', value: 'sure' }), /value/);
  assert.match(validateVote({ kind: 'month', id: 'x', value: 'yes' }), /kind/);
  assert.match(validateVote({ kind: 'week', id: '../HERO#robyn', value: 'yes' }), /id/);
});

test('validateWeekProposal wants a Monday whose week is not over', () => {
  const today = '2026-11-26'; // a Thursday
  assert.equal(validateWeekProposal('2026-12-14', today), null);
  assert.equal(validateWeekProposal('2026-11-23', today), null); // this week, still running
  assert.match(validateWeekProposal('2026-11-16', today), /past/);
  assert.match(validateWeekProposal('2026-12-15', today), /Monday/);
  assert.match(validateWeekProposal('2026-13-01', today), /date/);
  assert.match(validateWeekProposal(undefined, today), /date/);
});

test('validateSlotProposal keeps slots inside the locked week (Halifax or Vancouver days)', () => {
  const week = '2026-12-14';
  assert.equal(validateSlotProposal({ startUtc: '2026-12-19T23:00:00Z', hours: 4 }, week), null);
  // Sun Dec 20, 23:00 Halifax = Dec 21 03:00 UTC: still inside the week
  assert.equal(validateSlotProposal({ startUtc: '2026-12-21T03:00:00Z', hours: 4 }, week), null);
  // Mon Dec 21 00:30 Halifax is still Sunday 21:30 in Vancouver: accepted (a late Sunday out west)
  assert.equal(validateSlotProposal({ startUtc: '2026-12-21T04:30:00Z', hours: 4 }, week), null);
  // Mon Dec 21 08:00 Halifax / 05:00 Vancouver: next week in both cities
  assert.match(validateSlotProposal({ startUtc: '2026-12-21T12:00:00Z', hours: 4 }, week), /week/);
  assert.match(validateSlotProposal({ startUtc: '2026-12-19T23:07:00Z', hours: 4 }, week), /15 minutes/);
  assert.match(validateSlotProposal({ startUtc: '2026-12-19T23:00:00Z', hours: 9 }, week), /hours/);
  assert.match(validateSlotProposal({ startUtc: 'soon', hours: 4 }, week), /startUtc/);
  assert.match(validateSlotProposal({ startUtc: '2026-12-19T23:00:00.500Z', hours: 4 }, week), /15 minutes/);
});

test('validateHeroUpdate: players set only their own steps, never joelConfirmed', () => {
  assert.equal(validateHeroUpdate({ steps: { joined: true } }, 'aileen'), null);
  assert.equal(validateHeroUpdate({ route: 'alt' }, 'alex'), null);
  assert.equal(validateHeroUpdate({ sheetUrl: 'https://www.dndbeyond.com/characters/1' }, 'alex'), null);
  assert.match(validateHeroUpdate({ steps: { joelConfirmed: true } }, 'robyn'), /joelConfirmed/);
  assert.match(validateHeroUpdate({ steps: { joined: 'yes' } }, 'robyn'), /true or false/);
  assert.match(validateHeroUpdate({ route: 'carrier pigeon' }, 'alex'), /route/);
  assert.match(validateHeroUpdate({ sheetUrl: 'javascript:alert(1)' }, 'alex'), /sheetUrl/);
  assert.match(validateHeroUpdate({ steps: { joined: true } }, 'joel'), /players/);
  assert.match(validateHeroUpdate({}, 'alex'), /nothing/);
});

test('validateHeroUpdate: players can name their hero, briefly', () => {
  assert.equal(validateHeroUpdate({ characterName: 'Vex', classLine: 'Tiefling Warlock 5' }, 'alex'), null);
  assert.match(validateHeroUpdate({ characterName: 'x'.repeat(61) }, 'alex'), /60/);
  assert.match(validateHeroUpdate({ classLine: 7 }, 'alex'), /classLine/);
  const patch = heroPatch({}, { characterName: '  Vex  ' }, new Date('2026-11-27T00:00:00Z'));
  assert.equal(patch.characterName, 'Vex');
});

test('validateHeroUpdate: alt submissions are bounded and files stay in the sender folder', () => {
  const ok = { alt: { text: 'Tiefling warlock', links: ['https://example.com/a'], files: ['alt/alex/1.jpg'] } };
  assert.equal(validateHeroUpdate(ok, 'alex'), null);
  assert.match(validateHeroUpdate({ alt: { text: 'x'.repeat(5001) } }, 'alex'), /5000/);
  assert.match(validateHeroUpdate({ alt: { links: Array(6).fill('https://e.com') } }, 'alex'), /5 links/);
  assert.match(validateHeroUpdate({ alt: { links: ['ftp://e.com'] } }, 'alex'), /http/);
  assert.match(validateHeroUpdate({ alt: { links: [`https://e.com/${'x'.repeat(2001)}`] } }, 'alex'), /2000/);
  assert.match(validateHeroUpdate({ sheetUrl: `https://e.com/${'x'.repeat(2001)}` }, 'alex'), /sheetUrl/);
  assert.match(validateHeroUpdate({ alt: { files: ['alt/robyn/1.jpg'] } }, 'alex'), /files/);
  assert.match(validateHeroUpdate({ alt: { files: Array(6).fill('alt/alex/1.jpg') } }, 'alex'), /5 files/);
});

test('heroPatch merges steps onto the existing hero and stamps the time', () => {
  const existing = { characterName: 'Agatha', steps: { built: true, joined: true, playerConfirmed: false, joelConfirmed: false } };
  const now = new Date('2026-11-27T12:00:00Z');
  const patch = heroPatch(existing, { steps: { playerConfirmed: true } }, now);
  assert.deepEqual(patch.steps, { built: true, joined: true, playerConfirmed: true, joelConfirmed: false });
  assert.equal(patch.updatedAt, '2026-11-27T12:00:00.000Z');
  assert.equal(patch.characterName, undefined, 'only changed fields are patched');
  const alt = heroPatch({}, { alt: { text: ' hi ' } }, now);
  assert.deepEqual(alt.alt, { text: 'hi', links: [], files: [], sentAt: '2026-11-27T12:00:00.000Z' });
});

test('validateConfig: a real instant and 0-21 prep days', () => {
  assert.equal(validateConfig({ heroesDue: '2026-12-04T03:59:00.000Z', prepDays: 4 }), null);
  assert.equal(validateConfig({ prepDays: 0 }), null);
  assert.match(validateConfig({ heroesDue: 'Thursday' }), /heroesDue/);
  assert.match(validateConfig({ prepDays: 22 }), /prepDays/);
  assert.match(validateConfig({ prepDays: 2.5 }), /prepDays/);
  assert.match(validateConfig({}), /nothing/);
});

test('uploadExtension allows images and PDFs only', () => {
  assert.equal(uploadExtension('image/jpeg'), 'jpg');
  assert.equal(uploadExtension('application/pdf'), 'pdf');
  assert.equal(uploadExtension('image/heic'), 'heic');
  assert.equal(uploadExtension('text/html'), null);
});
