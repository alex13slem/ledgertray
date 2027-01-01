import { randomUUID } from "node:crypto";
import type { corge } from "@corgelabs/corge";
import { formatMoney } from "@ledgertray/shared";
import { recordAnalyticsEvent } from "./analytics";
import type { WorkspaceMode } from "./demo-auth";
import {
  demoStore,
  getWorkspaceName,
  type CurrencyCode,
  type ExpenseCategory,
  type StoredInvoice,
} from "./demo-store";
import { syncDecisionToGoogle } from "./google-workspace";
import { dispatchWorkspaceWebhook } from "./outbound-webhooks";
import { workspacePulse } from "./workspace-pulse";

export interface EditableInvoicePatch {
  vendorName?: string;
  invoiceNumber?: string;
  supplierTaxId?: string;
  invoiceDate?: string;
  dueDate?: string;
  subtotalMillis?: number;
  taxRateBps?: number;
  taxMillis?: number;
  amountMillis?: number;
  currency?: CurrencyCode;
  category?: ExpenseCategory;
}

export const formatAmountForLocale = formatMoney;

export const validateInvoiceDecisionTransition = (
  existing: Pick<StoredInvoice, "status">,
  decision: "approved" | "returned",
): "ok" | "already_decided" | "cannot_return_approved" => {
  if (existing.status === decision) return "already_decided";
  if (existing.status === "approved") return "cannot_return_approved";
  return "ok";
};

export const emitDecisionSideEffects = (input: {
  ctx: typeof corge;
  workspaceId: string;
  mode: WorkspaceMode;
  decision: "approved" | "returned";
  source: "web" | "mcp" | "telegram" | "whatsapp";
  invoice: StoredInvoice;
}): void => {
  const { ctx, workspaceId, mode, decision, source, invoice } = input;
  workspacePulse.emit(ctx, {
    workspaceId,
    eventType: "receipt.decided",
    source,
    invoiceId: invoice.id,
    vendorName: invoice.vendorName,
    invoiceNumber: invoice.invoiceNumber,
  });
  recordAnalyticsEvent(
    ctx,
    mode === "demo"
      ? "demo_receipt_decided"
      : decision === "approved"
        ? "receipt_approved"
        : "receipt_returned",
  );
  dispatchWorkspaceWebhook(ctx, {
    workspaceId,
    mode,
    event: decision === "approved" ? "receipt.approved" : "receipt.returned",
    invoice,
  });
};

export const recordCrossTenantDeniedAudit = (input: {
  invoiceId: string;
  callerTenantId: string;
  actorUserId: string;
  channel: "web";
  decision?: "approved" | "returned";
}): void => {
  const callerName = getWorkspaceName(input.callerTenantId);
  demoStore.prependAudit(input.invoiceId, {
    id: `au-${randomUUID().slice(0, 8)}`,
    channel: input.channel,
    actor: `${input.actorUserId} (cross-tenant REST attempt)`,
    action: {
      en: `Blocked cross-tenant REST access from ${callerName}`,
      he: `נחסמה גישה חוצת-דיירים (REST) מ-${callerName}`,
      ar: `تم حظر الوصول عبر المساحات (REST) من ${callerName}`,
      es: `Acceso cruzado (REST) bloqueado desde ${callerName}`,
      de: `Mandantenübergreifender REST-Zugriff von ${callerName} blockiert`,
    },
    outcome: "denied",
    httpStatus: 403,
    timestamp: new Date().toISOString(),
  });
};

export type DecisionStepRunner = <T>(
  name: string,
  spec: {
    fn: () => Promise<T>;
    rollback?: (value: T) => Promise<void>;
  },
) => Promise<T>;

