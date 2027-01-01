"use client";

import { hasProAccess } from "@ledgertray/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Icon, Panel, UiToaster, createUiToaster, cn } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getLocalAppPath } from "@/config/brand";
import { MobileInstallStrip } from "@/features/pwa/MobileInstallStrip";
import type { AppLocale } from "@/i18n/routing";
import {
  decideInvoice,
  deleteInvoice,
  fetchInvoiceFilePreview,
  logoutSession,
  reopenInvoice,
  resetDemoData,
  updateInvoice,
  type AuthContext,
  type ConnectionsStatusResponse,
  type InvoiceEditPayload,
  type OcrStatus,
  type WorkbenchMode,
  type WorkspaceSettings,
} from "./api";
import { getUserErrorMessage, isUnauthorizedError } from "./error-messages";
import { workbenchKeys, workbenchQueries } from "./queries";
import { useWorkbenchPulseSync, useWorkbenchUrlSync } from "./use-workbench-sync";
import { InvoiceInspectorSkeleton } from "./WorkbenchSkeletons";
import { ConnectionsModal, type ConnectionsTab } from "./ConnectionsModal";
import { DeleteAccountModal } from "./DeleteAccountModal";
import {
  DEMO_TENANTS,
  getOrCreateBrowserDemoTenantId,
  type CountryCode,
  type DemoInvoice,
  type DemoTenantId,
} from "./demo-data";
import { ExportAccountantModal } from "./ExportAccountantModal";
import { FeedbackModal } from "./FeedbackModal";
import { InvoiceInspector } from "./InvoiceInspector";
import { InvoiceQueue, type QueueFilter } from "./InvoiceQueue";
import { MonthlySummaryBar } from "./MonthlySummaryBar";
import { OnboardingChecklist } from "./OnboardingChecklist";
import { UploadInvoiceModal } from "./UploadInvoiceModal";
import { WorkbenchHeader } from "./WorkbenchHeader";
import { UnsavedChangesDialog } from "./WorkbenchToast";

const EMPTY_INVOICES: DemoInvoice[] = [];
const workbenchToaster = createUiToaster();

const INVOICE_WRITE_SCOPE = { id: "invoice-write" } as const;

function applyOptimisticEdit(
  inv: DemoInvoice,
  edits: InvoiceEditPayload,
  decision?: "approved" | "returned",
): DemoInvoice {
  const next: DemoInvoice = { ...inv };
  if (edits.vendorName !== undefined) next.vendorName = edits.vendorName;
  if (edits.invoiceNumber !== undefined) next.invoiceNumber = edits.invoiceNumber;
  if (edits.supplierTaxId !== undefined) next.supplierTaxId = edits.supplierTaxId;
  if (edits.invoiceDate !== undefined) next.invoiceDate = edits.invoiceDate;
  if (edits.dueDate !== undefined) next.dueDate = edits.dueDate;
  if (edits.subtotalMillis !== undefined) next.subtotalMillis = edits.subtotalMillis;
  if (edits.taxRateBps !== undefined) next.taxRateBps = edits.taxRateBps;
  if (edits.taxMillis !== undefined) next.taxMillis = edits.taxMillis;
  if (edits.amountMillis !== undefined) next.amountMillis = edits.amountMillis;
  if (edits.currency !== undefined) next.currency = edits.currency;
  if (edits.category !== undefined) next.category = edits.category;
  if (edits.notes !== undefined) next.notes = edits.notes;
  if (decision !== undefined) next.status = decision;
  return next;
}

export interface InvoiceWorkbenchProps {
  locale: AppLocale;
  mode: WorkbenchMode;
  initialUser?: { id: string; email: string; name: string; picture?: string };
  initialSettings?: WorkspaceSettings;
}

