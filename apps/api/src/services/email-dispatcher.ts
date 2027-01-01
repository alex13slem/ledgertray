import type { corge } from "@corgelabs/corge";
import {
  renderEmail,
  type BillingStatusEvent,
  type EmailLocale,
  type FeedbackCategory,
  type FeedbackMode,
  type InboundFailureReason,
  type LedgerSlipRow,
} from "@ledgertray/emails";
import { createEmailActionToken } from "./email-tokens";
import {
  getEmailSenderConfig,
  getEmailTransport,
  type EmailSendResult,
} from "./email-transport";
import { getAppLocaleUrl, getWebBaseUrl } from "./google-oauth";

const resolveApiPublicUrl = (): string => {
  const configured = process.env.API_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  return "https://api.ledgertray.com";
};

const buildManageUrl = (locale: EmailLocale): string =>
  getAppLocaleUrl(locale, "tab=notifications");

export const sendWelcomeEmail = async (
  _ctx: typeof corge | undefined,
  input: {
    email: string;
    name?: string;
    locale: EmailLocale;
    inboundEmail?: string;
  },
): Promise<EmailSendResult> => {
  const sender = getEmailSenderConfig();
  const rendered = renderEmail("welcome", {
    locale: input.locale,
    userName: input.name,
    workspaceUrl: getAppLocaleUrl(input.locale),
    inboundEmail: input.inboundEmail,
    manageNotificationsUrl: buildManageUrl(input.locale),
  });
  return getEmailTransport().send({
    from: sender.transactionalFrom,
    to: input.email,
    replyTo: sender.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "welcome" },
      { name: "locale", value: input.locale },
    ],
  });
};

export const sendProActivatedEmail = async (
  _ctx: typeof corge | undefined,
  input: {
    email: string;
    name?: string;
    locale: EmailLocale;
    planLabel: string;
    isLifetime: boolean;
  },
): Promise<EmailSendResult> => {
  const sender = getEmailSenderConfig();
  const rendered = renderEmail("pro_activated", {
    locale: input.locale,
    userName: input.name,
    planLabel: input.planLabel,
    isLifetime: input.isLifetime,
    workspaceUrl: getAppLocaleUrl(input.locale),
    manageNotificationsUrl: buildManageUrl(input.locale),
  });
  return getEmailTransport().send({
    from: sender.transactionalFrom,
    to: input.email,
    replyTo: sender.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "pro_activated" },
      { name: "locale", value: input.locale },
    ],
  });
};

export const sendInboundFailedEmail = async (
  _ctx: typeof corge | undefined,
  input: {
    email: string;
    locale: EmailLocale;
    reason: InboundFailureReason;
    subject?: string;
  },
): Promise<EmailSendResult> => {
  const sender = getEmailSenderConfig();
  const rendered = renderEmail("inbound_failed", {
    locale: input.locale,
    reason: input.reason,
    subject: input.subject,
    workspaceUrl: getAppLocaleUrl(input.locale),
    manageNotificationsUrl: buildManageUrl(input.locale),
  });
  return getEmailTransport().send({
    from: sender.transactionalFrom,
    to: input.email,
    replyTo: sender.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "inbound_failed" },
      { name: "locale", value: input.locale },
    ],
  });
};

export const sendDoubleOptInEmail = async (
  _ctx: typeof corge | undefined,
  input: { email: string; locale: EmailLocale },
): Promise<EmailSendResult> => {
  const sender = getEmailSenderConfig();
  const token = createEmailActionToken({
    purpose: "confirm",
    email: input.email,
    locale: input.locale,
  });
  const confirmUrl = `${getWebBaseUrl()}/${input.locale}/newsletter/confirm?token=${encodeURIComponent(token)}`;
  const rendered = renderEmail("double_opt_in", {
    locale: input.locale,
    confirmUrl,
  });
  return getEmailTransport().send({
    from: sender.transactionalFrom,
    to: input.email,
    replyTo: sender.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "double_opt_in" },
      { name: "locale", value: input.locale },
    ],
  });
};

