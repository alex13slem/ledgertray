import type { PDFDocument, PDFFont } from "pdf-lib";
import type { AppLocale } from "@/i18n/routing";
import { hasArabic, hasHebrew } from "./text-shaping";

/**
 * Wraps `@pdf-lib/fontkit` so `font.layout()` always uses `script="latn"` and
 * `direction="ltr"`. Without this, fontkit auto-detects `"hebr"` / `"arab"` and
 * reverses the entire glyph array a second time after `bidi-js` already produced
 * visual left-to-right order (breaking mixed Latin/Hebrew/Arabic strings and numbers).
 */
export function createLtrFontkit<T extends { create: (...args: any[]) => any }>(
  baseFontkit: T,
): T {
  return {
    ...baseFontkit,
    create(...args: unknown[]) {
      const font = baseFontkit.create(...args);
      const originalLayout = font.layout.bind(font);
      font.layout = (
        string: string,
        features?: unknown,
        _script?: string,
        language?: string,
      ) => originalLayout(string, features, "latn", language, "ltr");
      return font;
    },
  };
}

export type FontFamilyKey = "hebrew" | "arabic";

export interface ResolvedPdfFont {
  font: PDFFont;
  charset: ReadonlySet<number>;
}

export interface PdfFontSet {
  resolve: (text: string, bold?: boolean) => ResolvedPdfFont;
  primary: (bold?: boolean) => ResolvedPdfFont;
}

const FONT_FILES: Record<FontFamilyKey, { regular: string; semibold: string }> = {
  hebrew: {
    regular: "IBMPlexSansHebrew-Regular.ttf",
    semibold: "IBMPlexSansHebrew-SemiBold.ttf",
  },
  arabic: {
    regular: "IBMPlexSansArabic-Regular.ttf",
    semibold: "IBMPlexSansArabic-SemiBold.ttf",
  },
};

const browserFontCache = new Map<string, Promise<Uint8Array>>();

const defaultFetchFontBytes = (fileName: string): Promise<Uint8Array> => {
  const existing = browserFontCache.get(fileName);
  if (existing) return existing;

  const promise = fetch(`/fonts/${fileName}`, { cache: "force-cache" })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Failed to load font ${fileName} (HTTP ${res.status})`);
      }
      return new Uint8Array(await res.arrayBuffer());
    })
    .catch((err) => {
      browserFontCache.delete(fileName);
      throw err;
    });
  browserFontCache.set(fileName, promise);
  return promise;
};

export async function loadPdfFonts(options: {
  pdfDoc: PDFDocument;
  locale: AppLocale;
  allTexts: readonly string[];
  loadFontBytes?: (fileName: string) => Promise<Uint8Array>;
}): Promise<PdfFontSet> {
  const { pdfDoc, locale, allTexts, loadFontBytes = defaultFetchFontBytes } = options;

  const needsArabic =
    locale === "ar" || allTexts.some((t) => t && hasArabic(t));
  const needsHebrew =
    locale !== "ar" || allTexts.some((t) => t && hasHebrew(t));

  const embedded: Partial<
    Record<FontFamilyKey, { regular: ResolvedPdfFont; semibold: ResolvedPdfFont }>
  > = {};

  const loadFamily = async (family: FontFamilyKey) => {
    const files = FONT_FILES[family];
    const [regBytes, boldBytes] = await Promise.all([
      loadFontBytes(files.regular),
      loadFontBytes(files.semibold),
    ]);
    // MUST pass subset: false to avoid @pdf-lib/fontkit Hebrew/Arabic glyph corruption
    const [regFont, boldFont] = await Promise.all([
      pdfDoc.embedFont(regBytes, { subset: false }),
      pdfDoc.embedFont(boldBytes, { subset: false }),
    ]);
    embedded[family] = {
      regular: { font: regFont, charset: new Set(regFont.getCharacterSet()) },
      semibold: { font: boldFont, charset: new Set(boldFont.getCharacterSet()) },
    };
  };

  const tasks: Array<Promise<void>> = [];
  if (needsArabic) tasks.push(loadFamily("arabic"));
  if (needsHebrew) tasks.push(loadFamily("hebrew"));
  await Promise.all(tasks);

  const primaryKey: FontFamilyKey = locale === "ar" ? "arabic" : "hebrew";
  const pick = (key: FontFamilyKey, bold: boolean): ResolvedPdfFont => {
    const pair = embedded[key] ?? embedded[primaryKey] ?? embedded.hebrew ?? embedded.arabic;
    if (!pair) throw new Error("No PDF fonts loaded.");
    return bold ? pair.semibold : pair.regular;
  };

  return {
    primary: (bold = false) => pick(primaryKey, bold),
    resolve: (text: string, bold = false) => {
      if (hasArabic(text) && embedded.arabic) return pick("arabic", bold);
      if (hasHebrew(text) && embedded.hebrew) return pick("hebrew", bold);
      return pick(primaryKey, bold);
    },
  };
}
