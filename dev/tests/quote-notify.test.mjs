// Telegram text of a new quote request: the owner must see at a glance
// whether the request came from a paid Google click.
import test from 'node:test';
import assert from 'node:assert/strict';
import { messageText, sourceLabel } from '../supabase/functions/quote-notify/lib.ts';

const base = { car: 'BMW X6', contact: '+12395550100' };

test('a request with a Google click id is marked as Google Ads without the raw id', () => {
  const text = messageText({ ...base, campaign: { gclid: 'Cj0KCQiA-long-click-id', utm_source: 'google' } }, 0);
  assert.match(text, /Источник: Google Ads \(реклама\)/);
  assert.doesNotMatch(text, /Cj0KCQiA/);
});

test('iOS click ids count as Google Ads too', () => {
  assert.equal(sourceLabel({ gbraid: 'x' }), 'Google Ads (реклама)');
  assert.equal(sourceLabel({ wbraid: 'x' }), 'Google Ads (реклама)');
});

test('a utm visit shows source and medium, an organic visit shows no source line', () => {
  assert.equal(sourceLabel({ utm_source: 'instagram', utm_medium: 'social' }), 'instagram / social');
  assert.equal(sourceLabel({ utm_source: 'tiktok' }), 'tiktok');
  assert.equal(sourceLabel({}), '');
  assert.equal(sourceLabel(undefined), '');
  assert.doesNotMatch(messageText({ ...base, campaign: {} }, 0), /Источник/);
});
