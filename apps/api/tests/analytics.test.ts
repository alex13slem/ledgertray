import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  getAnalyticsSummary,
  getUtcDateKey,
  recordAnalyticsEvent,
  resetInMemoryAnalytics,
  verifyAdminAnalyticsKey,
  type AnalyticsMetricKey,
} from "../src/services/analytics";

describe("analytics service", () => {
  beforeEach(() => {
    resetInMemoryAnalytics();
  });

  it("enforces ADMIN_ANALYTICS_KEY correctly across local and deployed envs", () => {
    // Unset key: hidden (404) in prod, allowed in local dev
    assert.deepEqual(verifyAdminAnalyticsKey(undefined, undefined, true), {
      ok: false,
      status: 404,
    });
    assert.deepEqual(verifyAdminAnalyticsKey("anything", "   ", true), {
      ok: false,
      status: 404,
    });
    assert.deepEqual(verifyAdminAnalyticsKey(undefined, undefined, false), {
      ok: true,
    });

    // Configured key: exact match required regardless of env
    assert.deepEqual(verifyAdminAnalyticsKey(undefined, "super-secret-key", true), {
      ok: false,
      status: 403,
    });
    assert.deepEqual(verifyAdminAnalyticsKey("short", "super-secret-key", true), {
      ok: false,
      status: 403,
    });
    assert.deepEqual(verifyAdminAnalyticsKey("super-secret-kez", "super-secret-key", true), {
      ok: false,
      status: 403,
    });
    assert.deepEqual(verifyAdminAnalyticsKey("super-secret-key", "super-secret-key", true), {
      ok: true,
    });
    assert.deepEqual(verifyAdminAnalyticsKey(" super-secret-key ", "super-secret-key", false), {
      ok: true,
    });
  });

  it("aggregates multi-key events, buckets by UTC date, filters windows, and isolates demo", async () => {
    const now = new Date("2026-12-29T12:00:00Z");
    const today = getUtcDateKey(now);
    const fiveDaysAgo = "2026-12-24";
    const fortyDaysAgo = "2026-11-19";

    recordAnalyticsEvent(undefined, ["billing_checkout_started", "billing_checkout_pro_lifetime"], {
      dateKey: today,
    });
    recordAnalyticsEvent(undefined, "demo_checkout_started", { dateKey: today });
    recordAnalyticsEvent(undefined, "receipt_approved", { dateKey: fiveDaysAgo });
    recordAnalyticsEvent(undefined, "auth_signin", { dateKey: fortyDaysAgo });
    // Unknown runtime key must be ignored
    recordAnalyticsEvent(undefined, "evil_arbitrary_key" as AnalyticsMetricKey, {
      dateKey: today,
    });

    const week = await getAnalyticsSummary(undefined, 7, { now });
    assert.equal(week.rangeDays, 7);
    assert.deepEqual(week.rangeTotals, {
      receipt_approved: 1,
      billing_checkout_started: 1,
      billing_checkout_pro_lifetime: 1,
      demo_checkout_started: 1,
    });
    assert.equal(week.daily.length, 2);
    assert.equal(week.daily[0]?.date, fiveDaysAgo);
    assert.equal(week.daily[1]?.date, today);
    assert.equal(week.allTimeTotals.auth_signin, 1);

    const dayOnly = await getAnalyticsSummary(undefined, 1, { now });
    assert.equal(dayOnly.rangeDays, 1);
    assert.equal(dayOnly.rangeTotals.receipt_approved, undefined);
    assert.equal(dayOnly.rangeTotals.billing_checkout_pro_lifetime, 1);
    assert.equal(dayOnly.allTimeTotals.receipt_approved, 1);

    const full = await getAnalyticsSummary(undefined, 60, { now });
    assert.equal(full.rangeTotals.auth_signin, 1);
    assert.equal("evil_arbitrary_key" in full.allTimeTotals, false);
  });
});
