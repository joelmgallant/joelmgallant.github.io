# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project overview

Personal site for Joel Gallant at **joelmgallant.com**, hosted on GitHub Pages and built with Hugo. There is no theme: every layout is in `layouts/`.

The site has two public halves and a set of unlisted pages:

- `/` is the professional landing page. Its copy is in `data/landing.toml`.
- `/play/` is the playground: links to the music map and the blog, the physics ball, and project cards. The cards are in `data/projects.toml`.
- `/posts/` is the blog.
- Unlisted pages live under `static/` (`dnd`, `fire-and-mountain`, `doom`, `folk-tastes`, `emoji`) and `/telos/`. They are built for specific people. Never link to them from `/`, `/play/` or `/posts/`.

## Commands

```bash
hugo server                                   # dev server on http://localhost:1313
hugo --minify --panicOnWarning -d public      # production build; must exit 0
node tools/site/check-site.mjs public         # URL baseline and unlisted-link check
node --test tools/site/test/*.test.mjs                  # site tooling and ball tests
```

Hugo is **0.172.4 extended** locally and in CI (`HUGO_VERSION` in `.github/workflows/hugo.yml`). Keep the two in step.

## Structure

- `layouts/_default/baseof.html`: head, meta, nav, footer, PostHog. Blocks: `head`, `main`, `scripts`.
- `layouts/index.html`: landing page, rendered from `data/landing.toml`.
- `layouts/play/list.html`: playground. `layouts/partials/projects.html` renders the project cards and fails the build when a card in `data/projects.toml` breaks a rule (see that file's header).
- `layouts/posts/`: blog list and post. `layouts/shortcodes/joel.html` and `robot.html` are the two callouts used in posts.
- `layouts/telos/list.html`: standalone document; does not use `baseof.html`.
- `assets/css/site.css`: variables, base, nav, landing. `blog.css` loads only on blog pages; `play.css` and `projects.css` only on `/play/`.
- `assets/js/ball/`: the physics ball, bundled by Hugo `js.Build` for `/play/` only.
  - `physics.mjs`: pure movement and collision functions (tested).
  - `obstacles.mjs`: scans the arena DOM for rectangles to bounce off. Mark an element `data-ball-solid` to make it one block.
  - `render.mjs`: canvas drawing.
  - `stats.mjs`: counters (localStorage plus `https://api.joelmgallant.com/ball-stats`) and PostHog events (tested).
  - `main.mjs`: wiring and the animation loop.
- `tools/site/`: `check-site.mjs`, its tests, and `baseline-urls.txt` (URLs that must keep existing).

## Rules

- Copy on the landing page: no "for hire" or "available" wording; consulting clients are described, never named.
- Colours and type are CSS custom properties at the top of `assets/css/site.css`. System font stacks only; no web fonts or icon fonts.
- Links within the site are root-relative. There is no `<base>` tag.
- Project cards link only to repositories under `https://github.com/joelmgallant/`. Pictures go in `assets/images/projects/`; a card with no picture yet uses a `standin`.
- Keep source files under 200 lines (`layouts/telos/list.html` is the one exception).
- Do not rename the PostHog events `ball_nudged`, `ball_left_socket` and `ball_returned_to_socket`: the counter API in `lambda/ball-stats` counts them.
- `static/music` is public and linked from `/play/`; everything else under `static/` except `images`, `favicon.svg` and the CV is unlisted.

## Deployment

- Branch `trunk` deploys to GitHub Pages on push via `.github/workflows/hugo.yml`. Work on a branch.
- The custom domain is set in the repository's GitHub Pages settings; the root `CNAME` file is not part of the built artifact.
