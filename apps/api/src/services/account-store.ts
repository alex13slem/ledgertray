import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { LRUCache } from "lru-cache";
import type { corge } from "@corgelabs/corge";
import type { AppLocale } from "../config/tax-profiles";
import {
  DEFAULT_EMAIL_PREFERENCES,
  isDemoWorkspaceId,
  isEphemeralDemoWorkspaceId,
  type EmailNotificationPreferences,
} from "@ledgertray/shared";
import { accountFirestore, type WorkspaceSection } from "./account-firestore";
import {
  decryptSecret,
  defaultProfileForWorkspace,
  encryptSecret,
  generateInboundEmailToken,
  generateMcpBearerToken,
  generateWebhookSecret,
  hashesEqual,
  hashToken,
  maskSecret,
  WEBHOOK_EVENT_TYPES,
  type AiConnectionRecord,
  type ByokAiProvider,
  type GoogleConnectionRecord,
  type McpTokenRecord,
  type McpTokenScope,
  type PendingLinkCode,
  type PersistedState,
  type PublicConnectionsStatus,
  type PublicMcpToken,
  type PublicWebhookStatus,
  type WebhookConfigRecord,
  type WebhookDeliveryRecord,
  type WebhookEventType,
  type WorkspaceProfile,
  type WorkspaceState,
} from "./account-types";

export {
  decryptSecret,
  encryptSecret,
  maskSecret,
  WEBHOOK_EVENT_TYPES,
  type ByokAiProvider,
  type McpTokenScope,
  type PublicConnectionsStatus,
  type PublicMcpToken,
  type PublicWebhookStatus,
  type WebhookDeliveryRecord,
  type WebhookEventType,
  type WorkspaceProfile,
};

const STATE_FILE = join(process.cwd(), ".corge", "ledgertray-state.json");
const LINK_CODE_TTL_MS = 15 * 60 * 1000;
const LINK_RATE_LIMIT_MAX = 5;
const LINK_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_EMAIL_IDS = 500;
const MAX_WEBHOOK_DELIVERIES = 5;
export const MAX_MCP_TOKENS = 5;

const HYDRATE_TTL_MS = 10_000;
const MAX_CACHED_WORKSPACES = 500;
const MAX_EPHEMERAL_DEMO_WORKSPACES = 250;
const EPHEMERAL_DEMO_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_LINK_CODES = 500;

const shouldPersistToDisk = (): boolean =>
  !process.env.NODE_TEST_CONTEXT &&
  process.env.LEDGERTRAY_EPHEMERAL_VAULT !== "true" &&
  !accountFirestore.isEnabled();

let state: PersistedState = { workspaces: {}, linkCodes: [] };
let loadedFromDisk = false;
const hydratedWorkspaces = new LRUCache<string, true>({
  max: MAX_CACHED_WORKSPACES,
  ttl: HYDRATE_TTL_MS,
});
const ephemeralWorkspaces = new LRUCache<string, WorkspaceState>({
  max: MAX_EPHEMERAL_DEMO_WORKSPACES,
  ttl: EPHEMERAL_DEMO_TTL_MS,
});
const linkFailures = new LRUCache<string, number[]>({
  max: 500,
  ttl: LINK_RATE_LIMIT_WINDOW_MS,
});
const demoLinkCodes = new LRUCache<string, PendingLinkCode>({
  max: 100,
  ttl: LINK_CODE_TTL_MS,
});

const pruneWorkspaceCache = (): void => {
  if (!accountFirestore.isEnabled()) return;
  const keys = Object.keys(state.workspaces);
  if (keys.length <= MAX_CACHED_WORKSPACES) return;
  const overflow = keys.length - MAX_CACHED_WORKSPACES;
  for (let i = 0; i < overflow; i += 1) {
    const k = keys[i]!;
    delete state.workspaces[k];
    hydratedWorkspaces.delete(k);
  }
};

const ensureLoaded = (): void => {
  if (loadedFromDisk) return;
  loadedFromDisk = true;
  if (!shouldPersistToDisk() || !existsSync(STATE_FILE)) return;
  try {
    const parsed = JSON.parse(readFileSync(STATE_FILE, "utf8")) as PersistedState;
    if (parsed && typeof parsed === "object") {
      state = {
        workspaces: parsed.workspaces ?? {},
        linkCodes: Array.isArray(parsed.linkCodes) ? parsed.linkCodes : [],
      };
    }
  } catch (err) {
    const backupPath = `${STATE_FILE}.corrupt-${Date.now()}`;
    try {
      copyFileSync(STATE_FILE, backupPath);
    } catch {
      // ignore backup failure
    }
    console.error(`[account-store] Failed to parse state file; backed up to ${backupPath}`, err);
    state = { workspaces: {}, linkCodes: [] };
  }
};

