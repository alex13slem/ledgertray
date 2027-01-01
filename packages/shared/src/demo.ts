export const DEMO_TENANTS = {
  northstar: "tenant-northstar",
  harbor: "tenant-harbor",
} as const;

export type BaseDemoTenantId =
  (typeof DEMO_TENANTS)[keyof typeof DEMO_TENANTS];
export type EphemeralDemoTenantId = `tenant-demo-${string}`;
export type DemoTenantId = BaseDemoTenantId | EphemeralDemoTenantId;

const EPHEMERAL_DEMO_PREFIX = "tenant-demo-";
const EPHEMERAL_DEMO_TENANT_RE = /^tenant-demo-[a-z0-9]{12,32}$/;

export const isBaseDemoWorkspaceId = (
  workspaceId: string | null | undefined,
): workspaceId is BaseDemoTenantId =>
  workspaceId === DEMO_TENANTS.northstar ||
  workspaceId === DEMO_TENANTS.harbor;

export const isEphemeralDemoWorkspaceId = (
  workspaceId: string | null | undefined,
): workspaceId is EphemeralDemoTenantId =>
  Boolean(workspaceId && EPHEMERAL_DEMO_TENANT_RE.test(workspaceId));

export const isDemoWorkspaceId = (
  workspaceId: string | null | undefined,
): workspaceId is DemoTenantId =>
  isBaseDemoWorkspaceId(workspaceId) ||
  isEphemeralDemoWorkspaceId(workspaceId);

export const parseDemoTenantHeader = (
  raw: string | null | undefined,
): DemoTenantId => {
  const normalized = raw?.trim().toLowerCase();
  return isDemoWorkspaceId(normalized) ? normalized : DEMO_TENANTS.northstar;
};

export const createEphemeralDemoWorkspaceId = (): EphemeralDemoTenantId => {
  const webCrypto = (
    globalThis as {
      crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array };
    }
  ).crypto;
  if (!webCrypto?.getRandomValues) {
    throw new Error("Web Crypto API is unavailable.");
  }
  const bytes = new Uint8Array(8);
  webCrypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${EPHEMERAL_DEMO_PREFIX}${hex}`;
};
