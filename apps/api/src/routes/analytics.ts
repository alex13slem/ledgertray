import { corge } from "@corgelabs/corge";
import { getAnalyticsSummary, verifyAdminAnalyticsKey } from "../services/analytics";
import { isDeployedEnv } from "../services/demo-auth";

export const analyticsRoutes = {
  "analytics-summary": corge.define.route({
    mode: "rest",
    method: "GET",
    path: "/analytics/summary",
    auth: "public",
    description:
      "Return privacy-first aggregate funnel counters protected by ADMIN_ANALYTICS_KEY in deployed environments.",
    mcp: false,
    handler: async ({ c, corge: ctx }) => {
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

      const rawDays = c.req.query("days");
      const parsedDays = rawDays ? Number.parseInt(rawDays, 10) : 30;
      const summary = await getAnalyticsSummary(
        ctx,
        Number.isFinite(parsedDays) ? parsedDays : 30,
      );
      return { ok: true, ...summary };
    },
  }),
};
