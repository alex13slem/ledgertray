import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import {
  DEMO_TENANTS,
  isEphemeralDemoWorkspaceId,
  type AppLocale,
  type ByokAiProvider,
  type CountryCode,
  type CurrencyCode,
  type EmailNotificationPreferences,
  type PlanId,
} from "@ledgertray/shared";
import {
  getDefaultCountryForLocale,
  getDefaultCurrencyForCountry,
} from "../config/tax-profiles";
import { isDeployedEnv } from "./demo-auth";

export type { ByokAiProvider };

export type WebhookEventType =
  | "receipt.received"
  | "receipt.approved"
  | "receipt.returned";

export const WEBHOOK_EVENT_TYPES: readonly WebhookEventType[] = [
  "receipt.received",
  "receipt.approved",
  "receipt.returned",
];

export type McpTokenScope = "read" | "read_write";

export interface WebhookDeliveryRecord {
  id: string;
  event: WebhookEventType | "webhook.test";
  status: "delivered" | "failed";
  httpStatus?: number;
  error?: string;
  attemptCount: number;
  deliveredAt: string;
}

export interface WebhookConfigRecord {
  enabled: boolean;
  url: string;
  events: WebhookEventType[];
  encryptedSecret: string;
  secretMask: string;
  deliveries: WebhookDeliveryRecord[];
  updatedAt: string;
}

export interface McpTokenRecord {
  id: string;
  name: string;
  tokenHash: string;
  tokenPrefix: string;
  scope: McpTokenScope;
  createdAt: string;
  lastUsedAt?: string;
}

export interface WorkspaceProfile {
  email?: string;
  name?: string;
  picture?: string;
  businessName: string;
  businessTaxId?: string;
  countryCode: CountryCode;
  vatRegistered: boolean;
  defaultCurrency: CurrencyCode;
  locale: AppLocale;
  planId: PlanId;
  billingProvider?: "paddle";
  paddleCustomerId?: string;
  cancelAtPeriodEnd?: boolean;
  cancelEmailSentAt?: string;
  proLifetime?: boolean;
  proActivatedEmailSentAt?: string;
  telegramChatId?: string;
  telegramUsername?: string;
  whatsappPhone?: string;
  inboundEmailToken?: string;
  emailNotifications?: EmailNotificationPreferences;
  welcomeEmailSentAt?: string;
  updatedAt: string;
}

export interface PendingLinkCode {
  code: string;
  workspaceId: string;
  expiresAtMs: number;
}

export interface AiConnectionRecord {
  provider: ByokAiProvider;
  model: string;
  encryptedApiKey: string;
  keyMask: string;
  verifiedAt: string;
}

export interface GoogleConnectionRecord {
  email: string;
  encryptedAccessToken: string;
  encryptedRefreshToken: string;
  expiresAtMs: number;
  scopes: string[];
  rootFolderId: string;
  rootFolderUrl: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  sheetStyleVersion?: number;
  connectedAt: string;
}

export interface WorkspaceState {
  profile: WorkspaceProfile;
  ai?: AiConnectionRecord;
  google?: GoogleConnectionRecord;
  importedEmailMessageIds?: string[];
  webhook?: WebhookConfigRecord;
  mcpTokens?: McpTokenRecord[];
}

export interface PersistedState {
  workspaces: Record<string, WorkspaceState>;
  linkCodes: PendingLinkCode[];
}

export interface PublicConnectionsStatus {
  ai: {
    connected: boolean;
    provider?: ByokAiProvider;
    model?: string;
    keyMask?: string;
    verifiedAt?: string;
  };
  google: {
    oauthConfigured: boolean;
    connected: boolean;
    email?: string;
    rootFolderUrl?: string;
    spreadsheetUrl?: string;
    connectedAt?: string;
  };
}

export interface PublicWebhookStatus {
  enabled: boolean;
  url: string;
  events: WebhookEventType[];
  secretMask: string;
  deliveries: WebhookDeliveryRecord[];
  updatedAt?: string;
}

export interface PublicMcpToken {
  id: string;
  name: string;
  tokenPrefix: string;
  scope: McpTokenScope;
  createdAt: string;
  lastUsedAt?: string;
}

const deriveVaultKey = (): Buffer => {
  const envKey = process.env.APP_ENCRYPTION_KEY?.trim();
  if (!envKey && isDeployedEnv()) {
    throw new Error("APP_ENCRYPTION_KEY is required in production.");
  }
  const raw = envKey || "ledgertray-local-dev-vault-key";
  return createHash("sha256").update(`lt-vault-v1:${raw}`).digest();
};

export const encryptSecret = (plaintext: string): string => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveVaultKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${encrypted.toString("base64url")}`;
};

export const decryptSecret = (payload: string): string => {
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted secret format");
  const [ivB64, tagB64, dataB64] = parts as [string, string, string];
  const decipher = createDecipheriv(
    "aes-256-gcm",
    deriveVaultKey(),
    Buffer.from(ivB64, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]).toString("utf8");
};

export const maskSecret = (raw: string): string => {
  const trimmed = raw.trim();
  if (trimmed.length <= 8) return "****";
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
};

export const hashToken = (rawToken: string): string =>
  createHash("sha256").update(rawToken).digest("hex");

export const hashesEqual = (hexA: string, hexB: string): boolean => {
  if (!/^[a-f0-9]{64}$/i.test(hexA) || !/^[a-f0-9]{64}$/i.test(hexB)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(hexA, "hex"), Buffer.from(hexB, "hex"));
};

const INBOUND_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export const generateInboundEmailToken = (length = 12): string => {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += INBOUND_ALPHABET[bytes[i]! % INBOUND_ALPHABET.length];
  }
  return out;
};

export const generateWebhookSecret = (): string =>
  `whsec_${randomBytes(24).toString("base64url")}`;

export const generateMcpBearerToken = (): string =>
  `lt_mcp_${randomBytes(24).toString("base64url")}`;

export const defaultProfileForWorkspace = (
  workspaceId: string,
  locale: AppLocale = "en",
): WorkspaceProfile => {
  const isNorthstarLike =
    workspaceId === DEMO_TENANTS.northstar ||
    isEphemeralDemoWorkspaceId(workspaceId);
  const countryCode = isNorthstarLike
    ? "IL"
    : workspaceId === DEMO_TENANTS.harbor
      ? "DE"
      : getDefaultCountryForLocale(locale);
  const businessName = isNorthstarLike
    ? "Lina Studio"
    : workspaceId === DEMO_TENANTS.harbor
      ? "Studio Mitte GmbH"
      : "My Workspace";
  return {
    businessName,
    countryCode,
    vatRegistered: true,
    defaultCurrency: getDefaultCurrencyForCountry(countryCode),
    locale,
    planId: "free",
    updatedAt: new Date().toISOString(),
  };
};
