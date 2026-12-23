/** Money is a whole number of the smallest unit: 12.50 is 1250. Fractions like 0.1 aren't exact in a computer, and a bill has to add up to the cent. */
export type Money = number;

export const CURRENCIES = ['KES', 'UGX', 'TZS', 'RWF', 'NGN', 'GHS', 'ZAR', 'USD', 'EUR', 'GBP'];

/** How many digits a currency has after the point: 2 for KES, 0 for UGX. */
export function digits(currency: string): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function show(amount: Money, currency: string): string {
  const d = digits(currency);
  const whole = amount % 10 ** d === 0;
  return `${currency} ${(amount / 10 ** d).toLocaleString('en', { minimumFractionDigits: whole ? 0 : d, maximumFractionDigits: d })}`;
}

/** An amount as it's put into a box to be changed. */
export const plain = (amount: Money, currency: string): string => (amount / 10 ** digits(currency)).toFixed(amount % 10 ** digits(currency) ? digits(currency) : 0);

/** Reads what someone typed, like 1,250.50. Undefined if it isn't an amount of money. */
export function read(text: string, currency: string): Money | undefined {
  const clean = text.trim().replace(/^[A-Za-z]{3}\s*/, '').replace(/\s/g, '');
  const m = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d*))?$/.exec(clean);
  if (!m) return undefined;
  const d = digits(currency), after = m[2] ?? '';
  if (after.replace(/0+$/, '').length > d) return undefined;
  const value = Number(m[1]!.replaceAll(',', '') + after.slice(0, d).padEnd(d, '0'));
  return value <= 1e12 ? value : undefined;
}

/**
 * Splits an amount by weight so that the parts add up to it exactly. What's left after rounding down goes, one unit
 * each, to those who lost most by the rounding. Among equals it starts at `turn`, so that over many bills it isn't
 * always the same person who pays the odd cent.
 */
export function divide(amount: Money, weights: number[], turn = 0): Money[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return weights.map(() => 0);
  const exact = weights.map(w => (amount * w) / total);
  const parts = exact.map(Math.floor);
  const n = weights.length;
  const order = weights.map((_, i) => i).filter(i => weights[i]! > 0)
    .sort((a, b) => Math.round(((exact[b]! - parts[b]!) - (exact[a]! - parts[a]!)) * 1e6) || ((a - turn % n + n) % n) - ((b - turn % n + n) % n));
  let left = amount - parts.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i++, left--) parts[order[i % order.length]!]!++;
  return parts;
}
