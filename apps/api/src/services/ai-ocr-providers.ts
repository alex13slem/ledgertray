import { z } from "@corgelabs/corge";
import { BRAND_NAME } from "../config/brand";
import {
  currencyCodeSchema,
  supportedLocaleSchema,
} from "../config/collections";
import type { ByokAiProvider } from "./account-store";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "./demo-store";
import { isValidIsoDate } from "./validation";

export const AI_PROVIDER_DEFAULTS: Record<ByokAiProvider, string> = {
  gemini: "gemini-3.5-flash-lite",
  openai: "gpt-4.1-mini",
  anthropic: "claude-haiku-4-5",
  openrouter: "google/gemini-2.5-flash",
};

const isoDate = () => new Date().toISOString().slice(0, 10);
const AI_REQUEST_TIMEOUT_MS = 30_000;

export type AiKeyErrorCode =
  | "AI_KEY_INVALID"
  | "AI_RATE_LIMITED"
  | "AI_TIMEOUT"
  | "AI_PROVIDER_ERROR";

export class InvalidDocumentError extends Error {
  readonly status = 422;
  readonly code: "INVALID_DOCUMENT" | "PDF_UNSUPPORTED_BY_PROVIDER";
  constructor(
    message: string,
    code: "INVALID_DOCUMENT" | "PDF_UNSUPPORTED_BY_PROVIDER" = "INVALID_DOCUMENT",
  ) {
    super(message);
    this.name = "InvalidDocumentError";
    this.code = code;
  }
}

const classifyAiVerifyError = (err: unknown): { code: AiKeyErrorCode; message: string } => {
  if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
    return { code: "AI_TIMEOUT", message: "AI provider verification timed out." };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/(401|403|api[_ -]?key.*(?:not valid|invalid)|invalid.*api[_ -]?key|incorrect.*key|unauthoriz|authentication)/i.test(msg)) {
    return { code: "AI_KEY_INVALID", message: "API key was rejected by the AI provider." };
  }
  if (/(429|rate.?limit|quota|resource_exhausted)/i.test(msg)) {
    return { code: "AI_RATE_LIMITED", message: "AI provider rate limit or quota reached." };
  }
  return { code: "AI_PROVIDER_ERROR", message: "Could not verify API key with provider." };
};

const INVALID_DOC_PATTERN =
  /(empty|corrupt|malformed|invalid.*(image|pdf|document|data|media)|unable to process input|could not process)/i;

const throwProviderError = (status: number, bodyText: string): never => {
  const msg = extractErrorMessage(status, bodyText);
  if (status === 400 && INVALID_DOC_PATTERN.test(msg)) {
    throw new InvalidDocumentError(msg);
  }
  throw new Error(msg);
};

export const extractionResultSchema = z.object({
  isReceipt: z.boolean().default(true).catch(true),
  invoiceNumber: z.string().min(1).catch("INV-UNKNOWN"),
  vendorName: z.string().min(1).catch("Unknown Vendor"),
  vendorEmail: z.string().default("").catch(""),
  supplierTaxId: z.string().optional().catch(undefined),
  currency: currencyCodeSchema.catch("USD"),
  subtotal: z.number().finite().optional().catch(undefined),
  taxRatePercent: z.number().min(0).max(100).optional().catch(undefined),
  taxAmount: z.number().finite().optional().catch(undefined),
  amount: z.number().finite().catch(0),
  invoiceDate: z
    .string()
    .refine(isValidIsoDate)
    .catch(isoDate),
  dueDate: z
    .string()
    .refine(isValidIsoDate)
    .optional()
    .catch(undefined),
  documentLocale: supportedLocaleSchema.catch("en"),
  category: z.enum(EXPENSE_CATEGORIES).catch("Other"),
  ocrConfidence: z.number().min(0).max(1).catch(0.9),
  description: z.string().min(1).catch("Receipt expense"),
});

export type ByokExtractionResult = z.infer<typeof extractionResultSchema>;

