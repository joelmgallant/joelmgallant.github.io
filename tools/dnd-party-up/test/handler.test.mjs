import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../src/handler.mjs';
import { PEOPLE, hashKey } from '../src/core.mjs';

const HASHES = Object.fromEntries(PEOPLE.map((person) => [person, hashKey(`${person}-key`)]));
const NOW = new Date('2026-11-27T15:00:00Z'); // Fri Nov 27, 11:00 Halifax

export function fakeStore(seed = []) {
  const items = new Map(seed.map((item) => [item.sk, structuredClone(item)]));
  return {
    items,
    async board() { return [...items.values()].map((item) => structuredClone(item)); },
    async get(sk) { return items.has(sk) ? structuredClone(items.get(sk)) : null; },
    async create(sk, fields) {
      if (items.has(sk)) return null;
      items.set(sk, { sk, ...structuredClone(fields) });
      return structuredClone(items.get(sk));
    },
    async merge(sk, fields) {
      items.set(sk, { ...(items.get(sk) ?? { sk }), ...structuredClone(fields) });
      return structuredClone(items.get(sk));
    },
    async setSteps(sk, steps) {
      const item = items.get(sk) ?? { sk };
      item.steps = { ...(item.steps ?? {}), ...steps };
      items.set(sk, item);
      return structuredClone(item);
    },
    async setVote(sk, person, value) {
      if (!items.has(sk)) return null;
      const item = items.get(sk);
      item.votes = { ...(item.votes ?? {}), [person]: value };
      return structuredClone(item);
    },
  };
}

const fakeMedia = {
  async getUrl(key) { return `https://signed.test/${key}`; },
  async presignPost({ key, contentType, maxBytes }) { return { url: 'https://upload.test/', fields: { key, 'Content-Type': contentType, max: String(maxBytes) } }; },
};

const SEED = [
  { sk: 'CONFIG', heroesDue: '2026-12-04T03:59:00.000Z', prepDays: 4 },
  { sk: 'HERO#robyn', characterName: 'Agatha', steps: { built: true, joined: true, playerConfirmed: false, joelConfirmed: false } },
  { sk: 'HERO#alex', characterName: null, steps: { built: false, joined: false, playerConfirmed: false, joelConfirmed: false },
    alt: { text: 'secret plan', links: [], files: ['alt/alex/a.jpg'], sentAt: '2026-11-26T00:00:00.000Z' } },
  { sk: 'HERO#aileen', characterName: 'Pobbly Wobbles', steps: { built: true, joined: false, playerConfirmed: false, joelConfirmed: false } },
  { sk: 'WEEK#2026-12-14', start: '2026-12-14', proposedBy: 'joel', votes: { joel: 'yes' } },
];

function setup(seed = SEED) {
  const store = fakeStore(seed);
  const handler = createHandler({ store, media: fakeMedia, hashes: HASHES, now: () => NOW });
  const call = async (method, path, { as, body } = {}) => {
    const response = await handler({
      requestContext: { http: { method } }, rawPath: path,
      headers: as ? { authorization: `Bearer ${as}-key` } : {}, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.statusCode, body: JSON.parse(response.body) };
  };
  return { store, call };
}

test('a missing or unknown key gets 401', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/board')).status, 401);
  const response = await handlerCallWithKey('nope');
  assert.equal(response.statusCode, 401);
});

async function handlerCallWithKey(key) {
  const handler = createHandler({ store: fakeStore(SEED), media: fakeMedia, hashes: HASHES, now: () => NOW });
  return handler({ requestContext: { http: { method: 'GET' } }, rawPath: '/board', headers: { authorization: `Bearer ${key}` } });
}

test('GET /board returns config, heroes, weeks and who is asking', async () => {
  const { call } = setup();
  const { status, body } = await call('GET', '/board', { as: 'robyn' });
  assert.equal(status, 200);
  assert.equal(body.me, 'robyn');
  assert.equal(body.isDm, false);
  assert.equal(body.config.prepDays, 4);
  assert.deepEqual(Object.keys(body.heroes).sort(), ['aileen', 'alex', 'robyn']);
  assert.equal(body.weeks[0].id, '2026-12-14');
  assert.deepEqual(body.slots, []);
});

