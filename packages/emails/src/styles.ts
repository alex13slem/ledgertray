import type { EmailLocale } from "./types";

export const EMAIL_FONT_STACK =
  "'IBM Plex Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const EMAIL_MONO_STACK =
  "'IBM Plex Mono',ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace";

export const EMAIL_LOGO_URL = "https://ledgertray.com/icons/icon-192.png";
export const EMAIL_SITE_URL = "https://ledgertray.com";
export const EMAIL_APP_URL = "https://app.ledgertray.com";
export const EMAIL_SUPPORT_ADDRESS = "support@ledgertray.com";

export const isRtlEmailLocale = (locale: EmailLocale): boolean =>
  locale === "he" || locale === "ar";

function compactCss(css: string): string {
  return css
    .replace(/("[^"]*")|\s+/g, (m, str: string | undefined) => (str ? str : " "))
    .replace(/\s*([{};,])\s*/g, "$1")
    .replace(/("[^"]*")|:\s+/g, (m, str: string | undefined) => (str ? str : ":"))
    .replace(/;}/g, "}")
    .trim();
}

/**
 * Builds the Gmail-tested two-<style>-block <head> content:
 * 1) Gmail-safe base & mobile CSS (no attribute selectors, no prefers-color-scheme).
 * 2) Dark mode CSS (prefers-color-scheme + Outlook.com [data-ogsc]/[data-ogsb]).
 */
export function buildEmailHeadHtml(): string {
  const gmailSafeCss = compactCss(`
    body { margin: 0; padding: 0; width: 100% !important; background-color: #F1F3F2; color: #12171D; font-family: ${EMAIL_FONT_STACK}; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    a { color: #163A70; text-decoration: underline; }
    p { margin: 0; padding: 0; }
    .lt-paper { border-collapse: separate !important; }
    .lt-cta-btn { box-sizing: border-box !important; }
    @media screen and (max-width: 480px) {
      .lt-outer-pad { padding: 16px 12px !important; }
      .lt-pad { padding-left: 20px !important; padding-right: 20px !important; }
      .lt-pad-top { padding-top: 22px !important; }
      .lt-pad-bottom { padding-bottom: 22px !important; }
      .lt-heading { font-size: 20px !important; line-height: 27px !important; }
      .lt-btn-wrap { width: 100% !important; }
      .lt-cta-btn { display: block !important; width: 100% !important; text-align: center !important; }
      .lt-kv-cell { display: block !important; width: 100% !important; box-sizing: border-box !important; padding-left: 14px !important; padding-right: 14px !important; text-align: start !important; }
      .lt-kv-k { padding-bottom: 2px !important; }
      .lt-kv-v { border-top: 0 !important; padding-top: 0 !important; }
    }
  `);

  const darkAndOutlookCss = compactCss(`
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    @media (prefers-color-scheme: dark) {
      body, .lt-canvas { background-color: #0D1116 !important; color: #EDF1F5 !important; }
      .lt-paper { background-color: #18202B !important; border-color: #222C3A !important; color: #EDF1F5 !important; }
      .lt-band { background-color: #131921 !important; border-color: #222C3A !important; }
      .lt-slip { background-color: #131921 !important; border-color: #222C3A !important; }
      .lt-divider { border-color: #222C3A !important; }
      .lt-ink { color: #EDF1F5 !important; }
      .lt-body { color: #C9D3DF !important; }
      .lt-muted { color: #909EAE !important; }
      .lt-link { color: #79A6F6 !important; }
      .lt-kv-k { color: #909EAE !important; border-color: #222C3A !important; }
      .lt-kv-v { color: #EDF1F5 !important; border-color: #222C3A !important; }
      .lt-kv-ok { color: #259E88 !important; }
      .lt-kv-warn { color: #E0A33A !important; }
      .lt-badge-ok { background-color: #102B27 !important; color: #259E88 !important; border-color: #1E4B43 !important; }
      .lt-badge-warn { background-color: #2B200F !important; color: #E0A33A !important; border-color: #4D3816 !important; }
      .lt-cta-td { background-color: #79A6F6 !important; }
      .lt-cta-btn { background-color: #79A6F6 !important; color: #0D1116 !important; }
      .lt-step-num { background-color: #1B232E !important; color: #79A6F6 !important; border-color: #354357 !important; }
      .lt-footer-link { color: #909EAE !important; }
      .lt-wordmark { color: #EDF1F5 !important; }
    }
    [data-ogsb] .lt-canvas, [data-ogsc] body { background-color: #0D1116 !important; color: #EDF1F5 !important; }
    [data-ogsb] .lt-paper { background-color: #18202B !important; border-color: #222C3A !important; }
    [data-ogsb] .lt-band, [data-ogsb] .lt-slip { background-color: #131921 !important; border-color: #222C3A !important; }
    [data-ogsc] .lt-ink, [data-ogsc] .lt-wordmark, [data-ogsc] .lt-kv-v { color: #EDF1F5 !important; }
    [data-ogsc] .lt-body { color: #C9D3DF !important; }
    [data-ogsc] .lt-muted, [data-ogsc] .lt-kv-k, [data-ogsc] .lt-footer-link { color: #909EAE !important; }
    [data-ogsc] .lt-link { color: #79A6F6 !important; }
    [data-ogsc] .lt-kv-ok { color: #259E88 !important; }
    [data-ogsc] .lt-kv-warn { color: #E0A33A !important; }
    [data-ogsb] .lt-badge-ok { background-color: #102B27 !important; border-color: #1E4B43 !important; }
    [data-ogsc] .lt-badge-ok { color: #259E88 !important; }
    [data-ogsb] .lt-badge-warn { background-color: #2B200F !important; border-color: #4D3816 !important; }
    [data-ogsc] .lt-badge-warn { color: #E0A33A !important; }
    [data-ogsb] .lt-cta-td, [data-ogsb] .lt-cta-btn { background-color: #79A6F6 !important; }
    [data-ogsc] .lt-cta-btn { color: #0D1116 !important; }
    [data-ogsb] .lt-step-num { background-color: #1B232E !important; border-color: #354357 !important; }
    [data-ogsc] .lt-step-num { color: #79A6F6 !important; }
  `);

  return [
    `<meta http-equiv="Content-Type" content="text/html; charset=utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1">`,
    `<meta name="x-apple-disable-message-reformatting">`,
    `<meta name="color-scheme" content="light dark">`,
    `<meta name="supported-color-schemes" content="light dark">`,
    `<!--[if (gte mso 9)|(IE)]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->`,
    `<!--[if (gte mso 9)|(IE)]><style type="text/css">body{width:600px;margin:0 auto;}table{border-collapse:collapse;}img{-ms-interpolation-mode:bicubic;}</style><![endif]-->`,
    `<style type="text/css">${gmailSafeCss}</style>`,
    `<style type="text/css">${darkAndOutlookCss}</style>`,
  ].join("\n");
}
