"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Button,
  Icon,
  SelectField,
  SwitchField,
  TextInput,
  type SelectOption,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import {
  updateWorkspaceSettings,
  type AuthContext,
  type WorkspaceSettings,
} from "../api";
import {
  CLIENT_TAX_PROFILES,
  CURRENCY_OPTIONS,
  type CountryCode,
  type CurrencyCode,
} from "../demo-data";
import { getUserErrorMessage } from "../error-messages";

export interface TaxCountryTabProps {
  authCtx: AuthContext;
  settings?: WorkspaceSettings;
  onSettingsUpdated: (next: WorkspaceSettings) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export function TaxCountryTab({
  authCtx,
  settings,
  onSettingsUpdated,
  onFeedback,
  onError,
}: TaxCountryTabProps) {
  const t = useTranslations();
  const [businessName, setBusinessName] = useState(settings?.businessName ?? "");
  const [businessTaxId, setBusinessTaxId] = useState(settings?.businessTaxId ?? "");
  const [countryCode, setCountryCode] = useState<CountryCode>(settings?.countryCode ?? "IL");
  const [vatRegistered, setVatRegistered] = useState(settings?.vatRegistered ?? true);
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(
    settings?.defaultCurrency ?? "ILS",
  );

  const isDirty = Boolean(
    settings &&
      (businessName.trim() !== (settings.businessName ?? "").trim() ||
        businessTaxId.trim() !== (settings.businessTaxId ?? "").trim() ||
        countryCode !== settings.countryCode ||
        vatRegistered !== settings.vatRegistered ||
        defaultCurrency !== settings.defaultCurrency),
  );

  useEffect(() => {
    if (!settings || isDirty) return;
    setBusinessName(settings.businessName);
    setBusinessTaxId(settings.businessTaxId ?? "");
    setCountryCode(settings.countryCode);
    setVatRegistered(settings.vatRegistered);
    setDefaultCurrency(settings.defaultCurrency);
  }, [settings, isDirty]);

  const saveMutation = useMutation({
    mutationFn: () =>
      updateWorkspaceSettings(authCtx, {
        businessName: businessName.trim(),
        businessTaxId: businessTaxId.trim(),
        countryCode,
        vatRegistered,
        defaultCurrency,
      }),
    onMutate: () => onError(null),
    onSuccess: (res) => {
      setBusinessName(res.settings.businessName);
      setBusinessTaxId(res.settings.businessTaxId ?? "");
      setCountryCode(res.settings.countryCode);
      setVatRegistered(res.settings.vatRegistered);
      setDefaultCurrency(res.settings.defaultCurrency);
      onSettingsUpdated(res.settings);
      onFeedback(t("connections.settingsSavedToast"));
    },
    onError: (err) => {
      onError(getUserErrorMessage(err, t, "errors.generic"));
    },
  });

  const busy = saveMutation.isPending;

  const countryOptions: SelectOption[] = useMemo(
    () =>
      Object.values(CLIENT_TAX_PROFILES).map((p) => ({
        value: p.code,
        label: `${t(`countries.${p.code}`)} (${p.defaultCurrency})`,
      })),
    [t],
  );

  return (
    <div className="space-y-4 text-xs">
      <p className="text-ink-muted text-start">{t("connections.taxSubtitle")}</p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput
          name="businessName"
          autoComplete="organization"
          label={t("connections.businessNameLabel")}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
        />
        <TextInput
          name="businessTaxId"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          label={t("connections.businessTaxIdLabel")}
          placeholder={t("connections.businessTaxIdPlaceholder")}
          value={businessTaxId}
          onChange={(e) => setBusinessTaxId(e.target.value)}
          className="font-mono"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SelectField
          label={t("connections.countryLabel")}
          ariaLabel={t("connections.countryLabel")}
          value={countryCode}
          options={countryOptions}
          onValueChange={(next) => {
            const cc = next as CountryCode;
            const prevDefault = CLIENT_TAX_PROFILES[countryCode].defaultCurrency;
            setCountryCode(cc);
            if (defaultCurrency === prevDefault) {
              setDefaultCurrency(CLIENT_TAX_PROFILES[cc].defaultCurrency);
            }
          }}
          className="w-full"
        />

        <SelectField
          label={t("connections.defaultCurrencyLabel")}
          ariaLabel={t("connections.defaultCurrencyLabel")}
          value={defaultCurrency}
          options={CURRENCY_OPTIONS}
          onValueChange={(next) => setDefaultCurrency(next as CurrencyCode)}
          className="w-full"
        />
      </div>

      <div className="rounded-[var(--radius-control)] border border-line bg-canvas p-3">
        <SwitchField
          checked={vatRegistered}
          onCheckedChange={setVatRegistered}
          label={t("connections.vatRegisteredLabel")}
          hint={t("connections.vatRegisteredHint")}
        />
      </div>

      <div className="flex justify-end">
        <Button
          variant="primary"
          size="sm"
          disabled={busy || !businessName.trim() || (Boolean(settings) && !isDirty)}
          onClick={() => saveMutation.mutate()}
        >
          {busy ? (
            <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
          ) : (
            <Icon name="save" className="size-3.5" />
          )}
          <span>{t("connections.saveSettings")}</span>
        </Button>
      </div>
    </div>
  );
}
