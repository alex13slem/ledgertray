import { randomUUID } from "node:crypto";
import { corge, z } from "@corgelabs/corge";
import { accountStore } from "../services/account-store";
import { recordAnalyticsEvent } from "../services/analytics";
import {
  buildAccountantSummary,
  filterInvoicesForPeriod,
} from "../services/accountant-export";
import { DEMO_TENANTS, getCallerMode, getCallerTenant } from "../services/demo-auth";
import {
  demoStore,
  getWorkspaceName,
  TENANT_NAMES,
  type StoredInvoice,
} from "../services/demo-store";
import { downloadDriveFile } from "../services/google-drive";
import { getValidGoogleAccessToken } from "../services/google-oauth";
import {
  syncInvoiceDeleteToGoogle,
  syncInvoiceReopenToGoogle,
  syncInvoiceUpdateToGoogle,
  syncInvoiceUploadToGoogle,
} from "../services/google-workspace";
import {
  emitDecisionSideEffects,
  executeInvoiceDecision,
  recordCrossTenantDeniedAudit,
  validateInvoiceDecisionTransition,
} from "../services/invoice-decisions";
import {
  allowedUploadMimeSchema,
  hasDuplicateInvoiceForVendor,
  hasDuplicateInvoiceNumber,
  hasDuplicateOnInvoicePatch,
  invoiceDecideInput,
  invoiceExtractInput,
  invoiceListQuerySchema,
  invoiceUpdateInput,
  MAX_INLINE_PREVIEW_BYTES,
  resolveAndValidateTaxPatch,
  sanitizeFileName,
} from "../services/invoice-validation";
import {
  getWorkspaceInvoiceById,
  listWorkspaceInvoices,
} from "../services/ledger-repository";
import {
  extractInvoiceWithProvider,
  getOcrStatus,
} from "../services/ocr-provider";
import { dispatchWorkspaceWebhook } from "../services/outbound-webhooks";
import { getClientIp, isRateLimited } from "../services/rate-limit";
import { workspacePulse } from "../services/workspace-pulse";

export { allowedUploadMimeSchema, hasDuplicateInvoiceForVendor };

