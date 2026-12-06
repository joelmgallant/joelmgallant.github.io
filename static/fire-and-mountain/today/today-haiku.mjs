// Haiku-day rendering (the 2026-12 pilot): three-line poems that fade in, slim person cards, the gift haiku.
import { EMBLEM_NAMES, STONE_NAMES, byId, capitalize, eightPointStar, fillText } from './today-ui.mjs';

/** Three lines that fade in one by one (CSS uses --line for the delay). */
export function fillHaiku(element, lines) {
  element.replaceChildren(...lines.map((line, index) => {
    const span = document.createElement('span');
    span.className = 'line';
    span.style.setProperty('--line', index);
    fillText(span, line);
    return span;
  }));
}

export function renderHaikuPerson({ key, label, star }, reading) {
  const card = byId('haiku-card').content.firstElementChild.cloneNode(true);
  card.classList.add(key);
  card.querySelector('.emblem').src = `img/emblem-${reading.emblem}.webp`;
  card.querySelector('.banner').title = EMBLEM_NAMES[reading.emblem];
  const who = card.querySelector('.who');
  if (star) who.append(eightPointStar());
  who.append(label);
  fillHaiku(card.querySelector('.haiku'), reading.haiku);
  card.querySelector('.stone-image').src = `img/stone-${reading.stone}.webp`;
  card.querySelector('.stone-name').textContent = STONE_NAMES[reading.stone];
  card.querySelector('.orb').classList.add(reading.element);
  card.querySelector('.element-name').textContent = capitalize(reading.element);
  return card;
}

const GIFT_LABELS = { joel: '🎁 A gift haiku for Joel', nancy: '🎁 A gift haiku for Nancy', both: '🎁 A gift haiku for you both' };

export function renderGift(gift) {
  byId('gift').hidden = !gift;
  if (!gift) return;
  byId('gift-label').textContent = GIFT_LABELS[gift.to];
  fillHaiku(byId('gift-haiku'), gift.haiku);
}