test('players never see another player\'s alt submission; the DM gets signed file links', async () => {
  const { call } = setup();
  assert.deepEqual((await call('GET', '/board', { as: 'robyn' })).body.heroes.alex.alt, { sentAt: '2026-11-26T00:00:00.000Z' }, 'others only learn that something was sent');
  const own = (await call('GET', '/board', { as: 'alex' })).body.heroes.alex.alt;
  assert.equal(own.text, 'secret plan');
  assert.deepEqual(own.files, [{ key: 'alt/alex/a.jpg', name: 'a.jpg' }]);
  const dm = (await call('GET', '/board', { as: 'joel' })).body;
  assert.equal(dm.isDm, true);
  assert.deepEqual(dm.heroes.alex.alt.files, [{ key: 'alt/alex/a.jpg', name: 'a.jpg', url: 'https://signed.test/alt/alex/a.jpg' }]);
});

test('PUT /vote records the caller\'s own vote only', async () => {
  const { call, store } = setup();
  const response = await call('PUT', '/vote', { as: 'alex', body: { kind: 'week', id: '2026-12-14', value: 'maybe', person: 'robyn' } });
  assert.equal(response.status, 200);
  assert.deepEqual(store.items.get('WEEK#2026-12-14').votes, { joel: 'yes', alex: 'maybe' });
  assert.equal((await call('PUT', '/vote', { as: 'alex', body: { kind: 'week', id: '2027-03-01', value: 'yes' } })).status, 404);
  assert.equal((await call('PUT', '/vote', { as: 'alex', body: { kind: 'week', id: '2026-12-14', value: 'perhaps' } })).status, 400);
});

test('week votes and proposals close once a week is locked; slot voting opens', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/propose', { as: 'robyn', body: { kind: 'slot', startUtc: '2026-12-19T23:00:00Z', hours: 4 } })).status, 409);
  assert.equal((await call('POST', '/lock', { as: 'joel', body: { kind: 'week', id: '2026-12-14' } })).status, 200);
  assert.equal((await call('PUT', '/vote', { as: 'alex', body: { kind: 'week', id: '2026-12-14', value: 'yes' } })).status, 409);
  assert.equal((await call('POST', '/propose', { as: 'alex', body: { kind: 'week', start: '2026-12-21' } })).status, 409);
  const slot = await call('POST', '/propose', { as: 'robyn', body: { kind: 'slot', startUtc: '2026-12-19T23:00:00Z', hours: 4 } });
  assert.equal(slot.status, 200);
  assert.equal(slot.body.slots[0].id, '2026-12-19T23:00:00.000Z');
  assert.deepEqual(slot.body.slots[0].votes, { robyn: 'yes' }, 'proposing counts as a yes');
  assert.equal((await call('PUT', '/vote', { as: 'alex', body: { kind: 'slot', id: '2026-12-19T23:00:00.000Z', value: 'no' } })).status, 200);
  assert.equal((await call('POST', '/propose', { as: 'alex', body: { kind: 'slot', startUtc: '2026-12-28T23:00:00Z', hours: 4 } })).status, 400);
});

test('POST /propose adds a week once; duplicates get 409', async () => {
  const { call } = setup();
  const created = await call('POST', '/propose', { as: 'aileen', body: { kind: 'week', start: '2026-12-21' } });
  assert.equal(created.status, 200);
  assert.deepEqual(created.body.weeks.map((week) => week.id), ['2026-12-14', '2026-12-21']);
  assert.equal(created.body.weeks[1].proposedBy, 'aileen');
  assert.equal((await call('POST', '/propose', { as: 'alex', body: { kind: 'week', start: '2026-12-21' } })).status, 409);
  assert.equal((await call('POST', '/propose', { as: 'alex', body: { kind: 'week', start: '2026-12-22' } })).status, 400);
});

