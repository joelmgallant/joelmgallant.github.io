# D&D Party Up: heroes + scheduling page (design)

**Date:** 2026-11-26
**Status:** Approved in brainstorming (mockup signed off), awaiting spec review
**Mockup:** `~/.local/share/dnd-tools/schedule-mockup/index.html` (local only; view-as switcher, fake data)
**Builds on:** the Fire & Mountain Exchange backend pattern (`tools/fire-and-mountain/exchange/`), and the `/dnd/` character pages

## 1. Goal

One page that gets Joel's D&D table (Robyn, Alex, Aileen; Joel is DM) ready for the next adventure:

1. **Heroes:** each player locks in a level 5 character, either on D&D Beyond (and joins the campaign), or by sending Joel anything (text, links, files) for him to convert. Due by a deadline that leaves Joel prep time.
2. **When:** pick a week by vote, then a night within it by vote, with every time shown in both Halifax and Vancouver.

Tone is an invitation, not a roll call: the page never singles out a player who is behind (section 6).

Out of scope: email/push notifications, chat-bot posts, a "nudge" button, pre-gen fallback for missed deadlines, more than these four people.

## 2. Decisions

| Topic | Decision |
| --- | --- |
| Where | `joelmgallant.com/dnd/party-up/#join=<key>`, `noindex`, beside the other `/dnd/` pages |
| Identity | Per-person secret link (Exchange pattern). 4 keys: `joel` (DM/admin), `robyn`, `alex`, `aileen`. Only SHA-256 hashes go to AWS |
| Backend | AWS personal account, `ca-central-1`, profile `personal`: Lambda function URL + DynamoDB + private S3 (alt-character uploads) |
| Style | One-Shot Riso from `dnd-tools/house-style.md`: cream paper `#F2EBD9`, black `#161616`, fresh inks fluorescent orange `#FF6C2F` + periwinkle `#7B6CD9` (not in the cast table), halftone, heavy printed frame, torn-letter title **PARTY UP** |
| Heroes deadline | **Thu 2026-12-03 23:59 America/Halifax**, editable by Joel |
| Prep window | **4 days** after the deadline, editable by Joel. Weeks starting inside deadline + prep are marked "too soon to prep" and can't lead |
| Missed deadline | Countdown flips to an "Overdue" stamp. Nothing automatic; Joel handles it case by case |
| Voting | Proposals + votes, two stages (week, then night). Votes: yes / if needed / can't |
| Campaign invite | `https://www.dndbeyond.com/campaigns/join/81593351863192733` |

## 3. Page content

### Header
Torn-letter **PARTY UP**. One kicker line, identical for every player: "Two things before the next adventure: *get our heroes to the table* and *pick a week*." Joel's view: "DM view. You can *sign off heroes* and *lock the week*."

### Job 1: Our heroes
- **Deadline banner:** countdown (whole days left, `floor`; "Overdue · N days late" after), "Heroes due Thu, Dec 3", the time in the viewer's zone first then the other zone, and the prep-window sentence. Joel's view adds a date picker and a prep-days number.
- **Readiness meter:** "N of 3 heroes locked in" (a hero counts once Joel signs off), diamond pips (filled = confirmed, halftone = in progress), and the line "Plenty of time. Ticks fill in as each hero lands."
- **Three cards** (portrait in a framed square, upbeat stamp, name, player + class line, step checklist, link tiles, actions).

| Player | Card | Steps | Links |
| --- | --- | --- | --- |
| Robyn | Agatha, Dwarf Life Cleric 5, collage portrait | On DDB ✓ · In the campaign ✓ · Robyn confirms she's up to date · Joel signs off | Tile → `/dnd/agatha/`; text link → DDB sheet `characters/166580058` |
| Alex | "New hero · level 5", riso d20 placeholder, stamp "New hero" | Pick a route · Built on DDB or sent to Joel · Joel signs off | Tiles → `/dnd/` and `/dnd/arcane-trio/` |
| Aileen | Pobbly Wobbles, Gnome Druid 5, collage portrait | On DDB ✓ · Join the campaign · Joel signs off | Tile → `/dnd/druid-1-to-5/`; text link → DDB sheet `characters/173402551` (assumed Pobbly; confirm) |

Link tiles are mini strips in each target page's own paper, ink and type (recipe card, field notes, star chart, shelf), with a thumbnail.

