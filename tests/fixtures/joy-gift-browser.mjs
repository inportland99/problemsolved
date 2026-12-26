import { initGiftPage } from '/assets/js/joy-gift/page.mjs';
import { createBalanceCounter } from '/assets/js/joy-gift/counter.mjs';
import { formatMoney } from '/assets/js/joy-gift/model.mjs';

const assert = (condition, description) => { if (!condition) throw new Error(description); };
const params = new URLSearchParams(location.search);
const animation = params.has('animation');

try {
  const section = document.querySelector('#joy-fund');
  const expected = formatMoney(Number(section.dataset.remainingCents));
  assert(!document.querySelector('#login-form'), 'no sign-in form');
  assert(!document.querySelector('#gift-screen').hidden, 'direct access, no hidden gift');
  assert(document.querySelector('#balance-visual').textContent === expected, 'balance already rendered before JavaScript');
  assert(document.querySelector('#balance-accessible').textContent.includes(expected), 'accessible real balance');
  assert(document.querySelectorAll('.idea-card').length === 3, 'three idea cards');
  assert(document.querySelectorAll('.questions li').length === 5, 'five existing reflection prompts');
  assert(document.querySelectorAll('#gift-screen img').length === 5, 'hero plus four collage photos');
  assert(new URL(document.querySelector('#hero-photo').src).pathname === '/images/joy-gift/hero.jpg', 'hero remains unchanged');
  assert(document.querySelectorAll('.joy-collage img').length === 4, 'four collage photos');
  assert(getComputedStyle(document.querySelector('.joy-collage')).gridTemplateColumns.split(' ').length === 2, 'two-column collage');
  assert(document.documentElement.scrollWidth <= innerWidth, `no horizontal overflow at ${innerWidth}px`);
  assert(document.querySelector('meta[name="robots"]').content.includes('noindex'), 'noindex metadata');
  for (const image of document.querySelectorAll('#gift-screen img')) {
    assert(new URL(image.src).pathname.startsWith('/images/joy-gift/'), 'ordinary static photo');
    image.loading = 'eager';
    await image.decode();
    assert(image.naturalWidth > 0, 'photo loads');
  }
  for (const image of document.querySelectorAll('.joy-collage img')) {
    assert(image.naturalHeight > image.naturalWidth, 'collage portrait orientation is normalized');
    assert(image.alt && image.hasAttribute('width') && image.hasAttribute('height'), 'accessible photos with reserved dimensions');
  }
  assert(document.documentElement.scrollWidth <= innerWidth, 'loaded collage does not overflow');
  const counter = initGiftPage({
    counterFactory(options) {
      return animation ? createBalanceCounter(options) : createBalanceCounter({ ...options, motion: { matches: true } });
    },
  });
  if (animation) {
    const visual = document.querySelector('#balance-visual');
    const seen = [];
    const observer = new MutationObserver(() => seen.push(visual.textContent));
    observer.observe(visual, { childList: true });
    for (let iteration = 0; iteration < 2; iteration++) {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
      await new Promise(resolve => setTimeout(resolve, 100));
      seen.length = 0;
      section.scrollIntoView({ behavior: 'instant', block: 'center' });
      await new Promise(resolve => setTimeout(resolve, 1450));
      assert(visual.textContent === expected, 'real animation reaches current balance');
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        assert(!seen.includes('$0'), 'reduced motion skips count-up');
        assert(getComputedStyle(document.documentElement).scrollBehavior === 'auto', 'no smooth scrolling');
      } else {
        assert(seen.includes('$0'), `entry ${iteration + 1} replays from zero`);
        assert(seen.some(value => value !== '$0' && value !== expected), 'intermediate animation frames');
      }
    }
    observer.disconnect();
  }
  if (!params.has('preview')) counter.dispose();
  document.documentElement.dataset.status = params.has('preview') ? 'preview' : 'passed';
} catch (error) {
  document.documentElement.dataset.status = 'failed';
  const failure = document.createElement('pre');
  failure.id = 'browser-failure';
  failure.textContent = error.stack;
  document.body.append(failure);
}