test('DM-only routes refuse players with 403', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/lock', { as: 'robyn', body: { kind: 'week', id: '2026-12-14' } })).status, 403);
  assert.equal((await call('PUT', '/confirm', { as: 'alex', body: { person: 'alex', confirmed: true } })).status, 403);
  assert.equal((await call('PUT', '/config', { as: 'aileen', body: { prepDays: 0 } })).status, 403);
});

test('PUT /hero updates the caller\'s own card and nothing else', async () => {
  const { call, store } = setup();
  const response = await call('PUT', '/hero', { as: 'robyn', body: { steps: { playerConfirmed: true } } });
  assert.equal(response.status, 200);
  assert.equal(store.items.get('HERO#robyn').steps.playerConfirmed, true);
  assert.equal(store.items.get('HERO#robyn').characterName, 'Agatha');
  assert.equal((await call('PUT', '/hero', { as: 'robyn', body: { steps: { joelConfirmed: true } } })).status, 400);
  assert.equal((await call('PUT', '/hero', { as: 'joel', body: { steps: { built: true } } })).status, 400);
});

test('PUT /confirm lets the DM sign off a hero', async () => {
  const { call, store } = setup();
  assert.equal((await call('PUT', '/confirm', { as: 'joel', body: { person: 'aileen', confirmed: true } })).status, 200);
  assert.equal(store.items.get('HERO#aileen').steps.joelConfirmed, true);
  assert.equal(store.items.get('HERO#aileen').steps.built, true, 'other steps survive');
  assert.equal((await call('PUT', '/confirm', { as: 'joel', body: { person: 'joel', confirmed: true } })).status, 400);
});

test('PUT /config changes the deadline and prep days', async () => {
  const { call, store } = setup();
  assert.equal((await call('PUT', '/config', { as: 'joel', body: { prepDays: 3 } })).status, 200);
  assert.equal(store.items.get('CONFIG').prepDays, 3);
  assert.equal(store.items.get('CONFIG').heroesDue, '2026-12-04T03:59:00.000Z');
  assert.equal((await call('PUT', '/config', { as: 'joel', body: { prepDays: 99 } })).status, 400);
});

test('POST /lock can lock and unlock; unlocking the week clears the slot', async () => {
  const { call, store } = setup();
  assert.equal((await call('POST', '/lock', { as: 'joel', body: { kind: 'slot', id: '2026-12-19T23:00:00.000Z' } })).status, 409);
  assert.equal((await call('POST', '/lock', { as: 'joel', body: { kind: 'week', id: '2027-01-04' } })).status, 404);
  await call('POST', '/lock', { as: 'joel', body: { kind: 'week', id: '2026-12-14' } });
  await call('POST', '/propose', { as: 'joel', body: { kind: 'slot', startUtc: '2026-12-19T23:00:00Z', hours: 4 } });
  assert.equal((await call('POST', '/lock', { as: 'joel', body: { kind: 'slot', id: '2026-12-19T23:00:00.000Z' } })).status, 200);
  assert.equal(store.items.get('CONFIG').lockedSlot, '2026-12-19T23:00:00.000Z');
  assert.equal((await call('PUT', '/vote', { as: 'alex', body: { kind: 'slot', id: '2026-12-19T23:00:00.000Z', value: 'yes' } })).status, 409);
  await call('POST', '/lock', { as: 'joel', body: { kind: 'week', id: null } });
  assert.equal(store.items.get('CONFIG').lockedWeek, null);
  assert.equal(store.items.get('CONFIG').lockedSlot, null);
});

test('POST /upload hands out a form for the caller\'s own folder only', async () => {
  const { call } = setup();
  const form = await call('POST', '/upload', { as: 'alex', body: { contentType: 'image/png' } });
  assert.equal(form.status, 200);
  assert.match(form.body.key, /^alt\/alex\/[0-9a-f-]{36}\.png$/);
  assert.equal(form.body.fields.max, String(10 * 1024 * 1024));
  assert.equal((await call('POST', '/upload', { as: 'alex', body: { contentType: 'text/html' } })).status, 400);
  assert.equal((await call('POST', '/upload', { as: 'joel', body: { contentType: 'image/png' } })).status, 403);
});