**Actions, own card only:**
- Robyn: "Yep, Agatha's up to date" (sets `playerConfirmed`).
- Alex: "Build on D&D Beyond" (opens the builder; sets `route: ddb`) or "Send Joel something" (opens the alt form; sets `route: alt`). When he finishes on DDB he pastes his sheet link (marks "built").
- Aileen: "Join the campaign" (opens the invite; she then ticks "I've joined").
- Joel (any card): "Mark confirmed" / "Undo".

Other viewers see a quiet status line instead ("On the table already. A quick once-over to go." / "A new face for the party." / "Sheet's built. Joining the campaign next."). These lines are derived from step state, never hand-written about a person.

**Alt form ("Send Joel something"):** textarea (≤ 5,000 chars), up to 5 links, up to 5 files (images, PDF; ≤ 10 MB each). Re-sendable until Joel confirms; each send replaces the previous. Joel's view lists submissions with presigned download links.

### Job 2, stage 1: Pick the week
Board: one row per week (title, date range), a column per person, an "In" column (`N/4` who can make it, `M yes`). The viewer's own cells are buttons cycling yes → if needed → can't. The leader (most can-make-it, then most yes, among weeks not too soon) gets a "front-runner" flag. Weeks inside the prep window get diagonal hatching and a "too soon to prep" flag. "+ Propose a week" adds a row (any Monday-start week). Joel's view adds "Lock" per row; locking opens stage 2 and shows the locked week stamped.

Seed weeks: Dec 14, Dec 21, Dec 28, Jan 4, Jan 11. With the default deadline and prep window, Dec 14 is the earliest week that can lead; earlier weeks aren't seeded, but a proposed one would show as too soon.

### Job 2, stage 2: Pick the night
Sealed ("Opens when the week's locked") until Joel locks a week. Then anyone proposes a day + start time inside that week (entered in their own zone; default length 4 h), with the same voting. Each slot shows "Sat, Dec 19 · 7:00 p.m. Halifax · 4:00 p.m. Vancouver", viewer's zone first. (BC stopped changing clocks on 2026-11-01 and stays on UTC-7, so the gap is 3 hours in winter and 4 in summer; all offsets come from the browser's tz data, never hardcoded.) Joel locks a slot → a "WE PLAY ON …" banner and an `.ics` download.

