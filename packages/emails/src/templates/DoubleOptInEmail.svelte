<script lang="ts">
  import ActionButton from "../components/ActionButton.svelte";
  import EmailLayout from "../components/EmailLayout.svelte";
  import LedgerSlip from "../components/LedgerSlip.svelte";
  import { EMAIL_COPY } from "../copy";
  import { EMAIL_FONT_STACK, isRtlEmailLocale } from "../styles";
  import type { DoubleOptInEmailProps } from "../types";

  let { locale, confirmUrl }: DoubleOptInEmailProps = $props();

  const copy = $derived(EMAIL_COPY[locale]);
  const rtl = $derived(isRtlEmailLocale(locale));
  const align = $derived(rtl ? "right" : "left");
</script>

<EmailLayout {locale} preheader={copy.doubleOptIn.preheader}>
  <h1
    class="lt-ink lt-heading"
    style="margin:0 0 14px 0;font-family:{EMAIL_FONT_STACK};font-size:22px;line-height:29px;font-weight:700;letter-spacing:-0.015em;color:#12171D;text-align:{align};"
  >
    {copy.doubleOptIn.heading}
  </h1>

  <p class="lt-body" style="margin:0 0 6px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {copy.doubleOptIn.intro}
  </p>

  <LedgerSlip
    {locale}
    rows={[{ label: copy.doubleOptIn.detailLabel, value: copy.doubleOptIn.detailValue }]}
  />

  <ActionButton href={confirmUrl} label={copy.doubleOptIn.cta} />

  <p class="lt-muted" style="margin:18px 0 0 0;font-size:12.5px;line-height:19px;color:#4E5968;">
    {copy.doubleOptIn.expiryNote}
  </p>
</EmailLayout>
