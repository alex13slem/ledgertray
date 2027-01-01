import { corge, z } from "@corgelabs/corge";

export const invoiceStatusSchema = z.enum([
  "in_review",
  "approved",
  "returned",
]);

export const supportedLocaleSchema = z.enum(["en", "he", "ar", "es", "de"]);
export const currencyCodeSchema = z.enum([
  "ILS",
  "AED",
  "OMR",
  "SAR",
  "QAR",
  "KWD",
  "EUR",
  "GBP",
  "CHF",
  "USD",
  "CAD",
  "AUD",
]);

export const countryCodeSchema = z.enum([
  "IL",
  "AE",
  "OM",
  "SA",
  "DE",
  "AT",
  "CH",
  "ES",
  "GB",
  "US",
  "OTHER",
]);

export const invoiceSourceSchema = z.enum([
  "upload",
  "email",
  "telegram",
  "whatsapp",
  "seed",
]);

/**
 * Minimal platform Firestore collections.
 * Customer receipt files and invoice rows live in the customer's own Google Drive
 * and Google Sheets — LedgerTray only stores account plumbing, settings,
 * encrypted OAuth/BYOK credentials, and messaging chat bindings.
 */
export const collections = corge.define.collections({
  workspacePulse: {
    schema: z.object({
      userId: corge.schemas.entryId,
      workspaceId: z.string().min(1),
      seq: z.number().int().nonnegative(),
      eventId: z.string().min(1),
      eventType: z.enum([
        "receipt.received",
        "receipt.updated",
        "receipt.decided",
        "receipt.deleted",
        "billing.updated",
        "messaging.linked",
        "workspace.reset",
      ]),
      source: z.enum([
        "upload",
        "email",
        "telegram",
        "whatsapp",
        "mcp",
        "billing",
        "web",
      ]),
      invoiceId: z.string().optional(),
      vendorName: z.string().optional(),
      invoiceNumber: z.string().optional(),
      count: z.number().int().positive().optional(),
      updatedAt: z.string().min(1),
    }),
    rbac: {
      user: { own: ["read"] },
      admin: { any: ["*"] },
    },
  },
});

declare module "@corgelabs/corge" {
  interface Register {
    collections: typeof collections;
  }
}