const persistDisk = (): void => {
  if (!shouldPersistToDisk()) return;
  try {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    const tmpFile = `${STATE_FILE}.${process.pid}.${Date.now()}.${randomUUID()}.tmp`;
    writeFileSync(tmpFile, JSON.stringify(state, null, 2), { encoding: "utf8", mode: 0o600 });
    renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error("[account-store] Failed to persist state file", err);
  }
};

const persistSection = <K extends WorkspaceSection>(
  workspaceId: string,
  section: K,
): void => {
  if (isEphemeralDemoWorkspaceId(workspaceId)) return;
  persistDisk();
  if (isDemoWorkspaceId(workspaceId)) return;
  const ws = state.workspaces[workspaceId];
  if (!ws) return;
  const value = ws[section];
  accountFirestore.patchWorkspaceSection(
    workspaceId,
    section,
    value === undefined ? null : value,
  );
};

const persist = (): void => {
  persistDisk();
};

function* allWorkspaces(): Iterable<[string, WorkspaceState]> {
  ensureLoaded();
  yield* Object.entries(state.workspaces);
  yield* ephemeralWorkspaces.entries();
}

const ensureWorkspace = (workspaceId: string, locale?: AppLocale): WorkspaceState => {
  if (isEphemeralDemoWorkspaceId(workspaceId)) {
    let ws = ephemeralWorkspaces.get(workspaceId);
    if (!ws) {
      ws = { profile: defaultProfileForWorkspace(workspaceId, locale) };
      ephemeralWorkspaces.set(workspaceId, ws);
    }
    return ws;
  }
  ensureLoaded();
  if (!state.workspaces[workspaceId]) {
    state.workspaces[workspaceId] = {
      profile: defaultProfileForWorkspace(workspaceId, locale),
    };
    pruneWorkspaceCache();
  }
  return state.workspaces[workspaceId]!;
};

const peekWorkspace = (workspaceId: string): WorkspaceState | undefined => {
  if (isEphemeralDemoWorkspaceId(workspaceId)) {
    return ephemeralWorkspaces.get(workspaceId);
  }
  ensureLoaded();
  return state.workspaces[workspaceId];
};

const toPublicMcpToken = (rec: McpTokenRecord): PublicMcpToken => ({
  id: rec.id,
  name: rec.name,
  tokenPrefix: rec.tokenPrefix,
  scope: rec.scope,
  createdAt: rec.createdAt,
  ...(rec.lastUsedAt ? { lastUsedAt: rec.lastUsedAt } : {}),
});

