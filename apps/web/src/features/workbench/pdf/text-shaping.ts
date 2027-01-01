import bidiFactory from "bidi-js";

const bidi = bidiFactory();

const ARABIC_SCRIPT_RE =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const HEBREW_SCRIPT_RE = /[\u0590-\u05FF]/;
const BIDI_CONTROL_RE =
  /[\u200E\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF]/g;
const SPECIAL_WHITESPACE_RE = /[\u00A0\u202F\t\r\n]+/g;
const MULTI_SPACE_RE = / {2,}/g;

type ArabicFormTuple = readonly [
  isolated: number,
  final: number | null,
  initial: number | null,
  medial: number | null,
];

const ARABIC_FORMS: Record<number, ArabicFormTuple> = {
  0x0621: [0xfe80, null, null, null], // HAMZA
  0x0622: [0xfe81, 0xfe82, null, null], // ALEF WITH MADDA ABOVE
  0x0623: [0xfe83, 0xfe84, null, null], // ALEF WITH HAMZA ABOVE
  0x0624: [0xfe85, 0xfe86, null, null], // WAW WITH HAMZA ABOVE
  0x0625: [0xfe87, 0xfe88, null, null], // ALEF WITH HAMZA BELOW
  0x0626: [0xfe89, 0xfe8a, 0xfe8b, 0xfe8c], // YEH WITH HAMZA ABOVE
  0x0627: [0xfe8d, 0xfe8e, null, null], // ALEF
  0x0628: [0xfe8f, 0xfe90, 0xfe91, 0xfe92], // BEH
  0x0629: [0xfe93, 0xfe94, null, null], // TEH MARBUTA
  0x062a: [0xfe95, 0xfe96, 0xfe97, 0xfe98], // TEH
  0x062b: [0xfe99, 0xfe9a, 0xfe9b, 0xfe9c], // THEH
  0x062c: [0xfe9d, 0xfe9e, 0xfe9f, 0xfea0], // JEEM
  0x062d: [0xfea1, 0xfea2, 0xfea3, 0xfea4], // HAH
  0x062e: [0xfea5, 0xfea6, 0xfea7, 0xfea8], // KHAH
  0x062f: [0xfea9, 0xfeaa, null, null], // DAL
  0x0630: [0xfeab, 0xfeac, null, null], // THAL
  0x0631: [0xfead, 0xfeae, null, null], // REH
  0x0632: [0xfeaf, 0xfeb0, null, null], // ZAIN
  0x0633: [0xfeb1, 0xfeb2, 0xfeb3, 0xfeb4], // SEEN
  0x0634: [0xfeb5, 0xfeb6, 0xfeb7, 0xfeb8], // SHEEN
  0x0635: [0xfeb9, 0xfeba, 0xfebb, 0xfebc], // SAD
  0x0636: [0xfebd, 0xfebe, 0xfebf, 0xfec0], // DAD
  0x0637: [0xfec1, 0xfec2, 0xfec3, 0xfec4], // TAH
  0x0638: [0xfec5, 0xfec6, 0xfec7, 0xfec8], // ZAH
  0x0639: [0xfec9, 0xfeca, 0xfecb, 0xfecc], // AIN
  0x063a: [0xfecd, 0xfece, 0xfecf, 0xfed0], // GHAIN
  0x0641: [0xfed1, 0xfed2, 0xfed3, 0xfed4], // FEH
  0x0642: [0xfed5, 0xfed6, 0xfed7, 0xfed8], // QAF
  0x0643: [0xfed9, 0xfeda, 0xfedb, 0xfedc], // KAF
  0x0644: [0xfedd, 0xfede, 0xfedf, 0xfee0], // LAM
  0x0645: [0xfee1, 0xfee2, 0xfee3, 0xfee4], // MEEM
  0x0646: [0xfee5, 0xfee6, 0xfee7, 0xfee8], // NOON
  0x0647: [0xfee9, 0xfeea, 0xfeeb, 0xfeec], // HEH
  0x0648: [0xfeed, 0xfeee, null, null], // WAW
  0x0649: [0xfeef, 0xfef0, null, null], // ALEF MAKSURA
  0x064a: [0xfef1, 0xfef2, 0xfef3, 0xfef4], // YEH
};

