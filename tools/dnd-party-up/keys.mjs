// Creates a person's private link in ~/.secrets/tokens/dnd-party-up-<person>-link (mode 600) and prints only its hash.
// The key itself never reaches stdout. Refuses to replace an existing link unless --reissue is passed.
// Usage: node keys.mjs <person> [--reissue]      then run `secretsync push` (needs a TTY)
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PEOPLE, hashKey } from './src/core.mjs';

const PAGE_URL = 'https://joelmgallant.com/dnd/party-up/';
const linkPath = (person) => join(homedir(), '.secrets', 'tokens', `dnd-party-up-${person}-link`);

const [person, flag] = process.argv.slice(2);
if (!PEOPLE.includes(person)) { console.error(`usage: node keys.mjs ${PEOPLE.join('|')} [--reissue]`); process.exit(2); }
const path = linkPath(person);
if (existsSync(path) && flag !== '--reissue') { console.error(`${path} exists; pass --reissue to replace it`); process.exit(1); }
const key = randomBytes(32).toString('base64url');
writeFileSync(path, `${PAGE_URL}#join=${key}\n`, { mode: 0o600 });
console.log(JSON.stringify({ person, hash: hashKey(key), saved: path }));
