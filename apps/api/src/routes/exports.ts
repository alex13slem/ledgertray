import { corge, z } from "@corgelabs/corge";
import { TAX_PROFILES } from "../config/tax-profiles";
import { accountStore } from "../services/account-store";
import { recordAnalyticsEvent } from "../services/analytics";
import {
  buildAccountantCsv,
  buildAccountantSummary,
  filterInvoicesForPeriod,
  resolveSubtotalMillis,
} from "../services/accountant-export";
import { getCallerMode, getCallerTenant } from "../services/demo-auth";
import { getWorkspaceName } from "../services/demo-store";
import { resolveWorkspaceBilling } from "../services/entitlements";
import { listWorkspaceInvoices } from "../services/ledger-repository";
import { validIsoDateSchema } from "../services/validation";

const accountantExportInput = z.strictObject({
  fromDate: validIsoDateSchema,
  toDate: validIsoDateSchema,
  status: z.enum(["approved", "all"]).default("approved"),
});

export const exportRoutes = {
  "exports-accountant": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/exports/accountant",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Generate accountant VAT period summary and formula-safe UTF-8 BOM CSV.",
    mcp: false,
    input: accountantExportInput,
    handler: async ({ input, callerAuth, corge: ctx }) => {
      if (input.toDate < input.fromDate) {
        return ctx.errors.httpError(
          400,
          "End date cannot be earlier than start date.",
          "INVALID_DATE_RANGE",
        );
      }
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      if (mode === "live") {
        const billing = await resolveWorkspaceBilling(ctx, tenantId, "live");
        if (!billing.entitlements.accountantExport) {
          recordAnalyticsEvent(ctx, "export_accountant_paywall_hit");
          return ctx.errors.httpError(
            403,
            "Accountant VAT export requires LedgerTray Pro.",
            "PRO_REQUIRED",
          );
        }
      }

      const profile = accountStore.getProfile(tenantId);
      const taxProfile = TAX_PROFILES[profile.countryCode] ?? TAX_PROFILES.OTHER;
      const businessName = getWorkspaceName(tenantId, profile.businessName);
      const generatedAt = new Date().toISOString();
      const { invoices } = await listWorkspaceInvoices(tenantId, mode);
      const filtered = filterInvoicesForPeriod(invoices, {
        fromDate: input.fromDate,
        toDate: input.toDate,
        status: input.status,
      });
      const summary = buildAccountantSummary(filtered, {
        vatRegistered: profile.vatRegistered,
      });
      const csv = buildAccountantCsv(filtered, summary, {
        businessName,
        businessTaxId: profile.businessTaxId,
        fromDate: input.fromDate,
        toDate: input.toDate,
        status: input.status,
        countryName: taxProfile.name,
        taxLabel: taxProfile.taxLabel,
        vatRegistered: profile.vatRegistered,
        nonVatNote: taxProfile.nonVatNote,
      });
      const safeSlug =
        businessName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
        "ledgertray";
      const fileName = `ledgertray-${safeSlug}-${input.fromDate}_${input.toDate}.csv`;
      const pdfFileName = `ledgertray-${safeSlug}-${input.fromDate}_${input.toDate}.pdf`;

      recordAnalyticsEvent(
        ctx,
        mode === "demo" ? "demo_export_generated" : "export_accountant_generated",
      );

      return {
        fileName,
        pdfFileName,
        csv,
        meta: {
          businessName,
          ...(profile.businessTaxId ? { businessTaxId: profile.businessTaxId } : {}),
          fromDate: input.fromDate,
          toDate: input.toDate,
          status: input.status,
          generatedAt,
          countryCode: profile.countryCode,
          countryName: taxProfile.name,
          vatRegistered: profile.vatRegistered,
          taxLabel: taxProfile.taxLabel,
          taxIdLabel: taxProfile.taxIdLabel,
          nonVatNote: !profile.vatRegistered ? taxProfile.nonVatNote : undefined,
        },
        summary,
        count: filtered.length,
        rows: filtered.map((inv) => ({
          id: inv.id,
          invoiceDate: inv.invoiceDate || inv.dueDate,
          invoiceNumber: inv.invoiceNumber,
          vendorName: inv.vendorName,
          supplierTaxId: inv.supplierTaxId ?? "",
          category: inv.category,
          currency: inv.currency,
          subtotalMillis: profile.vatRegistered
            ? resolveSubtotalMillis(inv)
            : inv.amountMillis,
          taxRateBps: profile.vatRegistered ? (inv.taxRateBps ?? 0) : 0,
          taxMillis: profile.vatRegistered ? (inv.taxMillis ?? 0) : 0,
          amountMillis: inv.amountMillis,
          status: inv.status,
          source: inv.source,
          driveFileUrl: inv.driveFileUrl ?? "",
          notes: inv.notes ?? "",
        })),
      };
    },
  }),
};
