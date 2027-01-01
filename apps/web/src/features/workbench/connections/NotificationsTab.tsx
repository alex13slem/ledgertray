"use client";

import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Badge, SwitchField } from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { updateEmailPreferences, type AuthContext } from "../api";
import { getUserErrorMessage } from "../error-messages";
import { workbenchKeys, workbenchQueries } from "../queries";

export interface NotificationsTabProps {
  authCtx: AuthContext;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export function NotificationsTab({
  authCtx,
  onFeedback,
  onError,
}: NotificationsTabProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(workbenchQueries.emails(authCtx));
  const prefs = data.preferences;

  const updateMutation = useMutation({
    mutationFn: (
      patch: Partial<{
        productAlerts: boolean;
        monthlyReminders: boolean;
        marketingOptIn: boolean;
      }>,
    ) => updateEmailPreferences(authCtx, patch),
    onMutate: () => onError(null),
    onSuccess: (res) => {
      queryClient.setQueryData(workbenchKeys.emails(authCtx), {
        mode: data.mode,
        deliveryConfigured: res.deliveryConfigured,
        preferences: res.preferences,
      });
      onFeedback(t("notifications.savedToast"));
    },
    onError: (err) => {
      onError(getUserErrorMessage(err, t, "errors.generic"));
    },
  });

  const busy = updateMutation.isPending;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-ink-muted text-start">{t("notifications.subtitle")}</p>
        <Badge tone={data.deliveryConfigured ? "approved" : "neutral"}>
          {data.deliveryConfigured
            ? t("notifications.statusActive")
            : t("notifications.statusPending")}
        </Badge>
      </div>

      <div className="space-y-3 rounded-[var(--radius-pane)] border border-line bg-surface p-3.5">
        <SwitchField
          checked={prefs.productAlerts}
          disabled={busy}
          onCheckedChange={(checked) =>
            updateMutation.mutate({ productAlerts: checked })
          }
          label={t("notifications.productAlertsLabel")}
          hint={t("notifications.productAlertsDesc")}
        />

        <div className="border-t border-line pt-3">
          <SwitchField
            checked={prefs.monthlyReminders}
            disabled={busy}
            onCheckedChange={(checked) =>
              updateMutation.mutate({ monthlyReminders: checked })
            }
            label={t("notifications.monthlyRemindersLabel")}
            hint={t("notifications.monthlyRemindersDesc")}
          />
        </div>

        <div className="border-t border-line pt-3">
          <SwitchField
            checked={prefs.marketingOptIn}
            disabled={busy}
            onCheckedChange={(checked) =>
              updateMutation.mutate({ marketingOptIn: checked })
            }
            label={t("notifications.marketingLabel")}
            hint={t("notifications.marketingDesc")}
          />
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-ink-muted text-start">
        {t("notifications.gdprNote")}
      </p>
    </div>
  );
}
