import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');
const block = app.split('/* zw-book-prefill:start */')[1].split('/* zw-book-prefill:end */')[0];
const prefill = new Function(block + '; return zwBookPrefill;')();
test('fragment film picks preserve special punctuation and legacy query links', () => {
  const hash = '#book?service=full-color-change&film=Avery%20Gloss%20Hidden%20Forest%20(SW900-789-S)';
  assert.equal(prefill('?gclid=test', hash, 'film'), 'Avery Gloss Hidden Forest (SW900-789-S)');
  assert.equal(prefill('', hash, 'service'), 'full-color-change');
  assert.equal(prefill('?film=old+film', '#book', 'film'), 'old film');
  assert.equal(prefill('?visit=1', '#book', 'visit'), '1');
  assert.equal(prefill('', '#visualizer?film=no', 'film'), null);
});
for (const [page, expectedPath] of [['films/index.html','/'],['es/films/index.html','/es/']]) {
  test(page + ': every film remains selectable without another crawl URL', () => {
    const html = readFileSync(new URL('../../' + page, import.meta.url), 'utf8');
    const links = [...html.matchAll(/class="film__link" href="([^"]+)"/g)];
    assert.equal(links.length, 1142);
    for (const [,href] of links) {
      const u = new URL(href.replaceAll('&amp;','&'), 'https://zapwrapnaples.com');
      assert.equal(u.pathname,expectedPath);
      assert.equal(u.search,'');
      assert.equal(prefill(u.search,u.hash,'service'),'full-color-change');
      assert.ok(prefill(u.search,u.hash,'film'));
    }
  });
}
