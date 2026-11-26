import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseJoinKey, canMake, yesCount, tooSoonToPrep, leader, readiness, daysLeft, inZone, wallTimeToUtc, otherZone,
  zoneFor, weekLabel, heroStamp, heroSteps, statusLine, icsFor,
} from '../../../static/dnd/party-up/party-core.mjs';

const CONFIG = { heroesDue: '2026-12-04T03:59:00.000Z', prepDays: 4 }; // Thu Dec 3 23:59 Halifax
const week = (start, votes = {}) => ({ id: start, start, votes });

test('parseJoinKey reads #join=<key> and nothing else', () => {
  assert.equal(parseJoinKey('#join=abc_DEF-123'), 'abc_DEF-123');
  assert.equal(parseJoinKey('#other=1'), null);
  assert.equal(parseJoinKey(''), null);
});

test('tallies count yes and if-needed as can-make-it', () => {
  const w = week('2026-12-14', { joel: 'yes', robyn: 'maybe', alex: 'no' });
  assert.equal(canMake(w), 2);
  assert.equal(yesCount(w), 1);
});

test('tooSoonToPrep: a week must start after the deadline plus prep days', () => {
  assert.equal(tooSoonToPrep(week('2026-12-07'), CONFIG), true); // prep runs to Dec 7 23:59
  assert.equal(tooSoonToPrep(week('2026-12-14'), CONFIG), false);
  assert.equal(tooSoonToPrep(week('2026-12-07'), { ...CONFIG, prepDays: 3 }), false, 'prep ends Dec 6 23:59, so Monday Dec 7 is fine');
  assert.equal(tooSoonToPrep(week('2026-12-07'), { heroesDue: null, prepDays: 4 }), false);
});

test('leader skips too-soon weeks, then ranks by can-make-it and yes votes', () => {
  const weeks = [
    week('2026-12-07', { joel: 'yes', robyn: 'yes', alex: 'yes', aileen: 'yes' }),
    week('2026-12-14', { joel: 'yes', robyn: 'maybe', aileen: 'yes' }),
    week('2026-12-21', { joel: 'yes', robyn: 'yes', aileen: 'yes' }),
  ];
  assert.equal(leader(weeks, CONFIG).id, '2026-12-21');
  assert.equal(leader([week('2026-12-14')], CONFIG), null, 'no votes, no front-runner');
});

test('readiness counts heroes Joel has signed off', () => {
  const heroes = { robyn: { steps: { joelConfirmed: true } }, alex: { steps: {} }, aileen: { steps: { joelConfirmed: false } } };
  assert.deepEqual(readiness(heroes), { confirmed: 1, total: 3 });
});

test('daysLeft floors and goes negative after the deadline', () => {
  assert.equal(daysLeft(CONFIG.heroesDue, new Date('2026-11-26T23:00:00Z')), 7);
  assert.equal(daysLeft(CONFIG.heroesDue, new Date('2026-12-03T12:00:00Z')), 0);
  assert.equal(daysLeft(CONFIG.heroesDue, new Date('2026-12-04T05:00:00Z')), -1);
});

// BC stopped changing clocks on 2026-11-01 and stays on UTC-7 (tzdata 2026b), so Vancouver is
// 3 hours behind Halifax in winter and 4 in summer. Nothing here may hardcode an offset.
test('inZone formats Halifax and Vancouver, three hours apart this winter', () => {
  assert.deepEqual(inZone('2026-12-19T23:00:00Z', 'America/Halifax'), { day: 'Sat, Dec 19', time: '7:00 p.m.' });
  assert.deepEqual(inZone('2026-12-19T23:00:00Z', 'America/Vancouver'), { day: 'Sat, Dec 19', time: '4:00 p.m.' });
  assert.deepEqual(inZone('2025-12-19T23:00:00Z', 'America/Vancouver'), { day: 'Fri, Dec 19', time: '3:00 p.m.' }, 'last winter BC was UTC-8');
});