export const accountStore = {
  async hydrateWorkspace(
    workspaceId: string,
    ctx?: typeof corge,
    options?: { force?: boolean },
  ): Promise<void> {
    if (!accountFirestore.isEnabled() || isDemoWorkspaceId(workspaceId)) return;
    if (!options?.force && hydratedWorkspaces.has(workspaceId)) return;
    const remote = await accountFirestore.loadWorkspace(workspaceId, ctx);
    hydratedWorkspaces.set(workspaceId, true);
    if (remote) {
      ensureLoaded();
      state.workspaces[workspaceId] = remote;
      pruneWorkspaceCache();
    }
  },

  async flush(workspaceId?: string): Promise<void> {
    if (!accountFirestore.isEnabled()) return;
    if (workspaceId && isDemoWorkspaceId(workspaceId)) return;
    if (workspaceId) {
      await accountFirestore.flushWorkspace(workspaceId);
    } else {
      await accountFirestore.flushAll();
    }
  },

  getProfile(workspaceId: string, locale?: AppLocale): WorkspaceProfile {
    const existing = peekWorkspace(workspaceId);
    return structuredClone(
      existing ? existing.profile : defaultProfileForWorkspace(workspaceId, locale),
    );
  },

  updateProfile(
    workspaceId: string,
    patch: Partial<Omit<WorkspaceProfile, "updatedAt">>,
  ): WorkspaceProfile {
    const ws = ensureWorkspace(workspaceId);
    const nextProfile: WorkspaceProfile = {
      ...ws.profile,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const mutable = nextProfile as unknown as Record<string, unknown>;
    for (const key of Object.keys(mutable)) {
      if (mutable[key] === undefined) {
        delete mutable[key];
      }
    }
    ws.profile = nextProfile;
    persistSection(workspaceId, "profile");
    return structuredClone(ws.profile);
  },

  getEmailPreferences(workspaceId: string): EmailNotificationPreferences {
    const profile = this.getProfile(workspaceId);
    const prefs = profile.emailNotifications;
    return {
      productAlerts: prefs?.productAlerts ?? DEFAULT_EMAIL_PREFERENCES.productAlerts,
      monthlyReminders: prefs?.monthlyReminders ?? DEFAULT_EMAIL_PREFERENCES.monthlyReminders,
      marketingOptIn: prefs?.marketingOptIn ?? DEFAULT_EMAIL_PREFERENCES.marketingOptIn,
      ...(prefs?.marketingOptInAt ? { marketingOptInAt: prefs.marketingOptInAt } : {}),
      ...(prefs?.marketingOptInSource
        ? { marketingOptInSource: prefs.marketingOptInSource }
        : {}),
      ...(prefs?.unsubscribedAt ? { unsubscribedAt: prefs.unsubscribedAt } : {}),
    };
  },

  updateEmailPreferences(
    workspaceId: string,
    patch: Partial<Pick<EmailNotificationPreferences, "productAlerts" | "monthlyReminders" | "marketingOptIn">> & {
      source?: "settings" | "newsletter_double_opt_in";
    },
  ): EmailNotificationPreferences {
    const current = this.getEmailPreferences(workspaceId);
    const now = new Date().toISOString();
    const nextOptIn =
      typeof patch.marketingOptIn === "boolean"
        ? patch.marketingOptIn
        : current.marketingOptIn;
    const nextPrefs: EmailNotificationPreferences = {
      productAlerts:
        typeof patch.productAlerts === "boolean"
          ? patch.productAlerts
          : current.productAlerts,
      monthlyReminders:
        typeof patch.monthlyReminders === "boolean"
          ? patch.monthlyReminders
          : current.monthlyReminders,
      marketingOptIn: nextOptIn,
      ...(nextOptIn
        ? {
            marketingOptInAt: current.marketingOptInAt ?? now,
            marketingOptInSource:
              patch.source ?? current.marketingOptInSource ?? "settings",
          }
        : current.marketingOptIn || patch.marketingOptIn === false
          ? { unsubscribedAt: now }
          : {}),
    };
    this.updateProfile(workspaceId, { emailNotifications: nextPrefs });
    return nextPrefs;
  },

  getOrCreateInboundEmailToken(workspaceId: string): string {
    const ws = ensureWorkspace(workspaceId);
    if (ws.profile.inboundEmailToken) return ws.profile.inboundEmailToken;
    let token = generateInboundEmailToken();
    while (this.findWorkspaceByInboundEmailToken(token)) {
      token = generateInboundEmailToken();
    }
    ws.profile.inboundEmailToken = token;
    ws.profile.updatedAt = new Date().toISOString();
    persistSection(workspaceId, "profile");
    if (!isDemoWorkspaceId(workspaceId)) {
      accountFirestore.setInboundTokenIndex(token, workspaceId);
    }
    return token;
  },

  rotateInboundEmailToken(workspaceId: string): string {
    const ws = ensureWorkspace(workspaceId);
    const oldToken = ws.profile.inboundEmailToken;
    let next = generateInboundEmailToken();
    while (next === oldToken || this.findWorkspaceByInboundEmailToken(next)) {
      next = generateInboundEmailToken();
    }
    ws.profile.inboundEmailToken = next;
    ws.profile.updatedAt = new Date().toISOString();
    persistSection(workspaceId, "profile");
    if (!isDemoWorkspaceId(workspaceId)) {
      if (oldToken) accountFirestore.deleteInboundTokenIndex(oldToken, workspaceId);
      accountFirestore.setInboundTokenIndex(next, workspaceId);
    }
    return next;
  },

  findWorkspaceByInboundEmailToken(token: string): string | null {
    const norm = token.trim().toLowerCase();
    if (!norm) return null;
    for (const [id, ws] of allWorkspaces()) {
      if (ws.profile.inboundEmailToken?.toLowerCase() === norm) return id;
    }
    return null;
  },

  async findWorkspaceByInboundEmailTokenAsync(
    token: string,
    ctx?: typeof corge,
  ): Promise<string | null> {
    if (accountFirestore.isEnabled()) {
      const remoteWs = await accountFirestore.lookupInboundToken(token, ctx);
      if (remoteWs) {
        await this.hydrateWorkspace(remoteWs, ctx, { force: true });
        return remoteWs;
      }
      const localWs = this.findWorkspaceByInboundEmailToken(token);
      return localWs && isDemoWorkspaceId(localWs) ? localWs : null;
    }
    return this.findWorkspaceByInboundEmailToken(token);
  },

  getImportedEmailMessageIds(workspaceId: string): string[] {
    return [...(peekWorkspace(workspaceId)?.importedEmailMessageIds ?? [])];
  },

  addImportedEmailMessageId(workspaceId: string, messageId: string): void {
    const ws = ensureWorkspace(workspaceId);
    const list = ws.importedEmailMessageIds ?? [];
    if (!list.includes(messageId)) {
      ws.importedEmailMessageIds = [messageId, ...list].slice(0, MAX_EMAIL_IDS);
      persistSection(workspaceId, "importedEmailMessageIds");
    }
  },

  issueLinkCode(workspaceId: string): PendingLinkCode {
    const now = Date.now();
    const entry: PendingLinkCode = {
      code: `LT-${randomBytes(16).toString("base64url")}`,
      workspaceId,
      expiresAtMs: now + LINK_CODE_TTL_MS,
    };
    if (isDemoWorkspaceId(workspaceId)) {
      for (const [key, existing] of demoLinkCodes.entries()) {
        if (existing.workspaceId === workspaceId || existing.expiresAtMs <= now) {
          demoLinkCodes.delete(key);
        }
      }
      demoLinkCodes.set(entry.code, entry);
      return entry;
    }
    ensureLoaded();
    state.linkCodes = state.linkCodes.filter(
      (c) => c.expiresAtMs > now && c.workspaceId !== workspaceId,
    );
    state.linkCodes.push(entry);
    if (state.linkCodes.length > MAX_LINK_CODES) {
      state.linkCodes = state.linkCodes.slice(-MAX_LINK_CODES);
    }
    persist();
    accountFirestore.writeLinkCode(entry);
    return entry;
  },

  consumeLinkCode(rawCode: string): string | null {
    ensureLoaded();
    const candidateBuf = Buffer.from(rawCode.trim());
    const now = Date.now();
    let matchIdx = -1;
    for (let i = 0; i < state.linkCodes.length; i += 1) {
      const entry = state.linkCodes[i]!;
      if (entry.expiresAtMs <= now) continue;
      const entryBuf = Buffer.from(entry.code);
      if (entryBuf.length === candidateBuf.length && timingSafeEqual(entryBuf, candidateBuf)) {
        matchIdx = i;
      }
    }
    if (matchIdx !== -1) {
      const found = state.linkCodes[matchIdx]!;
      state.linkCodes.splice(matchIdx, 1);
      persist();
      return found.workspaceId;
    }
    let matchedDemo: PendingLinkCode | undefined;
    for (const entry of demoLinkCodes.values()) {
      if (entry.expiresAtMs <= now) continue;
      const entryBuf = Buffer.from(entry.code);
      if (entryBuf.length === candidateBuf.length && timingSafeEqual(entryBuf, candidateBuf)) {
        matchedDemo = entry;
      }
    }
    if (!matchedDemo) return null;
    demoLinkCodes.delete(matchedDemo.code);
    return matchedDemo.workspaceId;
  },

  async consumeLinkCodeAsync(rawCode: string, ctx?: typeof corge): Promise<string | null> {
    if (accountFirestore.isEnabled()) {
      const localWs = this.consumeLinkCode(rawCode);
      if (localWs && isDemoWorkspaceId(localWs)) return localWs;
      const remoteWs = await accountFirestore.consumeLinkCode(rawCode.trim(), ctx);
      if (!remoteWs) return null;
      await this.hydrateWorkspace(remoteWs, ctx, { force: true });
      return remoteWs;
    }
    return this.consumeLinkCode(rawCode);
  },

  isLinkRateLimited(senderKey: string): boolean {
    const cutoff = Date.now() - LINK_RATE_LIMIT_WINDOW_MS;
    const recent = (linkFailures.get(senderKey) ?? []).filter((ts) => ts > cutoff);
    if (recent.length === 0) {
      linkFailures.delete(senderKey);
      return false;
    }
    linkFailures.set(senderKey, recent);
    return recent.length >= LINK_RATE_LIMIT_MAX;
  },

  recordFailedLinkAttempt(senderKey: string): number {
    const now = Date.now();
    const cutoff = now - LINK_RATE_LIMIT_WINDOW_MS;
    const recent = (linkFailures.get(senderKey) ?? []).filter((ts) => ts > cutoff);
    recent.push(now);
    linkFailures.set(senderKey, recent);
    return recent.length;
  },

  clearLinkRateLimit(senderKey: string): void {
    linkFailures.delete(senderKey);
  },

  linkTelegramChat(
    workspaceId: string,
    chatId: string,
    username: string,
  ): { previousChatId?: string } {
    for (const [id, ws] of allWorkspaces()) {
      if (id !== workspaceId && ws.profile.telegramChatId === chatId) {
        delete ws.profile.telegramChatId;
        delete ws.profile.telegramUsername;
        ws.profile.updatedAt = new Date().toISOString();
        if (!isDemoWorkspaceId(id)) {
          accountFirestore.patchWorkspaceSection(id, "profile", ws.profile);
        }
      }
    }
    const target = ensureWorkspace(workspaceId);
    const previousChatId = target.profile.telegramChatId;
    if (!isDemoWorkspaceId(workspaceId) && previousChatId && previousChatId !== chatId) {
      accountFirestore.deleteBotBindingIfOwned("telegram", previousChatId, workspaceId);
    }
    target.profile.telegramChatId = chatId;
    target.profile.telegramUsername = username;
    target.profile.updatedAt = new Date().toISOString();
    persistSection(workspaceId, "profile");
    if (!isDemoWorkspaceId(workspaceId)) {
      accountFirestore.setBotBinding("telegram", chatId, workspaceId);
    }
    return { previousChatId };
  },

  linkWhatsappPhone(
    workspaceId: string,
    phone: string,
  ): { previousPhone?: string } {
    const digits = phone.replace(/\D+/g, "");
    if (!digits) return {};
    for (const [id, ws] of allWorkspaces()) {
      if (id !== workspaceId && ws.profile.whatsappPhone?.replace(/\D+/g, "") === digits) {
        delete ws.profile.whatsappPhone;
        ws.profile.updatedAt = new Date().toISOString();
        if (!isDemoWorkspaceId(id)) {
          accountFirestore.patchWorkspaceSection(id, "profile", ws.profile);
        }
      }
    }
    const target = ensureWorkspace(workspaceId);
    const previousPhone = target.profile.whatsappPhone;
    const prevDigits = previousPhone?.replace(/\D+/g, "");
    if (!isDemoWorkspaceId(workspaceId) && prevDigits && prevDigits !== digits) {
      accountFirestore.deleteBotBindingIfOwned("whatsapp", prevDigits, workspaceId);
    }
    target.profile.whatsappPhone = phone;
    target.profile.updatedAt = new Date().toISOString();
    persistSection(workspaceId, "profile");
    if (!isDemoWorkspaceId(workspaceId)) {
      accountFirestore.setBotBinding("whatsapp", digits, workspaceId);
    }
    return { previousPhone };
  },

  unlinkTelegramChat(workspaceId: string): void {
    const ws = ensureWorkspace(workspaceId);
    if (!isDemoWorkspaceId(workspaceId) && ws.profile.telegramChatId) {
      accountFirestore.deleteBotBindingIfOwned("telegram", ws.profile.telegramChatId, workspaceId);
    }
    delete ws.profile.telegramChatId;
    delete ws.profile.telegramUsername;
    ws.profile.updatedAt = new Date().toISOString();
    persistSection(workspaceId, "profile");
  },

  unlinkWhatsappPhone(workspaceId: string): void {
    const ws = ensureWorkspace(workspaceId);
    const digits = ws.profile.whatsappPhone?.replace(/\D+/g, "");
    if (!isDemoWorkspaceId(workspaceId) && digits) {
      accountFirestore.deleteBotBindingIfOwned("whatsapp", digits, workspaceId);
    }
    delete ws.profile.whatsappPhone;
    ws.profile.updatedAt = new Date().toISOString();
    persistSection(workspaceId, "profile");
  },

  findWorkspaceByTelegramChat(chatId: string): string | null {
    for (const [id, ws] of allWorkspaces()) {
      if (ws.profile.telegramChatId === chatId) return id;
    }
    return null;
  },

  async findWorkspaceByTelegramChatAsync(
    chatId: string,
    ctx?: typeof corge,
  ): Promise<string | null> {
    if (accountFirestore.isEnabled()) {
      const remoteWs = await accountFirestore.lookupBotBinding("telegram", chatId, ctx);
      if (remoteWs) {
        await this.hydrateWorkspace(remoteWs, ctx, { force: true });
        if (this.getProfile(remoteWs).telegramChatId !== chatId) {
          accountFirestore.deleteBotBindingIfOwned("telegram", chatId, remoteWs, ctx);
          await this.flush(remoteWs);
          return null;
        }
        return remoteWs;
      }
      const localWs = this.findWorkspaceByTelegramChat(chatId);
      return localWs && isDemoWorkspaceId(localWs) ? localWs : null;
    }
    return this.findWorkspaceByTelegramChat(chatId);
  },

  findWorkspaceByWhatsappPhone(phone: string): string | null {
    const digits = phone.replace(/\D+/g, "");
    if (!digits) return null;
    for (const [id, ws] of allWorkspaces()) {
      if (ws.profile.whatsappPhone?.replace(/\D+/g, "") === digits) return id;
    }
    return null;
  },

  async findWorkspaceByWhatsappPhoneAsync(
    phone: string,
    ctx?: typeof corge,
  ): Promise<string | null> {
    if (accountFirestore.isEnabled()) {
      const digits = phone.replace(/\D+/g, "");
      if (!digits) return null;
      const remoteWs = await accountFirestore.lookupBotBinding("whatsapp", digits, ctx);
      if (remoteWs) {
        await this.hydrateWorkspace(remoteWs, ctx, { force: true });
        if (this.getProfile(remoteWs).whatsappPhone?.replace(/\D+/g, "") !== digits) {
          accountFirestore.deleteBotBindingIfOwned("whatsapp", digits, remoteWs, ctx);
          await this.flush(remoteWs);
          return null;
        }
        return remoteWs;
      }
      const localWs = this.findWorkspaceByWhatsappPhone(phone);
      return localWs && isDemoWorkspaceId(localWs) ? localWs : null;
    }
    return this.findWorkspaceByWhatsappPhone(phone);
  },

  getAi(workspaceId: string): AiConnectionRecord | undefined {
    return peekWorkspace(workspaceId)?.ai;
  },

  getDecryptedAiKey(workspaceId: string): string | null {
    const rec = peekWorkspace(workspaceId)?.ai;
    if (!rec) return null;
    try {
      return decryptSecret(rec.encryptedApiKey);
    } catch {
      return null;
    }
  },

  setAi(
    workspaceId: string,
    input: { provider: ByokAiProvider; model: string; apiKey: string },
  ): AiConnectionRecord {
    const ws = ensureWorkspace(workspaceId);
    const rec: AiConnectionRecord = {
      provider: input.provider,
      model: input.model,
      encryptedApiKey: encryptSecret(input.apiKey.trim()),
      keyMask: maskSecret(input.apiKey),
      verifiedAt: new Date().toISOString(),
    };
    ws.ai = rec;
    persistSection(workspaceId, "ai");
    return rec;
  },

  clearAi(workspaceId: string): void {
    const ws = ensureWorkspace(workspaceId);
    delete ws.ai;
    persistSection(workspaceId, "ai");
  },

  getGoogle(workspaceId: string): GoogleConnectionRecord | undefined {
    return peekWorkspace(workspaceId)?.google;
  },

  getDecryptedGoogleTokens(
    workspaceId: string,
  ): { accessToken: string; refreshToken: string; expiresAtMs: number } | null {
    const rec = peekWorkspace(workspaceId)?.google;
    if (!rec) return null;
    try {
      return {
        accessToken: decryptSecret(rec.encryptedAccessToken),
        refreshToken: decryptSecret(rec.encryptedRefreshToken),
        expiresAtMs: rec.expiresAtMs,
      };
    } catch {
      return null;
    }
  },

  setGoogle(
    workspaceId: string,
    input: {
      email: string;
      accessToken: string;
      refreshToken?: string;
      expiresAtMs: number;
      scopes: string[];
      rootFolderId: string;
      rootFolderUrl: string;
      spreadsheetId: string;
      spreadsheetUrl: string;
      sheetStyleVersion?: number;
    },
  ): GoogleConnectionRecord {
    const ws = ensureWorkspace(workspaceId);
    const prevRefresh = ws.google?.encryptedRefreshToken;
    const rec: GoogleConnectionRecord = {
      email: input.email,
      encryptedAccessToken: encryptSecret(input.accessToken),
      encryptedRefreshToken: input.refreshToken
        ? encryptSecret(input.refreshToken)
        : prevRefresh ?? encryptSecret(""),
      expiresAtMs: input.expiresAtMs,
      scopes: input.scopes,
      rootFolderId: input.rootFolderId,
      rootFolderUrl: input.rootFolderUrl,
      spreadsheetId: input.spreadsheetId,
      spreadsheetUrl: input.spreadsheetUrl,
      sheetStyleVersion: input.sheetStyleVersion ?? ws.google?.sheetStyleVersion,
      connectedAt: ws.google?.connectedAt ?? new Date().toISOString(),
    };
    ws.google = rec;
    const emailChanged = !ws.profile.email;
    ws.profile.email = ws.profile.email ?? input.email;
    persistSection(workspaceId, "google");
    if (emailChanged) persistSection(workspaceId, "profile");
    return rec;
  },

  setGoogleSheetStyleVersion(workspaceId: string, version: number): void {
    const ws = peekWorkspace(workspaceId);
    if (!ws?.google) return;
    ws.google = { ...ws.google, sheetStyleVersion: version };
    persistSection(workspaceId, "google");
  },

  updateGoogleTokens(
    workspaceId: string,
    accessToken: string,
    expiresAtMs: number,
  ): void {
    const ws = ensureWorkspace(workspaceId);
    if (!ws.google) return;
    ws.google.encryptedAccessToken = encryptSecret(accessToken);
    ws.google.expiresAtMs = expiresAtMs;
    persistSection(workspaceId, "google");
  },

  clearGoogle(workspaceId: string): void {
    const ws = ensureWorkspace(workspaceId);
    delete ws.google;
    persistSection(workspaceId, "google");
  },

  getWebhookConfig(workspaceId: string): WebhookConfigRecord | undefined {
    const rec = peekWorkspace(workspaceId)?.webhook;
    return rec ? structuredClone(rec) : undefined;
  },

  getPublicWebhookStatus(workspaceId: string): PublicWebhookStatus {
    const rec = peekWorkspace(workspaceId)?.webhook;
    if (!rec) {
      return {
        enabled: false,
        url: "",
        events: ["receipt.approved"],
        secretMask: "",
        deliveries: [],
      };
    }
    return {
      enabled: rec.enabled,
      url: rec.url,
      events: [...rec.events],
      secretMask: rec.secretMask,
      deliveries: rec.deliveries.map((d) => ({ ...d })),
      updatedAt: rec.updatedAt,
    };
  },

  saveWebhookConfig(
    workspaceId: string,
    input: { enabled: boolean; url: string; events: WebhookEventType[] },
  ): { status: PublicWebhookStatus; createdSecret?: string } {
    const ws = ensureWorkspace(workspaceId);
    let createdSecret: string | undefined;
    let encryptedSecret = ws.webhook?.encryptedSecret;
    let secretMask = ws.webhook?.secretMask;
    if (!encryptedSecret || !secretMask) {
      createdSecret = generateWebhookSecret();
      encryptedSecret = encryptSecret(createdSecret);
      secretMask = maskSecret(createdSecret);
    }
    ws.webhook = {
      enabled: input.enabled,
      url: input.url.trim(),
      events: [...new Set(input.events)],
      encryptedSecret,
      secretMask,
      deliveries: ws.webhook?.deliveries ?? [],
      updatedAt: new Date().toISOString(),
    };
    persistSection(workspaceId, "webhook");
    return { status: this.getPublicWebhookStatus(workspaceId), createdSecret };
  },

  rotateWebhookSecret(workspaceId: string): { status: PublicWebhookStatus; secret: string } {
    const ws = ensureWorkspace(workspaceId);
    const secret = generateWebhookSecret();
    ws.webhook = {
      enabled: ws.webhook?.enabled ?? false,
      url: ws.webhook?.url ?? "",
      events: ws.webhook?.events ?? ["receipt.approved"],
      encryptedSecret: encryptSecret(secret),
      secretMask: maskSecret(secret),
      deliveries: ws.webhook?.deliveries ?? [],
      updatedAt: new Date().toISOString(),
    };
    persistSection(workspaceId, "webhook");
    return { status: this.getPublicWebhookStatus(workspaceId), secret };
  },

  getDecryptedWebhookSecret(workspaceId: string): string | null {
    const rec = peekWorkspace(workspaceId)?.webhook;
    if (!rec) return null;
    try {
      return decryptSecret(rec.encryptedSecret);
    } catch {
      return null;
    }
  },

  recordWebhookDelivery(workspaceId: string, entry: WebhookDeliveryRecord): void {
    const ws = ensureWorkspace(workspaceId);
    if (!ws.webhook) return;
    ws.webhook.deliveries = [entry, ...ws.webhook.deliveries].slice(0, MAX_WEBHOOK_DELIVERIES);
    persistSection(workspaceId, "webhook");
  },

  listMcpTokens(workspaceId: string): PublicMcpToken[] {
    return (peekWorkspace(workspaceId)?.mcpTokens ?? []).map(toPublicMcpToken);
  },

  createMcpToken(
    workspaceId: string,
    input: { name: string; scope: McpTokenScope },
  ): { ok: true; token: string; record: PublicMcpToken } | { ok: false; code: "MCP_TOKEN_LIMIT" } {
    const ws = ensureWorkspace(workspaceId);
    const existing = ws.mcpTokens ?? [];
    if (existing.length >= MAX_MCP_TOKENS) {
      return { ok: false, code: "MCP_TOKEN_LIMIT" };
    }
    const rawToken = generateMcpBearerToken();
    const tokenHash = hashToken(rawToken);
    const rec: McpTokenRecord = {
      id: `tok-${randomUUID().slice(0, 8)}`,
      name: input.name.trim().slice(0, 60) || "AI Assistant",
      tokenHash,
      tokenPrefix: `${rawToken.slice(0, 12)}...`,
      scope: input.scope,
      createdAt: new Date().toISOString(),
    };
    ws.mcpTokens = [rec, ...existing];
    persistSection(workspaceId, "mcpTokens");
    if (!isDemoWorkspaceId(workspaceId)) {
      accountFirestore.setMcpTokenIndex(tokenHash, workspaceId, rec.id);
    }
    return { ok: true, token: rawToken, record: toPublicMcpToken(rec) };
  },

  revokeMcpToken(workspaceId: string, tokenId: string): boolean {
    const ws = ensureWorkspace(workspaceId);
    const existing = ws.mcpTokens ?? [];
    const target = existing.find((t) => t.id === tokenId);
    if (!target) return false;
    ws.mcpTokens = existing.filter((t) => t.id !== tokenId);
    persistSection(workspaceId, "mcpTokens");
    if (!isDemoWorkspaceId(workspaceId)) {
      accountFirestore.deleteMcpTokenIndex(target.tokenHash, workspaceId);
    }
    return true;
  },

  resolveMcpToken(
    rawToken: string,
  ): { workspaceId: string; tokenId: string; scope: McpTokenScope } | null {
    const trimmed = rawToken.trim();
    if (!trimmed.startsWith("lt_mcp_")) return null;
    const candidateHash = hashToken(trimmed);
    for (const [workspaceId, ws] of allWorkspaces()) {
      for (const rec of ws.mcpTokens ?? []) {
        if (hashesEqual(rec.tokenHash, candidateHash)) {
          return { workspaceId, tokenId: rec.id, scope: rec.scope };
        }
      }
    }
    return null;
  },

  async resolveMcpTokenAsync(
    rawToken: string,
    ctx?: typeof corge,
  ): Promise<{ workspaceId: string; tokenId: string; scope: McpTokenScope } | null> {
    const trimmed = rawToken.trim();
    if (!trimmed.startsWith("lt_mcp_")) return null;
    if (accountFirestore.isEnabled()) {
      const candidateHash = hashToken(trimmed);
      const indexed = await accountFirestore.lookupMcpToken(candidateHash, ctx);
      if (indexed) {
        await this.hydrateWorkspace(indexed.workspaceId, ctx, { force: true });
        const ws = peekWorkspace(indexed.workspaceId);
        const rec = ws?.mcpTokens?.find((t) => hashesEqual(t.tokenHash, candidateHash));
        return rec
          ? { workspaceId: indexed.workspaceId, tokenId: rec.id, scope: rec.scope }
          : null;
      }
      const local = this.resolveMcpToken(trimmed);
      return local && isDemoWorkspaceId(local.workspaceId) ? local : null;
    }
    return this.resolveMcpToken(rawToken);
  },

  touchMcpToken(workspaceId: string, tokenId: string): void {
    const ws = peekWorkspace(workspaceId);
    const rec = ws?.mcpTokens?.find((t) => t.id === tokenId);
    if (!rec) return;
    const now = Date.now();
    const prev = rec.lastUsedAt ? Date.parse(rec.lastUsedAt) : 0;
    if (now - prev < 60_000) return;
    rec.lastUsedAt = new Date(now).toISOString();
    persistSection(workspaceId, "mcpTokens");
  },

  getPublicConnectionsStatus(
    workspaceId: string,
    oauthConfigured: boolean,
  ): PublicConnectionsStatus {
    const ws = peekWorkspace(workspaceId);
    return {
      ai: ws?.ai
        ? {
            connected: true,
            provider: ws.ai.provider,
            model: ws.ai.model,
            keyMask: ws.ai.keyMask,
            verifiedAt: ws.ai.verifiedAt,
          }
        : { connected: false },
      google: ws?.google
        ? {
            oauthConfigured,
            connected: true,
            email: ws.google.email,
            rootFolderUrl: ws.google.rootFolderUrl,
            spreadsheetUrl: ws.google.spreadsheetUrl,
            connectedAt: ws.google.connectedAt,
          }
        : { oauthConfigured, connected: false },
    };
  },

  resetWorkspace(workspaceId: string): void {
    if (isEphemeralDemoWorkspaceId(workspaceId)) {
      ephemeralWorkspaces.delete(workspaceId);
      for (const [key, entry] of demoLinkCodes.entries()) {
        if (entry.workspaceId === workspaceId) demoLinkCodes.delete(key);
      }
      return;
    }
    ensureLoaded();
    const ws = state.workspaces[workspaceId];
    if (isDemoWorkspaceId(workspaceId)) {
      delete state.workspaces[workspaceId];
      hydratedWorkspaces.delete(workspaceId);
      for (const [key, entry] of demoLinkCodes.entries()) {
        if (entry.workspaceId === workspaceId) demoLinkCodes.delete(key);
      }
      persist();
      return;
    }
    if (ws?.profile.inboundEmailToken) {
      accountFirestore.deleteInboundTokenIndex(ws.profile.inboundEmailToken, workspaceId);
    }
    if (ws?.profile.telegramChatId) {
      accountFirestore.deleteBotBindingIfOwned("telegram", ws.profile.telegramChatId, workspaceId);
    }
    const waDigits = ws?.profile.whatsappPhone?.replace(/\D+/g, "");
    if (waDigits) accountFirestore.deleteBotBindingIfOwned("whatsapp", waDigits, workspaceId);
    for (const tok of ws?.mcpTokens ?? []) {
      accountFirestore.deleteMcpTokenIndex(tok.tokenHash, workspaceId);
    }
    delete state.workspaces[workspaceId];
    hydratedWorkspaces.delete(workspaceId);
    state.linkCodes = state.linkCodes.filter((c) => c.workspaceId !== workspaceId);
    persist();
    accountFirestore.deleteWorkspace(workspaceId);
  },

  resetAll(): void {
    state = { workspaces: {}, linkCodes: [] };
    hydratedWorkspaces.clear();
    ephemeralWorkspaces.clear();
    demoLinkCodes.clear();
    linkFailures.clear();
    loadedFromDisk = true;
    persist();
  },
};
