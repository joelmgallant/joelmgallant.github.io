// Job 1 markup: deadline + DM, readiness meter, hero cards, the "send Joel something" form, and the DM's inbox.
// No-callout rule: nudges and due dates only ever render on the viewer's own card.
import { CAMPAIGN_INVITE, CAST, D20, DDB_BUILDER, DM_PORTRAIT } from './party-cast.mjs';
import {
  NAMES, PLAYERS, cityOf, daysLeft, esc, heroStamp, heroSteps, inZone, otherZone, readiness, statusLine, zoneFor,
} from './party-core.mjs';

const STAMP_CLASS = { 'New hero': 'new', 'In the works': 'works', 'Nearly there': '', 'Locked in': 'locked' };

export function twoZones(iso, me) {
  const mine = zoneFor(me);
  const other = otherZone(mine);
  const local = inZone(iso, mine);
  const away = inZone(iso, other);
  return { local, away, html: `<span class="mine">${local.time} ${cityOf(mine)}</span> · ${away.time} ${cityOf(other)}` };
}

function deadline(board, now) {
  const { heroesDue, prepDays } = board.config;
  if (!heroesDue) return '';
  const left = daysLeft(heroesDue, now);
  const { confirmed, total } = readiness(board.heroes);
  const zones = twoZones(heroesDue, board.me);
  let count = `<div class="count">${left}<small>day${left === 1 ? '' : 's'} left</small></div>`;
  let headline = `Heroes due ${zones.local.day}`;
  let line = `Joel needs ${prepDays} day${prepDays === 1 ? '' : 's'} after that to write your hero into the story, so weeks inside that window are off the table.`;
  if (confirmed === total) {
    count = '<div class="count">✓<small>all in</small></div>';
    headline = 'Every hero is in';
    line = "Joel's writing the party into the story.";
  } else if (left < 0) {
    count = '<div class="count">✎<small>prep time</small></div>';
    headline = `Heroes were due ${zones.local.day}`;
    line = "Joel's prep window is underway.";
  }
  const halifaxDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Halifax', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(heroesDue));
  const dmSet = board.isDm ? `<form class="dm-set" data-form="config">
      <label class="field">Heroes due (Halifax, 11:59 p.m.)<input type="date" name="due" value="${halifaxDay}" required></label>
      <label class="field">Prep days after<input type="number" name="prep" min="0" max="21" value="${prepDays}" required></label>
      <button class="btn small ghost" type="submit">Save</button></form>` : '';
  return `<div class="due-row">
    <div class="deadline">${count}
      <div><h3>${headline}</h3><div class="tz">${zones.html}</div><p>${line}</p></div>
      ${dmSet}</div>
    <figure class="dm-fig"><video autoplay muted loop playsinline preload="metadata" poster="${DM_PORTRAIT.poster}" width="480" height="480" aria-label="${esc(DM_PORTRAIT.label)}">
      <source src="${DM_PORTRAIT.video}" type="video/mp4"><img src="${DM_PORTRAIT.poster}" alt="${esc(DM_PORTRAIT.alt)}" width="480" height="480"></video><figcaption>Your DM</figcaption></figure>
  </div>`;
}

function meter(heroes, pastDue) {
  const { confirmed, total } = readiness(heroes);
  const pips = Object.values(heroes).map((hero) => {
    if (hero.steps.joelConfirmed) return '<div class="pip on"></div>';
    return hero.steps.built || hero.route ? '<div class="pip half"></div>' : '<div class="pip"></div>';
  }).join('');
  const line = confirmed === total ? 'The whole party is in. Let\'s play.' : `${pastDue ? '' : 'Plenty of time. '}Ticks fill in as each hero lands.`;
  return `<div class="meter"><div class="pips" aria-hidden="true">${pips}</div><div><b>${confirmed} of ${total}</b></div>
    <p>heroes locked in<br><span class="waiting">${line}</span></p></div>`;
}

const tile = (item) => `<a class="tile ${item.cls}" href="${item.href}">${item.icon}<span><b>${item.title}</b><small>${item.sub}</small></span></a>`;