const EXTRACTION_PROMPT = [
  "Extract receipt or invoice data from this document.",
  "Return ONLY valid JSON with these exact keys:",
  "invoiceNumber (string, without leading '#' or '№'), vendorName (string), vendorEmail (string),",
  "supplierTaxId (string, optional: VAT/TRN/VATIN/USt-IdNr/NIF/EIN/Dealer ID — identifier value only without trailing tax-type words like 'MWST' or 'VAT', e.g. 'CHE-123.456.789'),",
  "currency ('ILS'|'AED'|'OMR'|'SAR'|'QAR'|'KWD'|'EUR'|'GBP'|'CHF'|'USD'|'CAD'|'AUD'),",
  "subtotal (number, net before tax, optional), taxRatePercent (number e.g. 18, 19, 21, 5, 15, 0, optional),",
  "taxAmount (number, optional), amount (decimal grand total, e.g. 125.50 or 12.375 for OMR/KWD; use negative numbers for credit notes/refunds),",
  "invoiceDate ('YYYY-MM-DD'), dueDate ('YYYY-MM-DD', optional — omit or match invoiceDate if no due date is shown),",
  "documentLocale ('en'|'he'|'ar'|'es'|'de'),",
  `category (${EXPENSE_CATEGORIES.map((c) => `'${c}'`).join("|")}; use 'Professional Services' for photography, design, consulting, or agency work even if vendor name contains 'Studio'; use 'Rent & Studio' only for workspace/office/coworking rent),`,
  "ocrConfidence (number 0..1), description (short line item summary).",
  "Set isReceipt (boolean) to false if the image or document is NOT a receipt, invoice, bill, or tax document (e.g., a pet, person, landscape, blank page, or random object).",
  "Do not wrap in markdown fences.",
].join(" ");

const parseJsonFromModelText = (text: string): unknown => {
  const unfenced = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  try {
    return JSON.parse(unfenced);
  } catch {
    const start = unfenced.indexOf("{");
    const end = unfenced.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(unfenced.slice(start, end + 1));
    }
    throw new Error("Model did not return valid JSON");
  }
};

const extractErrorMessage = (status: number, bodyText: string): string => {
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string } | string;
    };
    if (typeof parsed.error === "string") return parsed.error;
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    // ignore JSON error
  }
  return `Provider returned HTTP ${status}`;
};

const callGemini = async (
  apiKey: string,
  model: string,
  parts: Array<Record<string, unknown>>,
): Promise<string> => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey.trim(),
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
      },
    }),
  });
  const text = await res.text();
  if (!res.ok) throwProviderError(res.status, text);
  const data = JSON.parse(text) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  const candidateParts = data.candidates?.[0]?.content?.parts ?? [];
  return (
    candidateParts.find((p) => typeof p.text === "string" && !p.thought)?.text ??
    candidateParts[0]?.text ??
    ""
  );
};

const callOpenAiCompat = async (opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  content: Array<Record<string, unknown>>;
  extraHeaders?: Record<string, string>;
}): Promise<string> => {
  const res = await fetch(`${opts.baseUrl}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${opts.apiKey}`,
      ...opts.extraHeaders,
    },
    body: JSON.stringify({
      model: opts.model,
      temperature: 0,
      messages: [{ role: "user", content: opts.content }],
    }),
  });
  const text = await res.text();
  if (!res.ok) throwProviderError(res.status, text);
  const data = JSON.parse(text) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
};

const callAnthropic = async (
  apiKey: string,
  model: string,
  content: Array<Record<string, unknown>>,
): Promise<string> => {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      messages: [{ role: "user", content }],
    }),
  });
  const text = await res.text();
  if (!res.ok) throwProviderError(res.status, text);
  const data = JSON.parse(text) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  return data.content?.find((item) => item.type === "text")?.text ?? "";
};

export const testAiProviderKey = async (
  provider: ByokAiProvider,
  apiKey: string,
  model?: string,
): Promise<{
  ok: boolean;
  provider: ByokAiProvider;
  model: string;
  code?: AiKeyErrorCode;
  error?: string;
}> => {
  const resolvedModel = model?.trim() || AI_PROVIDER_DEFAULTS[provider];
  const key = apiKey.trim();
  if (!key) {
    return {
      ok: false,
      provider,
      model: resolvedModel,
      code: "AI_KEY_INVALID",
      error: "API key is empty.",
    };
  }

  try {
    if (provider === "gemini") {
      await callGemini(key, resolvedModel, [{ text: 'Respond with {"ok":true}' }]);
    } else if (provider === "openai") {
      await callOpenAiCompat({
        baseUrl: "https://api.openai.com/v1",
        apiKey: key,
        model: resolvedModel,
        content: [{ type: "text", text: "Reply OK" }],
      });
    } else if (provider === "openrouter") {
      await callOpenAiCompat({
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: key,
        model: resolvedModel,
        content: [{ type: "text", text: "Reply OK" }],
        extraHeaders: { "X-Title": BRAND_NAME },
      });
    } else {
      await callAnthropic(key, resolvedModel, [{ type: "text", text: "Reply OK" }]);
    }
    return { ok: true, provider, model: resolvedModel };
  } catch (err) {
    console.warn("[ai-byok] verify failed:", provider, err instanceof Error ? err.message : err);
    const classified = classifyAiVerifyError(err);
    return {
      ok: false,
      provider,
      model: resolvedModel,
      code: classified.code,
      error: classified.message,
    };
  }
};

