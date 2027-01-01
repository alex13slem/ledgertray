<script lang="ts">
  import ActionButton from "../components/ActionButton.svelte";
  import EmailLayout from "../components/EmailLayout.svelte";
  import LedgerSlip from "../components/LedgerSlip.svelte";
  import { EMAIL_FONT_STACK, isRtlEmailLocale } from "../styles";
  import type { CampaignEmailProps } from "../types";

  let {
    locale,
    preheader,
    heading,
    paragraphs,
    highlights,
    ctaLabel,
    ctaUrl,
    unsubscribeUrl,
    manageNotificationsUrl,
  }: CampaignEmailProps = $props();

  const rtl = $derived(isRtlEmailLocale(locale));
  const align = $derived(rtl ? "right" : "left");
</script>

<EmailLayout
  {locale}
  {preheader}
  isMarketing={true}
  {unsubscribeUrl}
  {manageNotificationsUrl}
>
  <h1
    class="lt-ink lt-heading"
    style="margin:0 0 14px 0;font-family:{EMAIL_FONT_STACK};font-size:22px;line-height:29px;font-weight:700;letter-spacing:-0.015em;color:#12171D;text-align:{align};"
  >
    {heading}
  </h1>

  {#each paragraphs as paragraph}
    <p class="lt-body" style="margin:0 0 14px 0;font-size:14.5px;line-height:23px;color:#334155;">
      {paragraph}
    </p>
  {/each}

  {#if highlights && highlights.length > 0}
    <LedgerSlip {locale} rows={highlights} />
  {/if}

  {#if ctaLabel && ctaUrl}
    <ActionButton href={ctaUrl} label={ctaLabel} />
  {/if}
</EmailLayout>