test('wallTimeToUtc respects the zone and daylight saving', () => {
  assert.equal(wallTimeToUtc('2026-12-03', '23:59', 'America/Halifax'), '2026-12-04T03:59:00.000Z');
  assert.equal(wallTimeToUtc('2026-12-19', '15:00', 'America/Vancouver'), '2026-12-19T22:00:00.000Z');
  assert.equal(wallTimeToUtc('2027-04-10', '19:00', 'America/Halifax'), '2027-04-10T22:00:00.000Z', 'ADT is UTC-3');
});

test('zones: Robyn is in Vancouver, everyone else in Halifax', () => {
  assert.equal(zoneFor('robyn'), 'America/Vancouver');
  assert.equal(zoneFor('alex'), 'America/Halifax');
  assert.equal(otherZone('America/Vancouver'), 'America/Halifax');
});

test('weekLabel spans months and years', () => {
  assert.equal(weekLabel('2026-12-14'), 'Dec 14 – 20');
  assert.equal(weekLabel('2026-12-28'), 'Dec 28 – Jan 3');
});

test('heroStamp is always upbeat', () => {
  assert.equal(heroStamp({ steps: {} }), 'New hero');
  assert.equal(heroStamp({ route: 'alt', steps: {} }), 'In the works');
  assert.equal(heroStamp({ route: 'ddb', steps: { built: true } }), 'Nearly there');
  assert.equal(heroStamp({ steps: { built: true, joelConfirmed: true } }), 'Locked in');
});

test('heroSteps follow the route the player picked', () => {
  assert.deepEqual(heroSteps({ steps: {} }).map((step) => step.label), ['Pick a route', 'Built on D&D Beyond, or sent to Joel', 'Joel signs off']);
  const robyn = heroSteps({ route: 'ddb', needsCheck: true, steps: { built: true, joined: true } }, 'Robyn');
  assert.deepEqual(robyn.map((step) => [step.label, step.done]), [
    ['On D&D Beyond', true], ['In the campaign', true], ['Robyn confirms the sheet is current', false], ['Joel signs off', false]]);
  const alt = heroSteps({ route: 'alt', alt: { sentAt: '2026-11-27T00:00:00Z' }, steps: {} });
  assert.deepEqual(alt.map((step) => [step.label, step.done]), [['Sending Joel notes', true], ['Notes sent to Joel', true], ['Joel signs off', false]]);
});

test('statusLine describes progress without blame', () => {
  assert.equal(statusLine({ steps: {} }), 'A new face for the party.');
  assert.equal(statusLine({ route: 'ddb', steps: { built: true, joined: false } }), "Sheet's built. Joining the campaign next.");
  assert.equal(statusLine({ route: 'ddb', needsCheck: true, steps: { built: true, joined: true } }), 'On the table already. A quick once-over to go.');
  assert.equal(statusLine({ route: 'alt', steps: {} }), 'Putting notes together for Joel.');
  assert.equal(statusLine({ steps: { joelConfirmed: true } }), 'Locked in. See you at the table.');
  for (const line of [statusLine({ steps: {} }), statusLine({ route: 'alt', steps: {} })]) assert.doesNotMatch(line, /waiting|late|still|behind/i);
});

test('icsFor builds a calendar event in UTC', () => {
  const ics = icsFor({ startUtc: '2026-12-19T23:00:00.000Z', hours: 4 }, 'D&D night');
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /DTSTART:20261219T230000Z/);
  assert.match(ics, /DTEND:20261220T030000Z/);
  assert.match(ics, /SUMMARY:D&D night/);
  assert.match(ics, /\r\n/);
});

test('esc neutralises HTML in anything a player typed', async () => {
  const { esc } = await import('../../../static/dnd/party-up/party-core.mjs');
  assert.equal(esc('<img src=x onerror="alert(1)">&\''), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;');
  assert.equal(esc(null), '');
  assert.equal(esc(5), '5');
});