test('unknown routes 404 and bad JSON 400', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/nope', { as: 'joel' })).status, 404);
  const handler = createHandler({ store: fakeStore(SEED), media: fakeMedia, hashes: HASHES, now: () => NOW });
  const response = await handler({ requestContext: { http: { method: 'PUT' } }, rawPath: '/vote', headers: { authorization: 'Bearer alex-key' }, body: '{oops' });
  assert.equal(response.statusCode, 400);
});

test('nights from a previously locked week disappear and can\'t be voted on or locked', async () => {
  const { call } = setup([...SEED, { sk: 'WEEK#2026-12-21', start: '2026-12-21', proposedBy: 'joel', votes: {} }]);
  await call('POST', '/lock', { as: 'joel', body: { kind: 'week', id: '2026-12-14' } });
  await call('POST', '/propose', { as: 'robyn', body: { kind: 'slot', startUtc: '2026-12-19T23:00:00Z', hours: 4 } });
  await call('POST', '/lock', { as: 'joel', body: { kind: 'week', id: '2026-12-21' } });
  assert.deepEqual((await call('GET', '/board', { as: 'alex' })).body.slots, []);
  assert.equal((await call('PUT', '/vote', { as: 'alex', body: { kind: 'slot', id: '2026-12-19T23:00:00.000Z', value: 'yes' } })).status, 409);
  assert.equal((await call('POST', '/lock', { as: 'joel', body: { kind: 'slot', id: '2026-12-19T23:00:00.000Z' } })).status, 409);
});

test('a late Sunday in Vancouver counts as inside the week', async () => {
  const { call } = setup();
  await call('POST', '/lock', { as: 'joel', body: { kind: 'week', id: '2026-12-14' } });
  // Sun Dec 20, 21:00 Vancouver (UTC-7) = Mon Dec 21, 00:00 Halifax
  const response = await call('POST', '/propose', { as: 'robyn', body: { kind: 'slot', startUtc: '2026-12-21T04:00:00Z', hours: 3 } });
  assert.equal(response.status, 200, response.body.error);
  assert.equal(response.body.slots.length, 1);
});

test('once Joel signs off, the hero is frozen until he undoes it', async () => {
  const { call } = setup();
  await call('PUT', '/confirm', { as: 'joel', body: { person: 'aileen', confirmed: true } });
  assert.equal((await call('PUT', '/hero', { as: 'aileen', body: { steps: { joined: true } } })).status, 409);
  await call('PUT', '/confirm', { as: 'joel', body: { person: 'aileen', confirmed: false } });
  assert.equal((await call('PUT', '/hero', { as: 'aileen', body: { steps: { joined: true } } })).status, 200);
});

test('step writes touch only the named steps', async () => {
  const calls = [];
  const store = fakeStore(SEED);
  const original = store.setSteps;
  store.setSteps = async (sk, steps) => { calls.push([sk, steps]); return original(sk, steps); };
  store.merge = ((merge) => async (sk, fields) => { assert.equal(fields.steps, undefined, 'never rewrite the whole steps map'); return merge(sk, fields); })(store.merge);
  const handler = createHandler({ store, media: fakeMedia, hashes: HASHES, now: () => NOW });
  const event = (as, method, path, body) => ({ requestContext: { http: { method } }, rawPath: path, headers: { authorization: `Bearer ${as}-key` }, body: JSON.stringify(body) });
  assert.equal((await handler(event('aileen', 'PUT', '/hero', { steps: { joined: true } }))).statusCode, 200);
  assert.equal((await handler(event('joel', 'PUT', '/confirm', { person: 'robyn', confirmed: true }))).statusCode, 200);
  assert.deepEqual(calls, [['HERO#aileen', { joined: true }], ['HERO#robyn', { joelConfirmed: true }]]);
});
