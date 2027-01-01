import { corge } from "@corgelabs/corge";
import { accountStore } from "../services/account-store";
import { recordAnalyticsEvent } from "../services/analytics";
import { getCallerMode, getCallerTenant } from "../services/demo-auth";
import { demoStore, getWorkspaceName } from "../services/demo-store";
import { getOcrStatus } from "../services/ocr-provider";
import { workspacePulse } from "../services/workspace-pulse";

export const demoRoutes = {
  "demo-reset": corge.define.route({
    mode: "rest",
    method: "POST",
    path: "/demo/reset",
    auth: "user",
    scopes: ["invoices:decide"],
    description:
      "Restore synthetic demo receipts and workspace settings for the active demo tenant.",
    mcp: false,
    handler: async ({ callerAuth, corge: ctx }) => {
      if (getCallerMode(callerAuth) !== "demo") {
        return ctx.errors.httpError(
          403,
          "Demo reset is only available inside the interactive demo workspace.",
          "DEMO_ONLY",
        );
      }
      const tenantId = getCallerTenant(callerAuth);
      demoStore.resetTenant(tenantId);
      accountStore.resetWorkspace(tenantId);
      await accountStore.flush(tenantId);
      workspacePulse.emit(ctx, {
        workspaceId: tenantId,
        eventType: "workspace.reset",
        source: "web",
      });
      recordAnalyticsEvent(ctx, "demo_reset");
      return {
        ok: true,
        tenantId,
        tenantName: getWorkspaceName(tenantId),
        ocrStatus: getOcrStatus(tenantId),
        invoices: demoStore.listByTenant(tenantId),
      };
    },
  }),
};
