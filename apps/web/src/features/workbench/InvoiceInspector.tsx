"use client";

import {
  Badge,
  BidiText,
  Button,
  Icon,
  Panel,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toBcp47, type AppLocale } from "@/i18n/routing";
import type { InvoiceEditPayload, WorkbenchMode } from "./api";
import {
  formatMoney,
  MILLIS_PER_UNIT,
  type CountryCode,
  type DemoInvoice,
  type InvoiceStatus,
} from "./demo-data";
import {
  applyDraftPatch,
  draftToPatch,
  invoiceToDraft,
  isDraftDirty,
  validateInvoiceDraft,
  type EditableDraft,
} from "./inspector-draft";
import {
  InvoiceDocumentPreview,
  type HighlightableField,
} from "./InvoiceDocumentPreview";
import { InvoiceFieldsPanel } from "./InvoiceFieldsPanel";
import { InvoiceHistoryPanel } from "./InvoiceHistoryPanel";
import { DeleteReceiptDialog } from "./WorkbenchToast";

const DESKTOP_MEDIA = "(min-width: 1280px)";

function subscribeDesktop(onChange: () => void): () => void {
  const mql = window.matchMedia(DESKTOP_MEDIA);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}
const getDesktopSnapshot = () => window.matchMedia(DESKTOP_MEDIA).matches;
const getDesktopServerSnapshot = () => true;

const statusTone: Record<InvoiceStatus, "review" | "approved" | "rejected"> = {
  in_review: "review",
  approved: "approved",
  returned: "rejected",
};

export interface InvoiceInspectorProps {
  invoice: DemoInvoice;
  locale: AppLocale;
  mode: WorkbenchMode;
  countryCode: CountryCode;
  vatRegistered: boolean;
  previewLoading?: boolean;
  deciding: boolean;
  saving: boolean;
  deleting?: boolean;
  reopening?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onRegisterSaveAction?: (
    fn: (() => Promise<"saved" | "invalid" | "failed">) | null,
  ) => void;
  onSaveEdits: (
    invoiceId: string,
    edits: InvoiceEditPayload,
  ) => Promise<DemoInvoice | null>;
  onDecide: (
    invoiceId: string,
    decision: "approved" | "returned",
    edits: InvoiceEditPayload,
  ) => Promise<DemoInvoice | null>;
  onDelete: (invoiceId: string) => Promise<boolean>;
  onReopen: (invoiceId: string) => Promise<DemoInvoice | null>;
  onBackMobile?: () => void;
  nextInReviewCount?: number;
  onJumpNextInReview?: () => void;
}

