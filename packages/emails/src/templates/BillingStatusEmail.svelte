<script lang="ts">
  import ActionButton from "../components/ActionButton.svelte";
  import EmailLayout from "../components/EmailLayout.svelte";
  import LedgerSlip from "../components/LedgerSlip.svelte";
  import { EMAIL_COPY } from "../copy";
  import { EMAIL_FONT_STACK, isRtlEmailLocale } from "../styles";
  import type { BillingStatusEmailProps, LedgerSlipRow } from "../types";

  let {
    locale,
    userName,
    event,
    planLabel,
    effectiveAt,
    billingUrl,
    manageNotificationsUrl,
  }: BillingStatusEmailProps = $props();

  const copy = $derived(EMAIL_COPY[locale]);
  const eventCopy = $derived(copy.billingStatus.events[event]);
  const greeting = $derived(copy.proActivated.greeting(userName));
  const rtl = $derived(isRtlEmailLocale(locale));
  const align = $derived(rtl ? "right" : "left");

  const rows = $derived<LedgerSlipRow[]>([
    { label: copy.billingStatus.planLabel, value: planLabel },
    {
      label: copy.billingStatus.statusLabel,
      value: eventCopy.statusValue,
      tone: event === "subscription_past_due" ? "warning" : "default",
    },
    ...(effectiveAt
      ? [{ label: copy.billingStatus.effectiveLabel, value: effectiveAt, mono: true }]
      : []),
  ]);
</script>

<EmailLayout {locale} preheader={eventCopy.preheader} {manageNotificationsUrl}>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px 0;">
    <tbody>
    <tr>
      <td
        class="lt-badge-warn"
        bgcolor="#FCF3E3"
        style="padding:4px 10px;background-color:#FCF3E3;border:1px solid #F0DCBA;border-radius:4px;font-family:{EMAIL_FONT_STACK};font-size:12px;font-weight:600;color:#9A5510;"
      >
        {eventCopy.badge}
      </td>
    </tr>
    </tbody>
  </table>

  <h1
    class="lt-ink lt-heading"
    style="margin:0 0 14px 0;font-family:{EMAIL_FONT_STACK};font-size:22px;line-height:29px;font-weight:700;letter-spacing:-0.015em;color:#12171D;text-align:{align};"
  >
    {eventCopy.heading}
  </h1>

  <p class="lt-body" style="margin:0 0 12px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {greeting}
  </p>

  <p class="lt-body" style="margin:0 0 6px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {eventCopy.body}
  </p>

  <LedgerSlip {locale} {rows} />

  <p class="lt-muted" style="margin:0;font-size:13px;line-height:20px;color:#4E5968;">
    {copy.billingStatus.driveSafeNote}
  </p>

  <ActionButton href={billingUrl} label={eventCopy.cta} />
</EmailLayout>
