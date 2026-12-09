// Ad attribution for quote requests. The logic ships inside app.js between the
// zw-attr markers; the test runs that exact block, so there is no second copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const appJs = readFileSync(fileURLToPath(new URL('../../app.js', import.meta.url)), 'utf8');
const block = appJs.split('/* zw-attr:start */')[1]?.split('/* zw-attr:end */')[0];
assert.ok(block, 'app.js must contain the zw-attr block');
const { pick, resolve, label, tagWhatsApp } = new Function(
  block + '; return { pick: zwPickAttribution, resolve: zwResolveAttribution, label: zwSourceLabel, tagWhatsApp: zwTagWhatsApp };'
)();

test('picks click ids and utm fields from the landing URL and ignores everything else', () => {
  // Arrange
  const search = '?gclid=abc123&utm_source=google&utm_medium=cpc&foo=bar&wbraid=w1';
  // Act
  const attr = pick(search);
  // Assert
  assert.deepEqual(attr, { utm_source: 'google', utm_medium: 'cpc', gclid: 'abc123', wbraid: 'w1' });
});

test('returns an empty object for a URL with no campaign fields', () => {
  assert.deepEqual(pick(''), {});
  assert.deepEqual(pick('?page=2'), {});
});

test('caps every stored value at 200 characters', () => {
  const attr = pick('?gclid=' + 'x'.repeat(500));
  assert.equal(attr.gclid.length, 200);
});

test('keeps the landing attribution when the visitor moves to a page without parameters', () => {
  const stored = JSON.stringify({ gclid: 'abc123' });
  assert.deepEqual(resolve({}, stored), { gclid: 'abc123' });
});

test('a fresh ad click on the current URL replaces what was stored', () => {
  const stored = JSON.stringify({ gclid: 'old' });
  assert.deepEqual(resolve({ gclid: 'new' }, stored), { gclid: 'new' });
});

test('ignores broken or tampered storage instead of throwing', () => {
  assert.deepEqual(resolve({}, 'not json'), {});
  assert.deepEqual(resolve({}, null), {});
  assert.deepEqual(resolve({}, JSON.stringify({ gclid: { nested: 1 }, evil: 'x', utm_source: 'ig' })), { utm_source: 'ig' });
  assert.deepEqual(resolve({}, JSON.stringify(['gclid'])), {});
});

test('labels any Google click id as Google Ads', () => {
  assert.equal(label({ gclid: 'a' }), 'Google Ads');
  assert.equal(label({ gbraid: 'a' }), 'Google Ads');
  assert.equal(label({ wbraid: 'a', utm_source: 'newsletter' }), 'Google Ads');
});

test('labels a utm visit by source and medium, and an organic visit by nothing', () => {
  assert.equal(label({ utm_source: 'instagram', utm_medium: 'social' }), 'instagram / social');
  assert.equal(label({ utm_source: 'tiktok' }), 'tiktok');
  assert.equal(label({}), '');
});

test('adds the Google note to a WhatsApp link that has a finished sentence', () => {
  const href = 'https://wa.me/12394065533?text=' + encodeURIComponent("Hi Denys, I'd like an estimate.");
  const out = new URL(tagWhatsApp(href, 'Google Ads'));
  assert.equal(out.searchParams.get('text'), "Hi Denys, I'd like an estimate. (found you on Google)");
});

test('puts the note first when the message ends with a blank for the visitor to fill in', () => {
  const href = 'https://wa.me/12394065533?text=' + encodeURIComponent('Hi! I want to see my car in a wrap: ');
  const out = new URL(tagWhatsApp(href, 'Google Ads'));
  assert.equal(out.searchParams.get('text'), '(found you on Google)\nHi! I want to see my car in a wrap: ');
});

test('gives a bare WhatsApp link a short opener with the note', () => {
  const out = new URL(tagWhatsApp('https://wa.me/12394065533', 'Google Ads'));
  assert.equal(out.searchParams.get('text'), 'Hi! (found you on Google)');
});

test('tags a link once, and leaves non-ad visitors and other links alone', () => {
  const once = tagWhatsApp('https://wa.me/12394065533', 'Google Ads');
  assert.equal(tagWhatsApp(once, 'Google Ads'), once);
  assert.equal(tagWhatsApp('https://wa.me/12394065533', ''), 'https://wa.me/12394065533');
  assert.equal(tagWhatsApp('https://wa.me/12394065533', 'instagram / social'), 'https://wa.me/12394065533');
  assert.equal(tagWhatsApp('tel:+12394065533', 'Google Ads'), 'tel:+12394065533');
});
