// Lambda entry point: wires the handler to DynamoDB, S3 and Web Push using environment configuration, games.json
// and daily.json. Function URL requests go to the HTTP handler; the EventBridge tick ({ fmDaily: true }) runs the
// daily push. A function URL request always arrives wrapped in requestContext, so it can never pose as the tick.
import { existsSync, readFileSync } from 'node:fs';
import webpush from 'web-push';
import { createDaily } from './daily.mjs';
import { createHandler } from './handler.mjs';
import { createMedia } from './media.mjs';
import { createPush } from './push.mjs';
import { createStore } from './store.mjs';

const env = process.env;
const readPackaged = (name) => {
  const file = new URL(`../${name}`, import.meta.url);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
};

const store = createStore(env.TABLE);
const vapid = { publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE, subject: env.VAPID_SUBJECT };
const batch = { firstDay: env.FIRST_DAY, lastDay: env.LAST_DAY };
const push = createPush({ store, vapid, send: webpush.sendNotification.bind(webpush) });

const http = createHandler({
  store,
  media: createMedia(env.BUCKET),
  hashes: { joel: env.KEY_HASH_JOEL, nancy: env.KEY_HASH_NANCY },
  batch,
  games: readPackaged('games.json'),
  push,
});
const runDaily = createDaily({ store, push, daily: readPackaged('daily.json'), batch });

export async function handler(event) {
  if (!event?.requestContext && event?.fmDaily === true) return runDaily({ dryRun: event.dryRun === true });
  return http(event);
}
