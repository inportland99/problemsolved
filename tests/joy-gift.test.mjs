import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { validateGift, formatMoney, remainingPercent } from '../src/assets/js/joy-gift/model.mjs';
import { createBalanceCounter } from '../src/assets/js/joy-gift/counter.mjs';
import { initGiftPage } from '../src/assets/js/joy-gift/page.mjs';

const gift = {
  id: 'main', recipient_name: 'Recipient', invitation: 'An invitation.', signature: 'With love',
  original_cents: 1000000, remaining_cents: 987654,
};

test('money formatting preserves cents, zero, and the original fund', () => {
  assert.equal(formatMoney(1000000), '$10,000');
  assert.equal(formatMoney(987654), '$9,876.54');
  assert.equal(formatMoney(0), '$0');
  for (const value of [-1, NaN, Infinity, '100', 1.5]) assert.throws(() => formatMoney(value));
  assert.equal(remainingPercent(gift), 98.7654);
});

test('gift validation rejects invalid balances or missing content', () => {
  assert.deepEqual(validateGift({ ...gift, extra: 'not copied' }), gift);
  for (const patch of [
    { id: 'other' }, { original_cents: 0 }, { original_cents: 2147483648 },
    { remaining_cents: -1 }, { remaining_cents: 1000001 }, { remaining_cents: '5' },
    { remaining_cents: 1.5 }, { recipient_name: '' }, { signature: ' ' }, { invitation: null },
  ]) assert.throws(() => validateGift({ ...gift, ...patch }));
  assert.equal(validateGift({ ...gift, remaining_cents: 0 }).remaining_cents, 0);
});

function harness({ reduced = false, noObserver = false } = {}) {
  let observer, listener, id = 0;
  const frames = new Map();
  const visual = { textContent: '' }, accessible = { textContent: '' }, section = {};
  const motion = { matches: reduced, addEventListener(_type, fn) { listener = fn; }, removeEventListener() {} };
  class Observer {
    constructor(callback) { this.callback = callback; observer = this; }
    observe() {}
    disconnect() { this.disconnected = true; }
  }
  const counter = createBalanceCounter({
    section, visual, accessible, cents: gift.remaining_cents,
    motion, Observer: noObserver ? null : Observer,
    requestFrame(fn) { frames.set(++id, fn); return id; },
    cancelFrame(key) { frames.delete(key); },
  });
  return {
    counter, visual, accessible, frames,
    enter() { observer.callback([{ target: section, isIntersecting: true }]); },
    leave() { observer.callback([{ target: section, isIntersecting: false }]); },
    tick(time) { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn(time)); },
    reduce() { motion.matches = true; listener(); },
    get observer() { return observer; },
  };
}

test('count-up replays every time the fund re-enters view', () => {
  const h = harness();
  assert.equal(h.visual.textContent, '$9,876.54');
  h.enter();
  assert.equal(h.visual.textContent, '$0');
  assert.match(h.accessible.textContent, /\$9,876\.54 remaining/);
  h.tick(0); h.tick(600);
  assert.notEqual(h.visual.textContent, '$0');
  assert.notEqual(h.visual.textContent, '$9,876.54');
  const midway = h.visual.textContent;
  h.enter();
  assert.equal(h.visual.textContent, midway);
  h.tick(1200);
  assert.equal(h.visual.textContent, '$9,876.54');
  h.leave(); h.enter();
  assert.equal(h.visual.textContent, '$0');
  h.counter.dispose();
  assert.equal(h.frames.size, 0);
  assert.equal(h.observer.disconnected, true);
});

test('reduced motion and missing-observer fallback show the final balance', () => {
  const h = harness({ reduced: true });
  h.enter();
  assert.equal(h.visual.textContent, '$9,876.54');
  assert.equal(h.frames.size, 0);
  assert.equal(harness({ noObserver: true }).visual.textContent, '$9,876.54');
});

test('motion changes and balance updates cancel in-flight animation', () => {
  const h = harness();
  h.enter(); h.tick(0); h.reduce();
  assert.equal(h.visual.textContent, '$9,876.54');
  assert.equal(h.frames.size, 0);
  h.counter.setValue(0);
  assert.equal(h.visual.textContent, '$0');
  assert.match(h.accessible.textContent, /\$0 remaining/);
  assert.throws(() => h.counter.setValue(-1));
});

test('page bootstrap uses the rendered balance and requires no API', () => {
  let options;
  const elements = {
    '#joy-fund': { dataset: { remainingCents: '987654' } },
    '#balance-visual': {}, '#balance-accessible': {},
  };
  const instance = {};
  assert.equal(initGiftPage({
    doc: { querySelector: selector => elements[selector] },
    counterFactory(value) { options = value; return instance; },
  }), instance);
  assert.equal(options.cents, 987654);
  elements['#joy-fund'].dataset.remainingCents = '-1';
  assert.throws(() => initGiftPage({ doc: { querySelector: selector => elements[selector] } }));
  assert.equal(initGiftPage({ doc: { querySelector: () => null } }), null);
});

test('Eleventy data formats the actual editable balance at build time', async () => {
  const require = createRequire(import.meta.url);
  const data = await require('../src/_data/joyGift.js')();
  const source = JSON.parse(readFileSync(new URL('../src/_data/joy_fund.json', import.meta.url), 'utf8'));
  assert.equal(data.remainingDisplay, formatMoney(source.remaining_cents));
  assert.equal(data.originalDisplay, formatMoney(source.original_cents));
  assert.equal(data.remainingPercent, remainingPercent(source));
});

test('gift is unlisted and statically rendered without authentication', () => {
  const page = readFileSync(new URL('../src/shefali.njk', import.meta.url), 'utf8');
  assert.match(page, /eleventyExcludeFromCollections: true/);
  assert.match(page, /noindex, nofollow, noarchive, noimageindex/);
  assert.match(page, /connect-src 'none'/);
  assert.doesNotMatch(page, /login|sign-out|supabase|gift-template|<form/);
  assert.match(page, /id="balance-visual"[^>]*>{{ joyGift.remainingDisplay }}/);
  assert.equal((page.match(/\/images\/joy-gift\//g) || []).length, 5);
  const navigation = readFileSync(new URL('../src/_includes/base.njk', import.meta.url), 'utf8');
  assert.doesNotMatch(navigation, /\/shefali\//);
});

test('approved collage uses four optimized joy photos without replacing the hero', () => {
  const page = readFileSync(new URL('../src/shefali.njk', import.meta.url), 'utf8');
  assert.match(page, /id="hero-photo" src="{{ '\/images\/joy-gift\/hero\.jpg' \| url }}"/);
  assert.doesNotMatch(page, /memory-one\.jpg|memory-two\.jpg|IMG_\d+\.jpeg/);
  assert.equal((page.match(/class="joy-tile"/g) || []).length, 4);
  for (const name of ['cabin', 'tropical', 'ocean', 'rain']) {
    const image = readFileSync(new URL(`../src/images/joy-gift/joy-${name}.webp`, import.meta.url));
    assert.equal(image.toString('ascii', 0, 4), 'RIFF');
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    assert.ok(image.length < 250000, `${name} is optimized for the collage`);
    assert.match(page, new RegExp(`joy-${name}\\.webp`));
  }
});
