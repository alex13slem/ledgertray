import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { renderEmail, type EmailLocale } from "@ledgertray/emails";
import { emailSubscribers } from "../src/services/email-subscribers";
import {
  createEmailActionToken,
  verifyEmailActionToken,
} from "../src/services/email-tokens";

const ALL_LOCALES: EmailLocale[] = ["en", "de", "he", "ar", "es"];

describe("Svelte 5 email templates (dual-style dark mode & RTL)", () => {
  it("renders all 5 templates across all 5 locales with Gmail-safe split styles, dark mode, RTL & XSS escaping", () => {
    for (const locale of ALL_LOCALES) {
      const rendered = [
        renderEmail("welcome", {
          locale,
          userName: '<script>alert("xss")</script>',
          workspaceUrl: "https://app.ledgertray.com/" + locale,
          inboundEmail: "receipts+abc12345@ledgertray.com",
          manageNotificationsUrl: "https://app.ledgertray.com/" + locale + "?tab=notifications",
        }),
        renderEmail("pro_activated", {
          locale,
          userName: "Alex",
          planLabel: "Pro Lifetime",
          isLifetime: true,
          workspaceUrl: "https://app.ledgertray.com/" + locale,
          manageNotificationsUrl: "https://app.ledgertray.com/" + locale + "?tab=notifications",
        }),
        renderEmail("inbound_failed", {
          locale,
          reason: "file_too_large",
          subject: "Receipt <b>Dec</b>",
          workspaceUrl: "https://app.ledgertray.com/" + locale,
          manageNotificationsUrl: "https://app.ledgertray.com/" + locale + "?tab=notifications",
        }),
        renderEmail("double_opt_in", {
          locale,
          confirmUrl: "https://ledgertray.com/" + locale + "/newsletter/confirm?token=test",
        }),
        renderEmail("campaign", {
          locale,
          subject: "Quarterly checklist",
          preheader: "Keep VAT records clean.",
          heading: "Tax season checklist",
          paragraphs: ["Paragraph one.", "Paragraph two."],
          highlights: [{ label: "Export", value: "PDF + CSV", mono: true }],
          ctaLabel: "Open app",
          ctaUrl: "https://app.ledgertray.com/" + locale,
          unsubscribeUrl: "https://ledgertray.com/" + locale + "/unsubscribe?token=test",
        }),
      ];

      for (const email of rendered) {
        assert.match(email.html, /^<!DOCTYPE html>/);
        const expectedDir = locale === "he" || locale === "ar" ? 'dir="rtl"' : 'dir="ltr"';
        assert.ok(email.html.includes(expectedDir), `Missing ${expectedDir} for ${locale}`);
        const activeHeadHtml = email.html.replace(/<!--[\s\S]*?-->/g, "");
        const styles = [...activeHeadHtml.matchAll(/<style type="text\/css">([\s\S]*?)<\/style>/g)].map(
          (m) => m[1] ?? "",
        );
        assert.equal(styles.length, 2, "Expected two-<style>-block head");
        assert.equal(styles[0]!.includes("prefers-color-scheme"), false);
        assert.equal(styles[0]!.includes("[data-ogsc]"), false);
        assert.ok(styles[1]!.includes("@media (prefers-color-scheme:dark)"));
        assert.ok(styles[1]!.includes("[data-ogsc]"));
        assert.ok(styles[1]!.includes("[data-ogsb]"));
        assert.ok(!email.html.includes("<script>alert("), "XSS must be escaped");
        assert.ok(email.text.length > 40, "Plain text fallback must be non-empty");
        assert.ok(!email.text.includes("<table"), "Plain text must strip HTML tags");
      }
    }
  });
});

describe("email action tokens & subscribers", () => {
  beforeEach(() => {
    emailSubscribers.resetInMemory();
  });

  it("signs, verifies, and isolates confirm vs unsubscribe tokens", () => {
    const now = Date.parse("2026-12-29T12:00:00Z");
    const confirmTok = createEmailActionToken(
      { purpose: "confirm", email: "User@Example.com", locale: "de" },
      { nowMs: now },
    );
    const verified = verifyEmailActionToken(confirmTok, "confirm", { nowMs: now + 1000 });
    assert.equal(verified?.email, "user@example.com");
    assert.equal(verified?.locale, "de");

    // Wrong purpose rejected
    assert.equal(verifyEmailActionToken(confirmTok, "unsubscribe", { nowMs: now + 1000 }), null);
    // Tampered token rejected
    assert.equal(verifyEmailActionToken(`${confirmTok}x`, "confirm", { nowMs: now + 1000 }), null);
    // Expired confirm token rejected (>48h)
    assert.equal(
      verifyEmailActionToken(confirmTok, "confirm", { nowMs: now + 49 * 3600 * 1000 }),
      null,
    );
  });

  it("runs double opt-in -> confirm -> unsubscribe and enforces campaign idempotency", async () => {
    await emailSubscribers.upsertPendingSubscriber(undefined, {
      email: "owner@example.com",
      locale: "en",
    });
    assert.equal((await emailSubscribers.listActiveSubscribers(undefined)).length, 0);

    await emailSubscribers.confirmSubscriber(undefined, {
      email: "owner@example.com",
      locale: "en",
    });
    assert.equal((await emailSubscribers.listActiveSubscribers(undefined)).length, 1);
    assert.equal(
      (await emailSubscribers.listActiveSubscribers(undefined, { locale: "de" })).length,
      0,
    );

    const firstClaim = await emailSubscribers.claimCampaignId(undefined, "camp-2026-12", {
      subject: "Hello",
    });
    const secondClaim = await emailSubscribers.claimCampaignId(undefined, "camp-2026-12", {
      subject: "Hello",
    });
    assert.equal(firstClaim, true);
    assert.equal(secondClaim, false);

    await emailSubscribers.unsubscribeEmail(undefined, { email: "owner@example.com" });
    assert.equal((await emailSubscribers.listActiveSubscribers(undefined)).length, 0);
  });
});
