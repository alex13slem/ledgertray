<script lang="ts">
  import ActionButton from "../components/ActionButton.svelte";
  import EmailLayout from "../components/EmailLayout.svelte";
  import LedgerSlip from "../components/LedgerSlip.svelte";
  import { EMAIL_COPY } from "../copy";
  import { EMAIL_FONT_STACK, isRtlEmailLocale } from "../styles";
  import type { ProActivatedEmailProps } from "../types";

  let {
    locale,
    userName,
    planLabel,
    isLifetime,
    workspaceUrl,
    manageNotificationsUrl,
  }: ProActivatedEmailProps = $props();

  const copy = $derived(EMAIL_COPY[locale]);
  const rtl = $derived(isRtlEmailLocale(locale));
  const align = $derived(rtl ? "right" : "left");
</script>

<EmailLayout {locale} preheader={copy.proActivated.preheader} {manageNotificationsUrl}>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px 0;">
    <tbody>
    <tr>
      <td
        class="lt-badge-ok"
        bgcolor="#E7F4F0"
        style="padding:4px 10px;background-color:#E7F4F0;border:1px solid #CFE7DF;border-radius:4px;font-family:{EMAIL_FONT_STACK};font-size:12px;font-weight:600;color:#0F6B5C;"
      >
        {copy.proActivated.badge}
      </td>
    </tr>
    </tbody>
  </table>

  <h1
    class="lt-ink lt-heading"
    style="margin:0 0 14px 0;font-family:{EMAIL_FONT_STACK};font-size:22px;line-height:29px;font-weight:700;letter-spacing:-0.015em;color:#12171D;text-align:{align};"
  >
    {copy.proActivated.heading}
  </h1>

  <p class="lt-body" style="margin:0 0 12px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {copy.proActivated.greeting(userName)}
  </p>

  <p class="lt-body" style="margin:0 0 6px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {isLifetime ? copy.proActivated.bodyLifetime : copy.proActivated.bodyRecurring}
  </p>

  <LedgerSlip
    {locale}
    rows={[
      { label: copy.proActivated.planLabel, value: planLabel, tone: "approved" },
      {
        label: copy.proActivated.billingLabel,
        value: isLifetime ? copy.proActivated.billingLifetime : copy.proActivated.billingRecurring,
      },
      { label: copy.proActivated.unlockedLabel, value: copy.proActivated.unlockedValue },
    ]}
  />

  <p class="lt-muted" style="margin:0;font-size:13px;line-height:20px;color:#4E5968;">
    {copy.proActivated.receiptNote}
  </p>

  <ActionButton href={workspaceUrl} label={copy.proActivated.cta} />
</EmailLayout>
