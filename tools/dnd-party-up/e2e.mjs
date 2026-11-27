// Drives the real page in headless Chrome over DevTools against the live backend, then cleans up its data.
// Usage: node e2e.mjs   (needs `python3 -m http.server 1313` in static/, and deploy.sh run with EXTRA_ORIGIN=http://localhost:1313)
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const PAGE = 'http://localhost:1313/dnd/party-up/';
const WEEK = '2026-12-14';
const SLOT = '2026-12-19T23:00:00.000Z'; // Sat Dec 19, 7 p.m. Halifax
const hashFor = (person) => new URL(readFileSync(join(homedir(), '.secrets/tokens', `dnd-party-up-${person}-link`), 'utf8').trim()).hash;
const aws = (...args) => execFileSync('aws', ['--profile', 'personal', '--region', 'ca-central-1', ...args], { encoding: 'utf8' });
const PNG = join(tmpdir(), 'party-e2e.png');
writeFileSync(PNG, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const profile = mkdtempSync(join(tmpdir(), 'party-e2e-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1280,2000', 'about:blank'], { stdio: 'ignore' });
let socket;
let nextId = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}
async function waitFor(expression, label, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${label}`);
}
async function open(person) {
  await send('Page.navigate', { url: 'about:blank' });
  await send('Page.navigate', { url: `${PAGE}${hashFor(person)}` });
  await waitFor(`document.querySelector('.board')`, `${person}'s board`);
}
const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('missing ${selector.replace(/'/g, '')}'); el.click(); return true; })()`);
const step = (name) => console.log(`✔ ${name}`);
const errors = [];

