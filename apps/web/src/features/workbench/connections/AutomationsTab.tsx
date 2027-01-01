"use client";

import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  Badge,
  BidiText,
  Button,
  CheckboxField,
  CollapsibleSection,
  CopyButton,
  Icon,
  SegmentGroup,
  TextInput,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  createMcpToken,
  revokeMcpToken,
  rotateWebhookSecret,
  saveWebhookConfig,
  testWebhookDelivery,
  type AuthContext,
  type McpTokenScope,
  type WebhookEventType,
} from "../api";
import { getUserErrorMessage } from "../error-messages";
import { workbenchKeys, workbenchQueries } from "../queries";

export interface AutomationsTabProps {
  authCtx: AuthContext;
  onOpenBilling: () => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const ALL_EVENTS: WebhookEventType[] = [
  "receipt.received",
  "receipt.approved",
  "receipt.returned",
];

export function AutomationsTab({
  authCtx,
  onOpenBilling,
  onFeedback,
  onError,
}: AutomationsTabProps) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const isDemo = authCtx.mode === "demo";
  const { data } = useSuspenseQuery(workbenchQueries.automations(authCtx));

  const [enabled, setEnabled] = useState(data.webhook.enabled);
  const [url, setUrl] = useState(data.webhook.url);
  const [events, setEvents] = useState<WebhookEventType[]>(
    data.webhook.events.length > 0 ? data.webhook.events : ["receipt.approved"],
  );
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [tokenName, setTokenName] = useState("");
  const [tokenScope, setTokenScope] = useState<McpTokenScope>("read");
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (isDirty) return;
    setEnabled(data.webhook.enabled);
    setUrl(data.webhook.url);
    if (data.webhook.events.length > 0) setEvents(data.webhook.events);
  }, [isDirty, data.webhook.enabled, data.webhook.url, data.webhook.events]);

  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: workbenchKeys.automations(authCtx),
    });
  };

  const saveMutation = useMutation({
    mutationFn: () => saveWebhookConfig(authCtx, { enabled, url, events }),
    onMutate: () => onError(null),
    onSuccess: (res) => {
      setIsDirty(false);
      if (res.signingSecret) setRevealedSecret(res.signingSecret);
      onFeedback(t("automations.webhookSavedToast"));
      refresh();
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const rotateSecretMutation = useMutation({
    mutationFn: () => rotateWebhookSecret(authCtx),
    onMutate: () => onError(null),
    onSuccess: (res) => {
      setRevealedSecret(res.signingSecret);
      onFeedback(t("automations.secretRotatedToast"));
      refresh();
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const testMutation = useMutation({
    mutationFn: () =>
      testWebhookDelivery(authCtx, isDemo && (!url.trim() || url.includes("demo.ledgertray.local"))),
    onMutate: () => onError(null),
    onSuccess: (res) => {
      onFeedback(
        res.ok
          ? t("automations.testSentToast")
          : t("automations.testFailedToast"),
      );
      refresh();
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const createTokenMutation = useMutation({
    mutationFn: () =>
      createMcpToken(authCtx, {
        name: tokenName.trim() || "AI Assistant",
        scope: tokenScope,
      }),
    onMutate: () => onError(null),
    onSuccess: (res) => {
      setRevealedToken(res.token);
      setTokenName("");
      onFeedback(t("automations.tokenCreatedToast"));
      refresh();
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const revokeTokenMutation = useMutation({
    mutationFn: (tokenId: string) => revokeMcpToken(authCtx, tokenId),
    onMutate: () => onError(null),
    onSuccess: () => {
      setConfirmRevokeId(null);
      onFeedback(t("automations.tokenRevokedToast"));
      refresh();
    },
    onError: (err) => onError(getUserErrorMessage(err, t, "errors.generic")),
  });

  const toggleEvent = (ev: WebhookEventType, checked: boolean) => {
    setIsDirty(true);
    setEvents((prev) => {
      if (checked) return [...new Set([...prev, ev])];
      if (prev.length <= 1) return prev;
      return prev.filter((item) => item !== ev);
    });
  };

  const snippetJson = JSON.stringify(
    {
      mcpServers: {
        ledgertray: {
          url: data.mcp.endpointUrl,
          headers: {
            Authorization: `Bearer ${revealedToken ?? "<YOUR_LT_MCP_TOKEN>"}`,
          },
        },
      },
    },
    null,
    2,
  );

  const anyBusy =
    saveMutation.isPending ||
    rotateSecretMutation.isPending ||
    testMutation.isPending ||
    createTokenMutation.isPending ||
    revokeTokenMutation.isPending;

  const eventLabel = (ev: WebhookEventType) => {
    if (ev === "receipt.received") return t("automations.eventReceived");
    if (ev === "receipt.approved") return t("automations.eventApproved");
    return t("automations.eventReturned");
  };

  return (
    <div className="space-y-4 text-xs">
      {!data.proEnabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-accent/35 bg-accent/10 p-3.5 text-start">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge tone="review">Pro</Badge>
              <span className="text-sm font-semibold text-ink">
                {t("automations.proBannerTitle")}
              </span>
            </div>
            <p className="text-ink-muted">{t("automations.proBannerBody")}</p>
          </div>
          <Button variant="primary" size="sm" onClick={onOpenBilling}>
            {t("exportModal.upgradeCta")}
          </Button>
        </div>
      ) : null}

      {/* Outbound Webhooks */}
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5 text-start">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              {t("automations.webhooksTitle")}
            </h3>
            <p className="text-ink-muted">{t("automations.webhooksSubtitle")}</p>
          </div>
          <Badge tone={data.webhook.enabled ? "approved" : "neutral"}>
            {data.webhook.enabled ? t("automations.activeBadge") : t("automations.offBadge")}
          </Badge>
        </div>

        <CheckboxField
          checked={enabled}
          disabled={!data.proEnabled}
          onCheckedChange={(next) => {
            setIsDirty(true);
            setEnabled(next);
          }}
          label={t("automations.enableWebhook")}
        />

        <TextInput
          label={t("automations.webhookUrlLabel")}
          type="url"
          dir="ltr"
          disabled={!data.proEnabled}
          placeholder="https://hook.eu2.make.com/..."
          value={url}
          onChange={(e) => {
            setIsDirty(true);
            setUrl(e.target.value);
          }}
        />

        <div className="flex flex-wrap gap-3">
          {ALL_EVENTS.map((ev) => (
            <CheckboxField
              key={ev}
              checked={events.includes(ev)}
              disabled={!data.proEnabled}
              onCheckedChange={(checked) => toggleEvent(ev, checked)}
              label={eventLabel(ev)}
            />
          ))}
        </div>

        {revealedSecret ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-review/40 bg-review-bg px-3 py-2">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-medium text-review">
                {t("automations.copySecretOnce")}
              </p>
              <BidiText mono className="break-all text-[11px] text-ink">
                {revealedSecret}
              </BidiText>
            </div>
            <CopyButton
              value={revealedSecret}
              label={t("automations.copy")}
              copiedLabel={t("automations.copied")}
            />
          </div>
        ) : data.webhook.secretMask ? (
          <p className="text-[11px] text-ink-muted">
            {t("automations.signingSecretLabel")}:{" "}
            <BidiText mono className="text-ink">
              {data.webhook.secretMask}
            </BidiText>
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            size="sm"
            disabled={anyBusy || !data.proEnabled}
            onClick={() => saveMutation.mutate()}
          >
            {saveMutation.isPending ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : (
              <Icon name="save" className="size-3.5" />
            )}
            <span>{t("automations.saveWebhook")}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={anyBusy || !data.proEnabled}
            onClick={() => testMutation.mutate()}
          >
            <Icon name="send" className="size-3.5" />
            <span>{t("automations.sendTest")}</span>
          </Button>
          {data.webhook.secretMask ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={anyBusy || !data.proEnabled}
              onClick={() => rotateSecretMutation.mutate()}
            >
              <Icon name="refresh-cw" className="size-3.5" />
              <span>{t("automations.rotateSecret")}</span>
            </Button>
          ) : null}
        </div>

        {data.webhook.deliveries.length > 0 ? (
          <div className="border-t border-line pt-2.5 space-y-1.5">
            <p className="font-medium text-ink-muted">
              {t("automations.recentDeliveries")}
            </p>
            <ul className="space-y-1">
              {data.webhook.deliveries.slice(0, 5).map((dlv) => (
                <li
                  key={dlv.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-mono text-ink truncate">{dlv.event}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={dlv.status === "delivered" ? "approved" : "rejected"}>
                      {dlv.httpStatus
                        ? `HTTP ${dlv.httpStatus}`
                        : dlv.status === "delivered"
                          ? t("automations.statusDelivered")
                          : t("automations.statusFailed")}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      {/* Personal MCP Endpoint */}
      <div className="space-y-3 rounded-[var(--radius-control)] border border-line bg-canvas p-3.5 text-start">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            {t("automations.mcpTitle")}
          </h3>
          <p className="text-ink-muted">{t("automations.mcpSubtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2">
          <BidiText mono className="break-all text-[11px] text-ink">
            {data.mcp.endpointUrl}
          </BidiText>
          <CopyButton
            value={data.mcp.endpointUrl}
            label={t("automations.copy")}
            copiedLabel={t("automations.copied")}
          />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-5">
            <TextInput
              label={t("automations.tokenNameLabel")}
              placeholder="Claude Desktop"
              disabled={!data.proEnabled}
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
            />
          </div>
          <div className="space-y-1 sm:col-span-4">
            <span className="block font-medium text-ink-muted">{t("automations.tokenScopeLabel")}</span>
            <SegmentGroup
              size="xs"
              value={tokenScope}
              ariaLabel={t("automations.tokenScopeLabel")}
              onValueChange={(next) => setTokenScope(next as McpTokenScope)}
              options={[
                { value: "read", label: t("automations.scopeRead") },
                { value: "read_write", label: t("automations.scopeReadWrite") },
              ]}
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            className="sm:col-span-3"
            disabled={anyBusy || !data.proEnabled}
            onClick={() => createTokenMutation.mutate()}
          >
            <Icon name="key-round" className="size-3.5" />
            <span>{t("automations.createToken")}</span>
          </Button>
        </div>

        {revealedToken ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-review/40 bg-review-bg px-3 py-2">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-medium text-review">
                {t("automations.copyTokenOnce")}
              </p>
              <BidiText mono className="break-all text-[11px] text-ink">
                {revealedToken}
              </BidiText>
            </div>
            <CopyButton
              value={revealedToken}
              label={t("automations.copy")}
              copiedLabel={t("automations.copied")}
            />
          </div>
        ) : null}

        {data.mcp.tokens.length > 0 ? (
          <ul className="space-y-1.5">
            {data.mcp.tokens.map((tok) => (
              <li
                key={tok.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">{tok.name}</span>
                    <Badge tone={tok.scope === "read_write" ? "review" : "neutral"}>
                      {tok.scope === "read_write"
                        ? t("automations.scopeReadWrite")
                        : t("automations.scopeRead")}
                    </Badge>
                  </div>
                  <BidiText mono className="text-[11px] text-ink-muted">
                    {tok.tokenPrefix}
                  </BidiText>
                </div>
                {confirmRevokeId === tok.id ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={anyBusy}
                      onClick={() => revokeTokenMutation.mutate(tok.id)}
                    >
                      {t("automations.confirmRevoke")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmRevokeId(null)}
                    >
                      {t("connections.cancel")}
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={anyBusy}
                    onClick={() => setConfirmRevokeId(tok.id)}
                  >
                    {t("automations.revoke")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="border-t border-line pt-2.5">
          <CollapsibleSection trigger={t("automations.mcpConfigSnippet")}>
            <div className="mt-2 space-y-2">
              <pre
                dir="ltr"
                className="overflow-x-auto rounded-[var(--radius-control)] border border-line bg-surface p-3 font-mono text-[11px] text-ink"
              >
                {snippetJson}
              </pre>
              <CopyButton
                value={snippetJson}
                label={t("automations.copySnippet")}
                copiedLabel={t("automations.copied")}
              />
            </div>
          </CollapsibleSection>
        </div>
      </div>
    </div>
  );
}
