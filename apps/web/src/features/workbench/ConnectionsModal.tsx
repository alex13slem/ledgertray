"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Dialog,
  Icon,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { QueryBoundary } from "@/features/query/QueryBoundary";
import type { AppLocale } from "@/i18n/routing";
import type {
  AuthContext,
  ConnectionsStatusResponse,
  WorkspaceSettings,
} from "./api";
import type { DemoInvoice } from "./demo-data";
import { workbenchQueries } from "./queries";
import { AiByokTab } from "./connections/AiByokTab";
import { AutomationsTab } from "./connections/AutomationsTab";
import { BillingTab } from "./connections/BillingTab";
import {
  AiByokTabSkeleton,
  AutomationsTabSkeleton,
  BillingTabSkeleton,
  GoogleDbTabSkeleton,
  MessagingTabSkeleton,
  NotificationsTabSkeleton,
  TaxCountryTabSkeleton,
} from "./connections/ConnectionTabSkeletons";
import { GoogleDbTab } from "./connections/GoogleDbTab";
import { MessagingTab } from "./connections/MessagingTab";
import { NotificationsTab } from "./connections/NotificationsTab";
import { TaxCountryTab } from "./connections/TaxCountryTab";

export type ConnectionsTab =
  | "google"
  | "ai"
  | "messaging"
  | "automations"
  | "tax"
  | "notifications"
  | "billing";

export interface ConnectionsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: ConnectionsTab;
  locale: AppLocale;
  authCtx: AuthContext;
  status: ConnectionsStatusResponse | null;
  statusLoading?: boolean;
  settings?: WorkspaceSettings;
  settingsLoading?: boolean;
  onStatusUpdated: (next: ConnectionsStatusResponse) => void;
  onSettingsUpdated: (next: WorkspaceSettings) => void;
  onReceiptImported: (invoice: DemoInvoice) => void;
  onLocalBillingMutation?: () => void;
  onFeedback: (msg: string) => void;
}

export function ConnectionsModal({
  open,
  onOpenChange,
  defaultTab = "google",
  locale,
  authCtx,
  status,
  statusLoading = false,
  settings,
  settingsLoading = false,
  onStatusUpdated,
  onSettingsUpdated,
  onReceiptImported,
  onLocalBillingMutation,
  onFeedback,
}: ConnectionsModalProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<string>(defaultTab);
  const [error, setError] = useState<string | null>(null);
  const authResetKey = `${authCtx.mode}:${authCtx.role}:${authCtx.tenantId}`;

  useEffect(() => {
    if (open) {
      setActiveTab(defaultTab);
      setError(null);
    }
  }, [open, defaultTab]);

  const prefetchMessaging = () => {
    void queryClient.prefetchQuery(workbenchQueries.messaging(authCtx));
  };

  const prefetchBilling = () => {
    void queryClient.prefetchQuery(workbenchQueries.billing(authCtx));
  };

  const prefetchAutomations = () => {
    void queryClient.prefetchQuery(workbenchQueries.automations(authCtx));
  };

  const prefetchNotifications = () => {
    void queryClient.prefetchQuery(workbenchQueries.emails(authCtx));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      align="top"
      title={t("connections.title")}
      description={t("connections.description")}
      closeLabel={t("connections.close")}
      className="max-w-3xl"
    >
      {error ? (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-[var(--radius-control)] border border-rejected/40 bg-rejected-bg px-3 py-2 text-xs text-rejected text-start"
        >
          <Icon name="alert-triangle" className="mt-0.5 size-4" />
          <span>{error}</span>
        </div>
      ) : null}

      <TabsRoot
        lazyMount
        value={activeTab}
        onValueChange={(details) => {
          setError(null);
          setActiveTab(details.value);
        }}
      >
        <TabsList>
          <TabsTrigger value="google">{t("connections.googleTab")}</TabsTrigger>
          <TabsTrigger value="ai">{t("connections.aiTab")}</TabsTrigger>
          <TabsTrigger
            value="messaging"
            onMouseEnter={prefetchMessaging}
            onFocus={prefetchMessaging}
          >
            {t("connections.messagingTab")}
          </TabsTrigger>
          <TabsTrigger
            value="automations"
            onMouseEnter={prefetchAutomations}
            onFocus={prefetchAutomations}
          >
            {t("connections.automationsTab")}
          </TabsTrigger>
          <TabsTrigger value="tax">{t("connections.taxTab")}</TabsTrigger>
          <TabsTrigger
            value="notifications"
            onMouseEnter={prefetchNotifications}
            onFocus={prefetchNotifications}
          >
            {t("connections.notificationsTab")}
          </TabsTrigger>
          <TabsTrigger
            value="billing"
            onMouseEnter={prefetchBilling}
            onFocus={prefetchBilling}
          >
            {t("connections.billingTab")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="google" className="min-h-[340px]">
          {statusLoading && status === null ? (
            <GoogleDbTabSkeleton />
          ) : (
            <GoogleDbTab
              authCtx={authCtx}
              locale={locale}
              status={status}
              onStatusUpdated={onStatusUpdated}
              onFeedback={onFeedback}
              onError={setError}
            />
          )}
        </TabsContent>

        <TabsContent value="ai" className="min-h-[340px]">
          {statusLoading && status === null ? (
            <AiByokTabSkeleton />
          ) : (
            <AiByokTab
              authCtx={authCtx}
              status={status}
              onStatusUpdated={onStatusUpdated}
              onFeedback={onFeedback}
              onError={setError}
            />
          )}
        </TabsContent>

        <TabsContent value="messaging" className="min-h-[340px]">
          <QueryBoundary
            resetKey={authResetKey}
            fallback={<MessagingTabSkeleton />}
          >
            <MessagingTab
              authCtx={authCtx}
              locale={locale}
              onReceiptImported={onReceiptImported}
              onFeedback={onFeedback}
              onError={setError}
            />
          </QueryBoundary>
        </TabsContent>

        <TabsContent value="automations" className="min-h-[340px]">
          <QueryBoundary
            resetKey={authResetKey}
            fallback={<AutomationsTabSkeleton />}
          >
            <AutomationsTab
              authCtx={authCtx}
              onOpenBilling={() => {
                setError(null);
                setActiveTab("billing");
              }}
              onFeedback={onFeedback}
              onError={setError}
            />
          </QueryBoundary>
        </TabsContent>

        <TabsContent value="tax" className="min-h-[340px]">
          {settingsLoading && settings === undefined ? (
            <TaxCountryTabSkeleton />
          ) : (
            <TaxCountryTab
              authCtx={authCtx}
              settings={settings}
              onSettingsUpdated={onSettingsUpdated}
              onFeedback={onFeedback}
              onError={setError}
            />
          )}
        </TabsContent>

        <TabsContent value="notifications" className="min-h-[340px]">
          <QueryBoundary
            resetKey={authResetKey}
            fallback={<NotificationsTabSkeleton />}
          >
            <NotificationsTab
              authCtx={authCtx}
              onFeedback={onFeedback}
              onError={setError}
            />
          </QueryBoundary>
        </TabsContent>

        <TabsContent value="billing" className="min-h-[340px]">
          <QueryBoundary
            resetKey={authResetKey}
            fallback={<BillingTabSkeleton />}
          >
            <BillingTab
              authCtx={authCtx}
              locale={locale}
              onLocalBillingMutation={onLocalBillingMutation}
              onFeedback={onFeedback}
              onError={setError}
            />
          </QueryBoundary>
        </TabsContent>
      </TabsRoot>
    </Dialog>
  );
}