function ownActions(hero, board, dueDay, pastDue) {
  const steps = hero.steps;
  const dueText = pastDue ? `This was due ${dueDay}. Joel will still take it.` : `Due ${dueDay}.`;
  const due = `<div class="nag">${dueText}</div>`;
  if (steps.joelConfirmed) return '<div class="status">Locked in. See you at the table.</div>';
  if (hero.route === 'alt') {
    return `<button class="btn" type="button" data-action="open-alt">${hero.alt?.sentAt ? 'Update what you sent' : 'Open the form'}</button>
      <button class="textlink" type="button" data-action="route" data-route="ddb">Build on D&amp;D Beyond instead</button>${due}`;
  }
  if (!hero.route && !steps.built) {
    return `<a class="btn b" href="${DDB_BUILDER}" target="_blank" rel="noopener" data-action="route" data-route="ddb">Build on D&amp;D Beyond</a>
      <button class="btn" type="button" data-action="route" data-route="alt">Send Joel something</button><div class="nag">Either works. ${dueText}</div>`;
  }
  if (!steps.built) {
    return `<form class="mini-form" data-form="built">
        <label class="field">Character name<input name="characterName" maxlength="60" value="${esc(hero.characterName ?? '')}"></label>
        <label class="field">Race, class, level<input name="classLine" maxlength="60" placeholder="e.g. Tiefling Warlock 5" value="${esc(hero.classLine ?? '')}"></label>
        <label class="field">D&amp;D Beyond sheet link<input name="sheetUrl" type="url" required placeholder="https://www.dndbeyond.com/characters/…" value="${esc(hero.sheetUrl ?? '')}"></label>
        <button class="btn" type="submit">It's built</button></form>
      <a class="textlink" href="${DDB_BUILDER}" target="_blank" rel="noopener">Open the builder</a>
      <button class="textlink" type="button" data-action="route" data-route="alt">Send Joel notes instead</button>${due}`;
  }
  if (!steps.joined) {
    return `<a class="btn" href="${CAMPAIGN_INVITE}" target="_blank" rel="noopener">Join the campaign</a>
      <button class="btn ghost" type="button" data-action="step" data-step="joined">I've joined</button>
      <div class="nag">Your sheet's done. This is the last step. ${dueText}</div>`;
  }
  if (hero.needsCheck && !steps.playerConfirmed) {
    return `<button class="btn" type="button" data-action="step" data-step="playerConfirmed">Yep, ${esc(hero.characterName ?? 'my hero')}'s up to date</button>
      <div class="nag">Your last step. ${dueText}</div>`;
  }
  return '<div class="status">All set. Joel\'s giving it a read.</div>';
}

function card(person, hero, board, dueDay, pastDue) {
  const cast = CAST[person];
  const isMe = board.me === person;
  const stamp = heroStamp(hero);
  const art = cast.portrait
    ? `<div class="art"><img src="${cast.portrait.src}" alt="${esc(cast.portrait.alt)}" width="256" height="256"></div>`
    : `<div class="art">${D20}<span class="note">portrait to come</span></div>`;
  const steps = heroSteps(hero, NAMES[person]).map((step, index, all) => {
    const firstOpen = all.findIndex((candidate) => !candidate.done);
    const cls = step.done ? 'done' : isMe && index === firstOpen ? 'todo' : 'later';
    return `<li class="${cls}"><span class="box">${step.done ? '✓' : ''}</span>${esc(step.label)}</li>`;
  }).join('');
  const sheet = hero.sheetUrl ? `<div class="links"><a href="${esc(hero.sheetUrl)}" target="_blank" rel="noopener">D&amp;D Beyond sheet</a></div>` : '';
  const actions = isMe ? ownActions(hero, board, dueDay, pastDue) : `<div class="status">${statusLine(hero)}</div>`;
  const dm = board.isDm ? `<div class="dm-row"><button class="btn small ${hero.steps.joelConfirmed ? 'ghost' : ''}" type="button" data-action="confirm" data-person="${person}" data-value="${!hero.steps.joelConfirmed}">${hero.steps.joelConfirmed ? 'Undo sign-off' : 'Mark confirmed'}</button></div>` : '';
  return `<article class="card${isMe ? ' me' : ''}">
    <span class="stamp ${STAMP_CLASS[stamp]}">${stamp}</span>${art}
    <div class="body"><h3>${esc(hero.characterName ?? 'New hero')}</h3>
      <div class="who">${NAMES[person]} · ${esc(hero.classLine ?? 'level 5')}</div>
      <ul class="track">${steps}</ul>
      <div class="tiles">${cast.tiles.map(tile).join('')}</div>${sheet}
      <div class="actions">${actions}${dm}</div></div></article>`;
}

