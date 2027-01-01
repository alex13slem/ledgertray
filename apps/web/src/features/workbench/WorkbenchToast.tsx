"use client";

import { Button, Dialog, Icon } from "@ledgertray/ui";
import { useTranslations } from "next-intl";

export interface UnsavedChangesDialogProps {
  open: boolean;
  saving?: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
  onSaveAndSwitch?: () => void;
}

export function UnsavedChangesDialog({
  open,
  saving = false,
  onKeepEditing,
  onDiscard,
  onSaveAndSwitch,
}: UnsavedChangesDialogProps) {
  const t = useTranslations();

  return (
    <Dialog
      open={open}
      disableClose={saving}
      onOpenChange={(next) => {
        if (!next && !saving) onKeepEditing();
      }}
      title={t("inspector.unsavedTitle")}
      description={t("inspector.unsavedPrompt")}
      closeLabel={t("inspector.keepEditing")}
      footer={
        <>
          <Button variant="danger" size="sm" disabled={saving} onClick={onDiscard}>
            {t("inspector.discardAndSwitch")}
          </Button>
          {onSaveAndSwitch ? (
            <Button variant="primary" size="sm" disabled={saving} onClick={onSaveAndSwitch}>
              {saving ? (
                <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
              ) : null}
              <span>{t("inspector.saveAndSwitch")}</span>
            </Button>
          ) : null}
        </>
      }
    />
  );
}

export interface DeleteReceiptDialogProps {
  open: boolean;
  isDemo: boolean;
  deleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteReceiptDialog({
  open,
  isDemo,
  deleting = false,
  onCancel,
  onConfirm,
}: DeleteReceiptDialogProps) {
  const t = useTranslations();

  return (
    <Dialog
      open={open}
      disableClose={deleting}
      onOpenChange={(next) => {
        if (!next && !deleting) onCancel();
      }}
      title={t("inspector.deleteTitle")}
      description={isDemo ? t("inspector.deleteDemoBody") : t("inspector.deleteBody")}
      closeLabel={t("connections.close")}
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={deleting} onClick={onCancel}>
            {t("connections.cancel")}
          </Button>
          <Button variant="danger" size="sm" disabled={deleting} onClick={onConfirm}>
            {deleting ? (
              <Icon name="loader-2" className="size-3.5 motion-safe:animate-spin" />
            ) : (
              <Icon name="trash-2" className="size-3.5" />
            )}
            <span>{t("inspector.deleteConfirm")}</span>
          </Button>
        </>
      }
    />
  );
}