const LAM_ALEF_LIGATURES: Record<number, readonly [isolated: number, final: number]> = {
  0x0622: [0xfef5, 0xfef6],
  0x0623: [0xfef7, 0xfef8],
  0x0625: [0xfef9, 0xfefa],
  0x0627: [0xfefb, 0xfefc],
};

const TATWEEL = 0x0640;
const LAM = 0x0644;

const isTashkeel = (cp: number): boolean =>
  (cp >= 0x064b && cp <= 0x065f) || cp === 0x0670;

const canJoinNext = (cp: number): boolean => {
  if (cp === TATWEEL) return true;
  const forms = ARABIC_FORMS[cp];
  return Boolean(forms && forms[2] !== null);
};

const canJoinPrev = (cp: number): boolean => {
  if (cp === TATWEEL) return true;
  const forms = ARABIC_FORMS[cp];
  return Boolean(forms && forms[1] !== null);
};

export const hasArabic = (text: string): boolean => ARABIC_SCRIPT_RE.test(text);
export const hasHebrew = (text: string): boolean => HEBREW_SCRIPT_RE.test(text);

export const normalizePdfWhitespace = (text: string): string =>
  text.replace(SPECIAL_WHITESPACE_RE, " ").replace(MULTI_SPACE_RE, " ").trim();

/**
 * Pure-TS contextual Arabic shaper using Unicode Presentation Forms-B (U+FE80..U+FEFC)
 * including all 4 mandatory Lam-Alef ligatures. Transparently skips tashkeel marks
 * when determining neighboring letter connectivity.
 */
export const reshapeArabic = (text: string): string => {
  const codePoints = Array.from(text, (ch) => ch.codePointAt(0) ?? 0);
  const out: number[] = [];

  const findPrevBase = (idx: number): number | null => {
    for (let j = idx - 1; j >= 0; j -= 1) {
      const cp = codePoints[j]!;
      if (!isTashkeel(cp)) return cp;
    }
    return null;
  };

  const findNextBaseIndex = (idx: number): number | null => {
    for (let j = idx + 1; j < codePoints.length; j += 1) {
      const cp = codePoints[j]!;
      if (!isTashkeel(cp)) return j;
    }
    return null;
  };

  for (let i = 0; i < codePoints.length; i += 1) {
    const cp = codePoints[i]!;
    if (isTashkeel(cp)) continue;

    if (cp === TATWEEL) {
      out.push(cp);
      continue;
    }

    const forms = ARABIC_FORMS[cp];
    if (!forms) {
      out.push(cp);
      continue;
    }

    const prevBase = findPrevBase(i);
    const nextIdx = findNextBaseIndex(i);
    const nextBase = nextIdx !== null ? codePoints[nextIdx]! : null;
    const joinsPrev = prevBase !== null && canJoinNext(prevBase) && canJoinPrev(cp);

    if (cp === LAM && nextBase !== null) {
      const ligature = LAM_ALEF_LIGATURES[nextBase];
      if (ligature) {
        out.push(joinsPrev ? ligature[1] : ligature[0]);
        i = nextIdx!;
        continue;
      }
    }

    const joinsNext = nextBase !== null && canJoinNext(cp) && canJoinPrev(nextBase);

    if (joinsPrev && joinsNext && forms[3] !== null) {
      out.push(forms[3]);
    } else if (joinsPrev && forms[1] !== null) {
      out.push(forms[1]);
    } else if (joinsNext && forms[2] !== null) {
      out.push(forms[2]);
    } else {
      out.push(forms[0]);
    }
  }

  let result = "";
  const chunkSize = 4096;
  for (let i = 0; i < out.length; i += chunkSize) {
    result += String.fromCodePoint(...out.slice(i, i + chunkSize));
  }
  return result;
};

export const toVisualPdfLine = (
  logicalLine: string,
  baseDir: "ltr" | "rtl",
): string => {
  const clean = normalizePdfWhitespace(logicalLine);
  if (!clean) return "";
  const shaped = hasArabic(clean) ? reshapeArabic(clean) : clean;
  const levels = bidi.getEmbeddingLevels(shaped, baseDir);
  const reordered = bidi.getReorderedString(shaped, levels);
  return reordered.replace(BIDI_CONTROL_RE, "");
};

