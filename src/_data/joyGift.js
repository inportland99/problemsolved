const { readFileSync } = require('node:fs');
const path = require('node:path');

module.exports = async function() {
  const { validateGift, formatMoney, remainingPercent } = await import('../assets/js/joy-gift/model.mjs');
  const gift = validateGift(JSON.parse(readFileSync(path.join(__dirname, 'joy_fund.json'), 'utf8')));
  return {
    ...gift,
    remainingDisplay: formatMoney(gift.remaining_cents),
    originalDisplay: formatMoney(gift.original_cents),
    remainingPercent: remainingPercent(gift),
  };
};
