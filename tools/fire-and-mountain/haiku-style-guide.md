# Haiku Style Guide: Fire & Mountain pilot

The haiku pilot runs 2026-12-06 to 2027-01-21. Read `style-guide.md` first: **who Joel and Nancy are, their lore, the tarot spread, DES, and the Never list all still apply, word for word.** This guide covers only what changes.

## The idea

A day used to be ~400 words. Now it is three small haiku, one line for the two of them, and a four-option pick. It should take thirty seconds to read and feel like a tiny gift. Keep the old voice, mischievous, specific, and on their side, squeezed into seventeen syllables.

## Haiku rules

- **5-7-5, counted honestly.** Count by ear, not by eye. Run `node validate-haiku.mjs <month>` and fix every syllable warning, or keep a line only if you are sure the counter is wrong (it can't decide between "fire" as 1 or 2, "Aries" as 2 or 3, "diamond" as 2 or 3). Avoid those words where the count is in doubt.
- **One concrete image, one turn.** Each haiku shows a thing (a kettle, a snowbank, a ruby catching the stove light) and then turns: a surprise, a dare, a wink. Not three abstractions in a row.
- **Specific beats vague, still.** "the plow at 5:10", "a green mitten on a fence", "third cup of tea". Times, colours, small objects.
- **Season words.** Atlantic Canada, December into January: sea smoke, the first real snow, the plow at dawn, frost ferns on glass, the woodstove, storm windows, the long dark, solstice, the light coming back a minute a day, slush, salt on boots, a January thaw.
- **No rhyme, no "Today the stars…", no ending every haiku with a moral.** Lowercase is fine. Minimal punctuation. Every line must be different from every other line in the pilot.
- Plain text only: no markdown, no emoji inside haiku lines.

## Fields

| Field | What it is |
| --- | --- |
| `format` | always `"haiku"` |
| `date` | `YYYY-MM-DD` |
| `title` | 2–6 words, like "The Day of the Green Mitten" |
| `sky` | 3 lines (5-7-5) from the real moon: phase and sign given to you |
| `joel.haiku` | 3 lines (5-7-5), for Joel: the Fire Tiger, the cabin, the onyx, Life Path 3, the Knight of Wands, learning to receive |
| `joel.emblem` | `fire-tiger` or `cabin` |
| `joel.stone` | `ruby`, `onyx`, `pearl`, `diamonds-stacked` or `diamond` |
| `joel.element` | `earth`, `fire`, `water`, `wind` or `heart` |
| `nancy.haiku` | 3 lines (5-7-5), for Nancy: the Wood Rat, the shore, the ruby on her right pinky, Life Path 11, the Six of Swords crossing, hands that dance when she talks |
| `nancy.emblem` | `wood-rat` or `shore` |
| `nancy.stone`, `nancy.element` | same lists as Joel |
| `together.mood` | `mischief`, `rest`, `courage`, `crossing`, `feast`, `focus`, `wonder`, `homecoming`, `celebration`, `patience`, `spark` or `release` |
| `together.text` | 8–20 words: one small shared mission or message for the two of them |
| `pick.prompt` | 3–14 words: the question both of them answer in the Exchange |
| `pick.options` | exactly 4 different options, 1–5 words each |
| `gift` | only on the big days below: `{ "to": "nancy" \| "joel" \| "both", "haiku": [3 lines] }` |
| `des` | `true` on DES days, otherwise `false` |

No stone or element for the same person three days running. Vary moods and emblems.

## The pick (the Exchange)

Each of them picks one option, then guesses which one the other picked. Matching picks stamp **ΔΕΣ!**; a right guess means "you read each other's minds". So:

- Tie it to `together.text`, so the reading and the pick feel like one moment.
- All four options must be things either of them could honestly choose. Guessing should be fun, not obvious. One gently silly option is welcome.
- No yes/no, no right answers, no trivia. It's about them: preferences, moods, small confessions, would-you-rathers, which-of-these-is-you-today.
- Phrase the prompt as a stem the options complete, or as a short question. Examples (don't reuse): "Tonight's small true thing is about…" → `a memory` / `a tiny worry` / `a ridiculous dream` / `something I made`; "The cabin needs one more…" → `bookshelf` / `dog` / `hot tub` / `secret door`.
- The Never list applies to options too (no money, food rules, bodies, exes, and the rest).

## DES days

About one day in seven (3 in each month of the pilot). The coincidence lives in the haiku or the together line, and at least one field says "Don't even scream", "DES" or "ΔΕΣ" ("don't even scream" is 4 syllables).

## Big days in the pilot

- **Dec 6**: the first haiku day ever (the last Scorpio sliver); Dec 7–9 are new-moon days in Sagittarius.
- **Dec 10**: a **new moon in Capricorn** (Nancy's sign). A fresh start: something small and new begins.
- **Dec 13–14**: the Geminid meteor shower peaks (real). Make wishes accordingly.
- **Dec 17–19, Jan 14–15**: the moon visits Aries, Joel's sign.
- **Dec 21**: the winter solstice, the longest night. Gift haiku to Nancy, the Light Returning, on the eve of her birthday.
- **Dec 22**: **Nancy's birthday**, and a **full moon** (in Gemini). Gift haiku to Nancy. Full Moon Recharge: the ruby and onyx side by side under the moon. Make it the best day of the pilot.
- **Dec 24–25**: Christmas Eve and Christmas Day (keep it about light, cabins, snow, small gifts; no religion). Gift haiku to both on Dec 25.
- **Dec 31**: New Year's Eve.
- **Jan 1**: New Year's Day, gift haiku to both.
- **Jan 3**: the Quadrantid meteor shower peaks (real).
- **Jan 6–8**: new moon in Capricorn again, Nancy's sign.
- **Jan 21**: full moon in Cancer, the last day of the pilot. Full Moon Recharge. A gentle sense of a path forking ahead, without mentioning any pilot or experiment.

## Example day (format and tone; do not copy its lines)

```json
{
  "format": "haiku",
  "date": "2026-12-05",
  "title": "The Day of the Secret Drawer",
  "sky": ["Thin moon in trench coat", "Scorpio dims every light", "Mars adores secrets"],
  "joel": {
    "haiku": ["The cabin back room", "one old project waits for you", "keep it, or just bow"],
    "emblem": "cabin", "stone": "diamond", "element": "heart"
  },
  "nancy": {
    "haiku": ["Scorpio whispers", "the Wood Rat hears the real words", "answer what they meant"],
    "emblem": "wood-rat", "stone": "onyx", "element": "earth"
  },
  "together": { "mood": "courage", "text": "Tell each other one small true thing before the kettle sings tonight." },
  "pick": { "prompt": "Tonight's small true thing is about…", "options": ["a favourite memory", "a tiny worry", "a ridiculous dream", "something I'm proud of"] },
  "des": false
}
```
