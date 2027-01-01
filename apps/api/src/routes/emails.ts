import { corge, z } from "@corgelabs/corge";
import type { EmailLocale } from "@ledgertray/emails";
import { supportedLocaleSchema } from "@config/collections";
import { accountStore } from "../services/account-store";
import { verifyAdminAnalyticsKey } from "../services/analytics";
import { getCallerMode, getCallerWorkspaceId, isDeployedEnv } from "../services/demo-auth";
import {
  sendCampaignEmail,
  sendDoubleOptInEmail,
} from "../services/email-dispatcher";
import { emailSubscribers } from "../services/email-subscribers";
import { verifyEmailActionToken } from "../services/email-tokens";
import { isEmailDeliveryConfigured } from "../services/email-transport";
import { getClientIp } from "../services/rate-limit";
import { verifyTurnstileToken } from "../services/turnstile";

const preferencesPatchSchema = z.strictObject({
  productAlerts: z.boolean().optional(),
  monthlyReminders: z.boolean().optional(),
  marketingOptIn: z.boolean().optional(),
});

const subscribeSchema = z.strictObject({
  email: z.string().trim().email().max(200),
  locale: supportedLocaleSchema.default("en"),
  turnstileToken: z.string().trim().min(1).max(2048),
  website: z.string().trim().max(100).optional(),
});

const tokenSchema = z.strictObject({
  token: z.string().trim().min(10).max(2000),
});

