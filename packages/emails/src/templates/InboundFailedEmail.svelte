<script lang="ts">
  import ActionButton from "../components/ActionButton.svelte";
  import EmailLayout from "../components/EmailLayout.svelte";
  import LedgerSlip from "../components/LedgerSlip.svelte";
  import { EMAIL_COPY } from "../copy";
  import { EMAIL_FONT_STACK, isRtlEmailLocale } from "../styles";
  import type { InboundFailedEmailProps, LedgerSlipRow } from "../types";

  let {
    locale,
    reason,
    subject,
    workspaceUrl,
    manageNotificationsUrl,
  }: InboundFailedEmailProps = $props();

  const copy = $derived(EMAIL_COPY[locale]);
  const rtl = $derived(isRtlEmailLocale(locale));
  const align = $derived(rtl ? "right" : "left");

  const rows = $derived<LedgerSlipRow[]>([
    ...(subject ? [{ label: copy.inboundFailed.subjectLabel, value: subject }] : []),
    { label: copy.inboundFailed.reasonLabel, value: copy.inboundFailed.reasons[reason], tone: "warning" },
  ]);
</script>

<EmailLayout {locale} preheader={copy.inboundFailed.preheader} {manageNotificationsUrl}>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px 0;">
    <tbody>
    <tr>
      <td
        class="lt-badge-warn"
        bgcolor="#FCF3E3"
        style="padding:4px 10px;background-color:#FCF3E3;border:1px solid #F0DCBA;border-radius:4px;font-family:{EMAIL_FONT_STACK};font-size:12px;font-weight:600;color:#9A5510;"
      >
        {copy.inboundFailed.badge}
      </td>
    </tr>
    </tbody>
  </table>

  <h1
    class="lt-ink lt-heading"
    style="margin:0 0 14px 0;font-family:{EMAIL_FONT_STACK};font-size:22px;line-height:29px;font-weight:700;letter-spacing:-0.015em;color:#12171D;text-align:{align};"
  >
    {copy.inboundFailed.heading}
  </h1>

  <p class="lt-body" style="margin:0 0 6px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {copy.inboundFailed.intro}
  </p>

  <LedgerSlip {locale} {rows} />

  <p class="lt-body" style="margin:0;font-size:13.5px;line-height:21px;color:#334155;">
    {copy.inboundFailed.nextStep}
  </p>

  <ActionButton href={workspaceUrl} label={copy.inboundFailed.cta} />
</EmailLayout>
