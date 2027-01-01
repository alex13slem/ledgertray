import { z } from "@corgelabs/corge";
import type { AppLocale } from "../config/tax-profiles";

export const isValidIsoDate = (v: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number) as [number, number, number];
  if (y < 2000 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
};

export const validIsoDateSchema = z
  .string()
  .refine(isValidIsoDate, "Must be a valid YYYY-MM-DD date (2000-2100)");

export const safeLocale = (raw: string | undefined): AppLocale => {
  const lower = (raw ?? "").toLowerCase();
  if (lower === "he" || lower === "ar" || lower === "es" || lower === "de") {
    return lower;
  }
  return "en";
};
