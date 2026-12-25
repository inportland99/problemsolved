import { formatMoney } from './model.mjs';

export function createBalanceCounter({
  section, visual, accessible, cents, duration = 1200,
  Observer = globalThis.IntersectionObserver,
  motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)'),
  requestFrame = callback => requestAnimationFrame(callback),
  cancelFrame = id => cancelAnimationFrame(id),
}) {
  let value = cents;
  let frame = null;
  let inside = false;
  let disposed = false;
  let run = 0;

  function cancel() {
    run++;
    if (frame !== null) cancelFrame(frame);
    frame = null;
  }
  function finish() {
    cancel();
    visual.textContent = formatMoney(value);
  }
  function replay() {
    cancel();
    const current = run;
    accessible.textContent = `${formatMoney(value)} remaining in your Joy Fund.`;
    if (motion.matches || !Observer) { finish(); return; }
    visual.textContent = formatMoney(0);
    let start;
    function tick(timestamp) {
      if (disposed || current !== run) return;
      start ??= timestamp;
      const progress = Math.min(1, (timestamp - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      visual.textContent = formatMoney(Math.round(value * eased));
      if (progress < 1) frame = requestFrame(tick);
      else { frame = null; visual.textContent = formatMoney(value); }
    }
    frame = requestFrame(tick);
  }
  // The real balance is always present for screen readers; visual frames are aria-hidden.
  accessible.textContent = `${formatMoney(value)} remaining in your Joy Fund.`;
  visual.textContent = formatMoney(value);
  const observer = Observer ? new Observer(entries => {
    for (const entry of entries) {
      if (entry.target !== section) continue;
      if (entry.isIntersecting && !inside) { inside = true; replay(); }
      else if (!entry.isIntersecting) { inside = false; finish(); }
    }
  }, { threshold: 0 }) : null;
  observer?.observe(section);
  const changed = () => { if (motion.matches) finish(); };
  motion.addEventListener?.('change', changed);
  return {
    setValue(next) {
      formatMoney(next);
      if (next === value) return;
      value = next;
      accessible.textContent = `${formatMoney(value)} remaining in your Joy Fund.`;
      // Refreshes show the current value immediately; scrolling back replays it.
      finish();
    },
    dispose() {
      disposed = true;
      cancel();
      observer?.disconnect();
      motion.removeEventListener?.('change', changed);
    },
  };
}
