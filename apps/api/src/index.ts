import { corge } from "@corgelabs/corge";
import { billingPlans, billingProducts } from "@config/billing";
import { collections } from "@config/collections";
import { routes } from "@config/routes";
import { bindAccountFirestore } from "./services/account-firestore";
import { bindAnalyticsFirestore } from "./services/analytics";
import { bindEmailFirestore } from "./services/email-subscribers";
import { isDeployedEnv } from "./services/demo-auth";
import { getAppLocaleUrl, getWebBaseUrl } from "./services/google-oauth";
import { ledgertrayAuthResolver } from "./services/session-auth";

const extraOrigins = (process.env.WEB_ORIGIN ?? "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

const webBase = getWebBaseUrl();
const devOrigins = isDeployedEnv()
  ? []
  : [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://app.localhost:3000",
    ];

const resolvedGcpProject = (
  process.env.GCP_PROJECT ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  process.env.CORGE_PROJECT_ID ||
  ""
).trim();
const resolvedFirestoreDb = process.env.CORGE_FIRESTORE_DB?.trim();
const resolvedServiceAccount = process.env.GCP_SERVICE_ACCOUNT?.trim();

corge.define.config({
  codeMode: { enabled: false },
  ...(resolvedGcpProject ? { gcpProject: resolvedGcpProject } : {}),
  region: process.env.GCP_REGION?.trim() || "europe-west1",
  ...(resolvedFirestoreDb
    ? { firestoreDbs: { prod: resolvedFirestoreDb, dev: resolvedFirestoreDb } }
    : {}),
  ...(resolvedServiceAccount ? { serviceAccount: resolvedServiceAccount } : {}),
  ...(process.env.CORGE_USE_CLOUD_TASKS !== "true"
    ? { tasks: { inMemory: true, useCloudTasks: false } }
    : {}),
  auth: {
    allowedOrigins: [
      ...devOrigins,
      "https://ledgertray.com",
      "https://app.ledgertray.com",
      ...extraOrigins,
    ],
  },
  payments: {
    enabled: true,
    provider: "paddle",
    defaultPlanId: "free",
    defaultCurrency: "usd",
    urls: {
      successUrl: getAppLocaleUrl("en", "billing=success"),
      cancelUrl: `${webBase}/en/pricing?billing=cancel`,
      returnUrl: getAppLocaleUrl("en"),
    },
  },
});

const DISABLED_BUILTIN_ROUTE = {
  auth: "admin" as const,
  authResolver: false as const,
  mcp: false as const,
};

const corgeRouteOverrides = corge.define.routeOverrides({
  "auth.dpop.nonce": DISABLED_BUILTIN_ROUTE,
  "auth.jwks": DISABLED_BUILTIN_ROUTE,
  "auth.oauth-protected-resource": DISABLED_BUILTIN_ROUTE,
  "auth.custom-token": DISABLED_BUILTIN_ROUTE,
  "auth.session.create": DISABLED_BUILTIN_ROUTE,
  "auth.session.get": DISABLED_BUILTIN_ROUTE,
  "auth.refresh": DISABLED_BUILTIN_ROUTE,
  "auth.sign-up.email": DISABLED_BUILTIN_ROUTE,
  "auth.sign-in.email": DISABLED_BUILTIN_ROUTE,
  "auth.sign-in.social": DISABLED_BUILTIN_ROUTE,
  "auth.social.link": DISABLED_BUILTIN_ROUTE,
  "auth.step-up.ticket": DISABLED_BUILTIN_ROUTE,
  "auth.backchannel-logout": DISABLED_BUILTIN_ROUTE,
  "auth.email.send-verification": DISABLED_BUILTIN_ROUTE,
  "auth.email.verify": DISABLED_BUILTIN_ROUTE,
  "auth.password.forgot": DISABLED_BUILTIN_ROUTE,
  "auth.password.reset": DISABLED_BUILTIN_ROUTE,
  "auth.recovery-email.set": DISABLED_BUILTIN_ROUTE,
  "auth.recovery-email.verify": DISABLED_BUILTIN_ROUTE,
  "auth.account-recovery.initiate": DISABLED_BUILTIN_ROUTE,
  "auth.account-recovery.complete": DISABLED_BUILTIN_ROUTE,
  "auth.users.list": DISABLED_BUILTIN_ROUTE,
  "auth.users.block": DISABLED_BUILTIN_ROUTE,
  "auth.users.delete": DISABLED_BUILTIN_ROUTE,
  "auth.sign-out": DISABLED_BUILTIN_ROUTE,
  "files.upload": DISABLED_BUILTIN_ROUTE,
  "files.list": DISABLED_BUILTIN_ROUTE,
  "files.get": DISABLED_BUILTIN_ROUTE,
  "files.delete": DISABLED_BUILTIN_ROUTE,
  "chat.list": DISABLED_BUILTIN_ROUTE,
  "chat.get": DISABLED_BUILTIN_ROUTE,
  "chat.messages": DISABLED_BUILTIN_ROUTE,
  "chat.save": DISABLED_BUILTIN_ROUTE,
  "chat.delete": DISABLED_BUILTIN_ROUTE,
  "chat.stream": DISABLED_BUILTIN_ROUTE,
  "chat.cancel": DISABLED_BUILTIN_ROUTE,
  "openai.models": DISABLED_BUILTIN_ROUTE,
  "openai.completions": DISABLED_BUILTIN_ROUTE,
  "attachments.scan": DISABLED_BUILTIN_ROUTE,
  "attachments.process": DISABLED_BUILTIN_ROUTE,
  "routes.list": DISABLED_BUILTIN_ROUTE,
  "emails.send": DISABLED_BUILTIN_ROUTE,
  "emails.batch": DISABLED_BUILTIN_ROUTE,
  "emails.logs": DISABLED_BUILTIN_ROUTE,
  "emails.webhook": DISABLED_BUILTIN_ROUTE,
  "payments.checkout": DISABLED_BUILTIN_ROUTE,
  "payments.paymentLink": DISABLED_BUILTIN_ROUTE,
  "payments.invoice": DISABLED_BUILTIN_ROUTE,
  "payments.charge": DISABLED_BUILTIN_ROUTE,
  "payments.subscribe": DISABLED_BUILTIN_ROUTE,
  "payments.changeTier": DISABLED_BUILTIN_ROUTE,
  "payments.cancelSubscription": DISABLED_BUILTIN_ROUTE,
  "payments.status": DISABLED_BUILTIN_ROUTE,
  "payments.webhook": DISABLED_BUILTIN_ROUTE,
  "cloud.tasks.schedule": DISABLED_BUILTIN_ROUTE,
  "cloud.tasks.list": DISABLED_BUILTIN_ROUTE,
  "cloud.tasks.status": DISABLED_BUILTIN_ROUTE,
  "cloud.tasks.cancel": DISABLED_BUILTIN_ROUTE,
  "cloud.push.send": DISABLED_BUILTIN_ROUTE,
  "code.search": DISABLED_BUILTIN_ROUTE,
  "code.execute": DISABLED_BUILTIN_ROUTE,
});

bindAccountFirestore(corge);
bindAnalyticsFirestore(corge);
bindEmailFirestore(corge);

export const { app, devApp, functions } = corge.createApp({
  corgeRouteOverrides,
  collections,
  plans: billingPlans,
  products: billingProducts,
  routes,
  authResolver: ledgertrayAuthResolver,
});
