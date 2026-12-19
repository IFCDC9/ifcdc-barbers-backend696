// Exact Beauty tax math. Rates are stored as integer thousandths of a percent
// so 6.625% is 6625 and is never rounded to a nearby basis-point value.
export const BEAUTY_NJ_TAX_RATE = '6.625';
export const BEAUTY_NJ_TAX_MILLI_PERCENT = 6625;
export const BEAUTY_TAXABLE_CATEGORIES = [
  'Clippers & trimmers', 'Blades & accessories', 'Hair care',
  'Beard & shaving', 'Skin & beauty', 'Braids & locs', 'Salon essentials',
];

export function formatBeautyTaxRate(milliPercent) {
  if (!Number.isSafeInteger(milliPercent) || milliPercent < 0) throw Error('tax_treatment_unconfigured');
  const whole = Math.floor(milliPercent / 1000);
  const frac = String(milliPercent % 1000).padStart(3, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : String(whole);
}

export function parseBeautyTaxRate(raw) {
  const value = String(raw || '').trim();
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(value)) return null;
  const [whole, frac = ''] = value.split('.');
  const milliPercent = Number(whole) * 1000 + Number((frac + '000').slice(0, 3));
  if (!Number.isSafeInteger(milliPercent) || milliPercent < 0 || milliPercent > 20000) return null;
  return milliPercent;
}

export function beautyTaxCentsFromMilli(baseCents, milliPercent) {
  if (!Number.isSafeInteger(baseCents) || baseCents < 0) throw Error('Invalid basket');
  if (!Number.isSafeInteger(milliPercent) || milliPercent < 0 || milliPercent > 20000) throw Error('tax_treatment_unconfigured');
  const taxCents = Number((BigInt(baseCents) * BigInt(milliPercent) * 2n + 100000n) / 200000n);
  if (!Number.isSafeInteger(taxCents) || taxCents < 0) throw Error('tax_treatment_unconfigured');
  return taxCents;
}

export function beautyCategoryTaxable(category) {
  return BEAUTY_TAXABLE_CATEGORIES.includes(category);
}

export function beautyLiveTaxMilliPercent(env = {}) {
  const mode = String(env.BEAUTY_TAX_MODE || '').trim();
  if (mode === 'configured_rate') return parseBeautyTaxRate(env.BEAUTY_TAX_RATE);
  if (mode === 'configured_bps') {
    const bps = Number(env.BEAUTY_TAX_BPS);
    if (!Number.isSafeInteger(bps) || bps < 0 || bps > 2000) return null;
    return bps * 10;
  }
  return null;
}