export const extractWithByokProvider = async (opts: {
  provider: ByokAiProvider;
  apiKey: string;
  model?: string;
  mimeType: string;
  contentBase64: string;
  fileName: string;
}): Promise<ByokExtractionResult> => {
  const model = opts.model?.trim() || AI_PROVIDER_DEFAULTS[opts.provider];
  const isText =
    opts.mimeType.startsWith("text/") ||
    opts.fileName.toLowerCase().endsWith(".txt");
  const isImage = opts.mimeType.startsWith("image/");
  const isPdf = opts.mimeType === "application/pdf";

  let rawResponse = "";

  if (opts.provider === "gemini") {
    const parts: Array<Record<string, unknown>> = isText
      ? [
          {
            text: `${EXTRACTION_PROMPT}\n\nDocument (${opts.fileName}):\n${Buffer.from(opts.contentBase64, "base64").toString("utf8")}`,
          },
        ]
      : [
          { text: EXTRACTION_PROMPT },
          {
            inline_data: {
              mime_type: opts.mimeType,
              data: opts.contentBase64,
            },
          },
        ];
    rawResponse = await callGemini(opts.apiKey, model, parts);
  } else if (opts.provider === "anthropic") {
    const content: Array<Record<string, unknown>> = isText
      ? [
          {
            type: "text",
            text: `${EXTRACTION_PROMPT}\n\nDocument (${opts.fileName}):\n${Buffer.from(opts.contentBase64, "base64").toString("utf8")}`,
          },
        ]
      : isPdf
        ? [
            {
              type: "document",
              source: {
                type: "base64",
                media_type: "application/pdf",
                data: opts.contentBase64,
              },
            },
            { type: "text", text: EXTRACTION_PROMPT },
          ]
        : [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: opts.mimeType,
                data: opts.contentBase64,
              },
            },
            { type: "text", text: EXTRACTION_PROMPT },
          ];
    rawResponse = await callAnthropic(opts.apiKey, model, content);
  } else {
    const baseUrl =
      opts.provider === "openrouter"
        ? "https://openrouter.ai/api/v1"
        : "https://api.openai.com/v1";
    const content: Array<Record<string, unknown>> = isText
      ? [
          {
            type: "text",
            text: `${EXTRACTION_PROMPT}\n\nDocument (${opts.fileName}):\n${Buffer.from(opts.contentBase64, "base64").toString("utf8")}`,
          },
        ]
      : isImage
        ? [
            { type: "text", text: EXTRACTION_PROMPT },
            {
              type: "image_url",
              image_url: {
                url: `data:${opts.mimeType};base64,${opts.contentBase64}`,
              },
            },
          ]
        : (() => {
            throw new InvalidDocumentError(
              "PDF scanning is not supported by the selected AI provider.",
              "PDF_UNSUPPORTED_BY_PROVIDER",
            );
          })();
    rawResponse = await callOpenAiCompat({
      baseUrl,
      apiKey: opts.apiKey,
      model,
      content,
      ...(opts.provider === "openrouter"
        ? { extraHeaders: { "X-Title": BRAND_NAME } }
        : {}),
    });
  }

  return extractionResultSchema.parse(parseJsonFromModelText(rawResponse));
};

export const guessExpenseCategory = (text: string): ExpenseCategory => {
  const lower = text.toLowerCase();
  if (/cloud|kubernetes|hosting|saas|software|api|domain|server|calendar/.test(lower)) {
    return "Software & Cloud";
  }
  if (/rent|lease|studio|cowork|miete|alquiler|office/.test(lower)) {
    return "Rent & Studio";
  }
  if (/electric|fiber|internet|water|gas|ups|utility|telecom|strom/.test(lower)) {
    return "Utilities";
  }
  if (/audit|legal|consult|security|accounting|retainer|photo|design|steuer/.test(lower)) {
    return "Professional Services";
  }
  if (/uber|taxi|train|flight|fuel|parking|bahn|metro|travel|transport/.test(lower)) {
    return "Travel & Transport";
  }
  if (/supply|supplies|polish|gel|material|kit|pack|bag/.test(lower)) {
    return "Supplies";
  }
  if (/restaurant|coffee|cafe|espresso|bakery|lunch|dinner|meal|catering|food/.test(lower)) {
    return "Meals & Entertainment";
  }
  if (/ads|meta ads|google ads|marketing|campaign|sponsor|promotion|tiktok|instagram/.test(lower)) {
    return "Marketing & Ads";
  }
  if (/laptop|macbook|monitor|printer|scanner|camera|hardware|equipment|pos terminal/.test(lower)) {
    return "Hardware & Equipment";
  }
  if (/bank fee|wire fee|insurance|policy|stripe fee|paddle fee|commission/.test(lower)) {
    return "Bank & Insurance";
  }
  return "Other";
};
