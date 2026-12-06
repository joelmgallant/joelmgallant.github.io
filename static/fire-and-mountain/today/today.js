// Renders today's reading. Pure logic lives in today-core.mjs.
import { localIsoDate, resolveDay, dayFileName, isWaxing, moonPath, sigilPoints }
  from './today-core.mjs';
import { mountExchange } from './exchange.js';
import { EMBLEM_NAMES, STONE_NAMES, SVG_NS, byId, capitalize, eightPointStar, fillText, setTarotLinks } from './today-ui.mjs';
import { renderGift, renderHaikuPerson, fillHaiku } from './today-haiku.mjs';
import { mountGame } from './game.js';
import { watchForUpdates } from './update.js';

const PEOPLE = [
  { key: 'joel', label: '🔥 Joel' },
  { key: 'nancy', label: '🏔️ Nancy', star: true },
];

let shownDate = null;

function renderPerson({ key, label, star }, reading) {
  const card = byId('person-card').content.firstElementChild.cloneNode(true);
  card.classList.add(key);
  card.querySelector('.emblem').src = `img/emblem-${reading.emblem}.webp`;
  const who = card.querySelector('.who');
  if (star) who.append(eightPointStar());
  who.append(label);
  fillText(card.querySelector('.reading-1'), reading.reading[0]);
  fillText(card.querySelector('.reading-2'), reading.reading[1]);
  fillText(card.querySelector('.mission'), reading.mission);
  fillText(card.querySelector('.omen'), reading.omen);
  card.querySelector('.stone-image').src = `img/stone-${reading.stone}.webp`;
  card.querySelector('.stone-name').textContent = STONE_NAMES[reading.stone];
  card.querySelector('.stone-why').textContent = reading.stoneWhy;
  card.querySelector('.orb').classList.add(reading.element);
  card.querySelector('.element-name').textContent = capitalize(reading.element);
  card.querySelector('.element-why').textContent = reading.elementWhy;
  card.querySelector('.banner').title = EMBLEM_NAMES[reading.emblem];
  return card;
}

function renderSigil(isoDate) {
  const svg = byId('sigil');
  const points = sigilPoints(isoDate);
  const ring = document.createElementNS(SVG_NS, 'circle');
  Object.entries({ cx: 32, cy: 32, r: 30, class: 'sigil-ring' }).forEach(([name, value]) => ring.setAttribute(name, value));
  const line = document.createElementNS(SVG_NS, 'polyline');
  line.setAttribute('points', points.map((point) => point.join(',')).join(' '));
  line.setAttribute('class', 'sigil-line');
  const stars = points.map(([x, y], index) => {
    const dot = document.createElementNS(SVG_NS, 'circle');
    Object.entries({ cx: x, cy: y, r: index % 3 === 0 ? 2.4 : 1.7, class: 'sigil-star' })
      .forEach(([name, value]) => dot.setAttribute(name, value));
    return dot;
  });
  svg.replaceChildren(ring, line, ...stars);
}

function renderEntry(entry) {
  const { sky } = entry;
  const [year, month, day] = entry.date.split('-').map(Number);
  byId('date').textContent = new Date(year, month - 1, day)
    .toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  byId('day-title').textContent = entry.title;

  const scene = byId('moon-scene');
  scene.src = `img/moon-${sky.phase}.webp`;
  scene.alt = `Airbrush painting of the coast under a ${sky.phaseName.toLowerCase()}`;
  const litPath = moonPath(sky.illumination, isWaxing(sky.phase));
  byId('moon-overlay').hidden = sky.phase === 'full';
  byId('moon-overlay-lit').setAttribute('d', litPath);
  byId('sky-moon-lit').setAttribute('d', litPath);
  renderSigil(entry.date);
  byId('des-seal').hidden = !entry.des;

  byId('sky-line').replaceChildren(
    Object.assign(document.createElement('b'), { textContent: sky.phaseName }),
    ` · Moon in ${sky.moonSign} · ${Math.round(sky.illumination * 100)}% lit`,
  );
  const haiku = entry.format === 'haiku';
  document.body.classList.toggle('format-haiku', haiku);
  byId('sky-story').hidden = haiku;
  byId('sky-haiku').hidden = !haiku;
  if (haiku) fillHaiku(byId('sky-haiku'), entry.skyHaiku);
  else fillText(byId('sky-story'), entry.skyStory);
  const renderCard = haiku ? renderHaikuPerson : renderPerson;
  byId('cards').replaceChildren(...PEOPLE.map((person) => renderCard(person, entry[person.key])));
  renderGift(haiku ? entry.gift : null);

  byId('mood-image').src = `img/mood-${entry.together.mood}.webp`;
  byId('mood-label').textContent = `Together today · ${entry.together.mood}`;
  fillText(byId('together-text'), entry.together.text);
  mountExchange({ container: byId('exchange'), date: entry.date, prompt: entry.together.text, pick: haiku ? entry.pick : null })
    .catch((error) => console.warn('exchange unavailable', error));
  mountGame({ container: byId('bonus'), date: entry.date, game: entry.game });

  byId('status-box').hidden = true;
  byId('reading').hidden = false;
}

function showStatus(message, { retry = false } = {}) {
  byId('reading').hidden = true;
  byId('status').textContent = message;
  byId('retry').hidden = !retry;
  byId('status-box').hidden = false;
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

async function render() {
  const today = localIsoDate(new Date());
  shownDate = today;
  const day = resolveDay(today);
  if (day.status === 'after') {
    showStatus('The cards are being reshuffled for a new year… check back soon. 🔮');
    return;
  }
  try {
    const [links, entry] = await Promise.all([
      fetchJson('/fire-and-mountain/tarot-links.json'),
      fetchJson(`days/${await dayFileName(day.date)}`),
    ]);
    setTarotLinks(links);
    if (!entry) { showStatus('The stars are quiet today. Try again a little later. ✨', { retry: true }); return; }
    renderEntry(entry);
  } catch (error) {
    console.warn('reading unavailable', error);
    showStatus('The stars are out of reach right now. Check your connection and try again. 🌙', { retry: true });
  }
}

byId('retry').addEventListener('click', render);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && localIsoDate(new Date()) !== shownDate) render();
});
render();

if ('serviceWorker' in navigator) watchForUpdates();
