# Site refresh: professional landing page and playground

Date: 2026-12-30
Branch: `site-refresh`

## Goal

Split joelmgallant.com into two clearly separate halves:

- a tight professional landing page at `/`
- a playground at `/play/` that links the personal projects meant for the public

The current homepage is a single glass card from the `awesome-identity` theme with a
typewriter title, a stats row, 30 rotating resume lines and the physics ball. Its
message is mixed (the meta description says "CTO at Swarmio, sovereign AI"; the card
says "Generalist Technologist") and none of the personal projects are reachable from it.

## Positioning

The landing page is about Joel as a generalist who builds software and leads teams.

- Swarmio is stated plainly as the current full-time role. Sovereign AI for telecom
  operators is described as what Swarmio does, not as Joel's whole identity.
- Consulting is stated as a fact about how Joel works: hands-on design, build and
  delivery for a small number of clients.
- Tone rule: no "for hire", "available", "open to opportunities" or "fractional CTO"
  wording. Contact wording stays neutral ("Get in touch").
- Consulting work is described and never named. No client names, logos or links.

## Pages and URLs

| URL | Content | Change |
|---|---|---|
| `/` | Professional landing page | Rebuilt |
| `/play/` | Playground | New |
| `/posts/`, `/posts/<slug>/` | Blog list and posts | Same URLs, restyled |
| `/music/` | Music map | Untouched; linked from the playground |
| `/dnd/…`, `/fire-and-mountain/`, `/doom/`, `/folk-tastes/`, `/telos/`, `/emoji/…` | Unlisted pages | Untouched; not linked from anywhere |
| `/resume-joelmgallant.pdf` | CV | Untouched; linked from the landing page |

No existing URL changes or stops resolving.

A shared nav appears on the landing page, the playground, the post list and posts:
site name (links to `/`), then `work` (`/`), `writing` (`/posts/`), `play` (`/play/`).

## Landing page (`/`)

Sections, top to bottom:

1. **Nav.**
2. **Headline.** One line making the generalist claim, with a small portrait beside it.
3. **Now.** CTO at Swarmio, one sentence on what Swarmio builds.
4. **Also.** One or two sentences on consulting work.
5. **Selected work.** A grid of four cells, each a short title and one descriptive line:
   - sovereign AI delivery platform for telecom operators (current)
   - construction-management platform: invoicing, billing rules, accounting sync (consulting)
   - care-monitoring platform: mobile app, web admin, watch device (consulting)
   - regulated real-money sportsbook platforms (earlier)
6. **Before.** The earlier career arc in three or four lines: voice recognition,
   Kinect and Wii R&D, Kaplan K12 software, A&E and National Geographic products.
7. **Contact.** Get in touch (email), LinkedIn, GitHub. The CV is a quieter text link.
8. **Door.** A small `play/` line with the pink dot, linking to `/play/`.
9. **Footer.** Copyright line.

Removed: the stats row, the typewriter effect, the rotating lines, the gradient
background and glass card, the Instagram link, and the physics ball (it moves to the
playground).

Final copy is drafted during implementation and reviewed by Joel before merge. The
copy lives in `data/landing.toml` (headline, now, also, work cells, before lines) so it
can be edited without touching templates.

`params.meta.description` and `params.meta.keywords` in `config.toml` are rewritten to
match the generalist positioning.

## Playground (`/play/`)

- Heading and one-line intro.
- Three tiles, each with its own colour treatment and a small ambient animation:
  - **What I listen to** links to `/music/`.
  - **Writing** shows the two most recent published post titles (from Hugo) and links
    to `/posts/`.
  - **The ball** shows the live nudge and return counters.
- The physics ball roams the full page area and collides with the tiles and text,
  using the existing physics behaviour (nudge, phase-through at speed, homing, dock,
  particles) and the existing counter API at `https://api.joelmgallant.com/ball-stats`.
  PostHog events keep their current names (`ball_nudged`, `ball_left_socket`,
  `ball_returned_to_socket`).
- With `prefers-reduced-motion: reduce`, tile animations are off and the ball stays
  docked and does not respond to nudges. The counters still display.

Draft posts stay drafts; "The Ball Knows" is not published by this work.

## Visual system

Dark technical, as chosen from the mockups in `.superpowers/brainstorm/`.

- Background near-black (`#0e1014`), raised surfaces `#13161c`, borders `#252a34`.
- Text `#d7dbe3`, muted `#9aa2b1` / `#6c7484`, headings white.
- Single accent on the landing page and blog: the ball's pink, `#e73c7e`.
- Playground tiles add their own colours (teal for music, violet for writing, pink for
  the ball) on the same dark base.
- Type: system sans stack for body and headings; system monospace stack for nav,
  labels and small metadata. No web-font requests.
- Icons: a few inline SVGs. Font Awesome is removed.
- All colours and type sizes are CSS custom properties in one stylesheet.
- Layout is a single centred column (max about 720px) that works from 360px wide up.

## Build structure

Hugo stays. The `awesome-identity` theme is removed (`themes/` directory and the
`theme` line in `config.toml`); every layout is owned by the site.

