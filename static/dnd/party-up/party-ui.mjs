// Party Up page: reads the private key, loads the board, renders it, and turns clicks and forms into API calls.
import { createApi } from './party-api.mjs';
import { PHB_URL, TABLE_URL } from './party-cast.mjs';
import { heroesSection } from './party-heroes.mjs';
import { HALIFAX, esc, icsFor, parseJoinKey, wallTimeToUtc, zoneFor } from './party-core.mjs';
import { nightSection, weekSection } from './party-votes.mjs';

const KEY_STORE = 'party-up-key';
const NEXT_VOTE = { none: 'yes', yes: 'maybe', maybe: 'no', no: 'yes' };
const app = document.getElementById('app');
const toast = document.getElementById('toast');
const state = { board: null, altOpen: false, busy: false };

function readKey() {
  const fromHash = parseJoinKey(location.hash);
  if (fromHash) {
    try { localStorage.setItem(KEY_STORE, fromHash); } catch { /* private window: keep using the hash */ }
    try { history.replaceState(null, '', location.pathname); } catch { /* keep the hash */ }
    return fromHash;
  }
  try { return localStorage.getItem(KEY_STORE); } catch { return null; }
}

const TITLE = `<header class="mast"><h1 class="torn" aria-label="Party up">
  <span class="k" style="--r:-3deg">P</span><span class="a" style="--r:2deg;--y:4px">A</span><span class="k" style="--r:-1deg">R</span><span class="b" style="--r:4deg;--y:-3px">T</span><span class="k" style="--r:-2deg;--y:2px">Y</span>
  <span class="gap"></span><span class="o" style="--r:-4deg;--y:2px">U</span><span class="a" style="--r:3deg;--y:-2px">P</span></h1>`;
const PLAYER_KICKER = 'Two things before the next adventure: <em>get our heroes to the table</em> and <em>pick a week</em>.';
const DM_KICKER = 'DM view. You can <em>sign off heroes</em> and <em>lock the week</em>.';
const FOOTER = `<footer><span>This link is yours. Don't forward it: it votes as you.</span>
  <span><a href="${TABLE_URL}" target="_blank" rel="noopener">Our table on D&amp;D Beyond</a> · <a href="../">Character pages</a> · <a href="${PHB_URL}" target="_blank" rel="noopener">2024 PHB</a> · DM masks: The Met Open Access (CC0)</span></footer>`;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function render() {
  const { board } = state;
  const portrait = app.querySelector('.dm-fig'); // keep the playing video across re-renders so it doesn't restart
  app.innerHTML = `${TITLE}<p class="kicker">${board.isDm ? DM_KICKER : PLAYER_KICKER}</p></header>
    ${heroesSection(board, { now: new Date(), altOpen: state.altOpen })}${weekSection(board, { now: new Date() })}${nightSection(board)}${FOOTER}`;
  if (portrait) app.querySelector('.dm-fig')?.replaceWith(portrait);
  if (reducedMotion()) {
    const video = app.querySelector('.dm-fig video');
    video?.removeAttribute('autoplay');
    video?.pause();
  }
}

function gate(message) {
  app.innerHTML = `${TITLE}</header><div class="gate"><p>${message}</p></div>`;
}

let toastTimer;
function say(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
}

async function run(task) {
  if (state.busy) return;
  state.busy = true;
  document.body.style.cursor = 'progress';
  try {
    state.board = await task();
    render();
  } catch (error) {
    say(error.message);
  } finally {
    state.busy = false;
    document.body.style.cursor = '';
  }
}

function downloadIcs(slotId) {
  const slot = state.board.slots.find((candidate) => candidate.id === slotId);
  const url = URL.createObjectURL(new Blob([icsFor(slot, 'D&D night')], { type: 'text/calendar' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'dnd-night.ics' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function onClick(api, event) {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const { action } = target.dataset;
  if (action === 'vote') run(() => api.vote(target.dataset.kind, target.dataset.id, NEXT_VOTE[target.dataset.value]));
  if (action === 'lock') run(() => api.lock(target.dataset.kind, target.dataset.id || null));
  if (action === 'confirm') run(() => api.confirm(target.dataset.person, target.dataset.value === 'true'));
  if (action === 'step') run(() => api.hero({ steps: { [target.dataset.step]: true } }));
  if (action === 'ics') downloadIcs(target.dataset.id);
  if (action === 'route') {
    if (target.dataset.route === 'alt') state.altOpen = true;
    run(() => api.hero({ route: target.dataset.route })).then(() => target.dataset.route === 'alt' && document.getElementById('alt')?.scrollIntoView({ behavior: 'smooth' }));
  }
  if (action === 'open-alt') {
    state.altOpen = true;
    render();
    document.getElementById('alt')?.scrollIntoView({ behavior: 'smooth' });
  }
}

async function sendAlt(api, form) {
  const replace = form.elements.replace?.checked;
  const existing = replace ? [] : (state.board.heroes[state.board.me].alt?.files ?? []).map((file) => file.key);
  const picked = [...form.elements.files.files];
  if (existing.length + picked.length > 5) throw new Error('Up to 5 files in total. Tick "Replace the files I sent before" to start over.');
  const uploaded = [];
  for (const file of picked) uploaded.push(await api.upload(file));
  const links = form.elements.links.value.split('\n').map((line) => line.trim()).filter(Boolean);
  const board = await api.hero({ route: 'alt', alt: { text: form.elements.text.value, links, files: [...existing, ...uploaded] } });
  say('Sent. Joel has it.');
  return board;
}

function onSubmit(api, event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const fields = form.elements;
  const me = state.board.me;
  switch (form.dataset.form) {
    case 'config':
      return run(() => api.config({ heroesDue: wallTimeToUtc(fields.due.value, '23:59', HALIFAX), prepDays: Number(fields.prep.value) }));
    case 'built':
      return run(() => api.hero({ characterName: fields.characterName.value || null, classLine: fields.classLine.value || null, sheetUrl: fields.sheetUrl.value, route: 'ddb', steps: { built: true } }));
    case 'alt':
      return run(() => sendAlt(api, form));
    case 'propose-week':
      return run(() => api.propose({ kind: 'week', start: fields.start.value }));
    case 'propose-slot':
      return run(() => api.propose({ kind: 'slot', startUtc: wallTimeToUtc(fields.day.value, fields.time.value, zoneFor(me)), hours: Number(fields.hours.value) }));
    default:
      return undefined;
  }
}

async function start() {
  const key = readKey();
  if (!key) return gate('This page opens from your personal link. Ask Joel for yours.');
  const api = createApi(key);
  try {
    state.board = await api.board();
  } catch (error) {
    if (error.status === 401) {
      try { localStorage.removeItem(KEY_STORE); } catch { /* nothing stored */ }
      return gate("That link didn't work. Ask Joel for a fresh one.");
    }
    return gate(`Couldn't reach the table: ${esc(error.message)}. Try again in a minute.`);
  }
  render();
  app.addEventListener('click', (event) => onClick(api, event));
  app.addEventListener('submit', (event) => onSubmit(api, event));
}

start();
