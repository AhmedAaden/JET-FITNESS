import type { CurrencyCode } from '../shared/types.ts';

const CURRENCY_SYMBOLS = new Map<CurrencyCode, string>([
  ['GBP', '£'],
  ['USD', '$'],
  ['EUR', '€'],
]);

export function getCurrencySymbol(code?: CurrencyCode | string): string {
  if (code === 'USD' || code === 'EUR' || code === 'GBP') {
    return CURRENCY_SYMBOLS.get(code) ?? '£';
  }
  return '£';
}

export function formatMoney(
  cents: number,
  currency?: CurrencyCode | string,
  decimals = 0,
): string {
  const symbol = getCurrencySymbol(currency);
  const amount = (cents || 0) / 100;
  return `${symbol}${amount.toLocaleString('en-GB', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}
