"use client";

import {
  SelectField,
  TextArea,
  TextInput,
  cn,
  type SelectOption,
} from "@ledgertray/ui";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import {
  CLIENT_TAX_PROFILES,
  CURRENCY_OPTIONS,
  EXPENSE_CATEGORIES,
  getCurrencyDecimals,
  type CountryCode,
  type CurrencyCode,
  type ExpenseCategory,
} from "./demo-data";
import type { EditableDraft } from "./inspector-draft";
import type { HighlightableField } from "./InvoiceDocumentPreview";

export type { EditableDraft };

export interface InvoiceFieldsPanelProps {
  draft: EditableDraft;
  onDraftChange: (patch: Partial<EditableDraft>) => void;
  countryCode: CountryCode;
  vatRegistered: boolean;
  canHighlightScan: boolean;
  highlighted: HighlightableField;
  onHighlight: (field: HighlightableField) => void;
  canEdit: boolean;
  deciding: boolean;
  saving: boolean;
  deleting?: boolean;
  reopening?: boolean;
}

export function InvoiceFieldsPanel({
  draft,
  onDraftChange,
  countryCode,
  vatRegistered,
  canHighlightScan,
  highlighted,
  onHighlight,
  canEdit,
  deciding,
  saving,
  deleting = false,
  reopening = false,
}: InvoiceFieldsPanelProps) {
  const t = useTranslations();
  const profile = CLIENT_TAX_PROFILES[countryCode];

  const categoryOptions: SelectOption[] = useMemo(
    () =>
      EXPENSE_CATEGORIES.map((cat) => ({
        value: cat,
        label: t(`categories.${cat}`),
      })),
    [t],
  );

  const busy = deciding || saving || deleting || reopening;
  const disabled = !canEdit || busy;
  const notesDisabled = busy;
  const decimals = getCurrencyDecimals(draft.currency);
  const stepStr = decimals === 3 ? "0.001" : "0.01";

  const zoneWrap = (field: Exclude<HighlightableField, null>) =>
    cn(
      "rounded-[var(--radius-control)] transition-colors",
      canHighlightScan && highlighted === field
        ? "bg-accent/5 ring-1 ring-accent/25 p-1 -m-1"
        : "",
    );

  const bindHighlight = (field: Exclude<HighlightableField, null>) =>
    canHighlightScan
      ? {
          onMouseEnter: () => onHighlight(field),
          onMouseLeave: () => onHighlight(null),
          onFocusCapture: () => onHighlight(field),
          onBlurCapture: () => onHighlight(null),
        }
      : {};

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={zoneWrap("vendor")} {...bindHighlight("vendor")}>
          <TextInput
            name="vendorName"
            autoComplete="off"
            label={t("inspector.vendor")}
            value={draft.vendorName}
            disabled={disabled}
            onChange={(e) => onDraftChange({ vendorName: e.target.value })}
          />
        </div>

        <div
          className={zoneWrap("invoiceNumber")}
          {...bindHighlight("invoiceNumber")}
        >
          <TextInput
            name="invoiceNumber"
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            label={t("inspector.invoiceNumber")}
            value={draft.invoiceNumber}
            disabled={disabled}
            onChange={(e) => onDraftChange({ invoiceNumber: e.target.value })}
            className="font-mono"
          />
        </div>

        <TextInput
          name="supplierTaxId"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          label={t(`taxIdLabels.${countryCode}`)}
          value={draft.supplierTaxId}
          disabled={disabled}
          onChange={(e) => onDraftChange({ supplierTaxId: e.target.value })}
          className="font-mono"
        />

        <SelectField
          label={t("inspector.category")}
          ariaLabel={t("inspector.category")}
          value={draft.category}
          options={categoryOptions}
          disabled={disabled}
          onValueChange={(next) =>
            onDraftChange({ category: next as ExpenseCategory })
          }
          className="w-full"
        />

        <TextInput
          type="date"
          name="invoiceDate"
          dir="ltr"
          label={t("inspector.invoiceDate")}
          value={draft.invoiceDate}
          disabled={disabled}
          onChange={(e) => onDraftChange({ invoiceDate: e.target.value })}
          className="font-mono"
        />

        <div className={zoneWrap("dueDate")} {...bindHighlight("dueDate")}>
          <TextInput
            type="date"
            name="dueDate"
            dir="ltr"
            label={t("inspector.dueDate")}
            value={draft.dueDate}
            disabled={disabled}
            onChange={(e) => onDraftChange({ dueDate: e.target.value })}
            className="font-mono"
          />
        </div>

        <div
          className={zoneWrap("totalAmount")}
          {...bindHighlight("totalAmount")}
        >
          <TextInput
            type="number"
            name="amount"
            dir="ltr"
            inputMode="decimal"
            step={stepStr}
            label={t("inspector.totalAmount")}
            value={draft.amount}
            disabled={disabled}
            onChange={(e) =>
              onDraftChange({ amount: e.target.value, manualTaxOverride: false })
            }
            className="font-mono"
          />
        </div>

        <SelectField
          label={t("inspector.currency")}
          ariaLabel={t("inspector.currency")}
          value={draft.currency}
          options={CURRENCY_OPTIONS}
          disabled={disabled}
          onValueChange={(next) =>
            onDraftChange({ currency: next as CurrencyCode })
          }
          className="w-full"
        />
      </div>

      {vatRegistered ? (
        <div className="space-y-2.5 rounded-[var(--radius-control)] border border-line bg-canvas p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-ink">
              {t(`taxLabels.${countryCode}`)}
            </span>
            {profile.ratePresetsBps.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1">
                {profile.ratePresetsBps.map((preset) => {
                  const pctStr = String(preset / 100);
                  const active =
                    !draft.manualTaxOverride &&
                    Number.parseFloat(draft.taxRatePct) === preset / 100;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        onDraftChange({
                          taxRatePct: pctStr,
                          manualTaxOverride: false,
                        })
                      }
                      className={cn(
                        "rounded-[3px] border px-1.5 py-0.5 font-mono text-[11px] transition-colors cursor-pointer disabled:opacity-50",
                        active
                          ? "border-accent bg-accent text-accent-fg"
                          : "border-line bg-surface text-ink-muted hover:text-ink",
                      )}
                    >
                      {pctStr}%
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-3 items-end gap-2 pt-0.5 text-[11px]">
            <TextInput
              type="number"
              name="subtotal"
              dir="ltr"
              inputMode="decimal"
              step={stepStr}
              label={t("inspector.subtotal")}
              value={draft.subtotal}
              disabled={disabled}
              onChange={(e) =>
                onDraftChange({ subtotal: e.target.value, manualTaxOverride: true })
              }
              className="h-8 w-full px-2 font-mono text-[11px]"
            />
            <TextInput
              type="number"
              name="taxRate"
              dir="ltr"
              inputMode="decimal"
              step="0.01"
              min="0"
              max="100"
              label={t("inspector.taxRate")}
              value={draft.taxRatePct}
              disabled={disabled}
              onChange={(e) =>
                onDraftChange({ taxRatePct: e.target.value, manualTaxOverride: false })
              }
              className="h-8 w-full px-2 font-mono text-[11px]"
            />
            <TextInput
              type="number"
              name="taxAmount"
              dir="ltr"
              inputMode="decimal"
              step={stepStr}
              label={t("inspector.taxAmount")}
              value={draft.taxAmount}
              disabled={disabled}
              onChange={(e) =>
                onDraftChange({ taxAmount: e.target.value, manualTaxOverride: true })
              }
              className="h-8 w-full px-2 font-mono text-[11px]"
            />
          </div>
          <p className="text-[11px] leading-snug text-ink-muted text-start">
            {t("inspector.taxAutoNote")}
          </p>
        </div>
      ) : null}

      <TextArea
        name="notes"
        label={t("inspector.notesLabel")}
        placeholder={t("inspector.notesPlaceholder")}
        value={draft.notes}
        disabled={notesDisabled}
        onChange={(e) => onDraftChange({ notes: e.target.value })}
      />
    </div>
  );
}
