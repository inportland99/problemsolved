import { createBalanceCounter } from './counter.mjs';
import { formatMoney } from './model.mjs';

export function initGiftPage({ doc = document, counterFactory = createBalanceCounter } = {}) {
  const section = doc.querySelector('#joy-fund');
  if (!section) return null;
  const cents = Number(section.dataset.remainingCents);
  formatMoney(cents);
  return counterFactory({
    section,
    visual: doc.querySelector('#balance-visual'),
    accessible: doc.querySelector('#balance-accessible'),
    cents,
  });
}