export const sanitizeForFont = (
  text: string,
  charset: ReadonlySet<number>,
): string => {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp === 0x20 || charset.has(cp)) {
      out += ch;
    }
  }
  return out;
};

export const prepareVisualText = (
  logicalLine: string,
  baseDir: "ltr" | "rtl",
  charset: ReadonlySet<number>,
): string => sanitizeForFont(toVisualPdfLine(logicalLine, baseDir), charset);

export interface WrapOptions {
  text: string;
  baseDir: "ltr" | "rtl";
  maxWidth: number;
  maxLines: number;
  measureWidth: (visualLine: string) => number;
  charset: ReadonlySet<number>;
}

export const truncateToFit = (
  logical: string,
  baseDir: "ltr" | "rtl",
  maxWidth: number,
  measureWidth: (visualLine: string) => number,
  charset: ReadonlySet<number>,
): string => {
  const ellipsis = "...";
  const chars = Array.from(logical.trim());
  const full = prepareVisualText(logical.trim(), baseDir, charset);
  if (measureWidth(full) <= maxWidth) return full;

  let lo = 0;
  let hi = chars.length;
  let best = prepareVisualText(ellipsis, baseDir, charset);
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = prepareVisualText(
      `${chars.slice(0, mid).join("")}${ellipsis}`,
      baseDir,
      charset,
    );
    if (measureWidth(candidate) <= maxWidth) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
};

const takePrefixFittingWidth = (
  chars: string[],
  startIdx: number,
  baseDir: "ltr" | "rtl",
  maxWidth: number,
  measureWidth: (visualLine: string) => number,
  charset: ReadonlySet<number>,
): number => {
  let lo = 1;
  let hi = chars.length - startIdx;
  let best = 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const visual = prepareVisualText(
      chars.slice(startIdx, startIdx + mid).join(""),
      baseDir,
      charset,
    );
    if (measureWidth(visual) <= maxWidth) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
};

export const wrapLogicalText = ({
  text,
  baseDir,
  maxWidth,
  maxLines,
  measureWidth,
  charset,
}: WrapOptions): string[] => {
  const normalized = normalizePdfWhitespace(text);
  if (!normalized || maxLines <= 0) return [""];

  const wholeVisual = prepareVisualText(normalized, baseDir, charset);
  if (measureWidth(wholeVisual) <= maxWidth) {
    return [wholeVisual];
  }

  if (maxLines === 1) {
    return [truncateToFit(normalized, baseDir, maxWidth, measureWidth, charset)];
  }

  const words = normalized.split(" ").filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!;
    const candidateLogical = current ? `${current} ${word}` : word;
    const candidateVisual = prepareVisualText(candidateLogical, baseDir, charset);

    if (measureWidth(candidateVisual) <= maxWidth) {
      current = candidateLogical;
      continue;
    }

    if (current) {
      lines.push(prepareVisualText(current, baseDir, charset));
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(" ");
        const restVisual = prepareVisualText(rest, baseDir, charset);
        lines.push(
          measureWidth(restVisual) <= maxWidth
            ? restVisual
            : truncateToFit(rest, baseDir, maxWidth, measureWidth, charset),
        );
        return lines;
      }
      current = word;
    } else {
      const chars = Array.from(word);
      let cursor = 0;
      while (cursor < chars.length) {
        if (lines.length === maxLines - 1) {
          const rest = chars.slice(cursor).join("");
          lines.push(truncateToFit(rest, baseDir, maxWidth, measureWidth, charset));
          return lines;
        }
        const fitCount = takePrefixFittingWidth(
          chars,
          cursor,
          baseDir,
          maxWidth,
          measureWidth,
          charset,
        );
        lines.push(
          prepareVisualText(
            chars.slice(cursor, cursor + fitCount).join(""),
            baseDir,
            charset,
          ),
        );
        cursor += fitCount;
      }
      current = "";
    }
  }

  if (current) {
    const finalVisual = prepareVisualText(current, baseDir, charset);
    lines.push(
      measureWidth(finalVisual) <= maxWidth
        ? finalVisual
        : truncateToFit(current, baseDir, maxWidth, measureWidth, charset),
    );
  }

  return lines.length > 0 ? lines.slice(0, maxLines) : [""];
};