const campaignSchema = z.strictObject({
  campaignId: z.string().trim().min(3).max(80).regex(/^[A-Za-z0-9_-]+$/),
  locale: supportedLocaleSchema.optional(),
  subject: z.string().trim().min(3).max(160),
  preheader: z.string().trim().min(3).max(220),
  heading: z.string().trim().min(3).max(160),
  paragraphs: z.array(z.string().trim().min(1).max(2000)).min(1).max(12),
  highlights: z
    .array(
      z.strictObject({
        label: z.string().trim().min(1).max(80),
        value: z.string().trim().min(1).max(200),
        mono: z.boolean().optional(),
      }),
    )
    .max(6)
    .optional(),
  ctaLabel: z.string().trim().min(1).max(80).optional(),
  ctaUrl: z.string().trim().url().max(400).optional(),
  dryRun: z.boolean().default(true),
  testEmail: z.string().trim().email().max(200).optional(),
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const emailRoutes = {
  "emails-preferences-get": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/emails/preferences",
    auth: "user",
    scopes: ["invoices:read"],
    description: "Return workspace email notification preferences and delivery status.",
    mcp: false,
    handler: ({ callerAuth }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      return {
        mode,
        deliveryConfigured: isEmailDeliveryConfigured(),
        preferences: accountStore.getEmailPreferences(workspaceId),
      };
    },
  }),

  "emails-preferences-update": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/emails/preferences",
    auth: "user",
    scopes: ["invoices:decide"],
    description: "Update workspace email notification and marketing opt-in preferences.",
    mcp: false,
    input: preferencesPatchSchema,
    handler: async ({ input, callerAuth, corge: ctx }) => {
      const workspaceId = getCallerWorkspaceId(callerAuth);
      const mode = getCallerMode(callerAuth);
      const profile = accountStore.getProfile(workspaceId);
      const updated = accountStore.updateEmailPreferences(workspaceId, {
        ...input,
        source: "settings",
      });
      await accountStore.flush(workspaceId);

      if (mode === "live" && profile.email && typeof input.marketingOptIn === "boolean") {
        await emailSubscribers.syncWorkspaceMarketingOptIn(ctx, {
          email: profile.email,
          locale: profile.locale as EmailLocale,
          workspaceId,
          optIn: input.marketingOptIn,
        });
      }

      return {
        ok: true,
        deliveryConfigured: isEmailDeliveryConfigured(),
        preferences: updated,
      };
    },
  }),

  "emails-newsletter-subscribe": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/emails/newsletter/subscribe",
    auth: "public",
    description: "Start GDPR double opt-in newsletter subscription.",
    mcp: false,
    input: subscribeSchema,
    handler: async ({ input, c, corge: ctx }) => {
      if (input.website && input.website.length > 0) {
        return ctx.errors.httpError(400, "Invalid request.", "INVALID_REQUEST");
      }

      const ip = getClientIp(c);
      const normalized = input.email.toLowerCase();
      if (
        emailSubscribers.isSubscribeRateLimited(`ip:${ip}`) ||
        emailSubscribers.isSubscribeRateLimited(`email:${normalized}`)
      ) {
        return ctx.errors.httpError(
          429,
          "Too many requests. Please try again later.",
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

      const record = await emailSubscribers.upsertPendingSubscriber(ctx, {
        email: normalized,
        locale: input.locale as EmailLocale,
      });

      if (record.status === "pending") {
        void sendDoubleOptInEmail(ctx, {
          email: normalized,
          locale: input.locale as EmailLocale,
        }).catch((err) => {
          console.error("[emails] double opt-in send failed:", err);
        });
      }

      // Generic response prevents email enumeration.
      return { ok: true, pendingConfirmation: true };
    },
  }),

  "emails-newsletter-confirm": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/emails/newsletter/confirm",
    auth: "public",
    description: "Confirm a double opt-in newsletter subscription token.",
    mcp: false,
    input: tokenSchema,
    handler: async ({ input, corge: ctx }) => {
      const payload = verifyEmailActionToken(input.token, "confirm");
      if (!payload) {
        return ctx.errors.httpError(
          400,
          "Confirmation link is invalid or expired.",
          "INVALID_TOKEN",
        );
      }
      await emailSubscribers.confirmSubscriber(ctx, {
        email: payload.email,
        locale: payload.locale,
      });
      return { ok: true, locale: payload.locale };
    },
  }),

  "emails-unsubscribe": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/emails/unsubscribe",
    auth: "public",
    rawBody: true,
    description:
      "Unsubscribe via signed token (supports JSON body and RFC 8058 One-Click POST).",
    mcp: false,
    handler: async ({ c, corge: ctx, input }) => {
      let token = c.req.query("token")?.trim() ?? "";
      if (!token) {
        const rawBody = typeof input === "string" ? input : await c.req.text();
        if (rawBody) {
          try {
            const parsed = JSON.parse(rawBody) as { token?: unknown };
            if (typeof parsed.token === "string") token = parsed.token.trim();
          } catch {
            // RFC 8058 sends `List-Unsubscribe=One-Click` form body while token lives in query string.
          }
        }
      }

      const payload = verifyEmailActionToken(token, "unsubscribe");
      if (!payload) {
        return ctx.errors.httpError(
          400,
          "Unsubscribe link is invalid or expired.",
          "INVALID_TOKEN",
        );
      }

      await emailSubscribers.unsubscribeEmail(ctx, {
        email: payload.email,
        workspaceId: payload.workspaceId,
      });
      if (payload.workspaceId) {
        accountStore.updateEmailPreferences(payload.workspaceId, {
          marketingOptIn: false,
        });
        await accountStore.flush(payload.workspaceId);
      }
      return { ok: true, locale: payload.locale };
    },
  }),

  "emails-admin-campaign": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/emails/admin/campaign",
    auth: "public",
    description:
      "Send or preview an idempotent marketing campaign protected by ADMIN_ANALYTICS_KEY.",
    mcp: false,
    input: campaignSchema,
    handler: async ({ c, input, corge: ctx }) => {
      const auth = verifyAdminAnalyticsKey(
        c.req.header("x-admin-key"),
        process.env.ADMIN_ANALYTICS_KEY,
        isDeployedEnv(),
      );
      if (!auth.ok) {
        return auth.status === 404
          ? ctx.errors.httpError(404, "Not found.", "NOT_FOUND")
          : ctx.errors.httpError(403, "Forbidden.", "FORBIDDEN");
      }

      if (input.testEmail) {
        const res = await sendCampaignEmail(ctx, {
          email: input.testEmail,
          locale: (input.locale ?? "en") as EmailLocale,
          campaignId: `${input.campaignId}-test`,
          subject: input.subject,
          preheader: input.preheader,
          heading: input.heading,
          paragraphs: input.paragraphs,
          highlights: input.highlights,
          ctaLabel: input.ctaLabel,
          ctaUrl: input.ctaUrl,
        });
        return { ok: res.ok, mode: "test", result: res };
      }

      const recipients = await emailSubscribers.listActiveSubscribers(ctx, {
        locale: input.locale as EmailLocale | undefined,
      });

      if (input.dryRun) {
        return {
          ok: true,
          mode: "dry_run",
          campaignId: input.campaignId,
          recipientCount: recipients.length,
        };
      }

      const claimed = await emailSubscribers.claimCampaignId(ctx, input.campaignId, {
        subject: input.subject,
        localeFilter: input.locale as EmailLocale | undefined,
      });
      if (!claimed) {
        return ctx.errors.httpError(
          409,
          "Campaign ID has already been sent or is in progress.",
          "CAMPAIGN_DUPLICATE",
        );
      }

      let sentCount = 0;
      let failedCount = 0;
      const batchSize = 5;
      for (let i = 0; i < recipients.length; i += batchSize) {
        const chunk = recipients.slice(i, i + batchSize);
        const results = await Promise.all(
          chunk.map((sub) =>
            sendCampaignEmail(ctx, {
              email: sub.email,
              locale: sub.locale,
              workspaceId: sub.workspaceId,
              campaignId: input.campaignId,
              subject: input.subject,
              preheader: input.preheader,
              heading: input.heading,
              paragraphs: input.paragraphs,
              highlights: input.highlights,
              ctaLabel: input.ctaLabel,
              ctaUrl: input.ctaUrl,
            }),
          ),
        );
        for (const r of results) {
          if (r.ok) sentCount += 1;
          else failedCount += 1;
        }
        if (i + batchSize < recipients.length) {
          await sleep(250);
        }
      }

      await emailSubscribers.recordCampaignResult(ctx, input.campaignId, {
        sentCount,
        failedCount,
        status: failedCount > 0 && sentCount === 0 ? "failed" : "completed",
      });

      return {
        ok: true,
        mode: "sent",
        campaignId: input.campaignId,
        sentCount,
        failedCount,
      };
    },
  }),
};
