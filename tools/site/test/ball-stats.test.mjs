import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totals, createStats } from '../../../assets/js/ball/stats.mjs';

function fakeStorage(initial = {}) {
  const values = { ...initial };
  return {
    getItem: (key) => (key in values ? values[key] : null),
    setItem: (key, value) => { values[key] = String(value); },
    values,
  };
}

function harness({
  stored = {},
  server = { nudges: 100, returns: 10 },
  fetchFails = false,
  storage = fakeStorage(stored),
  fetchStats = async () => {
    if (fetchFails) throw new Error('offline');
    return server;
  },
} = {}) {
  const nudgeEl = { textContent: '' };
  const returnEl = { textContent: '' };
  const captured = [];
  const stats = createStats({
    nudgeEl,
    returnEl,
    storage,
    capture: (name, properties) => captured.push([name, properties]),
    fetchStats,
  });
  return { stats, nudgeEl, returnEl, captured, storage };
}

test('totals adds server and local counts', () => {
  assert.deepEqual(totals({ nudges: 5, returns: 2 }, { nudges: 1, returns: 1 }), { nudges: 6, returns: 3 });
});

test('load shows server plus stored local counts', async () => {
  const { stats, nudgeEl, returnEl } = harness({ stored: { ballNudges: '3', ballReturns: '1' } });
  await stats.load();
  assert.equal(nudgeEl.textContent, (103).toLocaleString());
  assert.equal(returnEl.textContent, (11).toLocaleString());
});

test('load falls back to local counts when the fetch fails', async () => {
  const { stats, nudgeEl } = harness({ stored: { ballNudges: '4' }, fetchFails: true });
  await stats.load();
  assert.equal(nudgeEl.textContent, '4');
});

test('recordNudge increments, persists, and captures the PostHog events', () => {
  const { stats, nudgeEl, captured, storage } = harness();
  stats.recordNudge({ force: 5.12345, distance: 12.345, wasResting: true });
  assert.equal(nudgeEl.textContent, '1');
  assert.equal(storage.values.ballNudges, '1');
  assert.deepEqual(captured, [
    ['ball_nudged', { force: 5.12, distance: 12.3 }],
    ['ball_left_socket', undefined],
  ]);
});

test('recordNudge on a moving ball does not capture ball_left_socket', () => {
  const { stats, captured } = harness();
  stats.recordNudge({ force: 4, distance: 10, wasResting: false });
  assert.deepEqual(captured.map(([name]) => name), ['ball_nudged']);
});

test('recordReturn increments, persists, and captures the return event', () => {
  const { stats, returnEl, captured, storage } = harness();
  stats.recordReturn();
  assert.equal(returnEl.textContent, '1');
  assert.equal(storage.values.ballReturns, '1');
  assert.deepEqual(captured, [['ball_returned_to_socket', undefined]]);
});

const blocked = () => { throw new Error('site data blocked'); };

test('a storage that cannot be read still counts and captures a nudge', () => {
  const { stats, nudgeEl, captured } = harness({ storage: { ...fakeStorage(), getItem: blocked } });
  stats.recordNudge({ force: 4, distance: 10, wasResting: false });
  assert.equal(nudgeEl.textContent, '1');
  assert.deepEqual(captured.map(([name]) => name), ['ball_nudged']);
});

test('a storage that cannot be written still counts and captures', () => {
  const { stats, nudgeEl, returnEl, captured } = harness({ storage: { ...fakeStorage(), setItem: blocked } });
  stats.recordNudge({ force: 4, distance: 10, wasResting: false });
  stats.recordReturn();
  assert.equal(nudgeEl.textContent, '1');
  assert.equal(returnEl.textContent, '1');
  assert.deepEqual(captured.map(([name]) => name), ['ball_nudged', 'ball_returned_to_socket']);
});

test('no storage at all counts in memory', () => {
  const { stats, nudgeEl } = harness({ storage: null });
  stats.recordNudge({ force: 4, distance: 10, wasResting: false });
  stats.recordNudge({ force: 4, distance: 10, wasResting: false });
  assert.equal(nudgeEl.textContent, '2');
});

test('load shows stored counts before the API answers', () => {
  const { stats, nudgeEl } = harness({ stored: { ballNudges: '4' }, fetchStats: () => new Promise(() => {}) });
  stats.load();
  assert.equal(nudgeEl.textContent, '4');
});