### Footer
"This link is yours. Don't forward it: it votes as you." Links: our table on D&D Beyond (`games/8159335`; confirm it's the table for the next adventure), character pages, 2024 PHB.

## 4. Backend

### Resources (created by `tools/dnd-party-up/deploy.sh`, `aws --profile personal --region ca-central-1`)

| Resource | Details |
| --- | --- |
| DynamoDB `dnd-party-up` | On-demand. `pk` (S) + `sk` (S). Everything lives under `pk = "BOARD"` so one Query returns the board |
| S3 `dnd-party-up-files-<suffix>` | Private, Block Public Access, SSE-S3. CORS `POST` from `https://joelmgallant.com`. Keys `alt/<person>/<uuid>.<ext>` |
| Lambda `dnd-party-up` | Node 22, ESM, 256 MB, 10 s, reserved concurrency 5. Function URL, auth NONE (key auth in app), CORS origin `https://joelmgallant.com` |
| IAM role `dnd-party-up-role` | DynamoDB Query/GetItem/PutItem/UpdateItem on the table; S3 PutObject/GetObject on the bucket; basic logs |
| Env | `TABLE`, `BUCKET`, `KEY_HASH_JOEL`, `KEY_HASH_ROBYN`, `KEY_HASH_ALEX`, `KEY_HASH_AILEEN` |

### Items (`pk = "BOARD"`)

| `sk` | Fields |
| --- | --- |
| `CONFIG` | `heroesDue` (ISO UTC), `prepDays`, `lockedWeek?`, `lockedSlot?` |
| `HERO#<person>` | `characterName`, `classLine`, `sheetUrl?`, `route` (`ddb`/`alt`/null), `steps` `{ built, joined, playerConfirmed, joelConfirmed }`, `alt?` `{ text, links[], files[] }`, `updatedAt` |
| `WEEK#<yyyy-mm-dd>` | `start`, `proposedBy`, `votes` `{ person: "yes"|"maybe"|"no" }` |
| `SLOT#<isoUtc>` | `startUtc`, `hours`, `proposedBy`, `votes` |

### API (every request: `Authorization: Bearer <key>`; unknown key → 401)

| Route | Who | Behaviour |
| --- | --- | --- |
| `GET /board` | all | Whole board + `me`. Alt files appear as 5-min presigned GET URLs for Joel only |
| `PUT /vote` | players + Joel | `{ kind: week|slot, id, value }`; voter is always `me`. 409 if that stage is locked |
| `POST /propose` | all | `{ kind: week, start }` (Monday, not in the past) or `{ kind: slot, startUtc, hours }` (inside the locked week). 409 on duplicate |
| `PUT /hero` | self | Own steps (`built`, `joined`, `playerConfirmed`), `route`, `sheetUrl`, `alt` text/links/file keys. Can't set `joelConfirmed` |
| `POST /upload` | self | `{ contentType }` → presigned POST for `alt/<me>/…`, ≤ 10 MB, image/* or application/pdf |
| `PUT /config` | Joel | `heroesDue`, `prepDays` |
| `POST /lock` | Joel | `{ kind: week|slot, id }` or `{ kind, id: null }` to unlock |
| `PUT /confirm` | Joel | `{ person, confirmed }` |

### Keys
- `node keys.mjs <person>` prints `{ person, hash, link }`; link is `https://joelmgallant.com/dnd/party-up/#join=<key>`.
- Plain links saved as `~/.secrets/tokens/dnd-party-up-<person>-link`, then `secretsync push`.
- Joel sends each player **their own** link individually (a link votes as its owner).

## 5. Page modules (`static/dnd/party-up/`)

| File | Responsibility |
| --- | --- |
| `index.html` | Markup skeleton, fonts, `noindex` |
| `party.css` | Riso styling (tokens on `:root`) |
| `party-core.mjs` | Pure: parse `#join=`, tallies, leader, `tooSoonToPrep`, readiness, days-left, zone formatting (`Intl`, real offsets incl. DST), Halifax-date → UTC for the deadline picker, status lines from step state, `.ics` text |
| `party-api.mjs` | Fetch wrapper for the routes; uploads via presigned POST. The function URL lives in one constant |
| `party-ui.mjs` | Rendering + events |
| `img/` | Shared with `/dnd/img/` (see section 7) |

The key moves from the URL hash into `localStorage` on first load (wrapped in try/catch; falls back to the hash).

## 6. No-callout rules (hard requirements)

- Headline and kicker are identical for all players and name nobody.
- Nudges, due dates and to-dos render only on the viewer's own card.
- Another person's missing vote renders as a faint dot, never "?" or "waiting".
- Head counts ("3 of 4 have voted") appear only in Joel's view.
- Stamps are upbeat ("Nearly there", "New hero").

## 7. Character page art (ships with this work)

Approved in the mockup (`~/.local/share/dnd-tools/schedule-mockup/pages/`, patch script `tools/art.py`):

- Images to `static/dnd/img/`: `agatha.jpg`, `pobbly-wobbles.jpg` (720 px), `agatha-thumb.jpg`, `pobbly-wobbles-thumb.jpg` (200 px), from `dnd-tools/<name>/collage/*-large.jpg` / `*-small.jpg`.
- `/dnd/agatha/`: taped snapshot beside the title, caption "Agatha. Ladle not to scale."
- `/dnd/druid-1-to-5/`: pinned specimen plate, caption "*Fig. 1.* Pobbly Wobbles, gnome druid. Observed at our table, hedgehog included."
- `/dnd/arcane-trio/`: hand-drawn SVG constellations (The Flame, The Eye, The Hat) under the title and beside each class heading.
- `/dnd/`: a thumbnail per strip. (Party Up is not listed on the shelf; players reach it through their personal links.)

This makes the two portraits public (the pages are `noindex`, but reachable by URL).

## 8. Testing

- `static/dnd/party-up/party-core.test.mjs` (`node --test`): tallies, leader skips too-soon weeks, prep window boundary (a week starting exactly at deadline + prep is allowed), days-left floor/overdue, Halifax↔Vancouver formatting across the DST change, deadline picker → UTC, status lines, `.ics`.
- `tools/dnd-party-up/test/handler.test.mjs`: fake store; 401 on bad key; voter is always `me`; players can't confirm or lock; 409 on locked stage; upload key confined to `alt/<me>/`.
- `tools/dnd-party-up/smoke.mjs` against the deployed URL with Joel's key (read-only `GET /board`).
- Headless Chrome screenshots of each view at 1280 and 390 px (device emulation, not `--window-size` below 500).

## 9. Rollout

1. Backend + page built, tests green, deployed, smoke passes.
2. Seed `CONFIG`, `HERO#*` (current states from section 3), and weeks.
3. Character page art on the `/dnd/` pages, push `trunk`, verify live.
4. Joel sends each player their link.
