<script lang="ts">
  import type { Snippet } from "svelte";
  import { EMAIL_COPY } from "../copy";
  import {
    EMAIL_APP_URL,
    EMAIL_FONT_STACK,
    EMAIL_LOGO_URL,
    EMAIL_SITE_URL,
    isRtlEmailLocale,
  } from "../styles";
  import type { EmailLocale } from "../types";

  let {
    locale,
    preheader,
    isMarketing = false,
    manageNotificationsUrl,
    unsubscribeUrl,
    children,
  }: {
    locale: EmailLocale;
    preheader: string;
    isMarketing?: boolean;
    manageNotificationsUrl?: string;
    unsubscribeUrl?: string;
    children: Snippet;
  } = $props();

  const rtl = $derived(isRtlEmailLocale(locale));
  const dir = $derived(rtl ? "rtl" : "ltr");
  const align = $derived(rtl ? "right" : "left");
  const oppositeAlign = $derived(rtl ? "left" : "right");
  const copy = $derived(EMAIL_COPY[locale]);
  const operatorLine = $derived(
    (
      globalThis as { process?: { env?: Record<string, string | undefined> } }
    ).process?.env?.EMAIL_OPERATOR_LINE?.trim() || copy.operatorLine,
  );
</script>

<!-- Hidden preheader -->
<div style="display:none;font-size:1px;color:#F1F3F2;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
  {preheader}&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;
</div>

<table
  role="presentation"
  width="100%"
  cellpadding="0"
  cellspacing="0"
  border="0"
  class="lt-canvas"
  bgcolor="#F1F3F2"
  dir={dir}
  style="width:100%;background-color:#F1F3F2;margin:0;padding:0;font-family:{EMAIL_FONT_STACK};"
>
  <tbody>
  <tr>
    <td align="center" class="lt-outer-pad" style="padding:28px 16px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->
      <table
        role="presentation"
        width="100%"
        cellpadding="0"
        cellspacing="0"
        border="0"
        class="lt-paper"
        bgcolor="#FFFFFF"
        dir={dir}
        style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #D7DDD9;border-radius:8px;border-collapse:separate;overflow:hidden;"
      >
        <tbody>
        <!-- Header bar -->
        <tr>
          <td
            class="lt-band lt-pad"
            bgcolor="#FAFBFA"
            style="padding:16px 28px;background-color:#FAFBFA;border-bottom:1px solid #D7DDD9;"
          >
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tbody>
              <tr>
                <td align={align} valign="middle">
                  <a href="{EMAIL_SITE_URL}/{locale}" target="_blank" style="text-decoration:none;border:0;display:inline-block;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tbody>
                      <tr>
                        <td valign="middle" style="padding-{oppositeAlign}:10px;">
                          <img
                            src={EMAIL_LOGO_URL}
                            alt="LedgerTray"
                            width="26"
                            height="26"
                            style="display:block;width:26px;height:26px;border:0;border-radius:6px;"
                          />
                        </td>
                        <td
                          valign="middle"
                          class="lt-wordmark"
                          style="font-family:{EMAIL_FONT_STACK};font-size:15px;font-weight:700;color:#12171D;letter-spacing:-0.01em;"
                        >
                          LedgerTray
                        </td>
                      </tr>
                      </tbody>
                    </table>
                  </a>
                </td>
                <td align={oppositeAlign} valign="middle">
                  <a
                    href="{EMAIL_APP_URL}/{locale}"
                    target="_blank"
                    class="lt-muted"
                    style="font-family:{EMAIL_FONT_STACK};font-size:12px;color:#4E5968;text-decoration:none;white-space:nowrap;"
                  >
                    app.ledgertray.com
                  </a>
                </td>
              </tr>
              </tbody>
            </table>
          </td>
        </tr>

        <!-- Body slot -->
        <tr>
          <td
            class="lt-pad lt-pad-top lt-pad-bottom"
            align={align}
            style="padding:28px 28px 28px 28px;text-align:{align};font-family:{EMAIL_FONT_STACK};color:#12171D;"
          >
            {@render children()}
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td
            class="lt-band lt-pad"
            bgcolor="#FAFBFA"
            align={align}
            style="padding:18px 28px;background-color:#FAFBFA;border-top:1px solid #D7DDD9;text-align:{align};font-family:{EMAIL_FONT_STACK};"
          >
            <p class="lt-muted" style="margin:0 0 6px 0;font-size:11.5px;line-height:17px;color:#4E5968;">
              {isMarketing ? copy.marketingFooterNote : copy.transactionalFooterNote}
            </p>
            <p class="lt-muted" style="margin:0 0 10px 0;font-size:11.5px;line-height:17px;color:#4E5968;">
              {operatorLine}
            </p>
            {#if manageNotificationsUrl || unsubscribeUrl}
              <p class="lt-muted" style="margin:0;font-size:11.5px;line-height:17px;color:#4E5968;">
                {#if manageNotificationsUrl}
                  <a href={manageNotificationsUrl} target="_blank" class="lt-footer-link" style="color:#4E5968;text-decoration:underline;">
                    {copy.manageNotifications}
                  </a>
                {/if}
                {#if manageNotificationsUrl && unsubscribeUrl}
                  <span style="padding:0 6px;">·</span>
                {/if}
                {#if unsubscribeUrl}
                  <a href={unsubscribeUrl} target="_blank" class="lt-footer-link" style="color:#4E5968;text-decoration:underline;">
                    {copy.unsubscribe}
                  </a>
                {/if}
              </p>
            {/if}
          </td>
        </tr>
        </tbody>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
  </tbody>
</table>
