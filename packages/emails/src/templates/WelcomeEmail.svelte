<script lang="ts">
  import ActionButton from "../components/ActionButton.svelte";
  import EmailLayout from "../components/EmailLayout.svelte";
  import LedgerSlip from "../components/LedgerSlip.svelte";
  import { EMAIL_COPY } from "../copy";
  import { EMAIL_FONT_STACK, isRtlEmailLocale } from "../styles";
  import type { WelcomeEmailProps } from "../types";

  let {
    locale,
    userName,
    workspaceUrl,
    inboundEmail,
    manageNotificationsUrl,
  }: WelcomeEmailProps = $props();

  const copy = $derived(EMAIL_COPY[locale]);
  const rtl = $derived(isRtlEmailLocale(locale));
  const align = $derived(rtl ? "right" : "left");
  const gapSide = $derived(rtl ? "left" : "right");
</script>

<EmailLayout {locale} preheader={copy.welcome.preheader} {manageNotificationsUrl}>
  <h1
    class="lt-ink lt-heading"
    style="margin:0 0 14px 0;font-family:{EMAIL_FONT_STACK};font-size:22px;line-height:29px;font-weight:700;letter-spacing:-0.015em;color:#12171D;text-align:{align};"
  >
    {copy.welcome.heading}
  </h1>

  <p class="lt-body" style="margin:0 0 12px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {copy.welcome.greeting(userName)}
  </p>

  <p class="lt-body" style="margin:0 0 16px 0;font-size:14.5px;line-height:23px;color:#334155;">
    {copy.welcome.intro}
  </p>

  {#if inboundEmail}
    <LedgerSlip
      {locale}
      rows={[{ label: copy.welcome.inboundLabel, value: inboundEmail, mono: true }]}
    />
  {/if}

  <h2
    class="lt-ink"
    style="margin:20px 0 10px 0;font-family:{EMAIL_FONT_STACK};font-size:14px;line-height:20px;font-weight:600;color:#12171D;text-align:{align};"
  >
    {copy.welcome.stepsHeading}
  </h2>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tbody>
    {#each copy.welcome.steps as step, i}
      <tr>
        <td valign="top" width="28" style="padding:0 0 10px 0;padding-{gapSide}:10px;">
          <div
            class="lt-step-num"
            style="width:22px;height:22px;line-height:22px;text-align:center;font-family:{EMAIL_FONT_STACK};font-size:12px;font-weight:600;color:#163A70;background-color:#E7EBE9;border:1px solid #D7DDD9;border-radius:4px;"
          >
            {i + 1}
          </div>
        </td>
        <td
          valign="top"
          class="lt-body"
          style="padding:1px 0 10px 0;font-family:{EMAIL_FONT_STACK};font-size:13.5px;line-height:20px;color:#334155;text-align:{align};"
        >
          {step}
        </td>
      </tr>
    {/each}
    </tbody>
  </table>

  <ActionButton href={workspaceUrl} label={copy.welcome.cta} />
</EmailLayout>
