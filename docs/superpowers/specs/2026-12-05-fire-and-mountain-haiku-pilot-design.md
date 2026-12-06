# Fire & Mountain: Haiku Pilot

**Date:** 2026-12-05
**Status:** Approved by Joel (brainstorm, 2026-12-05); Claude made the remaining calls under a "sane and fun, deploy it through" goal.

## Why

The long-form readings (~400 words a day) ask a lot of the reader, and the Exchange asks for writing, a photo or a voice memo every day. Joel and Nancy both forget to open the page. The pilot tries a lighter rhythm: a short reading, a two-tap daily move, and one opt-in push a day that carries the reading itself.

## Scope

A pilot from **2026-12-06 to 2027-01-21** (47 days; Joel moved the start up from Dec 10 to launch day, so Dec 6-9 were written as a lead-in to the Dec 10 new moon in Capricorn; it closes on a full moon, and Nancy's birthday on Dec 22 is a full moon). After it, Joel and Nancy decide whether to keep haiku (more months written the same way) or revert (delete the two haiku files and rebuild). The long-form days stay in the repo, untouched.

## 1. Reading: three haiku

Haiku days live in `tools/fire-and-mountain/haiku/YYYY-MM.json` and override the long-form day with the same date at build time. Each day file carries `format: "haiku"`; the page renders by format.

| Field | What it is |
| --- | --- |
| `format` | `"haiku"` |
| `date`, `title` (2-6 words), `des` | as before |
| `sky` | 3 lines, 5-7-5, from the day's real phase and moon sign |
| `joel`, `nancy` | `haiku` (3 lines, 5-7-5), `emblem`, `stone`, `element` (same vocab; no "why" lines) |
| `together` | `mood` (same vocab) and `text`, 8-20 words |
| `pick` | `prompt` (3-14 words) and exactly 4 `options` (1-5 words each), tied to the together line |
| `gift` (optional) | `{ to: "joel" | "nancy" | "both", haiku: [3 lines] }` for the big days: Dec 21, Dec 22, Dec 25, Jan 1 |

The style guide's lore, never-list, cultural-care rules, card rules (at most one card mention a day) and DES rules (about 1 day in 7) carry over. `lib/haiku.mjs` validates shape, vocab, never-list, DES and repeats, and uses the `syllable` package to **warn** (not fail) on lines that are not 5-7-5; every warned line is checked by hand.

## 2. Exchange: pick + guess

On a haiku day the Exchange prompt is `pick.prompt`. Each person taps one of the 4 options, then guesses which one the other picked. A short optional note (≤ 140 characters) hides behind "+ add a note". Lock-in needs both taps.

- API: `PUT /exchange` accepts `pick` and `guess` (integers 0-3, both or neither). An answer is non-empty if it has a pick, text, photo or audio.
- Match: when both answers have a pick, `match` means the picks are equal (ΔΕΣ! stamp); otherwise the old text rule applies.
- Reveal shows both picks, each guess marked right or wrong, and a one-line verdict ("You read each other's minds", etc.).
- Long-form days and the scrapbook keep working with text/photo/voice answers.

## 3. Push: one haiku a day, opt-in

- The 🔔 stays the opt-in. When it is on, a small time picker appears (7, 8, 9 am, noon, 6 pm, 8 pm; default 8 am Halifax).
- An EventBridge rule invokes the Lambda every 15 minutes with `{ "fmDaily": true }`. For each subscribed person whose chosen time has arrived (within the next 3 hours), it sends one notification: their own haiku as the body, or the day's title on long-form days. Once per person per day (`pushlog#<date>`, kind `daily`).
- The reactive nudges (your move, reveal ready, Bonus Round steps) are retired. That's at most one push per person per day.
- The build writes `exchange/daily.json` (each day's title and haiku lines) for the Lambda; `deploy.sh` packages it and creates the rule.
- Notification payloads are encrypted end to end by Web Push.

## 4. Rhythm config

`tools/fire-and-mountain/rhythm.json` holds date-ranged rules for which weekdays show the Bonus Round. The pilot rule is Saturday and Sunday only, 2026-12-06 to 2027-01-21; dates no rule covers keep the Bonus Round daily. Changing the rhythm means editing this file, rebuilding and redeploying. Hidden days are left out of both the day files and `exchange/games.json`; the game sources are untouched.

## 5. Page refresh

Haiku days get their own layout: the moon scene and real-moon overlay stay, the sky haiku sits centred beneath it, each person gets a slim haiku card (emblem banner, three lines that fade in one by one, small stone and element chips), and the together line sits on the mood image. `prefers-reduced-motion` turns the fade off. Long-form days render as before.

## Testing

- `node --test` units: haiku validation (shape, syllable warnings, repeats, DES), rhythm rules, build merge, pick validation and matching, guess verdicts, daily push selection and message (time window, once per day, no subscription, long-form fallback), push time route.
- Playwright against a local static server with the clock fixed on a haiku day: the reading renders, no console errors, 390 px and 1280 px screenshots.
- Live: the deployed page on a haiku-day clock, and a dry-run invoke of the daily job (`{ "fmDaily": true, "dryRun": true }`) that reports what it would send without sending. A real phone confirms delivery.

## Not in scope

Rewriting the rest of the year, new illustrations, per-kind push preferences, photo/voice on haiku days.
