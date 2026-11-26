// Job 2 markup: the week board, the night board, and the "we play on" banner.
// No-callout rule: other people's missing votes are a quiet dot; head counts only show in the DM view.
import { twoZones } from './party-heroes.mjs';
import { NAMES, PEOPLE, canMake, cityOf, esc, hasVoted, leader, tooSoonToPrep, weekLabel, yesCount, zoneFor } from './party-core.mjs';

const SAID = { yes: 'yes', maybe: 'if needed', no: "can't", none: "hasn't voted" };

function cell(item, kind, person, board, open) {
  const vote = item.votes?.[person] ?? 'none';
  if (person === board.me) {
    return `<div class="cell"><button class="v ${vote}" type="button" data-action="vote" data-kind="${kind}" data-id="${esc(item.id)}" data-value="${vote}"
      aria-label="Your vote: ${SAID[vote]}${open ? '. Tap to change' : ''}"${open ? '' : ' disabled'}></button></div>`;
  }
  return vote === 'none'
    ? `<div class="cell"><i class="v blank" role="img" aria-label="${NAMES[person]}: no vote yet"></i></div>`
    : `<div class="cell"><i class="v ${vote}" role="img" aria-label="${NAMES[person]}: ${SAID[vote]}"></i></div>`;
}

const head = (board, first) => `<div class="board-row board-head" role="row"><div>${first}</div>${PEOPLE.map((person) =>
  `<div class="${person === board.me ? 'me-col' : ''}">${person === board.me ? 'You' : NAMES[person]}</div>`).join('')}<div>In</div></div>`;

const score = (item, lockButton) => `<div class="score">${canMake(item)}/4<small>${yesCount(item)} yes</small>${lockButton}</div>`;

function footLine(board, items) {
  if (board.isDm) {
    const voted = PEOPLE.filter((person) => hasVoted(items, person)).length;
    return voted === PEOPLE.length ? "Everyone's in. Ready to lock." : `${voted} of ${PEOPLE.length} have voted.`;
  }
  return hasVoted(items, board.me) ? "You're in. Change your mind any time." : '<mark>Tap your circles to vote</mark>';
}

const LEGEND = `<div class="legend"><span><i class="v yes"></i> yes</span><span><i class="v maybe"></i> if needed</span><span><i class="v no"></i> can't</span><span><i class="v none"></i> your turn</span></div>`;

/** The next Mondays (Halifax) that aren't on the board yet and leave Joel his prep time. */
function openMondays(board, now, count = 8) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Halifax', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const taken = new Set(board.weeks.map((week) => week.id));
  const mondays = [];
  while (mondays.length < count) {
    const iso = date.toISOString().slice(0, 10);
    if (!taken.has(iso) && !tooSoonToPrep({ start: iso }, board.config)) mondays.push(iso);
    date.setUTCDate(date.getUTCDate() + 7);
  }
  return mondays;
}

export function weekSection(board, { now }) {
  const { lockedWeek } = board.config;
  const open = !lockedWeek;
  const lead = open ? leader(board.weeks, board.config) : null;
  const rows = board.weeks.map((week) => {
    const soon = tooSoonToPrep(week, board.config);
    const locked = week.id === lockedWeek;
    const flag = locked ? '<span class="flag locked">locked in</span>' : soon ? '<span class="flag soon">too soon to prep</span>' : week === lead ? '<span class="flag">front-runner</span>' : '';
    const lockButton = !board.isDm ? '' : locked
      ? '<button class="lock-btn" type="button" data-action="lock" data-kind="week" data-id="">Unlock</button>'
      : open ? `<button class="lock-btn" type="button" data-action="lock" data-kind="week" data-id="${esc(week.id)}">Lock</button>` : '';
    const title = week.proposedBy === 'joel' ? 'Week of' : `Week of · ${NAMES[week.proposedBy] ?? ''}'s pick`;
    return `<div class="board-row${week === lead ? ' lead' : ''}${soon ? ' soon' : ''}${locked ? ' locked' : ''}" role="row">
      <div class="wk"><small>${esc(title)}</small><b>${weekLabel(week.start)}</b>${flag}</div>
      ${PEOPLE.map((person) => cell(week, 'week', person, board, open)).join('')}${score(week, lockButton)}</div>`;
  }).join('');
  const propose = open ? `<form class="propose" data-form="propose-week">
      <label class="field">Another week<select name="start">${openMondays(board, now).map((monday) => `<option value="${esc(monday)}">${weekLabel(monday)}</option>`).join('')}</select></label>
      <button class="btn ghost small" type="submit">+ Propose it</button></form>` : '';
  return `<section>
    <span class="step">Job 2 · Stage 1 of 2</span>
    <h2>Pick the week</h2>
    <p class="lede">${open ? 'Tap your circle to cycle <b>yes → if needed → can\'t</b>. Once the week is locked, we pick the exact night.' : 'The week is locked. On to the night.'}</p>
    <div class="board" role="table" aria-label="Week votes">${head(board, 'Week')}${rows}</div>
    ${open ? LEGEND : ''}
    <div class="board-foot"><div class="waiting-on">${open ? footLine(board, board.weeks) : ''}</div>${propose}</div>
  </section>`;
}

