// Checks a built Hugo site: every baseline URL still exists, required new files
// exist, and public pages do not link to unlisted sections.
// Usage: node tools/site/check-site.mjs <publicDir>
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const UNLISTED_PREFIXES = ['/dnd', '/fire-and-mountain', '/doom', '/folk-tastes', '/telos', '/emoji'];
export const REQUIRED_URLS = ['/index.html', '/favicon.svg', '/posts/index.html', '/play/index.html'];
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
  const path = link.startsWith(SITE_ORIGIN) ? link.slice(SITE_ORIGIN.length) : link;
  return path.split(/[?#]/)[0];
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
