"use client";

import type { QueryClient } from "@tanstack/react-query";
import type { UiToaster } from "@ledgertray/ui";
import { useCallback, useEffect, type ComponentProps, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { AuthContext, WorkbenchMode, WorkspacePulseEvent } from "./api";
import type { ConnectionsTab } from "./ConnectionsModal";
import type { InvoiceStatus } from "./demo-data";
import { workbenchKeys } from "./queries";
import { useWorkspaceRealtime } from "./useWorkspaceRealtime";

type ToasterInstance = ComponentProps<typeof UiToaster>["toaster"];

export type FilterValue = "all" | InvoiceStatus;

export interface UseWorkbenchUrlSyncOptions {
  mode: WorkbenchMode;
  loading: boolean;
  filter: FilterValue;
  searchQuery: string;
  selectedId: string;
  setFilter: (value: FilterValue) => void;
  setSearchQuery: (value: string) => void;
  setSelectedId: (value: string) => void;
  setBannerError: (value: string | null) => void;
  setConnectionsTab: (tab: ConnectionsTab) => void;
  setConnectionsOpen: (open: boolean) => void;
  pushToast: (message: string) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
}

export function useWorkbenchUrlSync({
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
}: UseWorkbenchUrlSyncOptions) {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlStatus = params.get("status");
    if (urlStatus === "in_review" || urlStatus === "approved" || urlStatus === "returned") {
      setFilter(urlStatus);
    }
    const urlQ = params.get("q");
    if (urlQ) setSearchQuery(urlQ);
    const urlInv = params.get("invoice");
    if (urlInv) setSelectedId(urlInv);

    let changedUrl = false;
    const googleState = params.get("google");
    if (googleState === "connected") {
      pushToast(t("queue.googleConnectedToast"));
      params.delete("google");
      changedUrl = true;
    } else if (googleState === "error") {
      setBannerError(t("queue.googleErrorToast"));
      params.delete("google");
      params.delete("reason");
      changedUrl = true;
    }
    if (params.get("billing") === "success") {
      pushToast(t("queue.billingSuccessToast"));
      params.delete("billing");
      changedUrl = true;
    }
    const sharedParam = params.get("shared");
    if (sharedParam === "1") {
      pushToast(t("queue.sharedSuccessToast"));
      params.delete("shared");
      changedUrl = true;
    } else if (sharedParam === "error") {
      setBannerError(t("queue.sharedErrorToast"));
      params.delete("shared");
      changedUrl = true;
    }
    if (mode === "live" && params.get("intent") === "billing") {
      setConnectionsTab("billing");
      setConnectionsOpen(true);
      params.delete("intent");
      changedUrl = true;
    }
    if (changedUrl) {
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    }
  }, [mode, t, pushToast, setFilter, setSearchQuery, setSelectedId, setBannerError, setConnectionsTab, setConnectionsOpen]);

  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      if (filter !== "all") params.set("status", filter);
      else params.delete("status");
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      else params.delete("q");
      if (selectedId) params.set("invoice", selectedId);
      else params.delete("invoice");
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    }, 250);
    return () => clearTimeout(timer);
  }, [filter, searchQuery, selectedId, loading]);
}

export interface UseWorkbenchPulseSyncOptions {
  authCtx: AuthContext;
  enabled: boolean;
  queryClient: QueryClient;
  toaster: ToasterInstance;
  localMutationIdsRef: MutableRefObject<Set<string>>;
  localEventTypeUntilRef: MutableRefObject<Map<string, number>>;
  setArrivedQueue: Dispatch<SetStateAction<{ ids: string[]; source: string }>>;
  invalidateQueue: () => void;
  invalidateMeta: () => void;
  openArrivedReceipt: (id: string) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
}

export function useWorkbenchPulseSync({
  authCtx,
  enabled,
  queryClient,
  toaster,
  localMutationIdsRef,
  localEventTypeUntilRef,
  setArrivedQueue,
  invalidateQueue,
  invalidateMeta,
  openArrivedReceipt,
  t,
}: UseWorkbenchPulseSyncOptions) {
  const handleRealtimePulse = useCallback(
    (event: WorkspacePulseEvent) => {
      const localKey = `${event.eventType}:${event.invoiceId ?? ""}`;
      if (localMutationIdsRef.current.has(localKey)) {
        localMutationIdsRef.current.delete(localKey);
        return;
      }
      const suppressUntil = localEventTypeUntilRef.current.get(event.eventType);
      if (suppressUntil && Date.now() < suppressUntil) {
        if (
          event.eventType === "receipt.received" ||
          event.eventType === "billing.updated"
        ) {
          localEventTypeUntilRef.current.delete(event.eventType);
          invalidateQueue();
          invalidateMeta();
          return;
        }
      }

      if (event.eventType === "receipt.received") {
        invalidateQueue();
        invalidateMeta();
        const targetId = event.invoiceId;
        if (targetId) {
          setArrivedQueue((prev) => {
            if (prev.ids.includes(targetId)) return prev;
            return { ids: [...prev.ids, targetId], source: event.source };
          });
        }
        const channelLabel =
          event.source === "telegram" || event.source === "whatsapp" || event.source === "email"
            ? t(`sources.${event.source}`)
            : t("sources.upload");
        toaster.create({
          type: "info",
          title: t("queue.arrivedFromChannel", { channel: channelLabel }),
          description: event.vendorName || event.invoiceNumber || t("queue.title"),
          ...(targetId
            ? {
                action: {
                  label: t("queue.openArrived"),
                  onClick: () => openArrivedReceipt(targetId),
                },
              }
            : {}),
        });
        return;
      }

      if (
        event.eventType === "receipt.decided" ||
        event.eventType === "receipt.updated" ||
        event.eventType === "receipt.deleted"
      ) {
        invalidateQueue();
        return;
      }

      if (event.eventType === "messaging.linked") {
        invalidateMeta();
        void queryClient.invalidateQueries({ queryKey: workbenchKeys.messaging(authCtx) });
        const channelLabel =
          event.source === "whatsapp" ? t("sources.whatsapp") : t("sources.telegram");
        toaster.create({
          type: "success",
          description: t("queue.messagingLinkedToast", { channel: channelLabel }),
        });
        return;
      }

      if (event.eventType === "billing.updated") {
        invalidateMeta();
        void queryClient.invalidateQueries({ queryKey: workbenchKeys.billing(authCtx) });
        void queryClient.invalidateQueries({ queryKey: workbenchKeys.automations(authCtx) });
        toaster.create({
          type: "info",
          description: t("queue.billingSyncedToast"),
        });
        return;
      }

      if (event.eventType === "workspace.reset") {
        setArrivedQueue({ ids: [], source: "" });
        invalidateQueue();
      }
    },
    [
      authCtx,
      invalidateQueue,
      invalidateMeta,
      localEventTypeUntilRef,
      localMutationIdsRef,
      openArrivedReceipt,
      queryClient,
      setArrivedQueue,
      t,
      toaster,
    ],
  );

  useWorkspaceRealtime({
    authCtx,
    enabled,
    onPulse: handleRealtimePulse,
  });
}