export function InvoiceWorkbench({
  locale,
  mode,
  initialUser,
  initialSettings,
}: InvoiceWorkbenchProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string>("");
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const pushToast = useCallback((msg: string) => {
    workbenchToaster.create({ description: msg, type: "success" });
  }, []);
  const pushErrorToast = useCallback(
    (err: unknown, fallbackKey = "errors.generic") => {
      const msg = getUserErrorMessage(err, t, fallbackKey);
      const unauthorized = mode === "live" && isUnauthorizedError(err);
      workbenchToaster.create({
        type: "error",
        description: msg,
        ...(unauthorized
          ? {
              action: {
                label: t("errors.signInAgain"),
                onClick: () => {
                  window.location.href = getLocalAppPath(locale);
                },
              },
            }
          : {}),
      });
    },
    [locale, mode, t],
  );
  const [uploadOpen, setUploadOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [connectionsTab, setConnectionsTab] = useState<ConnectionsTab>("google");
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const dirtyRef = useRef(false);
  const savePendingRef = useRef<(() => Promise<"saved" | "invalid" | "failed">) | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const localMutationIdsRef = useRef<Set<string>>(new Set());
  const localEventTypeUntilRef = useRef<Map<string, number>>(new Map());
  const [pendingSwitch, setPendingSwitch] = useState<{
    id: string;
    clearFilters?: boolean;
  } | null>(null);
  const [arrivedQueue, setArrivedQueue] = useState<{
    ids: string[];
    source: string;
  }>({ ids: [], source: "" });

  const markLocalMutation = useCallback((eventType: string, invoiceId?: string) => {
    const key = `${eventType}:${invoiceId ?? ""}`;
    localMutationIdsRef.current.add(key);
    localEventTypeUntilRef.current.set(eventType, Date.now() + 8000);
    setTimeout(() => {
      localMutationIdsRef.current.delete(key);
    }, 8000);
  }, []);

  const [demoTenantId, setDemoTenantId] = useState<DemoTenantId | null>(null);

  useEffect(() => {
    if (mode !== "demo") return;
    setDemoTenantId(getOrCreateBrowserDemoTenantId());
  }, [mode]);

  const demoReady = mode === "live" || demoTenantId !== null;

  const authCtx: AuthContext = useMemo(
    () => ({
      mode,
      role: "manager",
      tenantId:
        mode === "demo"
          ? (demoTenantId ?? DEMO_TENANTS.northstar)
          : DEMO_TENANTS.northstar,
    }),
    [mode, demoTenantId],
  );

  const invoicesOpts = useMemo(() => workbenchQueries.invoices(authCtx), [authCtx]);
  const connectionsOpts = useMemo(() => workbenchQueries.connections(authCtx), [authCtx]);
  const settingsOpts = useMemo(() => workbenchQueries.settings(authCtx), [authCtx]);

  const invoicesQuery = useQuery({ ...invoicesOpts, enabled: demoReady });
  const connectionsQuery = useQuery({ ...connectionsOpts, enabled: demoReady });
  const settingsQuery = useQuery({ ...settingsOpts, enabled: demoReady });

  const invoices = invoicesQuery.data?.invoices ?? EMPTY_INVOICES;
  const requiresGoogleConnect = Boolean(invoicesQuery.data?.requiresGoogleConnect);
  const ocrStatus: OcrStatus = invoicesQuery.data?.ocrStatus ?? {
    mode: "demo",
    provider: "no-ai-key",
    source: "none",
  };
  const loading = !demoReady || invoicesQuery.isPending;
  const connectionsStatus: ConnectionsStatusResponse | null = connectionsQuery.data ?? null;
  const settings: WorkspaceSettings | undefined = settingsQuery.data?.settings ?? initialSettings;
  const canExport = mode === "demo" || !requiresGoogleConnect;
  const exportProEnabled =
    mode === "demo" ||
    hasProAccess(settings?.planId, settings?.proLifetime);

  useEffect(() => {
    setArrivedQueue({ ids: [], source: "" });
  }, [authCtx]);

  useEffect(() => {
    if (loading) return;
    if (!invoices.length) {
      setSelectedId("");
      return;
    }
    setSelectedId((prev) =>
      prev && invoices.some((item) => item.id === prev) ? prev : invoices[0]!.id,
    );
  }, [invoices, loading]);

  useWorkbenchUrlSync({
    mode,
    loading,
    filter,
    searchQuery,
    selectedId,
    setFilter,
    setSearchQuery,
    setSelectedId,
    setBannerError,
    setConnectionsTab,
    setConnectionsOpen,
    pushToast,
    t,
  });

  const invalidateMeta = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: connectionsOpts.queryKey });
    void queryClient.invalidateQueries({ queryKey: settingsOpts.queryKey });
    void queryClient.invalidateQueries({
      queryKey: workbenchKeys.accountantExportPrefix(authCtx),
    });
  }, [queryClient, connectionsOpts.queryKey, settingsOpts.queryKey, authCtx]);

  const invalidateQueue = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: invoicesOpts.queryKey });
    void queryClient.invalidateQueries({
      queryKey: workbenchKeys.accountantExportPrefix(authCtx),
    });
  }, [queryClient, invoicesOpts.queryKey, authCtx]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const inv of invoices) {
      const m = (inv.invoiceDate || inv.dueDate || "").slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) set.add(m);
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const inv of invoices) set.add(inv.category);
    return [...set].sort();
  }, [invoices]);

  useEffect(() => {
    if (loading) return;
    if (monthFilter !== "all" && !availableMonths.includes(monthFilter)) {
      setMonthFilter("all");
    }
    if (categoryFilter !== "all" && !availableCategories.includes(categoryFilter)) {
      setCategoryFilter("all");
    }
  }, [loading, monthFilter, categoryFilter, availableMonths, availableCategories]);

  const periodScopedInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        if (monthFilter !== "all") {
          const m = (inv.invoiceDate || inv.dueDate || "").slice(0, 7);
          if (m !== monthFilter) return false;
        }
        if (categoryFilter !== "all" && inv.category !== categoryFilter) {
          return false;
        }
        return true;
      }),
    [invoices, monthFilter, categoryFilter],
  );

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodScopedInvoices.filter((inv) => {
      if (filter !== "all" && inv.status !== filter) return false;
      if (!q) return true;
      return (
        inv.vendorName.toLowerCase().includes(q) ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        (inv.supplierTaxId ?? "").toLowerCase().includes(q)
      );
    });
  }, [periodScopedInvoices, filter, searchQuery]);

  const selectedInvoiceRaw = useMemo(
    () =>
      filteredInvoices.find((inv) => inv.id === selectedId) ??
      invoices.find((inv) => inv.id === selectedId) ??
      filteredInvoices[0] ??
      invoices[0],
    [filteredInvoices, invoices, selectedId],
  );

  const filePreviewQuery = useQuery({
    queryKey: ["invoice-file", mode, authCtx.tenantId, selectedInvoiceRaw?.id ?? ""],
    queryFn: ({ signal }) =>
      fetchInvoiceFilePreview(authCtx, selectedInvoiceRaw!.id, signal),
    enabled: Boolean(
      mode === "live" &&
        selectedInvoiceRaw?.id &&
        selectedInvoiceRaw.driveFileId &&
        !selectedInvoiceRaw.previewDataUrl,
    ),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const previewLoading = Boolean(
    mode === "live" &&
      selectedInvoiceRaw?.driveFileId &&
      !selectedInvoiceRaw.previewDataUrl &&
      filePreviewQuery.isPending,
  );

  const selectedInvoice = useMemo(() => {
    if (!selectedInvoiceRaw) return undefined;
    if (
      !selectedInvoiceRaw.previewDataUrl &&
      filePreviewQuery.data?.previewDataUrl &&
      filePreviewQuery.data.previewMimeType
    ) {
      return {
        ...selectedInvoiceRaw,
        previewDataUrl: filePreviewQuery.data.previewDataUrl,
        previewMimeType: filePreviewQuery.data.previewMimeType,
      };
    }
    return selectedInvoiceRaw;
  }, [selectedInvoiceRaw, filePreviewQuery.data]);

  const handleSelect = useCallback(
    (id: string) => {
      setArrivedQueue((prev) =>
        prev.ids.includes(id)
          ? { ...prev, ids: prev.ids.filter((item) => item !== id) }
          : prev,
      );
      if (id !== selectedId && dirtyRef.current) {
        setPendingSwitch({ id });
        return;
      }
      setSelectedId(id);
      setMobileView("detail");
    },
    [selectedId],
  );

  const openArrivedReceipt = useCallback(
    (id: string) => {
      setArrivedQueue((prev) => ({
        ...prev,
        ids: prev.ids.filter((item) => item !== id),
      }));
      const target = invoices.find((inv) => inv.id === id);
      const hiddenByFilter =
        (filter !== "all" && target && target.status !== filter) ||
        Boolean(searchQuery.trim());
      if (id !== selectedId && dirtyRef.current) {
        setPendingSwitch({ id, clearFilters: hiddenByFilter });
        return;
      }
      if (hiddenByFilter) {
        setFilter("all");
        setSearchQuery("");
      }
      setSelectedId(id);
      setMobileView("detail");
    },
    [invoices, filter, searchQuery, selectedId],
  );

  useWorkbenchPulseSync({
    authCtx,
    enabled: demoReady && (mode === "demo" || !requiresGoogleConnect),
    queryClient,
    toaster: workbenchToaster,
    localMutationIdsRef,
    localEventTypeUntilRef,
    setArrivedQueue,
    invalidateQueue,
    invalidateMeta,
    openArrivedReceipt,
    t,
  });

  const arrivedIdsSet = useMemo(() => new Set(arrivedQueue.ids), [arrivedQueue.ids]);
  const arrivedLabel = useMemo(() => {
    if (arrivedQueue.ids.length === 0) return undefined;
    if (arrivedQueue.ids.length > 1) {
      return t("queue.arrivedMultiple", { count: arrivedQueue.ids.length });
    }
    const channelLabel =
      arrivedQueue.source === "telegram" ||
      arrivedQueue.source === "whatsapp" ||
      arrivedQueue.source === "email"
        ? t(`sources.${arrivedQueue.source}`)
        : t("sources.upload");
    return t("queue.arrivedFromChannel", { channel: channelLabel });
  }, [arrivedQueue, t]);

  const inReviewQueue = useMemo(
    () => invoices.filter((inv) => inv.status === "in_review"),
    [invoices],
  );

  const nextInReviewInvoice = useMemo(
    () => inReviewQueue.find((inv) => inv.id !== selectedInvoice?.id) ?? null,
    [inReviewQueue, selectedInvoice?.id],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        uploadOpen ||
        exportOpen ||
        connectionsOpen ||
        settingsOpen ||
        pendingSwitch !== null
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target?.isContentEditable ||
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="listbox"], [role="menu"], [role="combobox"], [role="option"], [data-part="content"]',
        )
      ) {
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key.toLowerCase() === "u") {
        if (mode === "live" && requiresGoogleConnect) return;
        e.preventDefault();
        setUploadOpen(true);
        return;
      }
      if (filteredInvoices.length === 0) return;
      const idx = filteredInvoices.findIndex((inv) => inv.id === selectedInvoice?.id);
      if (e.key === "j") {
        e.preventDefault();
        const next = filteredInvoices[(idx + 1) % filteredInvoices.length];
        if (next) handleSelect(next.id);
      } else if (e.key === "k") {
        e.preventDefault();
        const prevIdx =
          idx === -1
            ? filteredInvoices.length - 1
            : (idx - 1 + filteredInvoices.length) % filteredInvoices.length;
        const prev = filteredInvoices[prevIdx];
        if (prev) handleSelect(prev.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    filteredInvoices,
    selectedInvoice?.id,
    handleSelect,
    uploadOpen,
    exportOpen,
    connectionsOpen,
    settingsOpen,
    pendingSwitch,
    mode,
    requiresGoogleConnect,
  ]);

  const patchInvoiceInCache = useCallback(
    (invoice: DemoInvoice, prepend = false) => {
      queryClient.setQueryData(invoicesOpts.queryKey, (old) => {
        if (!old) return old;
        const nextInvoices = prepend
          ? [invoice, ...old.invoices.filter((inv) => inv.id !== invoice.id)]
          : old.invoices.map((inv) => (inv.id === invoice.id ? invoice : inv));
        return { ...old, invoices: nextInvoices };
      });
    },
    [queryClient, invoicesOpts.queryKey],
  );

  const saveMutation = useMutation({
    scope: INVOICE_WRITE_SCOPE,
    mutationFn: ({ invoiceId, edits }: { invoiceId: string; edits: InvoiceEditPayload }) =>
      updateInvoice(authCtx, invoiceId, edits),
    onMutate: async ({ invoiceId, edits }) => {
      markLocalMutation("receipt.updated", invoiceId);
      await queryClient.cancelQueries({ queryKey: invoicesOpts.queryKey });
      const previous = queryClient.getQueryData(invoicesOpts.queryKey);
      queryClient.setQueryData(invoicesOpts.queryKey, (old) =>
        old
          ? {
              ...old,
              invoices: old.invoices.map((inv) =>
                inv.id === invoiceId ? applyOptimisticEdit(inv, edits) : inv,
              ),
            }
          : old,
      );
      return { previous };
    },
    onSuccess: ({ invoice }) => {
      patchInvoiceInCache(invoice);
      pushToast(t("inspector.savedToast"));
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(invoicesOpts.queryKey, context.previous);
      }
      pushErrorToast(err, "errors.generic");
    },
    onSettled: () => {
      invalidateMeta();
    },
  });

  const decideMutation = useMutation({
    scope: INVOICE_WRITE_SCOPE,
    mutationFn: (payload: {
      invoiceId: string;
      decision: "approved" | "returned";
      edits: InvoiceEditPayload;
    }) =>
      decideInvoice(authCtx, {
        invoiceId: payload.invoiceId,
        decision: payload.decision,
        ...payload.edits,
      }),
    onMutate: async ({ invoiceId, decision, edits }) => {
      markLocalMutation("receipt.decided", invoiceId);
      await queryClient.cancelQueries({ queryKey: invoicesOpts.queryKey });
      const previous = queryClient.getQueryData(invoicesOpts.queryKey);
      queryClient.setQueryData(invoicesOpts.queryKey, (old) =>
        old
          ? {
              ...old,
              invoices: old.invoices.map((inv) =>
                inv.id === invoiceId
                  ? applyOptimisticEdit(inv, edits, decision)
                  : inv,
              ),
            }
          : old,
      );
      return { previous };
    },
    onSuccess: ({ invoice }, { decision }) => {
      patchInvoiceInCache(invoice);
      pushToast(
        decision === "approved"
          ? t("inspector.approvedToast")
          : t("inspector.returnedToast"),
      );
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(invoicesOpts.queryKey, context.previous);
      }
      pushErrorToast(err, "errors.generic");
    },
    onSettled: () => {
      invalidateMeta();
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => resetDemoData(authCtx),
    onMutate: () => {
      markLocalMutation("workspace.reset");
      setArrivedQueue({ ids: [], source: "" });
    },
    onSuccess: (res) => {
      queryClient.setQueryData(invoicesOpts.queryKey, (old) =>
        old ? { ...old, ocrStatus: res.ocrStatus, invoices: res.invoices } : old,
      );
      setSelectedId(res.invoices[0]?.id ?? "");
      setMobileView("list");
      pushToast(t("inspector.resetToast"));
      invalidateMeta();
    },
    onError: (err) => pushErrorToast(err, "errors.generic"),
  });

  const deleteMutation = useMutation({
    scope: INVOICE_WRITE_SCOPE,
    mutationFn: (invoiceId: string) => deleteInvoice(authCtx, invoiceId),
    onMutate: (invoiceId) => {
      markLocalMutation("receipt.deleted", invoiceId);
    },
    onSuccess: ({ invoiceId }) => {
      queryClient.setQueryData(invoicesOpts.queryKey, (old) =>
        old
          ? { ...old, invoices: old.invoices.filter((inv) => inv.id !== invoiceId) }
          : old,
      );
      setArrivedQueue((prev) => ({
        ...prev,
        ids: prev.ids.filter((id) => id !== invoiceId),
      }));
      pushToast(t("inspector.deletedToast"));
      invalidateMeta();
    },
    onError: (err) => pushErrorToast(err, "errors.generic"),
  });

  const reopenMutation = useMutation({
    scope: INVOICE_WRITE_SCOPE,
    mutationFn: (invoiceId: string) => reopenInvoice(authCtx, invoiceId),
    onMutate: (invoiceId) => {
      markLocalMutation("receipt.updated", invoiceId);
    },
    onSuccess: ({ invoice }) => {
      patchInvoiceInCache(invoice);
      pushToast(t("inspector.reopenedToast"));
      invalidateMeta();
    },
    onError: (err) => pushErrorToast(err, "errors.generic"),
  });

  const saving = saveMutation.isPending;
  const deciding = decideMutation.isPending;
  const deleting = deleteMutation.isPending;
  const reopening = reopenMutation.isPending;

  const handleUploaded = (invoice: DemoInvoice) => {
    markLocalMutation("receipt.received", invoice.id);
    patchInvoiceInCache(invoice, true);
    void queryClient.invalidateQueries({
      queryKey: workbenchKeys.accountantExportPrefix(authCtx),
    });
    if (!dirtyRef.current) {
      setSelectedId(invoice.id);
      setMobileView("detail");
    } else {
      setArrivedQueue((prev) =>
        prev.ids.includes(invoice.id)
          ? prev
          : { ids: [...prev.ids, invoice.id], source: invoice.source },
      );
    }
    pushToast(t("upload.uploadedToast", { number: invoice.invoiceNumber }));
    setBannerError(null);
    invalidateMeta();
  };

  const handleSaveEdits = async (
    invoiceId: string,
    edits: InvoiceEditPayload,
  ): Promise<DemoInvoice | null> => {
    if (
      saveMutation.isPending ||
      decideMutation.isPending ||
      deleteMutation.isPending ||
      reopenMutation.isPending
    ) {
      return null;
    }
    try {
      const res = await saveMutation.mutateAsync({ invoiceId, edits });
      return res.invoice;
    } catch {
      return null;
    }
  };

  const handleDecide = async (
    invoiceId: string,
    decision: "approved" | "returned",
    edits: InvoiceEditPayload,
  ): Promise<DemoInvoice | null> => {
    if (
      saveMutation.isPending ||
      decideMutation.isPending ||
      deleteMutation.isPending ||
      reopenMutation.isPending
    ) {
      return null;
    }
    try {
      const res = await decideMutation.mutateAsync({ invoiceId, decision, edits });
      return res.invoice;
    } catch {
      return null;
    }
  };

  const handleDelete = async (invoiceId: string): Promise<boolean> => {
    if (
      saveMutation.isPending ||
      decideMutation.isPending ||
      deleteMutation.isPending ||
      reopenMutation.isPending
    ) {
      return false;
    }
    try {
      await deleteMutation.mutateAsync(invoiceId);
      return true;
    } catch {
      return false;
    }
  };

  const handleReopen = async (invoiceId: string): Promise<DemoInvoice | null> => {
    if (
      saveMutation.isPending ||
      decideMutation.isPending ||
      deleteMutation.isPending ||
      reopenMutation.isPending
    ) {
      return null;
    }
    try {
      const res = await reopenMutation.mutateAsync(invoiceId);
      return res.invoice;
    } catch {
      return null;
    }
  };

  const handleReset = () => {
    dirtyRef.current = false;
    setPendingSwitch(null);
    resetMutation.mutate();
  };

  const handleLogout = async () => {
    await queryClient.cancelQueries();
    await logoutSession().catch(() => {});
    window.location.href = getLocalAppPath(locale);
  };

  const openConnectionsOn = (tab: ConnectionsTab) => {
    setConnectionsTab(tab);
    setConnectionsOpen(true);
  };

  const countryCode: CountryCode = settings?.countryCode ?? "IL";
  const vatRegistered = settings?.vatRegistered ?? true;

  return (
    <div className="flex min-h-svh flex-col bg-canvas pb-16 xl:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-accent-fg"
      >
        {t("nav.skipToContent")}
      </a>

      <WorkbenchHeader
        locale={locale}
        mode={mode}
        userEmail={initialUser?.email}
        hasGoogleConnected={Boolean(connectionsStatus?.google.connected)}
        hasAiConnected={Boolean(connectionsStatus?.ai.connected)}
        canExport={canExport}
        onOpenExport={() => setExportOpen(true)}
        onOpenConnections={() => openConnectionsOn("google")}
        onBrandClick={() => {
          setFilter("all");
          setMonthFilter("all");
          setCategoryFilter("all");
          setSearchQuery("");
          setMobileView("list");
        }}
        onReset={() => void handleReset()}
        onSettingsOpenChange={setSettingsOpen}
        onOpenFeedback={() => setFeedbackOpen(true)}
        onOpenDeleteAccount={mode === "live" ? () => setDeleteAccountOpen(true) : undefined}
        onLogout={mode === "live" ? () => void handleLogout() : undefined}
      />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-[1480px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 sm:py-4"
      >
        {bannerError || invoicesQuery.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-4 py-2.5 text-xs text-rejected text-start"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Icon name="alert-triangle" className="size-4" />
              <span>
                {bannerError ??
                  getUserErrorMessage(invoicesQuery.error, t, "queue.loadError")}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {invoicesQuery.isError ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void invoicesQuery.refetch()}
                >
                  {t("errors.retry")}
                </Button>
              ) : null}
              {bannerError ? (
                <button
                  type="button"
                  aria-label={t("nav.dismiss")}
                  onClick={() => setBannerError(null)}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-[3px] hover:bg-rejected/10 cursor-pointer"
                >
                  <Icon name="x" className="size-3.5" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <h1 className="sr-only">
          {t("brand.name")} - {t("brand.subtitle")}
        </h1>
        {mode === "live" && requiresGoogleConnect ? (
          <Panel className="mx-auto my-8 max-w-md bg-paper p-6 text-center space-y-4">
            <Icon name="folder-open" className="mx-auto size-8 text-accent" />
            <h2 className="text-lg font-semibold text-ink">
              {t("auth.connectDriveTitle")}
            </h2>
            <p className="text-xs leading-relaxed text-ink-muted">
              {t("auth.connectDriveBody")}
            </p>
            <Button variant="primary" size="md" onClick={() => openConnectionsOn("google")}>
              {t("auth.connectDriveButton")}
            </Button>
          </Panel>
        ) : (
          <>
            <MonthlySummaryBar
              invoices={periodScopedInvoices}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchInputRef={searchInputRef}
              monthFilter={monthFilter}
              onMonthFilterChange={setMonthFilter}
              availableMonths={availableMonths}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              availableCategories={availableCategories}
              vatRegistered={vatRegistered}
              spreadsheetUrl={connectionsStatus?.google.spreadsheetUrl}
              loading={loading}
              locale={locale}
            />

            <div className="grid flex-1 grid-cols-1 items-start gap-4 xl:grid-cols-12">
              <aside
                className={cn(
                  "xl:sticky xl:top-20 xl:col-span-4 xl:block",
                  mobileView === "detail" ? "hidden" : "block",
                )}
              >
                <InvoiceQueue
                  invoices={periodScopedInvoices}
                  filteredInvoices={filteredInvoices}
                  filter={filter}
                  onFilterChange={setFilter}
                  selectedId={selectedInvoice?.id ?? ""}
                  onSelect={handleSelect}
                  onOpenUpload={() => setUploadOpen(true)}
                  loading={loading}
                  isPlaceholderData={invoicesQuery.isPlaceholderData}
                  hasActiveSearch={Boolean(searchQuery.trim() || monthFilter !== "all" || categoryFilter !== "all")}
                  onResetFilters={() => {
                    setFilter("all");
                    setMonthFilter("all");
                    setCategoryFilter("all");
                    setSearchQuery("");
                  }}
                  arrivedIds={arrivedIdsSet}
                  arrivedLabel={arrivedLabel}
                  onShowArrived={() => {
                    const targetId = arrivedQueue.ids[arrivedQueue.ids.length - 1];
                    if (targetId) openArrivedReceipt(targetId);
                  }}
                  onDismissArrived={() => setArrivedQueue({ ids: [], source: "" })}
                  locale={locale}
                />
                {mode === "live" ? (
                  <MobileInstallStrip
                    onInstalled={() => pushToast(t("pwa.installedToast"))}
                  />
                ) : null}
              </aside>

              <section
                className={cn(
                  "min-w-0 xl:col-span-8 xl:block",
                  mobileView === "list" && invoices.length > 0 ? "hidden" : "block",
                )}
              >
                {selectedInvoice ? (
                  <InvoiceInspector
                    invoice={selectedInvoice}
                    locale={locale}
                    mode={mode}
                    countryCode={countryCode}
                    vatRegistered={vatRegistered}
                    previewLoading={previewLoading}
                    deciding={deciding}
                    saving={saving}
                    deleting={deleting}
                    reopening={reopening}
                    onDirtyChange={(isDirty) => {
                      dirtyRef.current = isDirty;
                    }}
                    onRegisterSaveAction={(fn) => {
                      savePendingRef.current = fn;
                    }}
                    onSaveEdits={handleSaveEdits}
                    onDecide={handleDecide}
                    onDelete={handleDelete}
                    onReopen={handleReopen}
                    onBackMobile={() => setMobileView("list")}
                    nextInReviewCount={
                      selectedInvoice.status !== "in_review" ? inReviewQueue.length : 0
                    }
                    onJumpNextInReview={
                      nextInReviewInvoice
                        ? () => handleSelect(nextInReviewInvoice.id)
                        : undefined
                    }
                  />
                ) : loading ? (
                  <InvoiceInspectorSkeleton />
                ) : invoices.length === 0 ? (
                  <OnboardingChecklist
                    aiConnected={Boolean(connectionsStatus?.ai.connected)}
                    hasReceipts={invoices.length > 0}
                    hasApproved={invoices.some((item) => item.status === "approved")}
                    spreadsheetUrl={connectionsStatus?.google.spreadsheetUrl}
                    onOpenAi={() => openConnectionsOn("ai")}
                    onOpenUpload={() => setUploadOpen(true)}
                    onOpenMessaging={() => openConnectionsOn("messaging")}
                  />
                ) : (
                  <Panel className="flex min-h-[280px] flex-col items-center justify-center gap-3 p-8 text-center text-xs text-ink-muted">
                    <Icon name="file-text" className="size-8 text-line-strong" />
                    <p>{t("queue.emptyFiltered")}</p>
                  </Panel>
                )}
              </section>
            </div>
          </>
        )}
      </main>

      <nav
        aria-label={t("pwa.navigation")}
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-sm xl:hidden"
      >
        <div className="grid h-14 grid-cols-3">
          <button
            type="button"
            onClick={() => setMobileView("list")}
            className={cn(
              "relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer",
              mobileView === "list" ? "text-accent" : "text-ink-muted",
            )}
          >
            {mobileView === "list" ? (
              <span aria-hidden="true" className="absolute top-0 h-0.5 w-8 rounded-full bg-accent" />
            ) : null}
            <span className="relative inline-flex">
              <Icon name="file-text" className="size-4" />
              {inReviewQueue.length > 0 ? (
                <span className="absolute -end-2 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-review px-1 font-mono text-[9px] font-semibold leading-4 text-accent-fg tabular-nums">
                  {inReviewQueue.length}
                </span>
              ) : null}
            </span>
            <span>{t("pwa.invoices")}</span>
          </button>

          <button
            type="button"
            disabled={mode === "live" && requiresGoogleConnect}
            onClick={() => setUploadOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-accent cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon name="camera" className="size-4" />
            <span>{t("pwa.scan")}</span>
          </button>

          <button
            type="button"
            onClick={() => openConnectionsOn("google")}
            className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-muted cursor-pointer"
          >
            <Icon name="plug" className="size-4" />
            <span>{t("pwa.connections")}</span>
          </button>
        </div>
      </nav>

      <UploadInvoiceModal
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        authCtx={authCtx}
        locale={locale}
        onUploaded={handleUploaded}
        onOpenAiConnections={() => openConnectionsOn("ai")}
      />

      <ExportAccountantModal
        open={exportOpen}
        onOpenChange={setExportOpen}
        authCtx={authCtx}
        locale={locale}
        businessName={settings?.businessName}
        proEnabled={exportProEnabled}
        driveRootFolderUrl={connectionsStatus?.google.rootFolderUrl}
        onOpenBilling={() => openConnectionsOn("billing")}
        onFeedback={pushToast}
      />

      <ConnectionsModal
        open={connectionsOpen}
        onOpenChange={setConnectionsOpen}
        defaultTab={connectionsTab}
        locale={locale}
        authCtx={authCtx}
        status={connectionsStatus}
        statusLoading={connectionsQuery.isPending}
        settings={settings}
        settingsLoading={settingsQuery.isPending}
        onStatusUpdated={(next) => {
          queryClient.setQueryData(connectionsOpts.queryKey, next);
          invalidateQueue();
        }}
        onSettingsUpdated={(next) => {
          queryClient.setQueryData(settingsOpts.queryKey, (old) =>
            old ? { ...old, settings: next } : old,
          );
        }}
        onReceiptImported={handleUploaded}
        onLocalBillingMutation={() => markLocalMutation("billing.updated")}
        onFeedback={pushToast}
      />

      <FeedbackModal
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        authCtx={authCtx}
        locale={locale}
        userEmail={initialUser?.email}
        onFeedback={pushToast}
      />

      {mode === "live" ? (
        <DeleteAccountModal
          open={deleteAccountOpen}
          onOpenChange={setDeleteAccountOpen}
          authCtx={authCtx}
          locale={locale}
          hasActiveSubscription={Boolean(
            settings?.planId && settings.planId !== "free" && !settings.cancelAtPeriodEnd,
          )}
          onOpenBilling={() => openConnectionsOn("billing")}
        />
      ) : null}

      <UiToaster toaster={workbenchToaster} closeLabel={t("nav.dismiss")} />

      <UnsavedChangesDialog
        open={pendingSwitch !== null}
        saving={saving}
        onKeepEditing={() => setPendingSwitch(null)}
        onDiscard={() => {
          const target = pendingSwitch;
          dirtyRef.current = false;
          setPendingSwitch(null);
          if (target) {
            if (target.clearFilters) {
              setFilter("all");
              setSearchQuery("");
            }
            setSelectedId(target.id);
            setMobileView("detail");
          }
        }}
        onSaveAndSwitch={async () => {
          const target = pendingSwitch;
          if (!target || !savePendingRef.current) return;
          const result = await savePendingRef.current();
          if (result === "invalid") {
            setPendingSwitch(null);
            return;
          }
          if (result !== "saved") return;
          dirtyRef.current = false;
          setPendingSwitch(null);
          if (target.clearFilters) {
            setFilter("all");
            setSearchQuery("");
          }
          setSelectedId(target.id);
          setMobileView("detail");
        }}
      />
    </div>
  );
}
