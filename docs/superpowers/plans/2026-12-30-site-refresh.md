# Site Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single-card theme homepage with a dark professional landing page at `/` and a playground at `/play/` where the physics ball lives, without changing any existing URL.

**Architecture:** Hugo stays; the vendored `awesome-identity` theme is removed and the site owns one base layout, one stylesheet and four page templates. Landing copy lives in a data file. The ball's inline script is split into small ES modules (pure physics, DOM scan, canvas drawing, counters, wiring) bundled by Hugo for the playground only. A Node script checks the built site against a URL baseline captured from `trunk`.

**Tech Stack:** Hugo 0.172.4 extended (Hugo Pipes for CSS and `js.Build`), plain CSS with custom properties, vanilla JS ES modules, Node 24 built-in test runner (`node:test`), GitHub Pages via the existing workflow.

**Spec:** `docs/superpowers/specs/2026-12-30-site-refresh-design.md`

## Global Constraints

- Work only in the worktree `~/git/github/joelmgallant.github.io-site-refresh` on branch `site-refresh`. Never push; never commit to `trunk` (it deploys on push).
- Hugo version is **0.172.4** locally and in CI. The site must build with `hugo --minify --panicOnWarning` and exit 0.
- No existing URL may stop resolving. `tools/site/baseline-urls.txt` (484 URLs, captured from `trunk` at `64cc80b` with Hugo 0.155.3) is the reference. Two empty taxonomy feeds (`/categories/index.xml`, `/tags/index.xml`) and the old fingerprinted theme CSS were deliberately left out of it.
- Unlisted pages are never linked from `/`, `/play/` or `/posts/`: `/dnd`, `/fire-and-mountain`, `/doom`, `/folk-tastes`, `/telos`, `/emoji`.
- Do not modify anything under `static/dnd`, `static/fire-and-mountain`, `static/doom`, `static/folk-tastes`, `static/music`, `static/emoji`, `lambda/`, `tools/dnd-party-up`, `tools/fire-and-mountain`.
- Copy rules: no "for hire", "available", "open to opportunities" or "fractional CTO". Consulting clients are described and never named; no client names, logos or links.
- Colours: background `#0e1014`, surface `#13161c`, border `#252a34`, text `#d7dbe3`, muted `#9aa2b1`, faint `#7d8595`, headings `#ffffff`, accent `#e73c7e`. (Faint is lighter than the spec's `#6c7484` so small text passes 4.5:1 contrast.)
- Type: system sans and system monospace stacks only. No web-font, Font Awesome or CDN stylesheet requests.
- All links are root-relative (`/play/`); the old `<base href>` tag is removed.
- PostHog initialisation, event names (`ball_nudged`, `ball_left_socket`, `ball_returned_to_socket`) and the counter endpoint `https://api.joelmgallant.com/ball-stats` are unchanged.
- No source file over 200 lines except `layouts/telos/list.html` (untouched apart from one token).
- Tests follow the repo's pattern: `node:test` files named `*.test.mjs` under `tools/<name>/test/`. Run all site tests with `node --test tools/site/test/*.test.mjs`.
- Commit messages are plain imperative sentences and end with the trailer `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Never amend; never use `--no-verify`.

## File Map

| File | Responsibility | Task |
|---|---|---|
| `tools/site/baseline-urls.txt` | URLs that must keep existing (already in the worktree, uncommitted) | 1 |
| `tools/site/check-site.mjs` | Check a built `public/` against the baseline and the unlisted-link rule | 1 |
| `tools/site/test/check-site.test.mjs` | Tests for the check functions | 1 |
| `config.toml` | Title, locale, meta, contacts; theme line removed | 2 |
| `.github/workflows/hugo.yml` | `HUGO_VERSION` bump only | 2 |
| `layouts/telos/list.html` | One token: `site.Data` to `hugo.Data` | 2 |
| `layouts/_default/baseof.html` | Head, meta, nav, footer, PostHog, blocks | 2 |
| `layouts/partials/nav.html`, `layouts/partials/footer.html` | Shared nav and footer | 2 |
| `assets/css/site.css` | Variables, base, nav, landing | 2 |
| `assets/css/blog.css` | Blog list, posts, callouts | 3 |
| `assets/images/portrait.jpg` | Source for the resized hero portrait | 2 |
| `static/favicon.svg` | Pink-dot favicon | 2 |
| `static/images/*` | Three images moved out of the theme | 2 |
| `data/landing.toml` | Landing page copy | 2 |
| `layouts/index.html` | Landing page | 2 |
| `layouts/posts/list.html`, `layouts/posts/single.html` | Blog templates without inline CSS | 3 |
| `assets/js/ball/physics.mjs` | Ball state and movement, pure functions | 4 |
| `tools/site/test/ball-physics.test.mjs` | Physics tests | 4 |
| `assets/js/ball/obstacles.mjs` | DOM scan producing obstacle rectangles | 5 |
| `assets/js/ball/render.mjs` | Canvas drawing: ball, socket, particles | 5 |
| `assets/js/ball/stats.mjs` | Local and server counters, PostHog capture | 5 |
| `assets/js/ball/main.mjs` | Wiring: canvas, pointer events, animation loop | 5 |
| `tools/site/test/ball-stats.test.mjs` | Counter tests | 5 |
| `content/play/_index.md`, `layouts/play/list.html`, `assets/css/play.css` | Playground page | 5 |
| `CLAUDE.md` | Project notes for the new structure | 6 |

Removed: `themes/` (whole directory), `layouts/partials/profile.html`.

---

### Task 1: Site check tooling

**Files:**
- Create: `tools/site/check-site.mjs`
- Create: `tools/site/test/check-site.test.mjs`
- Commit (already present): `tools/site/baseline-urls.txt`

**Interfaces:**
- Produces: `missingUrls(baseline: string[], built: Set<string>): string[]`, `extractLinks(html: string): string[]`, `unlistedLinks(html: string): string[]`, constants `UNLISTED_PREFIXES: string[]` and `REQUIRED_URLS: string[]`, and the CLI `node tools/site/check-site.mjs <publicDir>` (exit 0 when clean, 1 with a list of problems otherwise). Task 5 appends `/play/index.html` to `REQUIRED_URLS`.

- [ ] **Step 1: Write the failing tests**

Create `tools/site/test/check-site.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingUrls, extractLinks, unlistedLinks } from '../check-site.mjs';

test('missingUrls lists baseline entries absent from the build', () => {
  const built = new Set(['/index.html', '/music/index.html']);
  assert.deepEqual(
    missingUrls(['/index.html', '/doom/index.html', '/music/index.html'], built),
    ['/doom/index.html'],
  );
});

test('missingUrls ignores blank baseline lines', () => {
  assert.deepEqual(missingUrls(['', '/index.html', '  '], new Set(['/index.html'])), []);
});

test('extractLinks returns href values in document order', () => {
  const html = '<a href="/play/">p</a><link href=/favicon.svg><a class="x" href=\'/posts/\'>w</a>';
  assert.deepEqual(extractLinks(html), ['/play/', '/favicon.svg', '/posts/']);
});

test('unlistedLinks flags links into unlisted sections only', () => {
  const html = '<a href="/dnd/party-up/">x</a><a href="/music/">m</a>'
    + '<a href="https://joelmgallant.com/telos/">t</a><a href="/doomsday/">ok</a>';
  assert.deepEqual(unlistedLinks(html), ['/dnd/party-up/', 'https://joelmgallant.com/telos/']);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tools/site/test/*.test.mjs`
Expected: FAIL with `Cannot find module '.../tools/site/check-site.mjs'`.

- [ ] **Step 3: Write the implementation**

Create `tools/site/check-site.mjs`:

```js
// Checks a built Hugo site: every baseline URL still exists, required new files
// exist, and public pages do not link to unlisted sections.
// Usage: node tools/site/check-site.mjs <publicDir>
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const UNLISTED_PREFIXES = ['/dnd', '/fire-and-mountain', '/doom', '/folk-tastes', '/telos', '/emoji'];
export const REQUIRED_URLS = ['/index.html', '/favicon.svg', '/posts/index.html'];
const SITE_ORIGIN = 'https://joelmgallant.com';

export function missingUrls(baseline, built) {
  return baseline
    .map((line) => line.trim())
    .filter((url) => url !== '' && !built.has(url));
}

export function extractLinks(html) {
  const links = [];
  const hrefPattern = /href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  for (const match of html.matchAll(hrefPattern)) {
    links.push(match[1] ?? match[2] ?? match[3]);
  }
  return links;
}

function pathOf(link) {
  return link.startsWith(SITE_ORIGIN) ? link.slice(SITE_ORIGIN.length) : link;
}

export function unlistedLinks(html) {
  return extractLinks(html).filter((link) => {
    const path = pathOf(link);
    return UNLISTED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  });
}

function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function isPublicPage(url) {
  return url === '/index.html' || url.startsWith('/play/') || url.startsWith('/posts/');
}

function checkSite(publicDir) {
  const files = listFiles(publicDir);
  const urlOf = (file) => `/${relative(publicDir, file).split(sep).join('/')}`;
  const built = new Set(files.map(urlOf));
  const baselineFile = fileURLToPath(new URL('./baseline-urls.txt', import.meta.url));
  const baseline = readFileSync(baselineFile, 'utf8').split('\n');

  const problems = [];
  for (const url of missingUrls(baseline, built)) problems.push(`missing baseline URL: ${url}`);
  for (const url of missingUrls(REQUIRED_URLS, built)) problems.push(`missing required URL: ${url}`);
  for (const file of files) {
    const url = urlOf(file);
    if (!url.endsWith('.html') || !isPublicPage(url)) continue;
    for (const link of unlistedLinks(readFileSync(file, 'utf8'))) {
      problems.push(`${url} links to unlisted page: ${link}`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const publicDir = process.argv[2];
  if (!publicDir || !existsSync(publicDir)) {
    console.error('usage: node tools/site/check-site.mjs <publicDir>');
    process.exit(2);
  }
  const problems = checkSite(publicDir);
  for (const problem of problems) console.error(problem);
  console.log(problems.length === 0 ? 'site check passed' : `site check failed: ${problems.length} problem(s)`);
  process.exit(problems.length === 0 ? 0 : 1);
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tools/site/test/*.test.mjs`
Expected: `# pass 4`, `# fail 0`.

- [ ] **Step 5: Commit**

```bash
git add tools/site/check-site.mjs tools/site/test/check-site.test.mjs tools/site/baseline-urls.txt
git commit -m "Add built-site check: URL baseline and unlisted-link rule

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 2: Own base layout, drop the theme, build the landing page

The current site does not build on local Hugo 0.172.4 (the theme needs libsass, and `site.Data` was removed). This task removes both blockers and bumps CI to match, so the first passing local build is this task's own check.

**Files:**
- Modify: `config.toml` (whole file replaced)
- Modify: `.github/workflows/hugo.yml:33`
- Modify: `layouts/telos/list.html:899`
- Modify: `layouts/_default/baseof.html` (whole file replaced)
- Create: `layouts/partials/nav.html`, `layouts/partials/footer.html`
- Create: `assets/css/site.css`, `data/landing.toml`, `static/favicon.svg`, `assets/images/portrait.jpg`
- Modify: `layouts/index.html` (whole file replaced; 1,136 lines become about 50)
- Move: `themes/awesome-identity/static/images/{headshot-comp-process.jpg,headshot-comp-process.png,portrait-default.png}` to `static/images/`
- Delete: `themes/`, `layouts/partials/profile.html`

**Interfaces:**
- Consumes: `node tools/site/check-site.mjs <publicDir>` from Task 1.
- Produces: `baseof.html` blocks `head`, `main`, `scripts`; CSS classes `.column`, `.label`, `.lede`, `.btn`, `.btn--accent`, `.quiet`, and the custom properties listed in Global Constraints (`--bg`, `--surface`, `--border`, `--text`, `--muted`, `--faint`, `--heading`, `--accent`, `--sans`, `--mono`, `--column`). Tasks 3 and 5 rely on these names.

- [ ] **Step 1: Confirm the build fails before the change**

Run: `hugo --minify --panicOnWarning -d public`
Expected: FAIL mentioning `Dart Sass not found` or `.Site.Data was deprecated`.

- [ ] **Step 2: Replace `config.toml`**

```toml
baseURL = 'https://joelmgallant.com'
locale = 'en-us'
title = 'Joel Gallant'
disableKinds = ['taxonomy', 'term']

[params.profile]
  firstname = "Joel"
  lastname = "Gallant"
  jobtitle = "CTO and software consultant"

[params.contacts]
  email = "joelmgallant@gmail.com"
  github = "joelmgallant"
  linkedin = "joelmgallant"

[params.meta]
  description = "Joel Gallant builds software and leads the teams that ship it. CTO at Swarmio, and a hands-on consultant across AI platforms, business software and connected devices."
  keywords = "Joel Gallant, CTO, software engineering, technical leadership, platform architecture, consulting, AI platforms, distributed systems"
  images = ["/images/IMG_4853.jpg"]
  author = "Joel Gallant"

[params.footer]
  copyright = "© Joel Gallant, 2026"
```

- [ ] **Step 3: Bump CI Hugo and fix the telos data call**

In `.github/workflows/hugo.yml` change line 33 from `HUGO_VERSION: 0.155.3` to:

```yaml
      HUGO_VERSION: 0.172.4
```

In `layouts/telos/list.html` line 899 change `site.Data.telos_manifest` to `hugo.Data.telos_manifest`, so the line reads:

```
      const MANIFEST = {{ hugo.Data.telos_manifest | jsonify | safeJS }};
```

- [ ] **Step 4: Move theme images, copy the portrait, remove the theme**

```bash
git mv themes/awesome-identity/static/images/headshot-comp-process.jpg static/images/
git mv themes/awesome-identity/static/images/headshot-comp-process.png static/images/
git mv themes/awesome-identity/static/images/portrait-default.png static/images/
mkdir -p assets/images
cp static/images/IMG_4853.jpg assets/images/portrait.jpg
git rm -r -q themes
git rm -q layouts/partials/profile.html
```

(`themes/awesome-identity/static/images/headshot.jpg` is not moved: `static/images/headshot.jpg` already exists and already wins.)

- [ ] **Step 5: Write the favicon**

Create `static/favicon.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#0e1014"/>
  <circle cx="16" cy="16" r="8" fill="#e73c7e"/>
  <circle cx="13.2" cy="13.2" r="3" fill="#ffffff" fill-opacity="0.35"/>
</svg>
```

- [ ] **Step 6: Write the partials**

Create `layouts/partials/nav.html`:

```html
<nav class="nav" aria-label="Site">
  <a class="nav__home" href="/"><span class="nav__mark">~/</span>joelmgallant</a>
  <span class="nav__links">
    <a href="/"{{ if .IsHome }} aria-current="page"{{ end }}>work</a>
    <a href="/posts/"{{ if eq .Section "posts" }} aria-current="page"{{ end }}>writing</a>
    <a href="/play/"{{ if eq .Section "play" }} aria-current="page"{{ end }}>play</a>
  </span>
</nav>
```

Create `layouts/partials/footer.html`:

```html
<footer class="footer">
  <p>{{ site.Params.footer.copyright }}</p>
</footer>
```

- [ ] **Step 7: Replace `layouts/_default/baseof.html`**

Keep the PostHog `<script>` block exactly as it is today (old lines 160 to 166, starting `<script>` / `!function(t,e){var o,n,p,r;` and ending `</script>`); it is marked `POSTHOG BLOCK` below. Everything else is replaced by:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{{ if .IsHome }}{{ site.Title }}{{ else }}{{ .Title }} | {{ site.Title }}{{ end }}</title>
    <link rel="canonical" href="{{ .Permalink }}" />
{{ $description := .Description | default site.Params.meta.description }}
    <meta name="description" content="{{ $description }}" />
    <meta name="keywords" content="{{ site.Params.meta.keywords }}" />
    <meta name="author" content="{{ site.Params.meta.author }}" />
    <meta name="robots" content="index, follow" />

    <meta property="og:site_name" content="{{ site.Title }}" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:title" content="{{ .Title }}" />
    <meta property="og:description" content="{{ $description }}" />
    <meta property="og:url" content="{{ .Permalink }}" />
    <meta property="og:type" content="{{ if .IsPage }}article{{ else }}website{{ end }}" />
{{ if .IsPage }}
    <meta property="article:published_time" content="{{ .Date.Format "2006-01-02T15:04:05Z07:00" }}" />
    <meta property="article:author" content="{{ site.Params.meta.author }}" />
{{ end }}
{{ $image := index site.Params.meta.images 0 | absURL }}
    <meta property="og:image" content="{{ $image }}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="{{ .Title }}" />
    <meta name="twitter:description" content="{{ $description }}" />
    <meta name="twitter:image" content="{{ $image }}" />

{{ $fullName := printf "%s %s" site.Params.profile.firstname site.Params.profile.lastname }}
{{ if .IsHome }}
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Person",
      "name": "{{ $fullName }}",
      "url": "{{ site.BaseURL }}",
      "image": "{{ $image }}",
      "jobTitle": "{{ site.Params.profile.jobtitle }}",
      "description": "{{ site.Params.meta.description }}",
      "email": "{{ site.Params.contacts.email }}",
      "sameAs": [
        "https://github.com/{{ site.Params.contacts.github }}",
        "https://www.linkedin.com/in/{{ site.Params.contacts.linkedin }}"
      ]
    }
    </script>
{{ else if .IsPage }}
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      "headline": "{{ .Title }}",
      "datePublished": "{{ .Date.Format "2006-01-02T15:04:05Z07:00" }}",
      "author": { "@type": "Person", "name": "{{ $fullName }}", "url": "{{ site.BaseURL }}" },
      "mainEntityOfPage": { "@type": "WebPage", "@id": "{{ .Permalink }}" }
    }
    </script>
{{ end }}

{{ $css := resources.Get "css/site.css" | minify | fingerprint }}
    <link rel="stylesheet" href="{{ $css.RelPermalink }}">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">

    POSTHOG BLOCK
{{ block "head" . }}{{ end }}
  </head>
  <body>
{{ partial "nav.html" . }}
    <main>
{{ block "main" . }}{{ end }}
    </main>
{{ partial "footer.html" . }}
{{ block "scripts" . }}{{ end }}
  </body>
</html>
```

- [ ] **Step 8: Write `assets/css/site.css`**

```css
:root {
  --bg: #0e1014;
  --surface: #13161c;
  --border: #252a34;
  --text: #d7dbe3;
  --muted: #9aa2b1;
  --faint: #7d8595;
  --heading: #ffffff;
  --accent: #e73c7e;
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  --column: 720px;
}

*, *::before, *::after { box-sizing: border-box; }

html { -webkit-text-size-adjust: 100%; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: var(--sans);
  font-size: 17px;
  line-height: 1.6;
}

a { color: inherit; }
a:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 3px; }

.column {
  max-width: var(--column);
  margin: 0 auto;
  padding: 0 24px;
}

.label {
  font-family: var(--mono);
  font-size: 0.78rem;
  color: var(--accent);
  margin: 0 0 0.6rem;
}

.lede { color: var(--muted); margin: 0; }

/* Nav and footer */
.nav {
  max-width: var(--column);
  margin: 0 auto;
  padding: 28px 24px;
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-family: var(--mono);
  font-size: 0.82rem;
  color: var(--faint);
}
.nav a { text-decoration: none; }
.nav a:hover, .nav a[aria-current="page"] { color: var(--heading); }
.nav__mark { color: var(--accent); }
.nav__links { display: flex; gap: 20px; }

.footer {
  max-width: var(--column);
  margin: 0 auto;
  padding: 48px 24px 40px;
  font-family: var(--mono);
  font-size: 0.75rem;
  color: var(--faint);
}
.footer p { margin: 0; }

/* Landing */
.landing section { margin-top: 3rem; }
.landing section p { margin: 0; }

.hero { margin-top: 2.5rem; }
.hero__portrait {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  display: block;
  margin-bottom: 1.5rem;
  border: 1px solid var(--border);
}
.hero h1 {
  margin: 0;
  color: var(--heading);
  font-size: clamp(2rem, 6vw, 3rem);
  line-height: 1.1;
  font-weight: 650;
  letter-spacing: -0.02em;
}
.hero h1 em { font-style: normal; color: var(--accent); }

.work {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}
.work__cell {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px 16px;
}
.work__cell b { display: block; color: var(--heading); font-weight: 600; }
.work__cell span { display: block; color: var(--muted); font-size: 0.9rem; }
.work__cell i {
  display: block;
  margin-top: 0.5rem;
  font-style: normal;
  font-family: var(--mono);
  font-size: 0.72rem;
  color: var(--faint);
}

.before { list-style: none; margin: 0; padding: 0; color: var(--muted); }
.before li { padding: 0.45rem 0; border-top: 1px solid var(--border); }
.before li:first-child { border-top: 0; padding-top: 0; }

.contact { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.btn {
  display: inline-block;
  padding: 0.45rem 0.9rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  font-family: var(--mono);
  font-size: 0.82rem;
  color: var(--muted);
  text-decoration: none;
}
.btn:hover { color: var(--heading); border-color: var(--faint); }
.btn--accent { border-color: var(--accent); color: var(--accent); }
.btn--accent:hover { background: var(--accent); border-color: var(--accent); color: var(--bg); }
.quiet { font-family: var(--mono); font-size: 0.78rem; color: var(--faint); margin-left: 6px; }
.quiet:hover { color: var(--heading); }

.door {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin-top: 3rem;
  font-family: var(--mono);
  font-size: 0.82rem;
  color: var(--faint);
  text-decoration: none;
}
.door:hover { color: var(--heading); }
.door__prompt { color: var(--accent); }
.door__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 10px rgba(231, 60, 126, 0.6);
}
```

- [ ] **Step 9: Write `data/landing.toml`**

This is draft copy for Joel to edit in Task 6; it follows the copy rules in Global Constraints.

```toml
headline = "I build software and lead the"
headline_accent = "teams that ship it."

now = "CTO at Swarmio, where we build sovereign AI delivery platforms for telecom operators: multi-tenant gateways, in-country inference and per-tenant metering."

also = "I also take on consulting work: designing, building and shipping products for a small number of clients, hands on, from first sketch to production."

before = [
  "Phoneme-based voice recognition built on neural networks",
  "R&D for Nintendo Wii and Microsoft Kinect projects",
  "Educational software for Kaplan K12",
  "Interactive products for A&E and National Geographic",
]

[[work]]
title = "Sovereign AI platform"
detail = "AI delivery for telecom operators, running inside the borders it belongs to"
when = "now"

[[work]]
title = "Construction management"
detail = "Invoicing, billing rules and accounting sync for a construction platform"
when = "consulting"

[[work]]
title = "Care monitoring"
detail = "Mobile app, web admin and a watch device for a health platform"
when = "consulting"

[[work]]
title = "Regulated sportsbooks"
detail = "Real-money wagering platforms, from early mobile to regulated markets"
when = "earlier"
```

- [ ] **Step 10: Replace `layouts/index.html`**

```html
{{ define "main" }}
{{ $copy := hugo.Data.landing }}
{{ $contacts := site.Params.contacts }}
{{ $portrait := (resources.Get "images/portrait.jpg").Fill "216x216 q85" }}
      <div class="column landing">
        <header class="hero">
          <img class="hero__portrait" src="{{ $portrait.RelPermalink }}" width="72" height="72" alt="Joel Gallant">
          <h1>{{ $copy.headline }} <em>{{ $copy.headline_accent }}</em></h1>
        </header>

        <section>
          <p class="label">// now</p>
          <p>{{ $copy.now }}</p>
        </section>

        <section>
          <p class="label">// also</p>
          <p>{{ $copy.also }}</p>
        </section>

        <section>
          <p class="label">// selected work</p>
          <div class="work">
            {{ range $copy.work }}
            <div class="work__cell">
              <b>{{ .title }}</b>
              <span>{{ .detail }}</span>
              <i>{{ .when }}</i>
            </div>
            {{ end }}
          </div>
        </section>

        <section>
          <p class="label">// before</p>
          <ul class="before">
            {{ range $copy.before }}<li>{{ . }}</li>{{ end }}
          </ul>
        </section>

        <section>
          <p class="label">// contact</p>
          <div class="contact">
            <a class="btn btn--accent" href="mailto:{{ $contacts.email }}">get in touch</a>
            <a class="btn" href="https://www.linkedin.com/in/{{ $contacts.linkedin }}">linkedin</a>
            <a class="btn" href="https://github.com/{{ $contacts.github }}">github</a>
            <a class="quiet" href="/resume-joelmgallant.pdf">cv (pdf)</a>
          </div>
        </section>

        <a class="door" href="/play/"><span class="door__prompt">$</span> cd play/ <span class="door__dot"></span></a>
      </div>
{{ end }}
```

- [ ] **Step 11: Build and run the site check**

Run:

```bash
rm -rf public && hugo --minify --panicOnWarning -d public && node tools/site/check-site.mjs public
```

Expected: Hugo exits 0 with no `WARN` or `ERROR` lines, then `site check passed`.

If Hugo warns about a missing layout for some page kind, do not silence it with a flag: read the warning, and add the named kind to `disableKinds` only if that kind produced no baseline URL.

- [ ] **Step 12: Check the landing page output**

Run:

```bash
grep -c 'teams that ship it' public/index.html
grep -o -i -E 'for hire|open to opportunities|fractional|fonts.googleapis|fontawesome|<base ' public/index.html | sort -u
cmp public/telos/index.html ~/.cache/site-refresh/telos-baseline.html && echo telos-identical
```

Expected: first command prints `1`; second prints nothing; third prints `telos-identical`. If `cmp` reports a difference, run `diff <(tr '>' '\n' < public/telos/index.html) <(tr '>' '\n' < ~/.cache/site-refresh/telos-baseline.html) | head -40` and confirm the difference is only minifier whitespace before continuing; a content difference is a failure.

- [ ] **Step 13: Commit**

```bash
git add -A config.toml .github/workflows/hugo.yml layouts assets data static/favicon.svg static/images
git status --short
git commit -m "Replace the theme with site-owned layouts and a new landing page

Builds on Hugo 0.172.4 locally and in CI. Landing copy lives in
data/landing.toml.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

Before committing, confirm `git status --short` shows no changes under the directories protected in Global Constraints.

---

### Task 3: Restyle the blog

**Files:**
- Modify: `layouts/posts/list.html` (whole file replaced)
- Modify: `layouts/posts/single.html` (whole file replaced)
- Create: `assets/css/blog.css`

`layouts/shortcodes/joel.html` and `robot.html` keep their markup; only their CSS changes.

**Interfaces:**
- Consumes: `baseof.html` block `main`, classes `.column`, `.label`, `.lede` and the custom properties from Task 2.
- Produces: nothing other tasks depend on.

Both templates load `blog.css` through the `head` block, so blog styles are only fetched on blog pages and `site.css` stays under 200 lines.

- [ ] **Step 1: Replace `layouts/posts/list.html`**

```html
{{ define "head" }}
{{ $blogCss := resources.Get "css/blog.css" | minify | fingerprint }}
    <link rel="stylesheet" href="{{ $blogCss.RelPermalink }}">
{{ end }}

{{ define "main" }}
      <div class="column">
        <header class="page-head">
          <h1>Writing</h1>
          <p class="lede">Occasional posts about things I build.</p>
        </header>
        {{ with .Pages.ByDate.Reverse }}
        <ul class="post-list">
          {{ range . }}
          <li>
            <a href="{{ .RelPermalink }}">
              <span class="post-list__title">{{ .Title }}</span>
              <time datetime="{{ .Date.Format "2006-01-02" }}">{{ .Date.Format "2006-01-02" }}</time>
              {{ with .Description }}<span class="post-list__summary">{{ . }}</span>{{ end }}
            </a>
          </li>
          {{ end }}
        </ul>
        {{ else }}
        <p class="lede">No posts yet.</p>
        {{ end }}
      </div>
{{ end }}
```

- [ ] **Step 2: Replace `layouts/posts/single.html`**

```html
{{ define "head" }}
{{ $blogCss := resources.Get "css/blog.css" | minify | fingerprint }}
    <link rel="stylesheet" href="{{ $blogCss.RelPermalink }}">
{{ end }}

{{ define "main" }}
      <article class="column post">
        <header class="page-head">
          <h1>{{ .Title }}</h1>
          <p class="post__meta">
            <time datetime="{{ .Date.Format "2006-01-02" }}">{{ .Date.Format "2006-01-02" }}</time>
            &middot; {{ .ReadingTime }} min read
          </p>
        </header>
        <div class="post__body">
          {{ .Content }}
        </div>
      </article>
{{ end }}
```

- [ ] **Step 3: Create `assets/css/blog.css`**

```css
/* Blog list, posts and the two post callouts. */
.page-head { margin: 2.5rem 0 2rem; }
.page-head h1 {
  margin: 0 0 0.4rem;
  color: var(--heading);
  font-size: clamp(1.8rem, 5vw, 2.4rem);
  line-height: 1.15;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.post-list { list-style: none; margin: 0; padding: 0; }
.post-list li { border-top: 1px solid var(--border); }
.post-list a {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.2rem 1rem;
  padding: 1rem 0;
  text-decoration: none;
}
.post-list__title { color: var(--heading); font-weight: 600; }
.post-list a:hover .post-list__title { color: var(--accent); }
.post-list time, .post__meta {
  font-family: var(--mono);
  font-size: 0.78rem;
  color: var(--faint);
}
.post-list__summary { grid-column: 1 / -1; color: var(--muted); font-size: 0.92rem; }

.post__meta { margin: 0; }
.post__body { line-height: 1.75; }
.post__body h1, .post__body h2, .post__body h3 {
  color: var(--heading);
  line-height: 1.25;
  margin: 2.2rem 0 0.6rem;
}
.post__body h1 { font-size: 1.5rem; }
.post__body h2 { font-size: 1.3rem; }
.post__body h3 { font-size: 1.1rem; }
.post__body p { margin: 0 0 1.2rem; }
.post__body a { color: var(--accent); text-underline-offset: 3px; }
.post__body ul, .post__body ol { margin: 1rem 0; padding-left: 1.6rem; }
.post__body li { margin-bottom: 0.4rem; }
.post__body blockquote {
  margin: 1.5rem 0;
  padding: 0.4rem 1.2rem;
  border-left: 3px solid var(--accent);
  color: var(--muted);
}
.post__body code {
  font-family: var(--mono);
  font-size: 0.88em;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0.1em 0.35em;
}
.post__body pre {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1rem 1.2rem;
  overflow-x: auto;
  font-size: 0.88rem;
  line-height: 1.6;
}
.post__body pre code { background: none; border: 0; padding: 0; font-size: inherit; }
.post__body img { max-width: 100%; height: auto; border-radius: 8px; margin: 1.5rem 0; }
.post__body hr { border: 0; border-top: 1px solid var(--border); margin: 2rem 0; }

/* Callouts rendered by the joel and robot shortcodes */
.joel-note, .robot-note {
  background: var(--surface);
  border: 1px solid var(--border);
  border-left: 3px solid #23a6d5;
  border-radius: 0 8px 8px 0;
  padding: 1rem 1.2rem;
  margin: 1.6rem 0;
}
.robot-note { border-left-color: var(--accent); }
.joel-note-header, .robot-note-header {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 0.5rem;
}
.joel-note-avatar { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; margin: 0; }
.robot-note-emoji { font-size: 1.3rem; line-height: 1; }
.joel-note-name, .robot-note-name {
  font-family: var(--mono);
  font-size: 0.78rem;
  color: #6cc6ec;
}
.robot-note-name { color: var(--accent); }
.joel-note-body, .robot-note-body { color: var(--text); font-size: 0.95rem; }
.joel-note-body p:last-child, .robot-note-body p:last-child { margin-bottom: 0; }
```

- [ ] **Step 4: Build and check**

Run:

```bash
rm -rf public && hugo --minify --panicOnWarning -d public && node tools/site/check-site.mjs public
grep -c '<style' public/posts/index.html public/posts/2026-03-04-from-the-desk-of-the-robot/index.html
grep -c 'joel-note' public/posts/2026-03-04-from-the-desk-of-the-robot/index.html
wc -l assets/css/site.css assets/css/blog.css
```

Expected: `site check passed`; both `<style` counts are `0`; the `joel-note` count is at least `1`; both CSS files are under 200 lines.

- [ ] **Step 5: Commit**

```bash
git add layouts/posts assets/css
git commit -m "Restyle the blog list and posts for the dark layout

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 4: Ball physics module

The ball's movement rules move out of the old inline script into pure functions that take and mutate a plain `ball` object. Circle obstacles are dropped: they existed only for the old portrait.

**Files:**
- Create: `assets/js/ball/physics.mjs`
- Create: `tools/site/test/ball-physics.test.mjs`

**Interfaces:**
- Produces (all exported from `assets/js/ball/physics.mjs`):
  - `DEFAULT_SPEED: number` (1.2), `PHASE_THRESHOLD: number` (3.75)
  - `createBall(): Ball` where `Ball = { x, y, vx, vy, radius: 8, drawRadius: 14, color: '#e73c7e', squash, squashAngle, phasing }`
  - `speedOf(ball): number`
  - `squashIntensity(ball): number` in 0..1
  - `phaseBlend(ball): number` in 0..1
  - `decaySquash(ball): void`
  - `relaxSpeed(ball): void`
  - `move(ball): void`
  - `collideWalls(ball, width, height, intensity): Impact[]` where `Impact = { x, y, angle, count }`
  - `collideRects(ball, rects, intensity): Impact[]` where `rects: Array<{ left, top, right, bottom }>`
  - `updatePhasing(ball, rects): void`
  - `restPosition(width, ball): { x, y }`
  - `inHomeZone(ball, width): boolean`
  - `stepHoming(ball, rest): boolean` (true on the frame the ball docks)
  - `nudge(ball, x, y): { force, distance } | null`

- [ ] **Step 1: Write the failing tests**

Create `tools/site/test/ball-physics.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as physics from '../../../assets/js/ball/physics.mjs';

function ballAt(x, y, vx = 0, vy = 0) {
  return Object.assign(physics.createBall(), { x, y, vx, vy });
}

test('createBall starts still, unsquashed and not phasing', () => {
  const ball = physics.createBall();
  assert.equal(physics.speedOf(ball), 0);
  assert.equal(ball.squash, 0);
  assert.equal(ball.phasing, false);
  assert.equal(ball.radius, 8);
});

test('relaxSpeed slows a fast ball and speeds up a slow one toward the default', () => {
  const fast = ballAt(0, 0, 6, 0);
  physics.relaxSpeed(fast);
  assert.ok(fast.vx < 6 && fast.vx > physics.DEFAULT_SPEED);

  const slow = ballAt(0, 0, 0.5, 0);
  physics.relaxSpeed(slow);
  assert.ok(slow.vx > 0.5 && slow.vx < physics.DEFAULT_SPEED);
});

test('relaxSpeed leaves a stationary ball stationary', () => {
  const still = ballAt(10, 10);
  physics.relaxSpeed(still);
  assert.equal(physics.speedOf(still), 0);
});

test('collideWalls clamps to the left wall, reflects, and reports one impact', () => {
  const ball = ballAt(3, 50, -2, 0);
  const impacts = physics.collideWalls(ball, 200, 100, 0.5);
  assert.equal(ball.x, ball.radius);
  assert.equal(ball.vx, 2);
  assert.equal(ball.squash, 0.5);
  assert.equal(impacts.length, 1);
  assert.deepEqual(impacts[0], { x: ball.radius, y: 50, angle: 0, count: 4 });
});

test('collideWalls reflects off the bottom wall', () => {
  const ball = ballAt(50, 98, 0, 3);
  physics.collideWalls(ball, 200, 100, 0.2);
  assert.equal(ball.y, 100 - ball.radius);
  assert.equal(ball.vy, -3);
});

test('collideWalls reports nothing when the ball is clear of every wall', () => {
  assert.deepEqual(physics.collideWalls(ballAt(100, 50, 1, 1), 200, 100, 0.3), []);
});

test('collideRects bounces a ball approaching a rect from the left', () => {
  const rect = { left: 100, top: 0, right: 200, bottom: 100 };
  const ball = ballAt(95, 50, 2, 0);
  const impacts = physics.collideRects(ball, [rect], 0.4);
  assert.ok(ball.vx < 0, 'velocity reversed');
  assert.ok(ball.x < 95, 'pushed back out');
  assert.equal(impacts.length, 1);
});

test('collideRects bounces a ball landing on top of a rect', () => {
  const rect = { left: 0, top: 100, right: 200, bottom: 150 };
  const ball = ballAt(100, 95, 0, 2);
  physics.collideRects(ball, [rect], 0.4);
  assert.ok(ball.vy < 0);
});

test('collideRects ignores rects the ball does not touch', () => {
  const ball = ballAt(10, 10, 1, 1);
  assert.deepEqual(physics.collideRects(ball, [{ left: 100, top: 100, right: 200, bottom: 200 }], 0.4), []);
  assert.equal(ball.vx, 1);
});

test('updatePhasing turns on at speed and stays on until clear of obstacles', () => {
  const rect = { left: 0, top: 0, right: 100, bottom: 100 };
  const ball = ballAt(50, 50, physics.PHASE_THRESHOLD + 1, 0);
  physics.updatePhasing(ball, [rect]);
  assert.equal(ball.phasing, true);

  ball.vx = physics.DEFAULT_SPEED;
  physics.updatePhasing(ball, [rect]);
  assert.equal(ball.phasing, true, 'still inside the rect');

  ball.x = 300;
  physics.updatePhasing(ball, [rect]);
  assert.equal(ball.phasing, false);
});

test('phaseBlend runs from 0 at default speed to 1 at the phase threshold', () => {
  assert.equal(physics.phaseBlend(ballAt(0, 0, physics.DEFAULT_SPEED, 0)), 0);
  assert.equal(physics.phaseBlend(ballAt(0, 0, physics.PHASE_THRESHOLD, 0)), 1);
  const middle = physics.phaseBlend(ballAt(0, 0, (physics.DEFAULT_SPEED + physics.PHASE_THRESHOLD) / 2, 0));
  assert.ok(middle > 0.4 && middle < 0.6);
});

test('restPosition is the upper-right corner inset by the draw radius plus 20', () => {
  const ball = physics.createBall();
  assert.deepEqual(physics.restPosition(400, ball), { x: 400 - 14 - 20, y: 14 + 20 });
});

test('inHomeZone is true only near the upper-right corner', () => {
  assert.equal(physics.inHomeZone(ballAt(380, 30), 400), true);
  assert.equal(physics.inHomeZone(ballAt(200, 30), 400), false);
  assert.equal(physics.inHomeZone(ballAt(380, 200), 400), false);
});

test('stepHoming brings the ball to rest at the dock and reports it once', () => {
  const ball = ballAt(330, 70, 1, -1);
  const rest = physics.restPosition(400, ball);
  let docked = false;
  for (let frame = 0; frame < 600 && !docked; frame += 1) {
    docked = physics.stepHoming(ball, rest);
  }
  assert.equal(docked, true);
  assert.deepEqual({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy }, { x: rest.x, y: rest.y, vx: 0, vy: 0 });
});

test('nudge launches the ball away from a nearby point, harder when closer', () => {
  const near = ballAt(100, 100);
  const nearResult = physics.nudge(near, 95, 100);
  assert.ok(near.vx > 0 && near.vy === 0, 'pushed away to the right');

  const far = ballAt(100, 100);
  const farResult = physics.nudge(far, 65, 100);
  assert.ok(nearResult.force > farResult.force);
  assert.equal(nearResult.distance, 5);
});

test('nudge does nothing beyond five radii or exactly on the centre', () => {
  const ball = ballAt(100, 100);
  assert.equal(physics.nudge(ball, 100 + ball.radius * 5, 100), null);
  assert.equal(physics.nudge(ball, 100, 100), null);
  assert.equal(physics.speedOf(ball), 0);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tools/site/test/*.test.mjs`
Expected: `ball-physics.test.mjs` fails with `Cannot find module '.../assets/js/ball/physics.mjs'`; the four Task 1 tests still pass.

- [ ] **Step 3: Write the implementation**

Create `assets/js/ball/physics.mjs`:

```js
// Ball state and movement. Every function takes a plain ball object and mutates
// it; none touch the DOM, so they run under node:test as they are.

export const DEFAULT_SPEED = 1.2;
export const PHASE_THRESHOLD = DEFAULT_SPEED * 3.125;

const NUDGE_REACH_RADII = 5;
const HOME_ZONE = 90;
const REST_INSET = 20;
const WALL_IMPACT_PARTICLES = 4;
const RECT_IMPACT_PARTICLES = 3;

export function createBall() {
  return {
    x: 0, y: 0, vx: 0, vy: 0,
    radius: 8,        // collision radius
    drawRadius: 14,   // visual radius
    color: '#e73c7e',
    squash: 0,        // 0 = round, 1 = fully squashed
    squashAngle: 0,   // angle of the last collision normal
    phasing: false,   // true while moving fast enough to pass through obstacles
  };
}

export function speedOf(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function squashIntensity(ball) {
  return Math.min(speedOf(ball) / (DEFAULT_SPEED * 4), 1);
}

export function phaseBlend(ball) {
  const linear = (speedOf(ball) - DEFAULT_SPEED) / (PHASE_THRESHOLD - DEFAULT_SPEED);
  const clamped = Math.min(Math.max(linear, 0), 1);
  return clamped * clamped * (3 - 2 * clamped); // smoothstep
}

export function decaySquash(ball) {
  ball.squash *= 0.85;
  if (ball.squash < 0.01) ball.squash = 0;
}

export function relaxSpeed(ball) {
  const speed = speedOf(ball);
  if (speed > DEFAULT_SPEED) {
    ball.vx *= 0.995;
    ball.vy *= 0.995;
  } else if (speed > 0 && speed < DEFAULT_SPEED) {
    const catchUp = 1 + (DEFAULT_SPEED / speed - 1) * 0.01;
    ball.vx *= catchUp;
    ball.vy *= catchUp;
  }
}

export function move(ball) {
  ball.x += ball.vx;
  ball.y += ball.vy;
}

function squashAlong(ball, intensity, angle) {
  ball.squash = intensity;
  ball.squashAngle = angle;
}

export function collideWalls(ball, width, height, intensity) {
  const impacts = [];
  if (ball.x - ball.radius <= 0) {
    ball.x = ball.radius;
    ball.vx = Math.abs(ball.vx);
    squashAlong(ball, intensity, 0);
    impacts.push({ x: ball.radius, y: ball.y, angle: 0, count: WALL_IMPACT_PARTICLES });
  } else if (ball.x + ball.radius >= width) {
    ball.x = width - ball.radius;
    ball.vx = -Math.abs(ball.vx);
    squashAlong(ball, intensity, 0);
    impacts.push({ x: width - ball.radius, y: ball.y, angle: Math.PI, count: WALL_IMPACT_PARTICLES });
  }
  if (ball.y - ball.radius <= 0) {
    ball.y = ball.radius;
    ball.vy = Math.abs(ball.vy);
    squashAlong(ball, intensity, Math.PI / 2);
    impacts.push({ x: ball.x, y: ball.radius, angle: Math.PI / 2, count: WALL_IMPACT_PARTICLES });
  } else if (ball.y + ball.radius >= height) {
    ball.y = height - ball.radius;
    ball.vy = -Math.abs(ball.vy);
    squashAlong(ball, intensity, Math.PI / 2);
    impacts.push({ x: ball.x, y: height - ball.radius, angle: -Math.PI / 2, count: WALL_IMPACT_PARTICLES });
  }
  return impacts;
}

function closestPointOn(rect, ball) {
  return {
    x: Math.max(rect.left, Math.min(ball.x, rect.right)),
    y: Math.max(rect.top, Math.min(ball.y, rect.bottom)),
  };
}

export function collideRects(ball, rects, intensity) {
  const impacts = [];
  for (const rect of rects) {
    const closest = closestPointOn(rect, ball);
    const dx = ball.x - closest.x;
    const dy = ball.y - closest.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= ball.radius || distance === 0) continue;

    const overlapX = ball.radius - Math.abs(dx);
    const overlapY = ball.radius - Math.abs(dy);
    if (overlapX < overlapY) {
      ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
      ball.x += dx > 0 ? overlapX : -overlapX;
      squashAlong(ball, intensity, 0);
      impacts.push({ x: closest.x, y: closest.y, angle: 0, count: RECT_IMPACT_PARTICLES });
    } else {
      ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
      ball.y += dy > 0 ? overlapY : -overlapY;
      squashAlong(ball, intensity, Math.PI / 2);
      impacts.push({ x: closest.x, y: closest.y, angle: Math.PI / 2, count: RECT_IMPACT_PARTICLES });
    }
  }
  return impacts;
}

function touchesAnyRect(ball, rects) {
  return rects.some((rect) => {
    const closest = closestPointOn(rect, ball);
    return Math.hypot(ball.x - closest.x, ball.y - closest.y) < ball.radius;
  });
}

export function updatePhasing(ball, rects) {
  if (speedOf(ball) >= PHASE_THRESHOLD) {
    ball.phasing = true;
  } else if (ball.phasing && !touchesAnyRect(ball, rects)) {
    ball.phasing = false;
  }
}

export function restPosition(width, ball) {
  return { x: width - ball.drawRadius - REST_INSET, y: ball.drawRadius + REST_INSET };
}

export function inHomeZone(ball, width) {
  return ball.x > width - HOME_ZONE && ball.y < HOME_ZONE;
}

export function stepHoming(ball, rest) {
  const startDistance = Math.hypot(ball.x - rest.x, ball.y - rest.y);
  const closeness = 1 - Math.min(startDistance / 200, 1); // 0 far away, 1 at the dock
  const reach = startDistance || 1;

  // Steer toward the dock, with drag.
  ball.vx += ((rest.x - ball.x) / reach) * 0.15;
  ball.vy += ((rest.y - ball.y) / reach) * 0.15;
  ball.vx *= 0.96;
  ball.vy *= 0.96;
  move(ball);

  // A pull that strengthens as the ball gets close, so it settles instead of orbiting.
  ball.x += (rest.x - ball.x) * closeness * 0.2;
  ball.y += (rest.y - ball.y) * closeness * 0.2;

  if (Math.hypot(ball.x - rest.x, ball.y - rest.y) >= 2) return false;
  ball.x = rest.x;
  ball.y = rest.y;
  ball.vx = 0;
  ball.vy = 0;
  return true;
}

export function nudge(ball, x, y) {
  const reach = ball.radius * NUDGE_REACH_RADII;
  const distance = Math.hypot(x - ball.x, y - ball.y);
  if (distance === 0 || distance >= reach) return null;

  const force = 3 + (1 - distance / reach) * 4;
  ball.vx = ((ball.x - x) / distance) * force;
  ball.vy = ((ball.y - y) / distance) * force;
  return { force, distance };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tools/site/test/*.test.mjs`
Expected: `# pass 20`, `# fail 0` (4 from Task 1, 16 here).

- [ ] **Step 5: Commit**

```bash
git add assets/js/ball/physics.mjs tools/site/test/ball-physics.test.mjs
git commit -m "Extract ball physics into a tested module

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 5: Playground page with the ball

**Files:**
- Create: `assets/js/ball/stats.mjs`, `tools/site/test/ball-stats.test.mjs`
- Create: `assets/js/ball/obstacles.mjs`, `assets/js/ball/render.mjs`, `assets/js/ball/main.mjs`
- Create: `content/play/_index.md`, `layouts/play/list.html`, `assets/css/play.css`
- Modify: `tools/site/check-site.mjs` (`REQUIRED_URLS`)

**Interfaces:**
- Consumes: everything exported by `assets/js/ball/physics.mjs` (Task 4); `baseof.html` blocks `head`, `main`, `scripts`; classes `.column`, `.lede`; custom properties from Task 2.
- Produces:
  - `stats.mjs`: `totals(server, local): { nudges, returns }`, `createStats({ nudgeEl, returnEl, storage?, capture?, fetchStats? }): { load(): Promise<void>, recordNudge({ force, distance, wasResting }): void, recordReturn(): void }`
  - `obstacles.mjs`: `scanObstacles(arena: HTMLElement): Array<{ left, top, right, bottom }>`
  - `render.mjs`: `lerpColor(a, b, t)`, `spawnParticles(particles, x, y, color, count)`, `spawnImpactParticles(particles, x, y, normalAngle, count, color)`, `drawParticles(ctx, particles)`, `drawBall(ctx, ball, blend)`, `drawSocket(ctx, rest, ball)`
  - DOM contract used by `main.mjs`: `[data-ball-arena]`, `#ball-canvas`, `#ball-nudge-count`, `#ball-return-count`, and `data-ball-solid` on elements the ball treats as one solid block.

- [ ] **Step 1: Write the failing counter tests**

Create `tools/site/test/ball-stats.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totals, createStats } from '../../../assets/js/ball/stats.mjs';

function fakeStorage(initial = {}) {
  const values = { ...initial };
  return {
    getItem: (key) => (key in values ? values[key] : null),
    setItem: (key, value) => { values[key] = String(value); },
    values,
  };
}

function harness({ stored = {}, server = { nudges: 100, returns: 10 }, fetchFails = false } = {}) {
  const nudgeEl = { textContent: '' };
  const returnEl = { textContent: '' };
  const captured = [];
  const storage = fakeStorage(stored);
  const stats = createStats({
    nudgeEl,
    returnEl,
    storage,
    capture: (name, properties) => captured.push([name, properties]),
    fetchStats: async () => {
      if (fetchFails) throw new Error('offline');
      return server;
    },
  });
  return { stats, nudgeEl, returnEl, captured, storage };
}

test('totals adds server and local counts', () => {
  assert.deepEqual(totals({ nudges: 5, returns: 2 }, { nudges: 1, returns: 1 }), { nudges: 6, returns: 3 });
});

test('load shows server plus stored local counts', async () => {
  const { stats, nudgeEl, returnEl } = harness({ stored: { ballNudges: '3', ballReturns: '1' } });
  await stats.load();
  assert.equal(nudgeEl.textContent, (103).toLocaleString());
  assert.equal(returnEl.textContent, (11).toLocaleString());
});

test('load falls back to local counts when the fetch fails', async () => {
  const { stats, nudgeEl } = harness({ stored: { ballNudges: '4' }, fetchFails: true });
  await stats.load();
  assert.equal(nudgeEl.textContent, '4');
});

test('recordNudge increments, persists, and captures the PostHog events', () => {
  const { stats, nudgeEl, captured, storage } = harness();
  stats.recordNudge({ force: 5.12345, distance: 12.345, wasResting: true });
  assert.equal(nudgeEl.textContent, '1');
  assert.equal(storage.values.ballNudges, '1');
  assert.deepEqual(captured, [
    ['ball_nudged', { force: 5.12, distance: 12.3 }],
    ['ball_left_socket', undefined],
  ]);
});

test('recordNudge on a moving ball does not capture ball_left_socket', () => {
  const { stats, captured } = harness();
  stats.recordNudge({ force: 4, distance: 10, wasResting: false });
  assert.deepEqual(captured.map(([name]) => name), ['ball_nudged']);
});

test('recordReturn increments, persists, and captures the return event', () => {
  const { stats, returnEl, captured, storage } = harness();
  stats.recordReturn();
  assert.equal(returnEl.textContent, '1');
  assert.equal(storage.values.ballReturns, '1');
  assert.deepEqual(captured, [['ball_returned_to_socket', undefined]]);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test tools/site/test/*.test.mjs`
Expected: `ball-stats.test.mjs` fails with `Cannot find module '.../assets/js/ball/stats.mjs'`.

- [ ] **Step 3: Write `assets/js/ball/stats.mjs`**

```js
// Nudge and return counters: a local tally in localStorage plus the global tally
// from the ball-stats API. PostHog events feed the global tally.

const ENDPOINT = 'https://api.joelmgallant.com/ball-stats';
const NUDGES_KEY = 'ballNudges';
const RETURNS_KEY = 'ballReturns';

export function totals(server, local) {
  return { nudges: server.nudges + local.nudges, returns: server.returns + local.returns };
}

async function fetchFromApi() {
  const response = await fetch(ENDPOINT);
  if (!response.ok) throw new Error(`ball-stats responded ${response.status}`);
  return response.json();
}

function captureWithPosthog(name, properties) {
  if (globalThis.posthog) globalThis.posthog.capture(name, properties);
}

export function createStats({
  nudgeEl,
  returnEl,
  storage = globalThis.localStorage,
  capture = captureWithPosthog,
  fetchStats = fetchFromApi,
}) {
  const local = {
    nudges: parseInt(storage.getItem(NUDGES_KEY) || '0', 10),
    returns: parseInt(storage.getItem(RETURNS_KEY) || '0', 10),
  };
  const server = { nudges: 0, returns: 0 };

  function show() {
    const sum = totals(server, local);
    nudgeEl.textContent = sum.nudges.toLocaleString();
    returnEl.textContent = sum.returns.toLocaleString();
  }

  function save() {
    storage.setItem(NUDGES_KEY, local.nudges);
    storage.setItem(RETURNS_KEY, local.returns);
  }

  async function load() {
    try {
      const data = await fetchStats();
      if (data.nudges != null && data.returns != null) {
        server.nudges = data.nudges;
        server.returns = data.returns;
      }
    } catch {
      // Offline or API down: the local tally is still worth showing.
    }
    show();
  }

  function recordNudge({ force, distance, wasResting }) {
    local.nudges += 1;
    save();
    show();
    capture('ball_nudged', { force: Number(force.toFixed(2)), distance: Number(distance.toFixed(1)) });
    if (wasResting) capture('ball_left_socket');
  }

  function recordReturn() {
    local.returns += 1;
    save();
    show();
    capture('ball_returned_to_socket');
  }

  return { load, recordNudge, recordReturn };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test tools/site/test/*.test.mjs`
Expected: `# pass 26`, `# fail 0`.

- [ ] **Step 5: Write `assets/js/ball/obstacles.mjs`**

```js
// Scans the arena's DOM and returns the rectangles the ball bounces off, in
// arena coordinates. Elements marked data-ball-solid count as one block; other
// elements contribute their borders and tight boxes around their text.

const MIN_EDGE_THICKNESS = 3; // so a thin border cannot be stepped over in one frame

export function scanObstacles(arena) {
  const arenaBox = arena.getBoundingClientRect();
  const rects = [];

  function addRect(box) {
    if (box.right - box.left <= 2 || box.bottom - box.top <= 2) return;
    rects.push({
      left: box.left - arenaBox.left,
      top: box.top - arenaBox.top,
      right: box.right - arenaBox.left,
      bottom: box.bottom - arenaBox.top,
    });
  }

  function addTextRect(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    const textBox = range.getBoundingClientRect();
    const elementBox = element.getBoundingClientRect();
    if (textBox.width > 5 && textBox.height > 5) {
      // Text width for a tight horizontal fit; element top and bottom because a
      // range can misreport the vertical position of block-level spans.
      addRect({ left: textBox.left, top: elementBox.top, right: textBox.right, bottom: elementBox.bottom });
    } else {
      addRect(elementBox);
    }
  }

  function addBorderRects(style, box) {
    const top = parseFloat(style.borderTopWidth) || 0;
    const bottom = parseFloat(style.borderBottomWidth) || 0;
    const left = parseFloat(style.borderLeftWidth) || 0;
    const right = parseFloat(style.borderRightWidth) || 0;
    if (top > 0) addRect({ ...edges(box), bottom: box.top + Math.max(top, MIN_EDGE_THICKNESS) });
    if (bottom > 0) addRect({ ...edges(box), top: box.bottom - Math.max(bottom, MIN_EDGE_THICKNESS) });
    if (left > 0) addRect({ ...edges(box), right: box.left + Math.max(left, MIN_EDGE_THICKNESS) });
    if (right > 0) addRect({ ...edges(box), left: box.right - Math.max(right, MIN_EDGE_THICKNESS) });
  }

  function edges(box) {
    return { left: box.left, top: box.top, right: box.right, bottom: box.bottom };
  }

  function visit(element) {
    if (element.tagName === 'CANVAS') return;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const box = element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;

    if (element.hasAttribute('data-ball-solid')) {
      addRect(box);
      return;
    }
    addBorderRects(style, box);
    if (element.tagName === 'IMG' || element.tagName === 'svg') {
      addRect(box);
      return;
    }
    if (element.children.length === 0) {
      if (element.textContent.trim()) addTextRect(element);
      return;
    }
    for (const child of element.children) visit(child);
  }

  for (const child of arena.children) visit(child);
  return rects;
}
```

- [ ] **Step 6: Write `assets/js/ball/render.mjs`**

```js
// Canvas drawing for the ball, its dock socket, and particles.

const PHASE_COLOR = '#FFD700';

export function lerpColor(from, to, amount) {
  const channel = (hex, start) => parseInt(hex.slice(start, start + 2), 16);
  const mix = (start) => Math.round(channel(from, start) + (channel(to, start) - channel(from, start)) * amount);
  return `rgb(${mix(1)},${mix(3)},${mix(5)})`;
}

export function spawnParticles(particles, x, y, color, count) {
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.5 + Math.random() * 2;
    particles.push({
      x, y, color,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      decay: 0.015 + Math.random() * 0.02,
      radius: 1.5 + Math.random() * 2.5,
    });
  }
}

// Sparks along the surface the ball hit: perpendicular to the collision normal.
export function spawnImpactParticles(particles, x, y, normalAngle, count, color) {
  const tangent = normalAngle + Math.PI / 2;
  for (let index = 0; index < count; index += 1) {
    const angle = tangent + (Math.random() - 0.5) * 1.2;
    const direction = Math.random() < 0.5 ? 1 : -1;
    const speed = 0.3 + Math.random() * 1.2;
    particles.push({
      x, y, color,
      vx: Math.cos(angle) * speed * direction,
      vy: Math.sin(angle) * speed * direction,
      life: 1,
      decay: 0.03 + Math.random() * 0.03,
      radius: 1 + Math.random() * 1.5,
    });
  }
}

export function drawParticles(ctx, particles) {
  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index];
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.vx *= 0.98;
    particle.vy *= 0.98;
    particle.life -= particle.decay;
    if (particle.life <= 0) {
      particles.splice(index, 1);
      continue;
    }
    ctx.globalAlpha = Math.min(particle.life * 1.2, 1);
    ctx.shadowColor = particle.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.radius * particle.life, 0, Math.PI * 2);
    ctx.fillStyle = particle.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

// blend: 0 at resting speed (pink) to 1 at phasing speed (gold).
export function drawBall(ctx, ball, blend) {
  const activeColor = lerpColor(ball.color, PHASE_COLOR, blend);
  const fadeColor = activeColor.replace('rgb', 'rgba').replace(')', ',0)');

  // Squash along the collision normal and stretch across it, without rotating.
  const deformation = ball.squash * 0.3;
  const alongNormal = 1 - deformation;
  const acrossNormal = 1 + deformation;
  const cos = Math.cos(ball.squashAngle);
  const sin = Math.sin(ball.squashAngle);
  const scaleX = alongNormal * cos * cos + acrossNormal * sin * sin;
  const scaleY = alongNormal * sin * sin + acrossNormal * cos * cos;
  const skew = (alongNormal - acrossNormal) * sin * cos;

  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.transform(scaleX, skew, skew, scaleY, 0, 0);
  ctx.shadowColor = activeColor;
  ctx.shadowBlur = 10;

  const body = ctx.createRadialGradient(0, 0, 0, 0, 0, ball.drawRadius);
  body.addColorStop(0, activeColor);
  body.addColorStop(0.95, activeColor);
  body.addColorStop(1, fadeColor);
  ctx.beginPath();
  ctx.arc(0, 0, ball.drawRadius, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();

  const highlightOffset = -ball.drawRadius * 0.3;
  const highlight = ctx.createRadialGradient(
    highlightOffset, highlightOffset, 0,
    highlightOffset, highlightOffset, ball.drawRadius * 0.55,
  );
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  highlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.15)');
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.arc(0, 0, ball.drawRadius, 0, Math.PI * 2);
  ctx.fillStyle = highlight;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.restore();
}

export function drawSocket(ctx, rest, ball) {
  ctx.beginPath();
  ctx.arc(rest.x, rest.y, ball.drawRadius + 3, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(231, 60, 126, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
```

(The socket ring is 0.35 opacity instead of the old 0.15 so it shows on the dark background; the old near-invisible inner dimple is dropped.)

- [ ] **Step 7: Write `assets/js/ball/main.mjs`**

```js
// Wires the ball to the playground: sizes the canvas to the arena, turns pointer
// presses into nudges, and runs the animation loop while the ball is loose.
import * as physics from './physics.mjs';
import * as render from './render.mjs';
import { scanObstacles } from './obstacles.mjs';
import { createStats } from './stats.mjs';

const NUDGE_GRACE_MS = 500;       // after a nudge, ignore the home zone briefly
const LINK_SUPPRESS_MS = 400;     // a press that nudged the ball should not follow a link
const RESIZE_DEBOUNCE_MS = 150;
const CELEBRATION_COLOR = '#FF00FF';

function start() {
  const arena = document.querySelector('[data-ball-arena]');
  const canvas = document.getElementById('ball-canvas');
  if (!arena || !canvas) return;

  const ctx = canvas.getContext('2d');
  const ball = physics.createBall();
  const particles = [];
  const stats = createStats({
    nudgeEl: document.getElementById('ball-nudge-count'),
    returnEl: document.getElementById('ball-return-count'),
  });

  let obstacles = [];
  let rest = { x: 0, y: 0 };
  let running = false;
  let homing = false;
  let docked = false;
  let lastNudgeAt = 0;

  function measure() {
    canvas.width = arena.offsetWidth;
    canvas.height = arena.offsetHeight;
    obstacles = scanObstacles(arena);
    rest = physics.restPosition(canvas.width, ball);
  }

  function drawResting() {
    ball.x = rest.x;
    ball.y = rest.y;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    render.drawSocket(ctx, rest, ball);
    render.drawBall(ctx, ball, 0);
  }

  function sparkImpacts(impacts) {
    for (const impact of impacts) {
      render.spawnImpactParticles(particles, impact.x, impact.y, impact.angle, impact.count, ball.color);
    }
  }

  function celebrateDocking() {
    homing = false;
    docked = true;
    stats.recordReturn();
    render.spawnParticles(particles, rest.x, rest.y, ball.color, 24);
    render.spawnParticles(particles, rest.x, rest.y, CELEBRATION_COLOR, 24);
  }

  function advance() {
    physics.decaySquash(ball);
    const intensity = physics.squashIntensity(ball);
    physics.relaxSpeed(ball);
    physics.move(ball);
    sparkImpacts(physics.collideWalls(ball, canvas.width, canvas.height, intensity));

    const inGrace = Date.now() - lastNudgeAt < NUDGE_GRACE_MS;
    if (!homing && !inGrace && physics.inHomeZone(ball, canvas.width)) homing = true;

    if (homing) {
      if (physics.stepHoming(ball, rest)) celebrateDocking();
      return;
    }
    physics.updatePhasing(ball, obstacles);
    if (!ball.phasing) sparkImpacts(physics.collideRects(ball, obstacles, intensity));
  }

  function frame() {
    if (!docked) advance();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    render.drawSocket(ctx, rest, ball);
    render.drawParticles(ctx, particles);
    render.drawBall(ctx, ball, docked ? 0 : physics.phaseBlend(ball));

    if (docked && particles.length === 0) {
      running = false;
      docked = false;
      return;
    }
    requestAnimationFrame(frame);
  }

  function onPointerDown(event) {
    const arenaBox = arena.getBoundingClientRect();
    const wasResting = !running;
    const result = physics.nudge(ball, event.clientX - arenaBox.left, event.clientY - arenaBox.top);
    if (!result) return;

    lastNudgeAt = Date.now();
    homing = false;
    docked = false;
    stats.recordNudge({ ...result, wasResting });

    const sparkCount = 8 + Math.floor(result.force);
    const ballColor = render.lerpColor(ball.color, '#FFD700', physics.phaseBlend(ball));
    render.spawnParticles(particles, ball.x, ball.y, ballColor, Math.ceil(sparkCount / 2));
    render.spawnParticles(particles, ball.x, ball.y, CELEBRATION_COLOR, Math.floor(sparkCount / 2));

    if (!running) {
      running = true;
      obstacles = scanObstacles(arena);
      requestAnimationFrame(frame);
    }
  }

  function suppressLinkAfterNudge(event) {
    if (Date.now() - lastNudgeAt < LINK_SUPPRESS_MS && event.target.closest('a')) {
      event.preventDefault();
    }
  }

  function onResize() {
    measure();
    if (!running) drawResting();
  }

  measure();
  drawResting();
  stats.load();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(onResize, RESIZE_DEBOUNCE_MS);
  });
  window.addEventListener('load', onResize);

  // Reduced motion: the ball is drawn docked and the counters show, but it cannot be set loose.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  arena.addEventListener('pointerdown', onPointerDown);
  arena.addEventListener('click', suppressLinkAfterNudge, true);
  document.addEventListener('keydown', (event) => {
    const plainH = event.key === 'h' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (plainH && running && !docked) homing = true;
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
```

- [ ] **Step 8: Write the playground content and layout**

Create `content/play/_index.md`:

```markdown
---
title: "Play"
description: "Off the clock: a music map, some writing, and a small pink ball."
---
```

Create `layouts/play/list.html`:

```html
{{ define "head" }}
{{ $playCss := resources.Get "css/play.css" | minify | fingerprint }}
    <link rel="stylesheet" href="{{ $playCss.RelPermalink }}">
{{ end }}

{{ define "main" }}
      <div class="arena" data-ball-arena>
        <canvas id="ball-canvas" aria-hidden="true"></canvas>
        <div class="column play">
          <header class="play__head">
            <h1>Off the clock.</h1>
            <p class="lede">Things I make for fun. The ball in the corner is loose: tap right next to it.</p>
          </header>

          <a class="tile tile--music" href="/music/" data-ball-solid>
            <b>What I listen to</b>
            <span>An interactive map of my music</span>
            <span class="tile__bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
          </a>

          <a class="tile tile--writing" href="/posts/" data-ball-solid>
            <b>Writing</b>
            {{ range first 2 (where site.RegularPages "Section" "posts").ByDate.Reverse }}
            <span>{{ .Title }}</span>
            {{ end }}
            <span class="tile__dots" aria-hidden="true"><i></i><i></i><i></i></span>
          </a>

          <div class="tile tile--ball" data-ball-solid>
            <b>The ball</b>
            <span>nudged <span id="ball-nudge-count">0</span> times &middot; made it home <span id="ball-return-count">0</span> times</span>
          </div>
        </div>
      </div>
{{ end }}

{{ define "scripts" }}
{{ $ball := resources.Get "js/ball/main.mjs" | js.Build (dict "minify" true "target" "es2019") | fingerprint }}
    <script defer src="{{ $ball.RelPermalink }}"></script>
{{ end }}
```

- [ ] **Step 9: Write `assets/css/play.css`**

```css
/* The arena is the ball's box: full width, at least a screen tall. */
.arena {
  position: relative;
  min-height: calc(100vh - 180px);
  padding-bottom: 3rem;
  touch-action: manipulation;
}

#ball-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 2;
}

.play__head { margin: 2.5rem 0 2rem; padding-right: 72px; }
.play__head h1 {
  margin: 0 0 0.4rem;
  color: var(--heading);
  font-size: clamp(2rem, 6vw, 3rem);
  line-height: 1.1;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.tile {
  position: relative;
  display: block;
  overflow: hidden;
  min-height: 108px;
  margin-bottom: 14px;
  padding: 18px 20px;
  border-radius: 12px;
  text-decoration: none;
  transition: transform 0.2s ease;
}
a.tile:hover { transform: translateY(-2px); }
.tile b {
  display: block;
  font-size: 1.3rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.tile > span { display: block; font-size: 0.9rem; opacity: 0.85; }

.tile--music { background: linear-gradient(135deg, #062b3a, #0f6b7a); color: #d5fbff; }
.tile--writing { background: linear-gradient(135deg, #2a1340, #5b1e6e); color: #f6dcff; }
.tile--ball { background: linear-gradient(135deg, #3b0c22, #a01f55); color: #ffe0ec; }

/* Music tile: equaliser bars */
.tile .tile__bars {
  position: absolute;
  right: 20px;
  bottom: 16px;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 44px;
  opacity: 0.7;
}
.tile__bars i {
  display: block;
  width: 6px;
  height: 100%;
  border-radius: 2px;
  background: currentColor;
  transform-origin: bottom;
  animation: bar-bounce 1.4s ease-in-out infinite;
}
.tile__bars i:nth-child(1) { animation-delay: -0.2s; }
.tile__bars i:nth-child(2) { animation-delay: -1.1s; }
.tile__bars i:nth-child(3) { animation-delay: -0.6s; }
.tile__bars i:nth-child(4) { animation-delay: -0.9s; }
.tile__bars i:nth-child(5) { animation-delay: -0.4s; }
.tile__bars i:nth-child(6) { animation-delay: -1.3s; }

@keyframes bar-bounce {
  0%, 100% { transform: scaleY(0.25); }
  50% { transform: scaleY(1); }
}

/* Writing tile: typing dots */
.tile .tile__dots {
  position: absolute;
  right: 20px;
  top: 22px;
  display: flex;
  gap: 5px;
}
.tile__dots i {
  display: block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: dot-pulse 1.2s ease-in-out infinite;
}
.tile__dots i:nth-child(2) { animation-delay: 0.2s; }
.tile__dots i:nth-child(3) { animation-delay: 0.4s; }

@keyframes dot-pulse {
  0%, 100% { opacity: 0.25; }
  50% { opacity: 0.9; }
}

/* Ball tile: slow glow */
.tile--ball { animation: tile-glow 3.5s ease-in-out infinite; }

@keyframes tile-glow {
  0%, 100% { box-shadow: 0 0 0 rgba(231, 60, 126, 0); }
  50% { box-shadow: 0 0 28px rgba(231, 60, 126, 0.35); }
}

@media (prefers-reduced-motion: reduce) {
  .tile, .tile--ball, .tile__bars i, .tile__dots i { animation: none; transition: none; }
  .tile__bars i:nth-child(odd) { transform: scaleY(0.5); }
  .tile__bars i:nth-child(even) { transform: scaleY(0.85); }
}
```

- [ ] **Step 10: Require the playground in the site check**

In `tools/site/check-site.mjs` change the `REQUIRED_URLS` line to:

```js
export const REQUIRED_URLS = ['/index.html', '/favicon.svg', '/posts/index.html', '/play/index.html'];
```

- [ ] **Step 11: Build, check and test**

Run:

```bash
rm -rf public && hugo --minify --panicOnWarning -d public && node tools/site/check-site.mjs public && node --test tools/site/test/*.test.mjs
grep -o 'href=/music/\|href="/music/"' public/play/index.html | head -1
grep -c 'From the Desk of the Robot' public/play/index.html
grep -c 'The Ball Knows' public/play/index.html
ls public/js/ball/ && wc -l assets/js/ball/*.mjs assets/css/*.css
```

Expected: Hugo exits 0 with no warnings; `site check passed`; `# pass 26`, `# fail 0`; the music link prints; the published post title count is `1`; the draft title count is `0`; one fingerprinted `main.*.js` exists; every listed source file is under 200 lines.

- [ ] **Step 12: Check the ball in a browser**

Run `hugo server -p 1313` in the background and open `http://localhost:1313/play/`.

Confirm each of these, at 1280px wide and again at 390px wide:

1. The ball sits in a ring at the upper right of the arena; no console errors.
2. The ball tile shows two numbers (not `0` and `0` if the API is reachable).
3. Clicking right beside the ball launches it; it bounces off the three tiles, the heading text and the arena edges, and leaves sparks.
4. A hard nudge (click very close to the centre) turns it gold and it passes through tiles.
5. Pressing `h` sends it home; on docking there is a burst of particles and the "made it home" number goes up by one.
6. Clicking a tile away from the ball follows its link; clicking a tile right beside the ball nudges the ball and does not navigate.
7. No horizontal scrollbar at 390px.
8. With reduced motion emulated (Chrome DevTools: Rendering, "Emulate CSS media feature prefers-reduced-motion: reduce") and the page reloaded: tiles do not animate, the ball is drawn docked, and clicking beside it does nothing.

Stop the server afterwards. If any item fails, fix it before committing; do not commit a partly working ball.

- [ ] **Step 13: Commit**

```bash
git add assets/js/ball assets/css/play.css content/play layouts/play tools/site
git commit -m "Add the playground page with the roaming ball

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

---

### Task 6: Project notes and final verification

**Files:**
- Modify: `CLAUDE.md` (whole file replaced)

**Interfaces:**
- Consumes: the finished site from Tasks 1 to 5.

- [ ] **Step 1: Replace `CLAUDE.md`**

```markdown
# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project overview

Personal site for Joel Gallant at **joelmgallant.com**, hosted on GitHub Pages and built with Hugo. There is no theme: every layout is in `layouts/`.

The site has two public halves and a set of unlisted pages:

- `/` is the professional landing page. Its copy is in `data/landing.toml`.
- `/play/` is the playground: links to the music map and the blog, plus the physics ball.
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
- `layouts/play/list.html`: playground.
- `layouts/posts/`: blog list and post. `layouts/shortcodes/joel.html` and `robot.html` are the two callouts used in posts.
- `layouts/telos/list.html`: standalone document; does not use `baseof.html`.
- `assets/css/site.css`: variables, base, nav, landing. `blog.css` and `play.css` load only on their pages.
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
- Links are root-relative. There is no `<base>` tag.
- Keep source files under 200 lines.

## Deployment

- Branch `trunk` deploys to GitHub Pages on push via `.github/workflows/hugo.yml`. Work on a branch.
- Custom domain comes from the `CNAME` file.
```

- [ ] **Step 2: Run the full verification**

Run:

```bash
rm -rf public && hugo --minify --panicOnWarning -d public
node tools/site/check-site.mjs public
node --test tools/site/test/*.test.mjs
cmp public/telos/index.html ~/.cache/site-refresh/telos-baseline.html && echo telos-identical
grep -rl -i -E 'fonts\.googleapis|fontawesome|normalize\.css' public/index.html public/play public/posts; echo "cdn-hits-exit=$?"
grep -c 'HUGO_VERSION: 0.172.4' .github/workflows/hugo.yml
git diff --stat trunk -- static/dnd static/fire-and-mountain static/doom static/folk-tastes static/music static/emoji lambda tools/dnd-party-up tools/fire-and-mountain
```

Expected: Hugo exits 0 with no warnings; `site check passed`; `# pass 26`, `# fail 0`; `telos-identical` (or a whitespace-only difference already accepted in Task 2); the grep lists no files and prints `cdn-hits-exit=1`; `1`; and the final `git diff --stat` prints nothing.

- [ ] **Step 3: Browser pass over the whole site**

Run `hugo server -p 1313` in the background. At 1280px and 390px wide, open `/`, `/play/`, `/posts/` and `/posts/2026-03-04-from-the-desk-of-the-robot/` and confirm:

1. No horizontal scroll and no console errors on any page.
2. Nav links go to `/`, `/posts/` and `/play/`, and the current section is highlighted.
3. On `/`: "get in touch" is a `mailto:` link, the LinkedIn and GitHub buttons point at `joelmgallant`, and "cv (pdf)" opens `/resume-joelmgallant.pdf`.
4. The post page shows both callout styles (Joel and robot) readable on the dark background, and code blocks do not overflow at 390px.
5. `/telos/`, `/dnd/` and `/music/` look the same as on the live site.

Take a screenshot of `/` and `/play/` at both widths for Joel. Stop the server afterwards.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md
git commit -m "Update project notes for the site-owned layouts

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"
```

- [ ] **Step 5: Hand over for copy review**

Stop here. Do not merge or push. Report to Joel:

- the screenshots from Step 3,
- that the landing copy in `data/landing.toml` is a draft waiting for his edits,
- that merging `site-refresh` into `trunk` and pushing deploys the site, and is his call.
