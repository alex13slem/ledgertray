export type EmailLocale = "en" | "de" | "he" | "ar" | "es";

export type LedgerSlipTone = "default" | "approved" | "warning";

export interface LedgerSlipRow {
  label: string;
  value: string;
  mono?: boolean;
  tone?: LedgerSlipTone;
}

export interface WelcomeEmailProps {
  locale: EmailLocale;
  userName?: string;
  workspaceUrl: string;
  inboundEmail?: string;
  manageNotificationsUrl: string;
}

export interface ProActivatedEmailProps {
  locale: EmailLocale;
  userName?: string;
  planLabel: string;
  isLifetime: boolean;
  workspaceUrl: string;
  manageNotificationsUrl: string;
}

export type InboundFailureReason =
  | "no_supported_content"
  | "file_too_large"
  | "unsupported_type";

export interface InboundFailedEmailProps {
  locale: EmailLocale;
  reason: InboundFailureReason;
  subject?: string;
  workspaceUrl: string;
  manageNotificationsUrl: string;
}

export interface DoubleOptInEmailProps {
  locale: EmailLocale;
  confirmUrl: string;
}

export interface CampaignEmailProps {
  locale: EmailLocale;
  subject: string;
  preheader: string;
  heading: string;
  paragraphs: string[];
  highlights?: LedgerSlipRow[];
  ctaLabel?: string;
  ctaUrl?: string;
  unsubscribeUrl: string;
  manageNotificationsUrl?: string;
}

export type BillingStatusEvent =
  | "subscription_canceled"
  | "subscription_past_due"
  | "payment_refunded";

export interface BillingStatusEmailProps {
  locale: EmailLocale;
  userName?: string;
  event: BillingStatusEvent;
  planLabel: string;
  effectiveAt?: string;
  billingUrl: string;
  manageNotificationsUrl: string;
}

export type FeedbackCategory = "bug" | "feature" | "question";
export type FeedbackMode = "live" | "demo" | "public";

export interface FeedbackEmailProps {
  locale: EmailLocale;
  category: FeedbackCategory;
  message: string;
  senderEmail?: string;
  mode: FeedbackMode;
  planLabel: string;
  countryCode: string;
  pageUrl?: string;
  userAgent?: string;
}

export interface EmailTemplatePropsMap {
  welcome: WelcomeEmailProps;
  pro_activated: ProActivatedEmailProps;
  inbound_failed: InboundFailedEmailProps;
  double_opt_in: DoubleOptInEmailProps;
  campaign: CampaignEmailProps;
  billing_status: BillingStatusEmailProps;
  feedback: FeedbackEmailProps;
}

export type EmailTemplateName = keyof EmailTemplatePropsMap;

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export declare function isRtlEmailLocale(locale: EmailLocale): boolean;
export declare function htmlToPlainText(html: string): string;
export declare function renderEmail<T extends EmailTemplateName>(
  template: T,
  props: EmailTemplatePropsMap[T],
): RenderedEmail;