export function InvoiceInspector({
  invoice,
  locale,
  mode,
  countryCode,
  vatRegistered,
  previewLoading = false,
  deciding,
  saving,
  deleting = false,
  reopening = false,
  onDirtyChange,
  onRegisterSaveAction,
  onSaveEdits,
  onDecide,
  onDelete,
  onReopen,
  onBackMobile,
  nextInReviewCount = 0,
  onJumpNextInReview,
}: InvoiceInspectorProps) {
  const t = useTranslations();
  const bcp47 = toBcp47(locale);
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getDesktopServerSnapshot,
  );
  const [highlighted, setHighlighted] = useState<HighlightableField>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<"original" | "structured">(
    invoice.previewDataUrl ? "original" : "structured",
  );
  const [draft, setDraft] = useState<EditableDraft>(() =>
    invoiceToDraft(invoice, vatRegistered),
  );
  const lastInvoiceIdRef = useRef(invoice.id);
  const lastStatusRef = useRef(invoice.status);
  const dirtyRef = useRef(false);

  const isApproved = invoice.status === "approved";
  const canHighlightScan = isDesktop && !isApproved && previewMode === "structured";

  const handleDraftChange = useCallback(
    (patch: Partial<EditableDraft>) => {
      setDraft((prev) => applyDraftPatch(prev, patch, vatRegistered));
    },
    [vatRegistered],
  );

  const validationError = useMemo(
    () => validateInvoiceDraft(draft, isApproved, vatRegistered, (key) => t(key)),
    [draft, isApproved, t, vatRegistered],
  );

  const dirty = useMemo(
    () => isDraftDirty(draft, invoice, vatRegistered, isApproved),
    [draft, invoice, isApproved, vatRegistered],
  );

  dirtyRef.current = dirty;

  // Reset draft on invoice switch, status transition (approve/flag/reopen), or clean sync.
  useEffect(() => {
    const idChanged = invoice.id !== lastInvoiceIdRef.current;
    const statusChanged = invoice.status !== lastStatusRef.current;
    if (idChanged || statusChanged) {
      lastInvoiceIdRef.current = invoice.id;
      lastStatusRef.current = invoice.status;
      setDraft(invoiceToDraft(invoice, vatRegistered));
      setHighlighted(null);
      if (idChanged) {
        setDeleteOpen(false);
        setPreviewMode(invoice.previewDataUrl ? "original" : "structured");
      }
      return;
    }
    if (!dirtyRef.current) {
      setDraft(invoiceToDraft(invoice, vatRegistered));
    }
  }, [invoice, vatRegistered]);

  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty, onDirtyChange]);

  const handleSaveNow = useCallback(async (): Promise<boolean> => {
    if (validationError || saving || deciding || deleting || reopening) return false;
    const patch = isApproved
      ? { notes: draft.notes }
      : draftToPatch(draft, vatRegistered);
    const saved = await onSaveEdits(invoice.id, patch);
    if (saved) {
      dirtyRef.current = false;
      setDraft(invoiceToDraft(saved, vatRegistered));
      return true;
    }
    return false;
  }, [
    validationError,
    saving,
    deciding,
    deleting,
    reopening,
    isApproved,
    draft,
    vatRegistered,
    onSaveEdits,
    invoice.id,
  ]);

  const busy = saving || deciding || deleting || reopening;

  useEffect(() => {
    if (!onRegisterSaveAction) return;
    onRegisterSaveAction(async () => {
      if (validationError || busy) return "invalid";
      const ok = await handleSaveNow();
      return ok ? "saved" : "failed";
    });
    return () => onRegisterSaveAction(null);
  }, [onRegisterSaveAction, validationError, busy, handleSaveNow]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        if (!dirty || validationError || busy) return;
        e.preventDefault();
        void handleSaveNow();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dirty, validationError, busy, handleSaveNow]);

  const handleDecisionClick = async (decision: "approved" | "returned") => {
    const saved = await onDecide(
      invoice.id,
      decision,
      draftToPatch(draft, vatRegistered),
    );
    if (saved) {
      dirtyRef.current = false;
      lastStatusRef.current = saved.status;
      setDraft(invoiceToDraft(saved, vatRegistered));
    }
  };

  const handleReopenClick = async () => {
    if (dirty && isApproved) {
      const savedNotes = await onSaveEdits(invoice.id, { notes: draft.notes });
      if (!savedNotes) return;
    }
    const reopened = await onReopen(invoice.id);
    if (reopened) {
      dirtyRef.current = false;
      lastStatusRef.current = reopened.status;
      setDraft(invoiceToDraft(reopened, vatRegistered));
    }
  };

  const handleConfirmDelete = async () => {
    const ok = await onDelete(invoice.id);
    if (ok) {
      dirtyRef.current = false;
      setDeleteOpen(false);
    }
  };

  const parsedPreviewAmount = Number.parseFloat(draft.amount);
  const previewAmountMillis = Number.isFinite(parsedPreviewAmount)
    ? Math.round(parsedPreviewAmount * MILLIS_PER_UNIT)
    : invoice.amountMillis;

  const previewInvoice: DemoInvoice = {
    ...invoice,
    vendorName: draft.vendorName,
    invoiceNumber: draft.invoiceNumber,
    supplierTaxId: draft.supplierTaxId,
    invoiceDate: draft.invoiceDate,
    dueDate: draft.dueDate,
    amountMillis: previewAmountMillis,
    currency: draft.currency,
  };

  const fieldsPanel = (
    <InvoiceFieldsPanel
      draft={draft}
      onDraftChange={handleDraftChange}
      countryCode={countryCode}
      vatRegistered={vatRegistered}
      canHighlightScan={canHighlightScan}
      highlighted={highlighted}
      onHighlight={setHighlighted}
      canEdit={!isApproved}
      deciding={deciding}
      saving={saving}
      deleting={deleting}
      reopening={reopening}
    />
  );

  const historyPanel = (
    <InvoiceHistoryPanel
      invoice={invoice}
      locale={locale}
    />
  );

  return (
    <Panel id="invoice-inspector">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="min-w-0">
          {onBackMobile ? (
            <button
              type="button"
              onClick={onBackMobile}
              className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-accent xl:hidden cursor-pointer"
            >
              <Icon name="arrow-left" className="size-3.5 rtl:rotate-180" />
              <span>{t("nav.backToList")}</span>
            </button>
          ) : null}
          <h2 className="text-base font-semibold text-ink text-start [overflow-wrap:anywhere]">
            <BidiText dir="auto">{draft.vendorName || invoice.vendorName}</BidiText>
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <BidiText mono className="text-xs text-ink-muted [overflow-wrap:anywhere]">
              {draft.invoiceNumber || invoice.invoiceNumber}
            </BidiText>
            <Badge tone={statusTone[invoice.status]}>
              {t(`status.${invoice.status}`)}
            </Badge>
          </div>
        </div>

        <div className="flex items-baseline gap-2.5 text-end">
          <BidiText
            mono
            className="text-xl font-semibold tracking-tight text-ink tabular-nums sm:text-2xl"
          >
            {formatMoney(previewAmountMillis, draft.currency, bcp47)}
          </BidiText>
        </div>
      </div>

      {isDesktop ? (
        <div className="grid grid-cols-12 items-start gap-5 p-4 sm:p-5">
          <div className="col-span-6">
            <InvoiceDocumentPreview
              invoice={previewInvoice}
              locale={locale}
              previewLoading={previewLoading}
              highlightedField={highlighted}
              onHighlight={setHighlighted}
              onViewModeChange={setPreviewMode}
            />
          </div>
          <div className="col-span-6">
            <TabsRoot defaultValue="review">
              <TabsList>
                <TabsTrigger value="review">{t("inspector.reviewTab")}</TabsTrigger>
                <TabsTrigger value="automation">{t("inspector.automationTab")}</TabsTrigger>
              </TabsList>
              <TabsContent value="review">{fieldsPanel}</TabsContent>
              <TabsContent value="automation">{historyPanel}</TabsContent>
            </TabsRoot>
          </div>
        </div>
      ) : (
        <div className="p-4">
          <TabsRoot defaultValue="review">
            <TabsList>
              <TabsTrigger value="document">{t("inspector.documentTab")}</TabsTrigger>
              <TabsTrigger value="review">{t("inspector.reviewTab")}</TabsTrigger>
              <TabsTrigger value="automation">{t("inspector.automationTab")}</TabsTrigger>
            </TabsList>
            <TabsContent value="document">
              <InvoiceDocumentPreview
                invoice={previewInvoice}
                locale={locale}
                previewLoading={previewLoading}
                highlightedField={highlighted}
                onHighlight={setHighlighted}
                onViewModeChange={setPreviewMode}
              />
            </TabsContent>
            <TabsContent value="review">{fieldsPanel}</TabsContent>
            <TabsContent value="automation">{historyPanel}</TabsContent>
          </TabsRoot>
        </div>
      )}

      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-[calc(var(--radius-pane)-1px)] border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-sm xl:bottom-0 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-3 text-xs text-start" role="status" aria-live="polite">
          {!isApproved ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => setDeleteOpen(true)}
              className="text-ink-muted hover:text-rejected"
            >
              <Icon name="trash-2" className="size-3.5" />
              <span>{t("inspector.deleteAction")}</span>
            </Button>
          ) : null}
          {validationError ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-rejected">
              <Icon name="alert-triangle" className="size-3.5 shrink-0" />
              <span>{validationError}</span>
            </span>
          ) : isApproved ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-approved">
              <Icon name="check-circle-2" className="size-3.5 shrink-0" />
              <span>{t("inspector.approvedDone")}</span>
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dirty ? (
            <>
              <Button
                variant="ghost"
                size="md"
                disabled={busy}
                onClick={() => setDraft(invoiceToDraft(invoice, vatRegistered))}
              >
                {t("inspector.discardEdits")}
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={busy || Boolean(validationError)}
                onClick={() => void handleSaveNow()}
              >
                {saving ? (
                  <Icon name="loader-2" className="size-4 motion-safe:animate-spin" />
                ) : (
                  <Icon name="save" className="size-4" />
                )}
                <span>{t("inspector.saveEdits")}</span>
              </Button>
            </>
          ) : null}

          {isApproved ? (
            <>
              <Button
                variant="secondary"
                size="md"
                disabled={busy}
                onClick={() => void handleReopenClick()}
              >
                {reopening ? (
                  <Icon name="loader-2" className="size-4 motion-safe:animate-spin" />
                ) : (
                  <Icon name="rotate-ccw" className="size-4" />
                )}
                <span>{t("inspector.reopenAction")}</span>
              </Button>
              {nextInReviewCount > 0 && onJumpNextInReview ? (
                <Button variant="primary" size="md" onClick={onJumpNextInReview}>
                  <span>{t("inspector.nextInReview", { count: nextInReviewCount })}</span>
                  <Icon name="arrow-right" className="size-4 rtl:rotate-180" />
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <Button
                variant="danger"
                size="md"
                disabled={busy || invoice.status === "returned" || Boolean(validationError)}
                onClick={() => void handleDecisionClick("returned")}
              >
                {t("inspector.returnAction")}
              </Button>
              <Button
                variant="approve"
                size="md"
                disabled={busy || Boolean(validationError)}
                onClick={() => void handleDecisionClick("approved")}
              >
                {deciding ? (
                  <Icon name="loader-2" className="size-4 motion-safe:animate-spin" />
                ) : (
                  <Icon name="check" className="size-4" />
                )}
                <span>{t("inspector.approveAction")}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <DeleteReceiptDialog
        open={deleteOpen}
        isDemo={mode === "demo"}
        deleting={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </Panel>
  );
}
