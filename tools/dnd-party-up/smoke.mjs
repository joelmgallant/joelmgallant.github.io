// End-to-end check of the deployed API using the real private links, then removes everything it created.
// Usage: node smoke.mjs <function-url>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!base) { console.error('usage: node smoke.mjs <function-url>'); process.exit(2); }
const keyFor = (person) => new URL(readFileSync(`${homedir()}/.secrets/tokens/dnd-party-up-${person}-link`, 'utf8').trim()).hash.replace('#join=', '');
const aws = (...args) => execFileSync('aws', ['--profile', 'personal', '--region', 'ca-central-1', ...args], { encoding: 'utf8' });
const TABLE = 'dnd-party-up';
const BUCKET = `dnd-party-up-files-${aws('sts', 'get-caller-identity', '--query', 'Account', '--output', 'text').trim()}`;
const SMOKE_WEEK = '2027-06-07'; // far enough out that nobody will have proposed it

async function api(method, path, { as, key, body } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (as || key) headers.authorization = `Bearer ${key ?? keyFor(as)}`;
  const response = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await response.text();
  return { status: response.status, text, body: text ? JSON.parse(text) : null };
}
const step = (name) => console.log(`✔ ${name}`);
const cleanup = [];

try {
  assert.equal((await api('GET', '/board', { key: 'not-a-key' })).status, 401);
  step('unknown key → 401');

  const board = await api('GET', '/board', { as: 'joel' });
  assert.equal(board.status, 200, board.text);
  assert.equal(board.body.isDm, true);
  assert.deepEqual(Object.keys(board.body.heroes).sort(), ['aileen', 'alex', 'robyn']);
  assert.ok(board.body.config.heroesDue, 'config is seeded');
  step(`board as Joel: ${board.body.weeks.length} weeks, deadline ${board.body.config.heroesDue}`);

  for (const person of ['robyn', 'alex', 'aileen']) {
    const view = await api('GET', '/board', { as: person });
    assert.equal(view.body.me, person);
    assert.equal(view.body.isDm, false);
  }
  step('each player key is recognised');

  assert.equal((await api('PUT', '/config', { as: 'robyn', body: { prepDays: 0 } })).status, 403);
  step('players are refused DM routes → 403');

  cleanup.push(() => aws('dynamodb', 'delete-item', '--table-name', TABLE, '--key', JSON.stringify({ pk: { S: 'BOARD' }, sk: { S: `WEEK#${SMOKE_WEEK}` } })));
  const proposed = await api('POST', '/propose', { as: 'joel', body: { kind: 'week', start: SMOKE_WEEK } });
  assert.equal(proposed.status, 200, proposed.text);
  assert.ok(proposed.body.weeks.some((week) => week.id === SMOKE_WEEK));
  const voted = await api('PUT', '/vote', { as: 'joel', body: { kind: 'week', id: SMOKE_WEEK, value: 'maybe' } });
  assert.equal(voted.body.weeks.find((week) => week.id === SMOKE_WEEK).votes.joel, 'maybe');
  step('propose + vote round-trip through DynamoDB');

  const form = await api('POST', '/upload', { as: 'alex', body: { contentType: 'image/png' } });
  assert.equal(form.status, 200, form.text);
  cleanup.push(() => aws('s3api', 'delete-object', '--bucket', BUCKET, '--key', form.body.key));
  const data = new FormData();
  for (const [name, value] of Object.entries(form.body.fields)) data.append(name, value);
  data.append('file', new Blob([Uint8Array.from([137, 80, 78, 71])], { type: 'image/png' }));
  const posted = await fetch(form.body.url, { method: 'POST', body: data });
  assert.equal(posted.status, 204, await posted.text());
  step('presigned upload lands in S3');
} finally {
  for (const undo of cleanup.reverse()) undo();
  console.log(`cleaned up ${cleanup.length} item(s)`);
}
