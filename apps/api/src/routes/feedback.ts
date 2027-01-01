import { corge, z } from "@corgelabs/corge";
import type { EmailLocale } from "@ledgertray/emails";
import { FEEDBACK_CATEGORIES, formatPlanLabel } from "@ledgertray/shared";
import { supportedLocaleSchema } from "@config/collections";
import { accountStore } from "../services/account-store";
import { recordAnalyticsEvent } from "../services/analytics";
import { getCallerMode, getCallerWorkspaceId } from "../services/demo-auth";
import { sendFeedbackEmail } from "../services/email-dispatcher";
import { getClientIp, isRateLimited } from "../services/rate-limit";
import { verifyTurnstileToken } from "../services/turnstile";

const feedbackInputSchema = z.strictObject({
  category: z.enum(FEEDBACK_CATEGORIES),
  message: z.string().trim().min(5).max(3000),
  replyEmail: z.string().trim().email().max(200).optional(),
  locale: supportedLocaleSchema.default("en"),
  pageUrl: z.string().trim().max(300).optional(),
});

const publicContactInputSchema = z.strictObject({
  category: z.enum(FEEDBACK_CATEGORIES).default("question"),
  replyEmail: z.string().trim().email().max(200),
  message: z.string().trim().min(5).max(3000),
  locale: supportedLocaleSchema.default("en"),
  turnstileToken: z.string().trim().min(1).max(2048),
  website: z.string().trim().max(100).optional(),
  pageUrl: z.string().trim().max(300).optional(),
});

export const feedbackRoutes = {
  "feedback-submit": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/feedback",
    auth: "user",
    scopes: ["invoices:read"],
    description: "Submit an in-app bug report, feature request, or question to support.",
    mcp: false,
    input: feedbackInputSchema,
    handler: async ({ input, callerAuth, c, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      const ip = getClientIp(c);
      const actorKey =
        mode === "demo" ? `feedback-demo:${ip}` : `feedback:${workspaceId}`;

      if (
        isRateLimited(actorKey, 5, 15 * 60 * 1000) ||
        isRateLimited(`feedback-ip:${ip}`, 10, 15 * 60 * 1000)
      ) {
        return ctx.errors.httpError(
          429,
          "Too many feedback messages. Please try again later.",
          "RATE_LIMITED",
        );
      }

      const profile = accountStore.getProfile(workspaceId);
      const senderEmail =
        mode === "live"
          ? profile.email || input.replyEmail
          : input.replyEmail;
      const userAgent = (c.req.header("user-agent") ?? "").slice(0, 250) || undefined;

      const res = await sendFeedbackEmail(ctx, {
        locale: input.locale as EmailLocale,
        category: input.category,
        message: input.message,
        senderEmail,
        mode,
        planLabel: formatPlanLabel(profile.planId, profile.proLifetime),
        countryCode: profile.countryCode,
        pageUrl: input.pageUrl,
        userAgent,
      });

      recordAnalyticsEvent(ctx, "feedback_submitted");
      return { ok: true, delivered: res.ok };
    },
  }),

  "contact-submit": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/contact",
    auth: "public",
    description:
      "Submit a public support inquiry from the marketing site protected by Cloudflare Turnstile.",
    mcp: false,
    input: publicContactInputSchema,
    handler: async ({ input, c, corge: ctx }) => {
      if (input.website && input.website.length > 0) {
        return ctx.errors.httpError(400, "Invalid request.", "INVALID_REQUEST");
      }

      const ip = getClientIp(c);
      if (isRateLimited(`contact-ip:${ip}`, 3, 15 * 60 * 1000)) {
        return ctx.errors.httpError(
          429,
          "Too many support requests. Please try again later.",
          "RATE_LIMITED",
        );
      }

      const captcha = await verifyTurnstileToken(input.turnstileToken, ip);
      if (!captcha.ok) {
        return ctx.errors.httpError(
          400,
          "Captcha verification failed. Please retry the check.",
          "CAPTCHA_FAILED",
        );
      }

      const userAgent = (c.req.header("user-agent") ?? "").slice(0, 250) || undefined;
      const res = await sendFeedbackEmail(ctx, {
        locale: input.locale as EmailLocale,
        category: input.category,
        message: input.message,
        senderEmail: input.replyEmail,
        mode: "public",
        planLabel: "Public visitor",
        countryCode: "PUBLIC",
        pageUrl: input.pageUrl,
        userAgent,
      });

      recordAnalyticsEvent(ctx, "feedback_submitted");
      return { ok: true, delivered: res.ok };
    },
  }),
};