export const invoiceRoutes = {
  "invoice-list": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/invoices",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "List receipts from the customer's Google Sheet DB (live) or isolated demo workspace. Supports optional status, date range, and category filters.",
    mcp: true,
    query: invoiceListQuerySchema,
    handler: async ({ callerAuth, query }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const isImmutableDemo = callerAuth.metadata?.immutableDemoSnapshot === true;
      if (isImmutableDemo) {
        const filtered = filterInvoicesForPeriod(
          demoStore.getStaticSeedByTenant(DEMO_TENANTS.northstar),
          {
            status: query?.status,
            fromDate: query?.fromDate,
            toDate: query?.toDate,
            category: query?.category,
          },
        );
        return {
          mode: "demo" as const,
          tenantId: DEMO_TENANTS.northstar,
          tenantName: TENANT_NAMES[DEMO_TENANTS.northstar]!,
          storageSource: "demo" as const,
          requiresGoogleConnect: false,
          ocrStatus: getOcrStatus(),
          invoices: filtered,
        };
      }
      const profile = accountStore.getProfile(tenantId);
      const result = await listWorkspaceInvoices(tenantId, mode);
      const filtered = filterInvoicesForPeriod(result.invoices, {
        status: query?.status,
        fromDate: query?.fromDate,
        toDate: query?.toDate,
        category: query?.category,
      });
      return {
        mode,
        tenantId,
        tenantName: getWorkspaceName(tenantId, profile.businessName),
        storageSource: result.source,
        requiresGoogleConnect: result.requiresGoogleConnect,
        ocrStatus: getOcrStatus(tenantId),
        invoices: filtered,
      };
    },
  }),

  "invoice-summary": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/invoices/summary",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Return exact integer-millis net, VAT, and total summaries grouped by currency, tax rate, and category.",
    mcp: true,
    query: invoiceListQuerySchema,
    handler: async ({ callerAuth, query }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const isImmutableDemo = callerAuth.metadata?.immutableDemoSnapshot === true;
      const sourceInvoices = isImmutableDemo
        ? demoStore.getStaticSeedByTenant(DEMO_TENANTS.northstar)
        : (await listWorkspaceInvoices(tenantId, mode)).invoices;
      const filtered = filterInvoicesForPeriod(sourceInvoices, {
        status: query?.status,
        fromDate: query?.fromDate,
        toDate: query?.toDate,
        category: query?.category,
      });
      return {
        mode: isImmutableDemo ? ("demo" as const) : mode,
        tenantId: isImmutableDemo ? DEMO_TENANTS.northstar : tenantId,
        summary: buildAccountantSummary(filtered),
      };
    },
  }),

  "invoice-extract": corge.define.route({
    mode: "workflow",
    method: "POST",
    path: "/invoices/extract",
    auth: "user",
    scopes: ["invoices:submit"],
    description:
      "Extract receipt fields via user BYOK AI key (or manual draft), check duplicates, and sync with Google Drive/Sheets.",
    mcp: false,
    input: invoiceExtractInput,
    handler: async ({ input, corge: ctx, callerAuth, c, step }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const ip = c?.req ? getClientIp(c) : "unknown";
      if (
        isRateLimited(`extract:${mode === "demo" ? ip : tenantId}`, 30, 5 * 60 * 1000) ||
        isRateLimited(`extract-ip:${ip}`, 60, 5 * 60 * 1000)
      ) {
        return ctx.errors.httpError(
          429,
          "Too many receipt uploads. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      if (input.simulateLedgerFailure && mode !== "demo") {
        return ctx.errors.httpError(
          403,
          "Simulated ledger failure is only available in demo mode.",
          "DEMO_ONLY",
        );
      }
      if (mode === "live") {
        const google = accountStore.getGoogle(tenantId);
        const accessToken = google ? await getValidGoogleAccessToken(tenantId) : null;
        if (!google || !accessToken) {
          return ctx.errors.httpError(
            422,
            "Connect your Google account before uploading receipts.",
            "GOOGLE_NOT_CONNECTED",
          );
        }
      }
      const profile = accountStore.getProfile(tenantId, input.locale);
      const hasAttachment = Boolean(input.contentBase64 && input.mimeType && input.fileName);
      if (!hasAttachment && !input.manualEntry) {
        return ctx.errors.httpError(
          400,
          "Attach a receipt file or choose manual entry.",
          "FILE_REQUIRED",
        );
      }
      const effectiveFileName = input.fileName ?? "manual-expense.txt";
      const effectiveMime = input.mimeType ?? "text/plain";
      const effectiveBase64 = input.contentBase64 ?? "";

      const scanStart = Date.now();
      const extracted = await step("scan-invoice", async () =>
        extractInvoiceWithProvider(ctx, {
          fileName: effectiveFileName,
          mimeType: effectiveMime,
          contentBase64: effectiveBase64,
          locale: input.locale,
          manualEntry: input.manualEntry,
          category: input.category,
          tenantId,
        }),
      );
      const scanMs = Math.max(90, Date.now() - scanStart);

      const dupStart = Date.now();
      await step("duplicate-check", async () => {
        if (
          hasAttachment &&
          (await hasDuplicateInvoiceNumber(
            tenantId,
            mode,
            extracted.vendorName,
            extracted.invoiceNumber,
            undefined,
            extracted.supplierTaxId,
          ))
        ) {
          ctx.errors.httpError(
            409,
            mode === "demo"
              ? `Invoice ${extracted.invoiceNumber} from ${extracted.vendorName} already exists in this workspace.`
              : `Invoice ${extracted.invoiceNumber} from ${extracted.vendorName} already exists in your Google Sheet.`,
            "DUPLICATE_INVOICE",
          );
        }
        return true;
      });
      const dupMs = Math.max(18, Date.now() - dupStart);

      const approxBytes = hasAttachment
        ? Math.floor((effectiveBase64.length * 3) / 4)
        : 0;
      const canPreview =
        hasAttachment &&
        approxBytes <= MAX_INLINE_PREVIEW_BYTES &&
        (effectiveMime.startsWith("image/") || effectiveMime === "application/pdf");

      const invoiceId = `inv-${randomUUID().slice(0, 8)}`;
      const safeFileName = sanitizeFileName(effectiveFileName);
      const baseRecord: StoredInvoice = {
        id: invoiceId,
        tenantId,
        tenantName: getWorkspaceName(tenantId, profile.businessName),
        invoiceNumber: extracted.invoiceNumber,
        vendorName: extracted.vendorName,
        vendorEmail: extracted.vendorEmail,
        supplierTaxId: extracted.supplierTaxId,
        documentLocale: extracted.documentLocale,
        currency: extracted.currency,
        subtotalMillis: extracted.subtotalMillis,
        taxRateBps: extracted.taxRateBps,
        taxMillis: extracted.taxMillis,
        amountMillis: extracted.amountMillis,
        invoiceDate: extracted.invoiceDate,
        dueDate: extracted.dueDate,
        ocrConfidence: extracted.ocrConfidence,
        status: "in_review",
        category: extracted.category,
        source: "upload",
        previewDataUrl: canPreview
          ? `data:${effectiveMime};base64,${effectiveBase64}`
          : undefined,
        previewMimeType: canPreview ? effectiveMime : undefined,
        lineItems: extracted.lineItems,
        workflow: [
          { id: `wf-${randomUUID().slice(0, 6)}`, labelKey: "ocrScan", status: "done", durationMs: scanMs },
          { id: `wf-${randomUUID().slice(0, 6)}`, labelKey: "duplicateCheck", status: "done", durationMs: dupMs },
          { id: `wf-${randomUUID().slice(0, 6)}`, labelKey: "ledgerEntry", status: "done", durationMs: 84 },
        ],
        audit: [
          {
            id: `au-${randomUUID().slice(0, 8)}`,
            channel: "web",
            actor: callerAuth.userId,
            action: {
              en: hasAttachment ? `Added receipt ${extracted.invoiceNumber} (${safeFileName})` : `Added manual entry ${extracted.invoiceNumber}`,
              he: hasAttachment ? `נוספה קבלה ${extracted.invoiceNumber} (${safeFileName})` : `נוספה רשומה ידנית ${extracted.invoiceNumber}`,
              ar: hasAttachment ? `تمت إضافة الإيصال ${extracted.invoiceNumber} (${safeFileName})` : `تمت إضافة قيد يدوي ${extracted.invoiceNumber}`,
              es: hasAttachment ? `Recibo ${extracted.invoiceNumber} añadido (${safeFileName})` : `Gasto manual ${extracted.invoiceNumber} añadido`,
              de: hasAttachment ? `Beleg ${extracted.invoiceNumber} hinzugefügt (${safeFileName})` : `Manueller Eintrag ${extracted.invoiceNumber} hinzugefügt`,
            },
            outcome: "ok",
            httpStatus: 201,
            timestamp: new Date().toISOString(),
          },
        ],
      };

      const synced = await step("sync-google-workspace", {
        fn: async () =>
          syncInvoiceUploadToGoogle({
            tenantId,
            mode,
            invoice: baseRecord,
            ...(hasAttachment
              ? {
                  fileName: safeFileName,
                  mimeType: effectiveMime,
                  contentBase64: effectiveBase64,
                }
              : {}),
          }),
        rollback: async (res) => {
          await res.undo();
        },
      });

      const finalRecord: StoredInvoice = {
        ...baseRecord,
        driveFileId: synced.driveFileId,
        driveFileUrl: synced.driveFileUrl,
        driveFolderPath: synced.driveFolderPath,
        sheetRowNumber: synced.sheetRowNumber,
      };

      if (mode === "demo") {
        await step("create-invoice-draft", {
          fn: async () => demoStore.create(finalRecord),
          rollback: async (created) => {
            demoStore.remove(created.id, tenantId);
          },
        });
      }

      if (input.simulateLedgerFailure) {
        await step("post-ledger-entry", async () => {
          ctx.errors.httpError(
            503,
            "Simulated ledger failure: Saga rolled back Drive file, Sheet row, and draft.",
            "SIMULATED_LEDGER_FAILURE",
          );
        });
      }

      workspacePulse.emit(ctx, {
        workspaceId: tenantId,
        eventType: "receipt.received",
        source: "web",
        invoiceId: finalRecord.id,
        vendorName: finalRecord.vendorName,
        invoiceNumber: finalRecord.invoiceNumber,
      });
      recordAnalyticsEvent(
        ctx,
        mode === "demo"
          ? "demo_receipt_extracted"
          : input.manualEntry
            ? "receipt_extracted_manual"
            : "receipt_extracted_web",
      );
      dispatchWorkspaceWebhook(ctx, {
        workspaceId: tenantId,
        mode,
        event: "receipt.received",
        invoice: finalRecord,
      });

      return { invoice: finalRecord };
    },
  }),

  "invoice-update": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/invoices/update",
    auth: "user",
    scopes: ["invoices:submit"],
    description: "Save user edits (including tax fields) to a receipt and sync to Google Sheets.",
    mcp: false,
    input: invoiceUpdateInput,
    handler: async ({ input, callerAuth, corge: ctx }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const existing = await getWorkspaceInvoiceById(tenantId, mode, input.invoiceId);
      if (!existing) {
        return ctx.errors.httpError(404, "Receipt not found.", "NOT_FOUND");
      }
      if (existing.tenantId !== tenantId) {
        recordCrossTenantDeniedAudit({
          invoiceId: existing.id,
          callerTenantId: tenantId,
          actorUserId: callerAuth.userId,
          channel: "web",
        });
        return ctx.errors.httpError(403, "Cross-tenant access denied.", "TENANT_FORBIDDEN");
      }

      const hasFinancialEdit =
        input.vendorName !== undefined ||
        input.invoiceNumber !== undefined ||
        input.supplierTaxId !== undefined ||
        input.invoiceDate !== undefined ||
        input.dueDate !== undefined ||
        input.subtotalMillis !== undefined ||
        input.taxRateBps !== undefined ||
        input.taxMillis !== undefined ||
        input.amountMillis !== undefined ||
        input.currency !== undefined ||
        input.category !== undefined;
      if (existing.status === "approved" && hasFinancialEdit) {
        return ctx.errors.httpError(
          409,
          "Approved receipts are locked. Only notes can be updated.",
          "RECEIPT_LOCKED",
        );
      }
      const nextInvoiceDate = input.invoiceDate ?? existing.invoiceDate;
      const nextDueDate = input.dueDate ?? existing.dueDate;
      if (nextDueDate && nextInvoiceDate && nextDueDate < nextInvoiceDate) {
        return ctx.errors.httpError(
          400,
          "Due date cannot be earlier than invoice date.",
          "INVALID_DATE_RANGE",
        );
      }
      if (
        await hasDuplicateOnInvoicePatch({
          tenantId,
          mode,
          existing,
          vendorName: input.vendorName,
          invoiceNumber: input.invoiceNumber,
          supplierTaxId: input.supplierTaxId,
        })
      ) {
        return ctx.errors.httpError(
          409,
          `Invoice ${input.invoiceNumber ?? existing.invoiceNumber} from ${input.vendorName ?? existing.vendorName} already exists in this workspace.`,
          "DUPLICATE_INVOICE",
        );
      }
      const taxCheck = resolveAndValidateTaxPatch(existing, input);
      if (!taxCheck.ok) {
        return ctx.errors.httpError(
          400,
          "Subtotal plus tax must equal the total amount.",
          "INVALID_TAX_MATH",
        );
      }

      const patch: Partial<StoredInvoice> = {
        ...(input.vendorName !== undefined ? { vendorName: input.vendorName.trim() } : {}),
        ...(input.invoiceNumber !== undefined ? { invoiceNumber: input.invoiceNumber.trim() } : {}),
        ...(input.supplierTaxId !== undefined ? { supplierTaxId: input.supplierTaxId.trim() || undefined } : {}),
        ...(input.invoiceDate !== undefined ? { invoiceDate: input.invoiceDate } : {}),
        ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
        ...(taxCheck.subtotalMillis !== undefined ? { subtotalMillis: taxCheck.subtotalMillis } : {}),
        ...(taxCheck.taxRateBps !== undefined ? { taxRateBps: taxCheck.taxRateBps } : {}),
        ...(taxCheck.taxMillis !== undefined ? { taxMillis: taxCheck.taxMillis } : {}),
        ...(taxCheck.amountMillis !== undefined ? { amountMillis: taxCheck.amountMillis } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() || undefined } : {}),
      };

      const updated: StoredInvoice = { ...existing, ...patch };
      await syncInvoiceUpdateToGoogle(tenantId, updated, mode);
      if (mode === "demo") {
        demoStore.update(existing.id, patch, tenantId);
      }
      workspacePulse.emit(ctx, {
        workspaceId: tenantId,
        eventType: "receipt.updated",
        source: "web",
        invoiceId: updated.id,
        vendorName: updated.vendorName,
        invoiceNumber: updated.invoiceNumber,
      });
      return { invoice: updated };
    },
  }),

  "invoice-decide": corge.define.route({
    mode: "workflow",
    method: "POST",
    path: "/invoices/decide",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Approve or return a receipt, move Drive file, update Google Sheet, and emit signed HMAC webhook.",
    mcp: true,
    input: invoiceDecideInput,
    handler: async ({ input, corge: ctx, callerAuth, c, step }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const ip = c?.req ? getClientIp(c) : "unknown";
      if (
        isRateLimited(`extract:${mode === "demo" ? ip : tenantId}`, 30, 5 * 60 * 1000) ||
        isRateLimited(`extract-ip:${ip}`, 60, 5 * 60 * 1000)
      ) {
        return ctx.errors.httpError(
          429,
          "Too many receipt uploads. Please wait a few minutes.",
          "RATE_LIMITED",
        );
      }
      const existing = await getWorkspaceInvoiceById(tenantId, mode, input.invoiceId);
      if (!existing) {
        return ctx.errors.httpError(404, "Receipt not found.", "NOT_FOUND");
      }

      if (existing.tenantId !== tenantId) {
        recordCrossTenantDeniedAudit({
          invoiceId: existing.id,
          callerTenantId: tenantId,
          actorUserId: callerAuth.userId,
          channel: input.channel,
          decision: input.decision,
        });
        return ctx.errors.httpError(
          403,
          "Cross-tenant access denied for this receipt.",
          "TENANT_FORBIDDEN",
        );
      }
      const transition = validateInvoiceDecisionTransition(existing, input.decision);
      if (transition === "already_decided") {
        return ctx.errors.httpError(
          409,
          `Receipt is already ${existing.status}.`,
          "ALREADY_DECIDED",
        );
      }
      if (transition === "cannot_return_approved") {
        return ctx.errors.httpError(
          409,
          "Approved receipts cannot be returned.",
          "INVALID_STATUS_TRANSITION",
        );
      }
      const nextInvoiceDate = input.invoiceDate ?? existing.invoiceDate;
      const nextDueDate = input.dueDate ?? existing.dueDate;
      if (nextDueDate && nextInvoiceDate && nextDueDate < nextInvoiceDate) {
        return ctx.errors.httpError(
          400,
          "Due date cannot be earlier than invoice date.",
          "INVALID_DATE_RANGE",
        );
      }
      if (
        await hasDuplicateOnInvoicePatch({
          tenantId,
          mode,
          existing,
          vendorName: input.vendorName,
          invoiceNumber: input.invoiceNumber,
          supplierTaxId: input.supplierTaxId,
        })
      ) {
        return ctx.errors.httpError(
          409,
          `Invoice ${input.invoiceNumber ?? existing.invoiceNumber} from ${input.vendorName ?? existing.vendorName} already exists in this workspace.`,
          "DUPLICATE_INVOICE",
        );
      }
      const taxCheck = resolveAndValidateTaxPatch(existing, input);
      if (!taxCheck.ok) {
        return ctx.errors.httpError(
          400,
          "Subtotal plus tax must equal the total amount.",
          "INVALID_TAX_MATH",
        );
      }

      const isMcpCaller = callerAuth.provider === "ledgertray-mcp";
      const { invoice } = await executeInvoiceDecision({
        existing,
        tenantId,
        mode,
        decision: input.decision,
        notes: input.notes,
        edits: {
          vendorName: input.vendorName,
          invoiceNumber: input.invoiceNumber,
          supplierTaxId: input.supplierTaxId,
          invoiceDate: input.invoiceDate,
          dueDate: input.dueDate,
          subtotalMillis: taxCheck.subtotalMillis,
          taxRateBps: taxCheck.taxRateBps,
          taxMillis: taxCheck.taxMillis,
          amountMillis: taxCheck.amountMillis,
          currency: input.currency,
          category: input.category,
        },
        channel: isMcpCaller ? "mcp" : input.channel,
        actorUserId: callerAuth.userId,
        ctx,
        step,
      });

      emitDecisionSideEffects({
        ctx,
        workspaceId: tenantId,
        mode,
        decision: input.decision,
        source: isMcpCaller ? "mcp" : "web",
        invoice: invoice ?? existing,
      });
      return { invoice };
    },
  }),

  "invoice-delete": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/invoices/delete",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Remove a non-approved receipt row from Google Sheets and move its file to Google Drive Trash.",
    mcp: false,
    input: z.strictObject({ invoiceId: z.string().min(1) }),
    handler: async ({ input, callerAuth, corge: ctx }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const existing = await getWorkspaceInvoiceById(tenantId, mode, input.invoiceId);
      if (!existing) {
        return ctx.errors.httpError(404, "Receipt not found.", "NOT_FOUND");
      }
      if (existing.tenantId !== tenantId) {
        recordCrossTenantDeniedAudit({
          invoiceId: existing.id,
          callerTenantId: tenantId,
          actorUserId: callerAuth.userId,
          channel: "web",
        });
        return ctx.errors.httpError(403, "Cross-tenant access denied.", "TENANT_FORBIDDEN");
      }
      if (existing.status === "approved") {
        return ctx.errors.httpError(
          409,
          "Reopen an approved receipt before deleting it.",
          "RECEIPT_LOCKED",
        );
      }
      if (mode === "demo") {
        demoStore.remove(existing.id, tenantId);
      } else {
        await syncInvoiceDeleteToGoogle(tenantId, existing, mode);
      }
      workspacePulse.emit(ctx, {
        workspaceId: tenantId,
        eventType: "receipt.deleted",
        source: "web",
        invoiceId: existing.id,
      });
      if (mode === "live") {
        recordAnalyticsEvent(ctx, "receipt_deleted");
      }
      return { deleted: true, invoiceId: existing.id };
    },
  }),

  "invoice-reopen": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/invoices/reopen",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Reopen an approved receipt back to In Review so it can be edited or deleted.",
    mcp: false,
    input: z.strictObject({ invoiceId: z.string().min(1) }),
    handler: async ({ input, callerAuth, corge: ctx }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const existing = await getWorkspaceInvoiceById(tenantId, mode, input.invoiceId);
      if (!existing) {
        return ctx.errors.httpError(404, "Receipt not found.", "NOT_FOUND");
      }
      if (existing.tenantId !== tenantId) {
        recordCrossTenantDeniedAudit({
          invoiceId: existing.id,
          callerTenantId: tenantId,
          actorUserId: callerAuth.userId,
          channel: "web",
        });
        return ctx.errors.httpError(403, "Cross-tenant access denied.", "TENANT_FORBIDDEN");
      }
      if (existing.status !== "approved") {
        return ctx.errors.httpError(
          409,
          "Only approved receipts can be reopened.",
          "INVALID_STATUS_TRANSITION",
        );
      }
      const auditEntry = {
        id: `au-${randomUUID().slice(0, 8)}`,
        channel: "web" as const,
        actor: callerAuth.userId,
        action: {
          en: `Reopened receipt ${existing.invoiceNumber} for editing`,
          he: `הקבלה ${existing.invoiceNumber} נפתחה מחדש לעריכה`,
          ar: `أُعيد فتح الإيصال ${existing.invoiceNumber} للتعديل`,
          es: `Recibo ${existing.invoiceNumber} reabierto para edición`,
          de: `Beleg ${existing.invoiceNumber} zur Bearbeitung erneut geöffnet`,
        },
        outcome: "ok" as const,
        httpStatus: 200,
        timestamp: new Date().toISOString(),
      };
      const updated = await syncInvoiceReopenToGoogle(
        tenantId,
        {
          ...existing,
          status: "in_review",
          audit: [auditEntry, ...existing.audit],
        },
        mode,
      );
      if (mode === "demo") {
        demoStore.update(
          existing.id,
          {
            status: "in_review",
            driveFolderPath: updated.driveFolderPath,
          },
          tenantId,
        );
        demoStore.prependAudit(existing.id, auditEntry, tenantId);
      }
      workspacePulse.emit(ctx, {
        workspaceId: tenantId,
        eventType: "receipt.updated",
        source: "web",
        invoiceId: updated.id,
      });
      if (mode === "live") {
        recordAnalyticsEvent(ctx, "receipt_reopened");
      }
      return { invoice: updated };
    },
  }),

  "invoice-file": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/invoices/file",
    auth: "user",
    scopes: ["invoices:read"],
    description:
      "Return inline base64 data URL preview for a receipt stored in Google Drive.",
    mcp: false,
    query: z.strictObject({ invoiceId: z.string().min(1) }),
    handler: async ({ query, callerAuth, corge: ctx }) => {
      const tenantId = getCallerTenant(callerAuth);
      const mode = getCallerMode(callerAuth);
      const existing = await getWorkspaceInvoiceById(tenantId, mode, query.invoiceId);
      if (!existing) {
        return ctx.errors.httpError(404, "Receipt not found.", "NOT_FOUND");
      }
      if (existing.tenantId !== tenantId) {
        return ctx.errors.httpError(403, "Cross-tenant access denied.", "TENANT_FORBIDDEN");
      }
      if (existing.previewDataUrl && existing.previewMimeType) {
        return {
          previewDataUrl: existing.previewDataUrl,
          previewMimeType: existing.previewMimeType,
        };
      }
      if (mode !== "live" || !existing.driveFileId) {
        return ctx.errors.httpError(404, "Preview file not available.", "FILE_NOT_FOUND");
      }
      const accessToken = await getValidGoogleAccessToken(tenantId);
      if (!accessToken) {
        return ctx.errors.httpError(
          422,
          "Connect your Google account to preview files.",
          "GOOGLE_NOT_CONNECTED",
        );
      }
      let downloaded: Awaited<ReturnType<typeof downloadDriveFile>>;
      try {
        downloaded = await downloadDriveFile(accessToken, existing.driveFileId);
      } catch (err) {
        if (err instanceof Error && err.message === "FILE_TOO_LARGE") {
          return ctx.errors.httpError(
            413,
            "File is too large to preview inline.",
            "PAYLOAD_TOO_LARGE",
          );
        }
        throw err;
      }
      if (!downloaded) {
        return ctx.errors.httpError(404, "File not found in Google Drive.", "FILE_NOT_FOUND");
      }
      return {
        previewDataUrl: `data:${downloaded.mimeType};base64,${Buffer.from(downloaded.bytes).toString("base64")}`,
        previewMimeType: downloaded.mimeType,
      };
    },
  }),
};
