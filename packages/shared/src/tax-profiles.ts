import type { AppLocale, CountryCode, CurrencyCode, TaxProfile } from "./types";

export const TAX_PROFILES: Record<CountryCode, TaxProfile> = {
  IL: {
    code: "IL",
    name: "Israel",
    defaultCurrency: "ILS",
    defaultVatRateBps: 1800,
    ratePresetsBps: [1800, 0],
    taxLabel: "VAT (מע״מ)",
    taxIdLabel: "Dealer ID (עוסק מורשה / ח.פ.)",
    nonVatNote: "Osek Patur / exempt",
  },
  AE: {
    code: "AE",
    name: "United Arab Emirates",
    defaultCurrency: "AED",
    defaultVatRateBps: 500,
    ratePresetsBps: [500, 0],
    taxLabel: "VAT",
    taxIdLabel: "TRN (15 digits)",
  },
  OM: {
    code: "OM",
    name: "Oman",
    defaultCurrency: "OMR",
    defaultVatRateBps: 500,
    ratePresetsBps: [500, 0],
    taxLabel: "VAT",
    taxIdLabel: "VATIN / TIN",
  },
  SA: {
    code: "SA",
    name: "Saudi Arabia",
    defaultCurrency: "SAR",
    defaultVatRateBps: 1500,
    ratePresetsBps: [1500, 0],
    taxLabel: "VAT",
    taxIdLabel: "VAT Number (15 digits)",
  },
  DE: {
    code: "DE",
    name: "Germany",
    defaultCurrency: "EUR",
    defaultVatRateBps: 1900,
    ratePresetsBps: [1900, 700, 0],
    taxLabel: "MwSt",
    taxIdLabel: "USt-IdNr / Steuernr",
    nonVatNote: "Kleinunternehmer §19 UStG",
  },
  AT: {
    code: "AT",
    name: "Austria",
    defaultCurrency: "EUR",
    defaultVatRateBps: 2000,
    ratePresetsBps: [2000, 1300, 1000, 0],
    taxLabel: "USt",
    taxIdLabel: "UID-Nummer",
  },
  CH: {
    code: "CH",
    name: "Switzerland",
    defaultCurrency: "CHF",
    defaultVatRateBps: 810,
    ratePresetsBps: [810, 380, 260, 0],
    taxLabel: "MWST",
    taxIdLabel: "UID (CHE-...)",
  },
  ES: {
    code: "ES",
    name: "Spain",
    defaultCurrency: "EUR",
    defaultVatRateBps: 2100,
    ratePresetsBps: [2100, 1000, 400, 0],
    taxLabel: "IVA",
    taxIdLabel: "NIF / CIF",
  },
  GB: {
    code: "GB",
    name: "United Kingdom",
    defaultCurrency: "GBP",
    defaultVatRateBps: 2000,
    ratePresetsBps: [2000, 500, 0],
    taxLabel: "VAT",
    taxIdLabel: "VAT Reg No",
  },
  US: {
    code: "US",
    name: "United States",
    defaultCurrency: "USD",
    defaultVatRateBps: 0,
    ratePresetsBps: [0],
    taxLabel: "Sales Tax",
    taxIdLabel: "EIN / Tax ID",
  },
  OTHER: {
    code: "OTHER",
    name: "Other / International",
    defaultCurrency: "USD",
    defaultVatRateBps: 0,
    ratePresetsBps: [0, 500, 1000, 1500, 2000],
    taxLabel: "Tax / VAT",
    taxIdLabel: "Tax ID",
  },
};

export const TAX_PROFILE_LIST: readonly TaxProfile[] = Object.values(TAX_PROFILES);

export const getDefaultCountryForLocale = (locale: AppLocale): CountryCode => {
  switch (locale) {
    case "he":
      return "IL";
    case "ar":
      return "AE";
    case "es":
      return "ES";
    case "de":
      return "DE";
    default:
      return "US";
  }
};

export const getDefaultCurrencyForCountry = (country: CountryCode): CurrencyCode =>
  TAX_PROFILES[country].defaultCurrency;

export const getDefaultCurrencyForLocale = (locale: AppLocale): CurrencyCode =>
  TAX_PROFILES[getDefaultCountryForLocale(locale)].defaultCurrency;
