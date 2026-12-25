export function validateGift(value) {
  if (!value || value.id !== 'main' ||
      !Number.isSafeInteger(value.original_cents) || value.original_cents <= 0 || value.original_cents > 2147483647 ||
      !Number.isSafeInteger(value.remaining_cents) || value.remaining_cents < 0 || value.remaining_cents > value.original_cents) {
    throw new Error('The gift balance is unavailable.');
  }
  for (const [key, max] of [['recipient_name', 100], ['invitation', 2000], ['signature', 200]]) {
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].length > max) {
      throw new Error('The gift details are unavailable.');
    }
  }
  return Object.fromEntries(['id', 'recipient_name', 'invitation', 'signature', 'original_cents', 'remaining_cents']
    .map(key => [key, value[key]]));
}

export function formatMoney(cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) throw new Error('Invalid balance.');
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function remainingPercent(gift) {
  return gift.remaining_cents / gift.original_cents * 100;
}
