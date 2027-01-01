export const GUIDE_SLUGS = [
  "gemini-free-api-key",
  "google-sheets-receipt-tracker",
  "free-receipt-spreadsheet-template",
  "mcp-accounting-agent",
  "dext-expensify-alternative",
  "osek-patur-receipt-tracker",
] as const;

export type GuideSlug = (typeof GUIDE_SLUGS)[number];

export interface GuideDownload {
  href: string;
  label: string;
  meta: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  steps?: string[];
  downloads?: GuideDownload[];
  externalLink?: {
    href: string;
    label: string;
  };
  internalLink?: {
    href: string;
    label: string;
  };
  code?: string;
}

export interface GuideDoc {
  slug: GuideSlug;
  title: string;
  metaTitle: string;
  metaDescription: string;
  summary: string;
  readTime: string;
  updatedDate: string;
  sections: GuideSection[];
}