export const executeInvoiceDecision = async (input: {
  existing: StoredInvoice;
  tenantId: string;
  mode?: WorkspaceMode;
  decision: "approved" | "returned";
  notes?: string;
  edits?: EditableInvoicePatch;
  channel: "web" | "mcp" | "telegram" | "whatsapp";
  actorUserId: string;
  ctx: typeof corge;
  step: DecisionStepRunner;
}): Promise<{ invoice: StoredInvoice | undefined }> => {
  const { existing, tenantId, decision, edits, channel, actorUserId, step } =
    input;
  const isLive = input.mode === "live";
  const nextNotes =
    input.notes !== undefined ? input.notes.trim() || undefined : existing.notes;
  const trimmedNotes = input.notes?.trim() || undefined;

  const mergedInvoice: StoredInvoice = {
    ...existing,
    ...(edits?.vendorName?.trim() ? { vendorName: edits.vendorName.trim() } : {}),
    ...(edits?.invoiceNumber?.trim()
      ? { invoiceNumber: edits.invoiceNumber.trim() }
      : {}),
    ...(edits?.supplierTaxId !== undefined
      ? { supplierTaxId: edits.supplierTaxId.trim() || undefined }
      : {}),
    ...(edits?.invoiceDate?.trim() ? { invoiceDate: edits.invoiceDate.trim() } : {}),
    ...(edits?.dueDate?.trim() ? { dueDate: edits.dueDate.trim() } : {}),
    ...(typeof edits?.subtotalMillis === "number"
      ? { subtotalMillis: edits.subtotalMillis }
      : {}),
    ...(typeof edits?.taxRateBps === "number"
      ? { taxRateBps: edits.taxRateBps }
      : {}),
    ...(typeof edits?.taxMillis === "number" ? { taxMillis: edits.taxMillis } : {}),
    ...(typeof edits?.amountMillis === "number"
      ? { amountMillis: edits.amountMillis }
      : {}),
    ...(edits?.currency ? { currency: edits.currency } : {}),
    ...(edits?.category ? { category: edits.category } : {}),
    status: decision,
    notes: nextNotes,
  };

  const syncedGoogle = await step("sync-google-workspace", {
    fn: async () =>
      syncDecisionToGoogle({
        tenantId,
        mode: input.mode,
        invoice: mergedInvoice,
        decision,
      }),
    rollback: async (synced) => {
      await synced.undo();
    },
  });

  const finalInvoice: StoredInvoice = {
    ...mergedInvoice,
    driveFolderPath: syncedGoogle.driveFolderPath,
    workflow: existing.workflow.map((wfStep) => {
      if (wfStep.labelKey === "ledgerEntry") {
        return {
          ...wfStep,
          status: decision === "returned" ? "rolled_back" : "done",
        };
      }
      return wfStep;
    }),
  };

  if (!isLive) {
    const previousSnapshot = structuredClone(existing);
    await step("update-invoice-status", {
      fn: async () => {
        demoStore.update(existing.id, finalInvoice, tenantId);
        return true;
      },
      rollback: async () => {
        demoStore.update(existing.id, previousSnapshot, tenantId);
      },
    });

    await step("record-decision-audit", {
      fn: async () => {
        const noteSuffix = trimmedNotes ? ` - ${trimmedNotes}` : "";
        const entry = {
          id: `au-${randomUUID().slice(0, 8)}`,
          channel,
          actor: actorUserId,
          action:
            decision === "approved"
              ? {
                  en: `Approved receipt and updated Google Sheet${noteSuffix}`,
                  he: `הקבלה אושרה ו-Google Sheets עודכן${noteSuffix}`,
                  ar: `تمت الموافقة وتحديث Google Sheets${noteSuffix}`,
                  es: `Recibo aprobado y Google Sheet actualizado${noteSuffix}`,
                  de: `Beleg freigegeben und Google Sheet aktualisiert${noteSuffix}`,
                }
              : {
                  en: `Returned receipt for edits and updated Sheet${noteSuffix}`,
                  he: `הקבלה הוחזרה לתיקון והטבלה עודכנה${noteSuffix}`,
                  ar: `أُعيد الإيصال للتعديل وتم تحديث الجدول${noteSuffix}`,
                  es: `Recibo devuelto para cambios y hoja actualizada${noteSuffix}`,
                  de: `Beleg zur Korrektur zurückgegeben${noteSuffix}`,
                },
          outcome: "ok" as const,
          httpStatus: 200,
          timestamp: new Date().toISOString(),
        };
        demoStore.prependAudit(existing.id, entry, tenantId);
        return entry;
      },
      rollback: async (entry) => {
        demoStore.removeAudit(existing.id, entry.id, tenantId);
      },
    });

    return { invoice: demoStore.getById(existing.id, tenantId) };
  }

  return { invoice: finalInvoice };
};
