// Shared rendering helpers for the daily reading page: names, tarot links, the eight-point star.
import { tokenizeCards } from './today-core.mjs';

export const STONE_NAMES = { ruby: 'Ruby', onyx: 'Black onyx', pearl: 'Mother of pearl',
  'diamonds-stacked': 'Stacked diamonds', diamond: 'Diamond' };
export const EMBLEM_NAMES = { 'fire-tiger': 'Fire Tiger', cabin: 'The cabin', 'wood-rat': 'Wood Rat', shore: 'The shore' };
export const SVG_NS = 'http://www.w3.org/2000/svg';
export const byId = (id) => document.getElementById(id);
export const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);

let tarotLinks = {};
export const setTarotLinks = (links) => { tarotLinks = links ?? {}; };

export function fillText(element, text) {
  element.replaceChildren(...tokenizeCards(text, tarotLinks).map((part) => {
    if (part.type === 'text') return document.createTextNode(part.text);
    const link = document.createElement('a');
    link.className = 'tarot-link';
    link.href = part.url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = part.name;
    return link;
  }));
}

export function eightPointStar() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', 'star8');
  svg.setAttribute('aria-hidden', 'true');
  const points = ['10,0 12,8 10,10 8,8', '20,10 12,12 10,10 12,8', '10,20 8,12 10,10 12,12', '0,10 8,8 10,10 8,12',
    '17,3 12,9 10,10 11,8', '17,17 11,12 10,10 12,11', '3,17 8,11 10,10 9,12', '3,3 9,8 10,10 8,9'];
  points.forEach((shape, index) => {
    const polygon = document.createElementNS(SVG_NS, 'polygon');
    polygon.setAttribute('points', shape);
    polygon.setAttribute('class', index < 4 ? 'star8-main' : 'star8-diagonal');
    svg.append(polygon);
  });
  return svg;
}
