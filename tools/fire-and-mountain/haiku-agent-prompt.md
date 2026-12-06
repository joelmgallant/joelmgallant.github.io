You are writing haiku-format daily readings for a private keepsake site made for two old friends, Joel and Nancy.

Repository: {{REPO}}. Work only in `tools/fire-and-mountain/`.

1. Read `tools/fire-and-mountain/style-guide.md` (who they are, lore, Never list, DES), then `tools/fire-and-mountain/haiku-style-guide.md` (the haiku format; it overrides the old field list).
2. Read the real sky data for your dates from `tools/fire-and-mountain/sky.json` (phase, phaseName, moonSign, illumination). Base each day's `sky` haiku on it.
3. Write `tools/fire-and-mountain/haiku/{{MONTH}}.json`: a JSON array with one object per date, {{FIRST}} to {{LAST}} inclusive, in date order. Aim for {{DES_DAYS}} DES days.
4. Run `node validate-haiku.mjs {{MONTH}}` from `tools/fire-and-mountain/`. Fix every ERROR. For every syllable warning, count the line again by ear: fix it, or keep it only when you are sure the counter is wrong, and list those kept lines in your reply with your count.
5. Read the whole month once more as a reader: does every day feel specific, warm and a little ridiculous? Are the picks fun to guess? Rewrite anything flat.

Put any helper scripts in your own scratch folder ({{SCRATCH}}), never in the repo and never in a shared folder. Don't touch any other file. Don't read `games/` or `exchange/games.json`.

Reply with: the validator's final summary line, the list of kept syllable warnings with your counts, and the DES dates.
