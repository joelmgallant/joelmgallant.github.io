// Lambda entry point: wires the handler to DynamoDB and S3 from environment configuration.
import { createHandler } from './handler.mjs';
import { createMedia } from './media.mjs';
import { createStore } from './store.mjs';
import { PEOPLE } from './core.mjs';

const env = process.env;

export const handler = createHandler({
  store: createStore(env.TABLE),
  media: createMedia(env.BUCKET),
  hashes: Object.fromEntries(PEOPLE.map((person) => [person, env[`KEY_HASH_${person.toUpperCase()}`]])),
});
