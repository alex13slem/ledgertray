<script lang="ts">
  import EmailLayout from "../components/EmailLayout.svelte";
  import LedgerSlip from "../components/LedgerSlip.svelte";
  import { FEEDBACK_LABELS } from "../copy";
  import { EMAIL_FONT_STACK } from "../styles";
  import type { FeedbackEmailProps, LedgerSlipRow } from "../types";

  let {
    locale,
    category,
    message,
    senderEmail,
    mode,
    planLabel,
    countryCode,
    pageUrl,
    userAgent,
  }: FeedbackEmailProps = $props();

  const paragraphs = $derived(
    message
      .split(/\r?\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean),
  );

  const rows = $derived<LedgerSlipRow[]>([
    { label: FEEDBACK_LABELS.categoryLabel, value: FEEDBACK_LABELS.badge[category] },
    { label: FEEDBACK_LABELS.senderLabel, value: senderEmail || FEEDBACK_LABELS.anonymous, mono: Boolean(senderEmail) },
    {
      label: FEEDBACK_LABELS.modeLabel,
      value:
        mode === "live"
          ? "Live workspace"
          : mode === "public"
            ? "Public website"
            : "Interactive demo",
    },
    { label: FEEDBACK_LABELS.planLabel, value: planLabel },
    { label: FEEDBACK_LABELS.localeLabel, value: `${locale.toUpperCase()} / ${countryCode}` },
    ...(pageUrl ? [{ label: FEEDBACK_LABELS.pageLabel, value: pageUrl, mono: true }] : []),
    ...(userAgent ? [{ label: FEEDBACK_LABELS.browserLabel, value: userAgent }] : []),
  ]);
</script>

<EmailLayout locale="en" preheader={FEEDBACK_LABELS.preheader}>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px 0;">
    <tbody>
    <tr>
      <td
        class={category === "bug" ? "lt-badge-warn" : "lt-badge-ok"}
        bgcolor={category === "bug" ? "#FCF3E3" : "#E7F4F0"}
        style="padding:4px 10px;background-color:{category === "bug" ? "#FCF3E3" : "#E7F4F0"};border:1px solid {category === "bug" ? "#F0DCBA" : "#CFE7DF"};border-radius:4px;font-family:{EMAIL_FONT_STACK};font-size:12px;font-weight:600;color:{category === "bug" ? "#9A5510" : "#0F6B5C"};"
      >
        {FEEDBACK_LABELS.badge[category]}
      </td>
    </tr>
    </tbody>
  </table>

  <h1
    class="lt-ink lt-heading"
    style="margin:0 0 14px 0;font-family:{EMAIL_FONT_STACK};font-size:22px;line-height:29px;font-weight:700;letter-spacing:-0.015em;color:#12171D;text-align:left;"
  >
    {FEEDBACK_LABELS.heading}
  </h1>

  <LedgerSlip locale="en" {rows} />

  <h2
    class="lt-ink"
    style="margin:18px 0 8px 0;font-family:{EMAIL_FONT_STACK};font-size:14px;line-height:20px;font-weight:600;color:#12171D;text-align:left;"
  >
    {FEEDBACK_LABELS.messageHeading}
  </h2>

  <table
    role="presentation"
    width="100%"
    cellpadding="0"
    cellspacing="0"
    border="0"
    class="lt-slip"
    style="background-color:#F7F8F7;border:1px solid #D7DDD9;border-radius:4px;"
  >
    <tbody>
    <tr>
      <td style="padding:14px 16px;font-family:{EMAIL_FONT_STACK};font-size:14px;line-height:22px;color:#334155;">
        {#each paragraphs as para, i}
          <p class="lt-body" style="margin:{i === paragraphs.length - 1 ? "0" : "0 0 10px 0"};white-space:pre-line;">
            {para}
          </p>
        {/each}
      </td>
    </tr>
    </tbody>
  </table>
</EmailLayout>
