// HTTP routing for the Party Up API (Lambda function URL, payload v2). Store and media are injected for tests.
import { randomUUID } from 'node:crypto';
import { shapeBoard, signFiles } from './board.mjs';
import { fail, parseBody, respond } from './http.mjs';
import {
  DM, MAX_UPLOAD_BYTES, PLAYERS, halifaxDate, heroPatch, inWeek, personForKey, uploadExtension, validateConfig,
  validateHeroUpdate, validateSlotProposal, validateVote, validateWeekProposal,
} from './core.mjs';

export function createHandler({ store, media, hashes, now = () => new Date() }) {
  const config = async () => (await store.get('CONFIG')) ?? {};
  const board = async (person) => respond(200, await signFiles(shapeBoard(await store.board(), person), media));

  async function vote(person, body) {
    const error = validateVote(body);
    if (error) return fail(400, error);
    const { lockedWeek, lockedSlot } = await config();
    if (body.kind === 'week' && lockedWeek) return fail(409, 'the week is already locked');
    if (body.kind === 'slot') {
      if (!lockedWeek || lockedSlot) return fail(409, 'night voting is not open');
      const slot = await store.get(`SLOT#${body.id}`);
      if (!slot) return fail(404, 'no such slot');
      if (!inWeek(new Date(slot.startUtc), lockedWeek)) return fail(409, 'that night belongs to another week');
    }
    const prefix = body.kind === 'week' ? 'WEEK#' : 'SLOT#';
    const updated = await store.setVote(`${prefix}${body.id}`, person, body.value);
    if (!updated) return fail(404, `no such ${body.kind}`);
    return board(person);
  }

  async function proposeWeek(person, body, { lockedWeek }) {
    if (lockedWeek) return fail(409, 'the week is already locked');
    const error = validateWeekProposal(body.start, halifaxDate(now()));
    if (error) return fail(400, error);
    const created = await store.create(`WEEK#${body.start}`, { start: body.start, proposedBy: person, votes: { [person]: 'yes' } });
    return created ? board(person) : fail(409, 'that week is already on the board');
  }

  async function proposeSlot(person, body, { lockedWeek, lockedSlot }) {
    if (!lockedWeek || lockedSlot) return fail(409, 'night proposals are not open');
    const error = validateSlotProposal(body, lockedWeek);
    if (error) return fail(400, error);
    const startUtc = new Date(body.startUtc).toISOString();
    const created = await store.create(`SLOT#${startUtc}`, { startUtc, hours: body.hours, proposedBy: person, votes: { [person]: 'yes' } });
    return created ? board(person) : fail(409, 'that time is already on the board');
  }

  async function propose(person, body) {
    if (body.kind === 'week') return proposeWeek(person, body, await config());
    if (body.kind === 'slot') return proposeSlot(person, body, await config());
    return fail(400, 'kind must be week or slot');
  }

  async function hero(person, body) {
    const error = validateHeroUpdate(body, person);
    if (error) return fail(400, error);
    const sk = `HERO#${person}`;
    const existing = (await store.get(sk)) ?? {};
    if (existing.steps?.joelConfirmed) return fail(409, 'Joel has signed this hero off; ask him to undo it to make changes');
    const { steps, ...fields } = heroPatch(existing, body, now());
    if (body.steps) await store.setSteps(sk, body.steps);
    await store.merge(sk, fields);
    return board(person);
  }

  async function upload(person, body) {
    if (!PLAYERS.includes(person)) return fail(403, 'only players send hero files');
    const extension = uploadExtension(body.contentType);
    if (!extension) return fail(400, 'files must be images or PDFs');
    const key = `alt/${person}/${randomUUID()}.${extension}`;
    const form = await media.presignPost({ key, contentType: body.contentType, maxBytes: MAX_UPLOAD_BYTES });
    return respond(200, { key, ...form });
  }

  async function setConfig(person, body) {
    const error = validateConfig(body);
    if (error) return fail(400, error);
    const fields = {};
    if (body.heroesDue !== undefined) fields.heroesDue = new Date(body.heroesDue).toISOString();
    if (body.prepDays !== undefined) fields.prepDays = body.prepDays;
    await store.merge('CONFIG', fields);
    return board(person);
  }

  async function lock(person, { kind, id }) {
    const { lockedWeek } = await config();
    if (kind === 'week') {
      if (id !== null && !(await store.get(`WEEK#${id}`))) return fail(404, 'no such week');
      await store.merge('CONFIG', { lockedWeek: id, lockedSlot: null });
    } else if (kind === 'slot') {
      if (!lockedWeek) return fail(409, 'lock a week first');
      if (id !== null) {
        const slot = await store.get(`SLOT#${id}`);
        if (!slot) return fail(404, 'no such night');
        if (!inWeek(new Date(slot.startUtc), lockedWeek)) return fail(409, 'that night belongs to another week');
      }
      await store.merge('CONFIG', { lockedSlot: id });
    } else return fail(400, 'kind must be week or slot');
    return board(person);
  }

  async function confirm(person, { person: player, confirmed }) {
    if (!PLAYERS.includes(player) || typeof confirmed !== 'boolean') return fail(400, 'person must be a player and confirmed true or false');
    const sk = `HERO#${player}`;
    await store.setSteps(sk, { joelConfirmed: confirmed });
    await store.merge(sk, { updatedAt: now().toISOString() });
    return board(person);
  }

  const routes = {
    'GET /board': { run: (person) => board(person) },
    'PUT /vote': { run: vote },
    'POST /propose': { run: propose },
    'PUT /hero': { run: hero },
    'POST /upload': { run: upload },
    'PUT /config': { run: setConfig, dmOnly: true },
    'POST /lock': { run: lock, dmOnly: true },
    'PUT /confirm': { run: confirm, dmOnly: true },
  };

  return async function handler(event) {
    const header = event.headers?.authorization ?? '';
    const person = personForKey(header.startsWith('Bearer ') ? header.slice(7) : '', hashes);
    if (!person) return fail(401, 'unknown key');
    const route = routes[`${event.requestContext?.http?.method} ${event.rawPath ?? '/'}`];
    if (!route) return fail(404, 'not found');
    if (route.dmOnly && person !== DM) return fail(403, 'DM only');
    const body = parseBody(event);
    if (body === null) return fail(400, 'body must be a JSON object');
    return route.run(person, body);
  };
}
