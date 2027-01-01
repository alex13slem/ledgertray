import { corge } from "@corgelabs/corge";
import { analyticsRoutes } from "@routes/analytics";
import { authRoutes } from "@routes/auth";
import { automationRoutes } from "@routes/automations";
import { billingRoutes } from "@routes/billing";
import { connectionRoutes } from "@routes/connections";
import { demoRoutes } from "@routes/demo";
import { emailRoutes } from "@routes/emails";
import { exportRoutes } from "@routes/exports";
import { feedbackRoutes } from "@routes/feedback";
import { invoiceRoutes } from "@routes/invoices";
import { messagingRoutes } from "@routes/messaging";
import { realtimeRoutes } from "@routes/realtime";

export const routes = corge.define.routes({
  ...authRoutes,
  ...analyticsRoutes,
  ...invoiceRoutes,
  ...demoRoutes,
  ...emailRoutes,
  ...feedbackRoutes,
  ...connectionRoutes,
  ...billingRoutes,
  ...messagingRoutes,
  ...exportRoutes,
  ...automationRoutes,
  ...realtimeRoutes,
});