function weekDays(start) {
  return Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(`${start}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return { iso: date.toISOString().slice(0, 10), label: new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(date) };
  });
}

function playBanner(board, slot) {
  const zones = twoZones(slot.startUtc, board.me);
  return `<div class="play"><span class="step">We play on</span><b>${zones.local.day}</b><div class="tz">${zones.html} · ${slot.hours} hours</div>
    <div><button class="btn ghost small" type="button" data-action="ics" data-id="${esc(slot.id)}">Add to my calendar</button></div></div>`;
}

export function nightSection(board) {
  const { lockedWeek, lockedSlot } = board.config;
  const intro = '<span class="step">Job 2 · Stage 2 of 2</span><h2>Pick the night</h2>';
  if (!lockedWeek) {
    return `<section>${intro}<p class="lede">Anyone proposes a day and start time in the locked week, same voting. Every time shows in Halifax and Vancouver, yours first.</p>
      <div class="sealed"><div class="seal"><b>Opens when the week's locked</b><span>Joel locks a week, then this opens</span></div></div></section>`;
  }
  const open = !lockedSlot;
  const slots = board.slots;
  const locked = slots.find((slot) => slot.id === lockedSlot);
  const rows = slots.map((slot) => {
    const zones = twoZones(slot.startUtc, board.me);
    const isLocked = slot.id === lockedSlot;
    const lockButton = !board.isDm ? '' : isLocked
      ? '<button class="lock-btn" type="button" data-action="lock" data-kind="slot" data-id="">Unlock</button>'
      : open ? `<button class="lock-btn" type="button" data-action="lock" data-kind="slot" data-id="${esc(slot.id)}">Lock</button>` : '';
    return `<div class="board-row${isLocked ? ' locked' : ''}" role="row"><div class="wk"><b>${zones.local.day}</b><small>${zones.local.time} ${cityOf(zoneFor(board.me))}</small><small>${zones.away.time} ${cityOf(zoneFor(board.me) === 'America/Vancouver' ? 'America/Halifax' : 'America/Vancouver')}</small>${isLocked ? '<span class="flag locked">locked in</span>' : ''}</div>
      ${PEOPLE.map((person) => cell(slot, 'slot', person, board, open)).join('')}${score(slot, lockButton)}</div>`;
  }).join('');
  const mine = zoneFor(board.me);
  const propose = open ? `<form class="propose" data-form="propose-slot">
      <label class="field">Day<select name="day">${weekDays(lockedWeek).map((day) => `<option value="${day.iso}">${day.label}</option>`).join('')}</select></label>
      <label class="field">Start (${cityOf(mine)} time)<input type="time" name="time" step="900" value="19:00" required></label>
      <label class="field">Hours<select name="hours">${[2, 3, 4, 5, 6].map((hours) => `<option${hours === 4 ? ' selected' : ''}>${hours}</option>`).join('')}</select></label>
      <button class="btn ghost small" type="submit">+ Propose a night</button></form>` : '';
  return `<section>${intro}
    ${locked ? playBanner(board, locked) : `<p class="lede">Propose a start time in the week of ${weekLabel(lockedWeek)}, then vote. Times show in Halifax and Vancouver, yours first.</p>`}
    ${slots.length ? `<div class="board" role="table" aria-label="Night votes">${head(board, 'Night')}${rows}</div>${open ? LEGEND : ''}` : '<p class="lede">No nights yet. Be the first to propose one.</p>'}
    <div class="board-foot"><div class="waiting-on">${open && slots.length ? footLine(board, slots) : ''}</div>${propose}</div>
  </section>`;
}
