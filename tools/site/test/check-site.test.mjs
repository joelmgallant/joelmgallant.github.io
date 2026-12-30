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

test('unlistedLinks ignores query strings and fragments', () => {
  const html = '<a href="/telos#top">a</a><a href="/doom?x=1">b</a><a href="/music/#doom">c</a>';
  assert.deepEqual(unlistedLinks(html), ['/telos#top', '/doom?x=1']);
});