```
layouts/
  _default/baseof.html      head, meta, nav, footer, PostHog; blocks: head, main, scripts
  index.html                landing page
  play/list.html            playground  (content/play/_index.md)
  posts/list.html           post list, restyled
  posts/single.html         post, restyled
  partials/nav.html
  partials/footer.html
  partials/icon.html        inline SVG icons by name
  shortcodes/joel.html      unchanged behaviour, restyled
  shortcodes/robot.html     unchanged behaviour, restyled
  telos/list.html           untouched
assets/
  css/site.css              variables, base, nav, landing, posts
  css/play.css              playground tiles and motion
  js/ball/physics.js        state, movement, collisions (pure functions over state)
  js/ball/obstacles.js      DOM scan that builds obstacle rects and circles
  js/ball/render.js         canvas drawing: ball, socket, particles
  js/ball/stats.js          local counters, API fetch, counter display, PostHog capture
  js/ball/main.js           wiring: canvas, events, animation loop, reduced motion
data/landing.toml           landing page copy
content/play/_index.md
```

- CSS and JS are processed with Hugo Pipes (minify, fingerprint). The ball modules are
  bundled with `js.Build` into one file loaded only on `/play/`.
- Each ball module stays under 200 lines; the current code is roughly 760 lines in one
  inline script and is moved, not rewritten. Behaviour changes are limited to the
  obstacle scan targeting the playground's elements and the reduced-motion switch.
- `telos/list.html` is a standalone HTML document that does not use `baseof.html`, so
  the new base layout does not affect it.
- The theme ships four images under `themes/awesome-identity/static/images/` that are
  currently served at `/images/…`. They move to `static/images/` so those URLs keep
  resolving after the theme is removed.
- `baseof.html` currently links `/favicon-32x32.png`, `/favicon-16x16.png`,
  `/apple-touch-icon.png` and `/manifest.json`, all of which return 404 on the live
  site. Those links are replaced by one SVG favicon (the pink dot) at
  `static/favicon.svg`.
- PostHog initialisation and `.github/workflows/hugo.yml` are unchanged.
- `CLAUDE.md` is rewritten to describe the new structure and the real CI Hugo version
  (0.155.3).

## Verification

- `hugo --minify` completes without errors or warnings on Hugo 0.155.3 (the CI version)
  and on the local Homebrew version.
- A URL check over the built `public/` directory confirms every URL in the table above
  exists, compared against a list captured from a build of `trunk` before the change.
- No built page under `/`, `/play/` or `/posts/` links to an unlisted page.
- Browser check at 390px and 1280px wide of `/`, `/play/`, `/posts/` and one post: no
  horizontal scroll, nav works, contact links correct.
- On `/play/`: nudging the ball starts it, it collides with tiles, it docks, the
  counters fetch and increment, and PostHog receives the three events.
- With reduced motion emulated: no tile animation, ball stays docked.
- `/telos/` and one unlisted static page render the same as on `trunk`.

All work stays on `site-refresh`. `trunk` deploys on push, so nothing merges until
Joel has reviewed the site locally.

## Out of scope

- Removing `nes.back/`, `org/`, `gifts/`, `.users_cache.json` and
  `.channels_cache.json`. These are deletions in a public repository and some may be
  live URLs; they get a separate review.
- Any change to the unlisted pages, the music map, the ball-stats Lambda, or analytics.
- New blog posts.
- Naming consulting clients.

## Amendments found while planning

These replace the matching statements above.

- **Hugo version.** The current site does not build on local Hugo 0.172.4: the theme
  needs libsass and `layouts/telos/list.html` calls `site.Data`, which newer Hugo
  removed. CI moves from 0.155.3 to 0.172.4 (one line in `.github/workflows/hugo.yml`)
  and telos changes one token (`site.Data` to `hugo.Data`), so local and CI builds
  match. The telos output is compared byte for byte against a build of `trunk`.
- **Taxonomy feeds.** `/categories/index.xml` and `/tags/index.xml` are empty feeds
  Hugo generates by default. Taxonomies are disabled, so these two URLs go away.
- **Theme images.** Three images move to `static/images/`, not four:
  `static/images/headshot.jpg` already exists and already overrides the theme's copy.
- **Ball modules** are `.mjs` files (`assets/js/ball/*.mjs`), matching the repo's other
  modules and letting `node:test` import them directly. Tests live in
  `tools/site/test/`.
- **No icon partial.** Contact links are text buttons, so `partials/icon.html` is not
  needed.
- **Blog styles** live in `assets/css/blog.css`, loaded only on blog pages.
- **Faint text colour** is `#7d8595` instead of `#6c7484`, to pass 4.5:1 contrast at
  small sizes.
- **Circle obstacles are dropped.** They existed only for the old portrait. The ball
  collides with rectangles; tiles are marked `data-ball-solid`.
- **Nudging uses `pointerdown`**, and a press that nudges the ball does not follow the
  link underneath it.
- **Counters show on page load** on the ball tile, instead of appearing only after the
  first nudge.