function altForm(hero) {
  const alt = hero.alt ?? {};
  const files = (alt.files ?? []).map((file) => `<li>📎 ${esc(file.name)}</li>`).join('');
  return `<form class="alt" data-form="alt" id="alt">
    <h3>Send Joel something</h3>
    <p>Anything works. Half a page of notes, a photo of a paper sheet, a link to another builder. Joel turns it into a real sheet. Sending again replaces what you sent before.</p>
    <label class="field">Paste it<textarea name="text" maxlength="5000" placeholder="Race, class, stats, backstory, whatever you've got.">${esc(alt.text ?? '')}</textarea></label>
    <label class="field">Links (one per line, up to 5)<textarea name="links" rows="3" placeholder="https://…">${esc((alt.links ?? []).join('\n'))}</textarea></label>
    <label class="field">Photos or PDFs (up to 5 in total, 10 MB each)<input type="file" name="files" accept="image/*,application/pdf" multiple></label>
    ${files ? `<ul class="filelist">${files}</ul><label class="field"><span><input type="checkbox" name="replace"> Replace the files I sent before</span></label>` : ''}
    <div class="row"><button class="btn" type="submit">Send to Joel</button>${alt.sentAt ? '<span class="sent">Sent. Joel has it. ✓</span>' : ''}</div>
  </form>`;
}

function inbox(board) {
  const sent = PLAYERS.filter((person) => board.heroes[person].alt?.sentAt);
  if (!sent.length) return '';
  const items = sent.map((person) => {
    const alt = board.heroes[person].alt;
    const links = alt.links.map((link) => `<li><a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(link)}</a></li>`).join('');
    const files = alt.files.map((file) => `<li><a href="${esc(file.url)}" target="_blank" rel="noopener">📎 ${esc(file.name)}</a></li>`).join('');
    return `<article><b>${NAMES[person]}</b> · <span class="tz">sent ${inZone(alt.sentAt, 'America/Halifax').day}</span>
      ${alt.text ? `<pre>${esc(alt.text)}</pre>` : ''}<ul class="filelist">${links}${files}</ul></article>`;
  }).join('');
  return `<div class="inbox"><h3>Sent to you</h3>${items}<p class="tz">File links last 5 minutes; reload for fresh ones.</p></div>`;
}

export function heroesSection(board, { now, altOpen }) {
  const dueDay = board.config.heroesDue ? twoZones(board.config.heroesDue, board.me).local.day : 'soon';
  const pastDue = Boolean(board.config.heroesDue) && daysLeft(board.config.heroesDue, now) < 0;
  const myHero = board.heroes[board.me];
  const showAlt = myHero && !myHero.steps.joelConfirmed && (altOpen || myHero.route === 'alt');
  return `<section>
    <span class="step">Job 1 · Heroes</span>
    <h2>Our heroes</h2>
    <p class="lede">Build on <a href="${DDB_BUILDER}" target="_blank" rel="noopener">D&amp;D Beyond</a> and join the campaign, or send Joel whatever you've got (notes, a photo of a sheet, a link) and he'll convert it. Stuck on a choice? The <a href="../">character pages</a> walk through a few.</p>
    ${deadline(board, now)}${meter(board.heroes, pastDue)}
    <div class="cards">${PLAYERS.map((person) => card(person, board.heroes[person], board, dueDay, pastDue)).join('')}</div>
    ${showAlt ? altForm(myHero) : ''}${board.isDm ? inbox(board) : ''}
  </section>`;
}
