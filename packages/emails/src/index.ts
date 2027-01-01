import { render } from "svelte/server";
import { EMAIL_COPY, FEEDBACK_LABELS } from "./copy";
import { buildEmailHeadHtml, isRtlEmailLocale } from "./styles";
import BillingStatusEmail from "./templates/BillingStatusEmail.svelte";
import CampaignEmail from "./templates/CampaignEmail.svelte";
import DoubleOptInEmail from "./templates/DoubleOptInEmail.svelte";
import FeedbackEmail from "./templates/FeedbackEmail.svelte";
import InboundFailedEmail from "./templates/InboundFailedEmail.svelte";
import ProActivatedEmail from "./templates/ProActivatedEmail.svelte";
import WelcomeEmail from "./templates/WelcomeEmail.svelte";
import type {
  EmailLocale,
  EmailTemplateName,
  EmailTemplatePropsMap,
  RenderedEmail,
} from "./types";

export { isRtlEmailLocale } from "./styles";
export type * from "./types";

const ENTITY_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&nbsp;": " ",
  "&#847;": "",
};

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, text: string) => {
      const cleaned = text.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (!cleaned) return href;
      if (cleaned === href || cleaned === "LedgerTray" || cleaned === "app.ledgertray.com") {
        return `${cleaned} (${href})`;
      }
      return `${cleaned}: ${href}`;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|h3|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|lt|gt|quot|nbsp|#39|#x27|#847);/g, (e) => ENTITY_MAP[e] ?? e)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function wrapEmailDocument(locale: EmailLocale, subject: string, bodyHtml: string): string {
  const dir = isRtlEmailLocale(locale) ? "rtl" : "ltr";
  const escapedSubject = subject
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<title>${escapedSubject}</title>
${buildEmailHeadHtml()}
</head>
<body class="lt-canvas" dir="${dir}" style="margin:0;padding:0;background-color:#F1F3F2;">
${bodyHtml}
</body>
</html>`;
}

function resolveSubject<T extends EmailTemplateName>(
  template: T,
  props: EmailTemplatePropsMap[T],
): string {
  const copy = EMAIL_COPY[props.locale];
  switch (template) {
    case "welcome":
      return copy.welcome.subject;
    case "pro_activated":
      return copy.proActivated.subject((props as EmailTemplatePropsMap["pro_activated"]).planLabel);
    case "inbound_failed":
      return copy.inboundFailed.subject;
    case "double_opt_in":
      return copy.doubleOptIn.subject;
    case "campaign":
      return (props as EmailTemplatePropsMap["campaign"]).subject;
    case "billing_status": {
      const p = props as EmailTemplatePropsMap["billing_status"];
      return copy.billingStatus.events[p.event].subject;
    }
    case "feedback": {
      const p = props as EmailTemplatePropsMap["feedback"];
      return `[LedgerTray] ${FEEDBACK_LABELS.subjectPrefix[p.category]} (${p.locale.toUpperCase()}/${p.countryCode})`;
    }
  }
}

export function renderEmail<T extends EmailTemplateName>(
  template: T,
  props: EmailTemplatePropsMap[T],
): RenderedEmail {
  const subject = resolveSubject(template, props);
  let body = "";

  switch (template) {
    case "welcome":
      body = render(WelcomeEmail, {
        props: props as EmailTemplatePropsMap["welcome"],
      }).body;
      break;
    case "pro_activated":
      body = render(ProActivatedEmail, {
        props: props as EmailTemplatePropsMap["pro_activated"],
      }).body;
      break;
    case "inbound_failed":
      body = render(InboundFailedEmail, {
        props: props as EmailTemplatePropsMap["inbound_failed"],
      }).body;
      break;
    case "double_opt_in":
      body = render(DoubleOptInEmail, {
        props: props as EmailTemplatePropsMap["double_opt_in"],
      }).body;
      break;
    case "campaign":
      body = render(CampaignEmail, {
        props: props as EmailTemplatePropsMap["campaign"],
      }).body;
      break;
    case "billing_status":
      body = render(BillingStatusEmail, {
        props: props as EmailTemplatePropsMap["billing_status"],
      }).body;
      break;
    case "feedback":
      body = render(FeedbackEmail, {
        props: props as EmailTemplatePropsMap["feedback"],
      }).body;
      break;
  }

  const docLocale: EmailLocale = template === "feedback" ? "en" : props.locale;
  const html = wrapEmailDocument(docLocale, subject, body);
  return {
    subject,
    html,
    text: htmlToPlainText(body),
  };
}