try {
  let target;
  for (let tries = 0; tries < 50 && !target; tries++) {
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((entry) => entry.type === 'page'); } catch { await sleep(200); }
  }
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener('open', resolve));
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('DOM.enable');

  await open('alex');
  if (await evaluate(`location.hash !== ''`)) throw new Error('the key stayed in the address bar');
  step('Alex loads; the key is moved out of the address bar');
  await waitFor(`(() => { const video = document.querySelector('.dm-fig video'); return video && !video.paused && video.currentTime > 0.5; })()`, 'DM portrait video playing');
  await evaluate(`window.__dmVideo = document.querySelector('.dm-fig video'), true`);
  step('DM portrait video is playing');
  await click(`button.v[data-kind="week"][data-id="${WEEK}"]`);
  await waitFor(`document.querySelector('button.v[data-kind="week"][data-id="${WEEK}"]').classList.contains('yes')`, 'yes vote');
  await click(`button.v[data-kind="week"][data-id="${WEEK}"]`);
  await waitFor(`document.querySelector('button.v[data-kind="week"][data-id="${WEEK}"]').classList.contains('maybe')`, 'if-needed vote');
  step('Alex taps a week: yes → if needed, saved and re-rendered');
  if (!(await evaluate(`document.querySelector('.dm-fig video') === window.__dmVideo && !window.__dmVideo.paused`))) throw new Error('the DM video restarted on re-render');
  step('the same DM video keeps playing through re-renders');
  if (!(await evaluate(`document.querySelector('.waiting-on').textContent.includes("You're in")`))) throw new Error('foot line did not update');
  step('foot line says "You\'re in", no head count for players');

  await open('joel');
  if (!(await evaluate(`document.querySelector('.waiting-on').textContent.includes('1 of 4')`))) throw new Error('DM head count wrong');
  step('Joel sees the head count (1 of 4)');
  await click(`button.lock-btn[data-kind="week"][data-id="${WEEK}"]`);
  await waitFor(`document.querySelector('form[data-form="propose-slot"]')`, 'night form');
  step('Joel locks the week; night proposals open');
  await evaluate(`(() => { const form = document.querySelector('form[data-form="propose-slot"]'); form.day.value = '2026-12-19'; form.time.value = '19:00'; form.requestSubmit(); return true; })()`);
  await waitFor(`document.querySelector('button.lock-btn[data-kind="slot"]')`, 'night row');
  const row = await evaluate(`document.querySelector('[aria-label="Night votes"]').innerText`);
  if (!/7:00 p\.m\. Halifax/.test(row) || !/4:00 p\.m\. Vancouver/.test(row)) throw new Error(`night row times wrong: ${row}`);
  step('Joel proposes Sat Dec 19, 7 p.m.: shows 7:00 p.m. Halifax · 4:00 p.m. Vancouver');
  await click('button.lock-btn[data-kind="slot"]');
  await waitFor(`document.querySelector('.play')`, 'play banner');
  if (!(await evaluate(`/sat, dec 19/i.test(document.querySelector('.play').innerText)`))) throw new Error('banner day wrong');
  step('Joel locks the night: "We play on Sat, Dec 19" banner + calendar button');

  await open('robyn');
  const robynBanner = await evaluate(`document.querySelector('.play')?.innerText ?? ''`);
  if (!/4:00 p\.m\. Vancouver[\s\S]*7:00 p\.m\. Halifax/.test(robynBanner)) throw new Error(`Robyn's banner should lead with Vancouver: ${robynBanner}`);
  step('Robyn sees the banner in Vancouver time first');

  await open('joel');
  await click('button.lock-btn[data-kind="week"][data-id=""]');
  await waitFor(`document.querySelector('.sealed')`, 'sealed night stage');
  step('Joel unlocks the week; night stage seals again');
  await click('button[data-action="confirm"][data-person="aileen"]');
  await waitFor(`document.querySelector('.meter b').textContent === '1 of 3'`, 'readiness 1 of 3');
  await click('button[data-action="confirm"][data-person="aileen"]');
  await waitFor(`document.querySelector('.meter b').textContent === '0 of 3'`, 'readiness back to 0 of 3');
  step('Joel signs off a hero and undoes it; the meter follows');

  await open('alex');
  await click('button[data-action="route"][data-route="alt"]');
  await waitFor(`document.querySelector('form[data-form="alt"]')`, 'alt form');
  await evaluate(`(() => { const form = document.querySelector('form[data-form="alt"]'); form.text.value = 'e2e: tiefling warlock <b>bold?</b>'; form.links.value = 'https://example.com/sheet'; return true; })()`);
  const { root } = await send('DOM.getDocument');
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'form[data-form="alt"] input[type=file]' });
  await send('DOM.setFileInputFiles', { nodeId, files: [PNG] });
  await evaluate(`document.querySelector('form[data-form="alt"]').requestSubmit(), true`);
  await waitFor(`document.querySelector('.sent')`, 'sent confirmation', 20000);
  if (!(await evaluate(`document.querySelectorAll('.filelist li').length === 1`))) throw new Error('uploaded file not listed');
  step('Alex sends Joel notes + a link + a photo (real S3 upload); card says sent');

  await open('robyn');
  if (await evaluate(`document.body.innerText.includes('tiefling')`)) throw new Error("Robyn can see Alex's notes");
  const alexStatus = await evaluate(`[...document.querySelectorAll('.card')][1].querySelector('.status').textContent`);
  if (alexStatus !== 'Notes are with Joel.') throw new Error(`Alex's card should say his notes are with Joel, got: ${alexStatus}`);
  step("Robyn can't see Alex's notes, but his card says: Notes are with Joel.");

  await open('joel');
  const inbox = await evaluate(`document.querySelector('.inbox')?.innerHTML ?? ''`);
  if (!inbox.includes('&lt;b&gt;bold?&lt;/b&gt;')) throw new Error('alt text not escaped in the inbox');
  if (!/href="https:\/\/dnd-party-up-files-[^"]+X-Amz-Signature/.test(inbox)) throw new Error('no signed file link in the inbox');
  step("Joel's inbox shows the notes (HTML escaped) and a signed file link");
  if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`);
  step('no uncaught page errors');
} finally {
  aws('dynamodb', 'update-item', '--table-name', 'dnd-party-up', '--key', JSON.stringify({ pk: { S: 'BOARD' }, sk: { S: `WEEK#${WEEK}` } }), '--update-expression', 'REMOVE votes.alex');
  aws('dynamodb', 'delete-item', '--table-name', 'dnd-party-up', '--key', JSON.stringify({ pk: { S: 'BOARD' }, sk: { S: `SLOT#${SLOT}` } }));
  aws('dynamodb', 'update-item', '--table-name', 'dnd-party-up', '--key', JSON.stringify({ pk: { S: 'BOARD' }, sk: { S: 'CONFIG' } }),
    '--update-expression', 'SET lockedWeek = :n, lockedSlot = :n', '--expression-attribute-values', JSON.stringify({ ':n': { NULL: true } }));
  aws('dynamodb', 'put-item', '--table-name', 'dnd-party-up', '--item', JSON.stringify({ pk: { S: 'BOARD' }, sk: { S: 'HERO#alex' },
    characterName: { NULL: true }, classLine: { NULL: true }, route: { NULL: true }, sheetUrl: { NULL: true },
    steps: { M: { built: { BOOL: false }, joined: { BOOL: false }, playerConfirmed: { BOOL: false }, joelConfirmed: { BOOL: false } } } }));
  const bucket = `dnd-party-up-files-${aws('sts', 'get-caller-identity', '--query', 'Account', '--output', 'text').trim()}`;
  aws('s3', 'rm', `s3://${bucket}/alt/alex/`, '--recursive');
  aws('dynamodb', 'update-item', '--table-name', 'dnd-party-up', '--key', JSON.stringify({ pk: { S: 'BOARD' }, sk: { S: 'HERO#aileen' } }), '--update-expression', 'SET steps.joelConfirmed = :f REMOVE updatedAt', '--expression-attribute-values', JSON.stringify({ ':f': { BOOL: false } }));
  console.log('cleaned up: Alex vote, test night, locks, Alex hero + uploads, Aileen sign-off');
  socket?.close();
  chrome.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true });
}