export const sendCampaignEmail = async (
  _ctx: typeof corge | undefined,
  input: {
    email: string;
    locale: EmailLocale;
    workspaceId?: string;
    campaignId: string;
    subject: string;
    preheader: string;
    heading: string;
    paragraphs: string[];
    highlights?: LedgerSlipRow[];
    ctaLabel?: string;
    ctaUrl?: string;
  },
): Promise<EmailSendResult> => {
  const sender = getEmailSenderConfig();
  const token = createEmailActionToken({
    purpose: "unsubscribe",
    email: input.email,
    locale: input.locale,
    workspaceId: input.workspaceId,
  });
  const unsubscribeWebUrl = `${getWebBaseUrl()}/${input.locale}/unsubscribe?token=${encodeURIComponent(token)}`;
  const unsubscribeApiUrl = `${resolveApiPublicUrl()}/api/ledgertray/emails/unsubscribe?token=${encodeURIComponent(token)}`;

  const rendered = renderEmail("campaign", {
    locale: input.locale,
    subject: input.subject,
    preheader: input.preheader,
    heading: input.heading,
    paragraphs: input.paragraphs,
    highlights: input.highlights,
    ctaLabel: input.ctaLabel,
    ctaUrl: input.ctaUrl,
    unsubscribeUrl: unsubscribeWebUrl,
    manageNotificationsUrl: input.workspaceId ? buildManageUrl(input.locale) : undefined,
  });

  return getEmailTransport().send({
    from: sender.marketingFrom,
    to: input.email,
    replyTo: sender.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    idempotencyKey: `${input.campaignId}:${input.email.toLowerCase()}`,
    headers: {
      "List-Unsubscribe": `<${unsubscribeApiUrl}>, <${unsubscribeWebUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    tags: [
      { name: "category", value: "campaign" },
      { name: "campaign", value: input.campaignId.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64) },
      { name: "locale", value: input.locale },
    ],
  });
};

export const sendBillingStatusEmail = async (
  _ctx: typeof corge | undefined,
  input: {
    email: string;
    name?: string;
    locale: EmailLocale;
    event: BillingStatusEvent;
    planLabel: string;
    effectiveAt?: string;
  },
): Promise<EmailSendResult> => {
  const sender = getEmailSenderConfig();
  const rendered = renderEmail("billing_status", {
    locale: input.locale,
    userName: input.name,
    event: input.event,
    planLabel: input.planLabel,
    effectiveAt: input.effectiveAt,
    billingUrl: getAppLocaleUrl(input.locale, "tab=billing"),
    manageNotificationsUrl: buildManageUrl(input.locale),
  });
  return getEmailTransport().send({
    from: sender.transactionalFrom,
    to: input.email,
    replyTo: sender.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "billing_status" },
      { name: "event", value: input.event },
      { name: "locale", value: input.locale },
    ],
  });
};

export const sendFeedbackEmail = async (
  _ctx: typeof corge | undefined,
  input: {
    locale: EmailLocale;
    category: FeedbackCategory;
    message: string;
    senderEmail?: string;
    mode: FeedbackMode;
    planLabel: string;
    countryCode: string;
    pageUrl?: string;
    userAgent?: string;
  },
): Promise<EmailSendResult> => {
  const sender = getEmailSenderConfig();
  const supportTo = process.env.SUPPORT_EMAIL?.trim() || "support@ledgertray.com";
  const rendered = renderEmail("feedback", {
    locale: input.locale,
    category: input.category,
    message: input.message,
    senderEmail: input.senderEmail,
    mode: input.mode,
    planLabel: input.planLabel,
    countryCode: input.countryCode,
    pageUrl: input.pageUrl,
    userAgent: input.userAgent,
  });
  return getEmailTransport().send({
    from: sender.transactionalFrom,
    to: supportTo,
    replyTo: input.senderEmail || sender.replyTo,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tags: [
      { name: "category", value: "feedback" },
      { name: "feedback_type", value: input.category },
    ],
  });
};
