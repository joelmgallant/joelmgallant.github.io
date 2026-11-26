import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/store.mjs';

function fakeClient(reply = () => ({})) {
  const sent = [];
  return { sent, async send(command) { sent.push(command); return reply(command); } };
}

test('merge sets each field with placeholders and strips pk from the result', async () => {
  const client = fakeClient(() => ({ Attributes: { pk: 'BOARD', sk: 'CONFIG', prepDays: 3 } }));
  const result = await createStore('t', client).merge('CONFIG', { prepDays: 3, lockedWeek: null });
  const input = client.sent[0].input;
  assert.deepEqual(input.Key, { pk: 'BOARD', sk: 'CONFIG' });
  assert.equal(input.UpdateExpression, 'SET #f0 = :v0, #f1 = :v1');
  assert.deepEqual(input.ExpressionAttributeNames, { '#f0': 'prepDays', '#f1': 'lockedWeek' });
  assert.deepEqual(input.ExpressionAttributeValues, { ':v0': 3, ':v1': null });
  assert.deepEqual(result, { sk: 'CONFIG', prepDays: 3 });
});

test('create and setVote return null when the condition fails, and rethrow anything else', async () => {
  const conditionFailed = Object.assign(new Error('no'), { name: 'ConditionalCheckFailedException' });
  const failing = createStore('t', fakeClient(() => { throw conditionFailed; }));
  assert.equal(await failing.create('WEEK#2026-12-14', { start: '2026-12-14' }), null);
  assert.equal(await failing.setVote('WEEK#2027-01-01', 'alex', 'yes'), null);
  const broken = createStore('t', fakeClient(() => { throw new Error('throttled'); }));
  await assert.rejects(broken.create('WEEK#2026-12-14', {}), /throttled/);
});

test('create returns the item it wrote; board pages through every item under BOARD', async () => {
  const created = await createStore('t', fakeClient()).create('WEEK#2026-12-14', { start: '2026-12-14' });
  assert.deepEqual(created, { start: '2026-12-14', sk: 'WEEK#2026-12-14' });
  let calls = 0;
  const paging = fakeClient(() => (++calls === 1
    ? { Items: [{ pk: 'BOARD', sk: 'CONFIG' }], LastEvaluatedKey: { pk: 'BOARD', sk: 'CONFIG' } }
    : { Items: [{ pk: 'BOARD', sk: 'HERO#alex' }] }));
  assert.deepEqual(await createStore('t', paging).board(), [{ sk: 'CONFIG' }, { sk: 'HERO#alex' }]);
  assert.equal(paging.sent[0].input.ExpressionAttributeValues[':pk'], 'BOARD');
});

test('setSteps sets each named step inside the steps map', async () => {
  const client = fakeClient(() => ({ Attributes: { pk: 'BOARD', sk: 'HERO#alex', steps: { joined: true } } }));
  await createStore('t', client).setSteps('HERO#alex', { joined: true, built: false });
  const input = client.sent[0].input;
  assert.equal(input.UpdateExpression, 'SET steps.#s0 = :s0, steps.#s1 = :s1');
  assert.deepEqual(input.ExpressionAttributeNames, { '#s0': 'joined', '#s1': 'built' });
});
