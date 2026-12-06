import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDaily, dailyMessage, halifaxClock, isDue } from '../src/daily.mjs';

const BATCH = { firstDay: '2026-11-10', lastDay: '2027-11-09' };
const DAILY = {
  '2026-12-10': { title: 'The Day of the Green Mitten', joel: ['j one', 'j two', 'j three'], nancy: ['n one', 'n two', 'n three'] },
  '2026-12-05': { title: 'The Day of the Secret Drawer' },
};
// 2026-12-10 13:05 UTC is 09:05 in Halifax (AST, UTC-4).
const AT_0905 = new Date('2026-12-10T13:05:00Z');

function setup({ prefs = {}, now = AT_0905 } = {}) {
  const items = new Map(Object.entries(prefs).map(([person, value]) => [`push#${person}`, value]));
  const notified = [];
  const store = { get: async (key) => items.get(key) ?? null };
  const push = { notify: async (person, date, message) => { notified.push({ person, date, message }); return true; } };
  return { notified, run: createDaily({ store, push, daily: DAILY, batch: BATCH, now: () => now }) };
}

const SUBS = [{ endpoint: 'https://push.example/1' }];

test('halifaxClock reads Atlantic time on a 24-hour clock', () => {
  assert.equal(halifaxClock(AT_0905), '09:05');
  assert.equal(halifaxClock(new Date('2026-12-11T03:30:00Z')), '23:30');
});

test('isDue: from the chosen time for three hours, never before', () => {
  assert.equal(isDue('07:59', '08:00'), false);
  assert.equal(isDue('08:00', '08:00'), true);
  assert.equal(isDue('10:59', '08:00'), true);
  assert.equal(isDue('11:00', '08:00'), false);
});

test('dailyMessage carries the person\'s own haiku, or the title on long-form days', () => {
  const joel = dailyMessage(DAILY['2026-12-10'], 'joel', '2026-12-10');
  assert.deepEqual(joel, { kind: 'daily', title: '🔥 Fire & Mountain · Dec 10', body: 'j one\nj two\nj three', url: './' });
  assert.equal(dailyMessage(DAILY['2026-12-10'], 'nancy', '2026-12-10').body, 'n one\nn two\nn three');
  assert.match(dailyMessage(DAILY['2026-12-10'], 'nancy', '2026-12-10').title, /^🏔️/);
  assert.equal(dailyMessage(DAILY['2026-12-05'], 'joel', '2026-12-05').body, 'Today: The Day of the Secret Drawer ✨');
  assert.equal(dailyMessage(undefined, 'joel', '2026-12-06').body, "Today's reading is ready ✨");
});

test('the daily run sends only to subscribed people whose time has come', async () => {
  const { notified, run } = setup({ prefs: {
    joel: { subs: SUBS, dailyAt: '09:00' },
    nancy: { subs: SUBS, dailyAt: '12:00' },
  } });
  const result = await run();
  assert.deepEqual(notified.map(({ person, date }) => [person, date]), [['joel', '2026-12-10']]);
  assert.equal(notified[0].message.body, 'j one\nj two\nj three');
  assert.deepEqual(result.results.map((one) => one.person), ['joel', 'nancy']);
  assert.match(result.results[1].skipped, /not due/);
});

test('no subscription means no push, and the default time is 8 am', async () => {
  const { notified, run } = setup({ prefs: { nancy: { subs: SUBS } } });
  await run();
  assert.deepEqual(notified.map(({ person }) => person), ['nancy']);
});

test('a dry run reports what it would send and sends nothing', async () => {
  const { notified, run } = setup({ prefs: { joel: { subs: SUBS, dailyAt: '09:00' } } });
  const result = await run({ dryRun: true });
  assert.equal(notified.length, 0);
  assert.equal(result.results[0].message.body, 'j one\nj two\nj three');
  assert.equal(result.results[0].dryRun, true);
});

test('outside the reading year the run does nothing', async () => {
  const { notified, run } = setup({ prefs: { joel: { subs: SUBS, dailyAt: '09:00' } }, now: new Date('2027-11-10T13:05:00Z') });
  assert.deepEqual((await run()).results, []);
  assert.equal(notified.length, 0);
});
