import type { AppLocale, CurrencyCode, InvoiceRecord } from "./types";

const BIDI_MARKS_RE = /[\u200E\u200F\u061C]/g;
const TIGHT_PREFIX_SYMBOLS = new Set(["$", "€", "£"]);

export const getBcp47Locale = (locale: AppLocale | string): string => {
  switch (locale) {
    case "he":
      return "he-IL";
    case "ar":
      return "ar-AE-u-nu-latn";
    case "es":
      return "es-ES";
    case "de":
      return "de-DE";
    case "en":
      return "en-US";
    default:
      return locale;
  }
};

export const formatMoney = (
  amountMillis: number,
  currency: CurrencyCode | string,
  localeOrBcp47: AppLocale | string,
): string => {
  const digits = getCurrencyDecimals(currency);
  const bcp47 = getBcp47Locale(localeOrBcp47);
  let formatter: Intl.NumberFormat;
  try {
    formatter = new Intl.NumberFormat(bcp47, {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  } catch {
    return `${(amountMillis / MILLIS_PER_UNIT).toFixed(digits)} ${currency}`;
  }
  const parts = formatter
    .formatToParts(amountMillis / MILLIS_PER_UNIT)
    .map((part) => ({
      type: part.type,
      value: part.value.replace(BIDI_MARKS_RE, ""),
    }))
    .filter((part) => part.value.length > 0 && part.type !== "literal");

  let result = "";
  for (let i = 0; i < parts.length; i += 1) {
    const curr = parts[i]!;
    const prev = parts[i - 1];
    if (prev) {
      const pairIsCurrencyAndNum =
        (prev.type === "currency" && curr.type !== "currency") ||
        (curr.type === "currency" && prev.type !== "currency");
      if (pairIsCurrencyAndNum) {
        const tightLeading =
          prev.type === "currency" && TIGHT_PREFIX_SYMBOLS.has(prev.value);
        if (!tightLeading) result += "\u202F";
      }
    }
    result += curr.value;
  }
  return result;
};

export const MILLIS_PER_UNIT = 1000;
export const THREE_DECIMAL_CURRENCIES = new Set<string>(["OMR", "KWD"]);

export const getCurrencyDecimals = (currency: CurrencyCode | string): number =>
  THREE_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 3 : 2;

export const getCurrencyStepMillis = (currency: CurrencyCode | string): number =>
  getCurrencyDecimals(currency) === 3 ? 1 : 10;

export const decimalToMillis = (amount: number): number =>
  Math.round(amount * MILLIS_PER_UNIT);

export const millisToDecimal = (millis: number): number =>
  millis / MILLIS_PER_UNIT;

export const millisToNumber = (
  millis: number,
  currency: CurrencyCode | string,
): number =>
  Number((millis / MILLIS_PER_UNIT).toFixed(getCurrencyDecimals(currency)));

/**
 * Splits a VAT-inclusive total (in millis) into integer subtotalMillis + taxMillis.
 * rateBps uses basis points (1800 = 18%, 810 = 8.1%, 1900 = 19%, 2100 = 21%).
 */
export const computeTaxFromTotalMillis = (
  totalMillis: number,
  rateBps: number,
  currency?: CurrencyCode | string,
): { subtotalMillis: number; taxMillis: number } => {
  const roundedTotal = Math.round(totalMillis);
  const sign = roundedTotal < 0 ? -1 : 1;
  const absTotal = Math.abs(roundedTotal);
  const safeRate = Math.max(0, Math.round(rateBps));
  if (safeRate === 0) {
    return { subtotalMillis: roundedTotal, taxMillis: 0 };
  }
  const step = currency ? getCurrencyStepMillis(currency) : 1;
  const rawSubtotal = (absTotal * 10000) / (10000 + safeRate);
  const absSubtotal = Math.min(absTotal, Math.round(rawSubtotal / step) * step);
  const absTax = Math.max(0, absTotal - absSubtotal);
  return {
    subtotalMillis: absSubtotal === 0 ? 0 : sign * absSubtotal,
    taxMillis: absTax === 0 ? 0 : sign * absTax,
  };
};

export const resolveSubtotalMillis = (
  inv: Pick<InvoiceRecord, "subtotalMillis" | "taxMillis" | "amountMillis">,
): number => inv.subtotalMillis ?? inv.amountMillis - (inv.taxMillis ?? 0);

/**
 * Validates that subtotal + tax matches total within one smallest currency unit
 * (10 millis for 2-decimal currencies, 1 milli for 3-decimal OMR/KWD) and that
 * non-zero components share a consistent sign (preventing e.g. positive subtotal
 * + negative tax on a credit note).
 */
export const validateSignedTaxSplit = (
  totalMillis: number,
  subtotalMillis: number,
  taxMillis: number,
  currency: CurrencyCode | string,
): boolean => {
  const tolerance = getCurrencyStepMillis(currency);
  if (Math.abs(subtotalMillis + taxMillis - totalMillis) > tolerance) {
    return false;
  }
  if (subtotalMillis !== 0 && taxMillis !== 0 && Math.sign(subtotalMillis) !== Math.sign(taxMillis)) {
    return false;
  }
  if (totalMillis !== 0) {
    const totalSign = Math.sign(totalMillis);
    if (subtotalMillis !== 0 && Math.sign(subtotalMillis) !== totalSign) {
      return false;
    }
    if (taxMillis !== 0 && Math.sign(taxMillis) !== totalSign) {
      return false;
    }
  }
  return true;
};

export const percentToBps = (percent: number): number =>
  Math.max(0, Math.min(10000, Math.round(percent * 100)));

export const bpsToPercent = (rateBps: number): number =>
  Number((rateBps / 100).toFixed(2));

export const formatTaxRateBps = (rateBps: number): string => {
  const pct = bpsToPercent(rateBps);
  return `${pct % 1 === 0 ? pct.toFixed(0) : pct}%`;
};
