// Render rules for the page, especially "never single out a player who is behind" (spec section 6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heroesSection } from '../../../static/dnd/party-up/party-heroes.mjs';
import { nightSection, weekSection } from '../../../static/dnd/party-up/party-votes.mjs';
import { icsFor } from '../../../static/dnd/party-up/party-core.mjs';

const steps = (overrides = {}) => ({ built: false, joined: false, playerConfirmed: false, joelConfirmed: false, ...overrides });
function board(me, heroOverrides = {}) {
  return {
    me, isDm: me === 'joel',
    config: { heroesDue: '2026-12-04T03:59:00.000Z', prepDays: 4, lockedWeek: null, lockedSlot: null },
    heroes: {
      robyn: { characterName: 'Agatha', classLine: 'Dwarf Life Cleric 5', route: 'ddb', needsCheck: true, steps: steps({ built: true, joined: true }), ...heroOverrides.robyn },
      alex: { characterName: null, classLine: null, route: null, steps: steps(), ...heroOverrides.alex },
      aileen: { characterName: 'Pobbly Wobbles', classLine: 'Gnome Druid 5', route: 'ddb', steps: steps({ built: true }), ...heroOverrides.aileen },
    },
    weeks: [{ id: '2026-12-14', start: '2026-12-14', proposedBy: 'joel', votes: {} }],
    slots: [],
  };
}
const BEFORE = new Date('2026-11-27T15:00:00Z');
const AFTER = new Date('2026-12-06T15:00:00Z');
const cards = (html) => html.split('<article class="card').slice(1);

test('only the viewer\'s own card highlights a to-do step', () => {
  const html = heroesSection(board('alex'), { now: BEFORE, altOpen: false });
  const [robyn, alex, aileen] = cards(html);
  assert.doesNotMatch(robyn, /class="todo"/);
  assert.doesNotMatch(aileen, /class="todo"/);
  assert.match(alex, /class="todo"/);
});

test('nudges and due dates appear only on the viewer\'s own card', () => {
  const [robyn, alex] = cards(heroesSection(board('alex'), { now: BEFORE, altOpen: false }));
  assert.match(alex, /Due Thu, Dec 3/);
  assert.doesNotMatch(robyn, /Due /);
  assert.doesNotMatch(robyn, /class="nag"/);
});

test('after the deadline the shared banner stays neutral; only your own card says it was due', () => {
  const html = heroesSection(board('robyn'), { now: AFTER, altOpen: false });
  const banner = html.slice(html.indexOf('class="deadline"'), html.indexOf('class="meter"'));
  assert.doesNotMatch(banner, /overdue|late/i);
  assert.doesNotMatch(html.slice(html.indexOf('class="meter"'), html.indexOf('class="cards"')), /Plenty of time/);
  const [robyn, alex] = cards(html);
  assert.match(robyn, /was due Thu, Dec 3/);
  assert.doesNotMatch(alex, /due/i);
});

test('when every hero is signed off the banner celebrates instead of counting', () => {
  const allIn = { robyn: { steps: steps({ built: true, joined: true, joelConfirmed: true }) }, alex: { route: 'ddb', steps: steps({ built: true, joined: true, joelConfirmed: true }) }, aileen: { steps: steps({ built: true, joined: true, joelConfirmed: true }) } };
  const html = heroesSection(board('alex', allIn), { now: AFTER, altOpen: false });
  assert.match(html, /Every hero is in/);
  assert.doesNotMatch(html, /days? (left|late)/);
});

test('player names and notes are escaped everywhere they render', () => {
  const sneaky = { alex: { characterName: '<img src=x onerror=alert(1)>', classLine: '"><script>', route: 'ddb', steps: steps({ built: true }) } };
  const html = heroesSection(board('robyn', sneaky), { now: BEFORE, altOpen: false });
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /"><script>/);
});

test('the sealed night stage doesn\'t hint that someone is holding things up', () => {
  const html = nightSection(board('alex'));
  assert.doesNotMatch(html, /everyone's voted/i);
});

test('the week board shows other players\' missing votes as a quiet dot and no head count for players', () => {
  const html = weekSection(board('alex'), { now: BEFORE });
  assert.match(html, /class="v blank"/);
  assert.doesNotMatch(html, /of 4 have voted/);
  assert.match(weekSection(board('joel'), { now: BEFORE }), /0 of 4 have voted/);
});

test('icsFor stamps the time the file was made, not the event start', () => {
  const ics = icsFor({ startUtc: '2026-12-19T23:00:00.000Z', hours: 4 }, 'D&D night', new Date('2026-12-15T10:00:00Z'));
  assert.match(ics, /DTSTAMP:20261215T100000Z/);
  assert.match(ics, /DTSTART:20261219T230000Z/);
});

test('the DM portrait is a muted looping video with a poster and an image fallback', () => {
  const html = heroesSection(board('alex'), { now: BEFORE, altOpen: false });
  const figure = html.slice(html.indexOf('<figure class="dm-fig"'), html.indexOf('</figure>'));
  for (const attribute of ['autoplay', 'muted', 'loop', 'playsinline', 'poster="../img/dungeon-master-cycle-poster.jpg"']) assert.match(figure, new RegExp(attribute));
  assert.match(figure, /<source src="\.\.\/img\/dungeon-master-cycle\.mp4" type="video\/mp4">/);
  assert.match(figure, /<img src="\.\.\/img\/dungeon-master-cycle-poster\.jpg" alt="The Dungeon Master/);
});
