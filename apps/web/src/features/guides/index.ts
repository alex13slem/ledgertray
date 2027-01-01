import type { AppLocale } from "@/i18n/routing";
import { DEXT_ALTERNATIVE_GUIDE } from "./guide-dext-alternative";
import { FREE_TEMPLATE_GUIDE } from "./guide-free-template";
import { GEMINI_KEY_GUIDE } from "./guide-gemini-key";
import { GOOGLE_SHEETS_GUIDE } from "./guide-google-sheets";
import { MCP_AGENT_GUIDE } from "./guide-mcp-agent";
import { OSEK_PATUR_GUIDE } from "./guide-osek-patur";
import { GUIDE_SLUGS, type GuideDoc, type GuideSlug } from "./types";

export { GUIDE_SLUGS, type GuideDoc, type GuideSlug };

const GUIDE_MAP: Record<GuideSlug, Record<AppLocale, GuideDoc>> = {
  "gemini-free-api-key": GEMINI_KEY_GUIDE,
  "google-sheets-receipt-tracker": GOOGLE_SHEETS_GUIDE,
  "free-receipt-spreadsheet-template": FREE_TEMPLATE_GUIDE,
  "mcp-accounting-agent": MCP_AGENT_GUIDE,
  "dext-expensify-alternative": DEXT_ALTERNATIVE_GUIDE,
  "osek-patur-receipt-tracker": OSEK_PATUR_GUIDE,
};

export function isGuideSlug(value: string): value is GuideSlug {
  return (GUIDE_SLUGS as readonly string[]).includes(value);
}

export function getGuide(locale: AppLocale, slug: GuideSlug): GuideDoc {
  return GUIDE_MAP[slug][locale];
}

export function getAllGuides(locale: AppLocale): GuideDoc[] {
  return GUIDE_SLUGS.map((slug) => GUIDE_MAP[slug][locale]);
}
