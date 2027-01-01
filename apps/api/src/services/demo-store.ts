import { LRUCache } from "lru-cache";
import {
  EXPENSE_CATEGORIES,
  isEphemeralDemoWorkspaceId,
  type AppLocale,
  type AuditEntry,
  type CurrencyCode,
  type ExpenseCategory,
  type InvoiceLineItem,
  type InvoiceSource,
  type InvoiceStatus,
  type StoredInvoice,
  type WorkflowStep,
} from "@ledgertray/shared";
import { DRIVE_ROOT_FOLDER } from "../config/brand";
import { DEMO_TENANTS } from "./demo-auth";

export {
  EXPENSE_CATEGORIES,
  type AppLocale,
  type AuditEntry,
  type CurrencyCode,
  type ExpenseCategory,
  type InvoiceLineItem,
  type InvoiceSource,
  type InvoiceStatus,
  type StoredInvoice,
  type WorkflowStep,
};

export const TENANT_NAMES: Record<string, string> = {
  [DEMO_TENANTS.northstar]: "Lina Studio",
  [DEMO_TENANTS.harbor]: "Studio Mitte GmbH",
};

export const getWorkspaceName = (workspaceId: string, fallback?: string): string =>
  fallback?.trim() ||
  TENANT_NAMES[workspaceId] ||
  (isEphemeralDemoWorkspaceId(workspaceId)
    ? TENANT_NAMES[DEMO_TENANTS.northstar]!
    : "My Workspace");

const createSeedInvoices = (): StoredInvoice[] => [
  {
    id: "inv-1",
    tenantId: DEMO_TENANTS.northstar,
    tenantName: TENANT_NAMES[DEMO_TENANTS.northstar]!,
    invoiceNumber: "REC-2026-4081",
    vendorName: "Tel Aviv Beauty Supply",
    vendorEmail: "orders@tabeauty.example",
    supplierTaxId: "516204918",
    documentLocale: "he",
    currency: "ILS",
    subtotalMillis: 1254237,
    taxRateBps: 1800,
    taxMillis: 225763,
    amountMillis: 1480000,
    invoiceDate: "2026-12-26",
    dueDate: "2027-01-10",
    ocrConfidence: 0.98,
    status: "in_review",
    category: "Supplies",
    source: "telegram",
    driveFolderPath: `${DRIVE_ROOT_FOLDER}/Lina Studio/2026-12/In Review/REC-2026-4081_TA_Beauty.jpg`,
    lineItems: [
      {
        id: "li-1",
        description: {
          en: "Gel polish starter bundle & UV lamp",
          he: "חבילת ג'ל ומנורת UV מקצועית",
          ar: "مجموعة طلاء جل ومصباح UV احترافي",
          es: "Lote de esmalte en gel y lámpara UV",
          de: "Gel-Lack-Paket & professionelle UV-Lampe",
        },
        quantity: 1,
        unitPriceMillis: 1254237,
      },
    ],
    workflow: [
      { id: "wf-1", labelKey: "ocrScan", status: "done", durationMs: 620 },
      { id: "wf-2", labelKey: "duplicateCheck", status: "done", durationMs: 38 },
      { id: "wf-3", labelKey: "ledgerEntry", status: "done", durationMs: 92 },
    ],
    audit: [
      {
        id: "au-1",
        channel: "telegram",
        actor: "telegram (@linastudio)",
        action: {
          en: "Forwarded receipt photo via Telegram bot",
          he: "נשלחה תמונת קבלה דרך בוט Telegram",
          ar: "تم إرسال صورة الإيصال عبر بوت Telegram",
          es: "Foto del recibo enviada por el bot de Telegram",
          de: "Belegfoto per Telegram-Bot gesendet",
        },
        outcome: "ok",
        httpStatus: 201,
        timestamp: "2026-12-26T15:14:00Z",
      },
    ],
  },
  {
    id: "inv-2",
    tenantId: DEMO_TENANTS.northstar,
    tenantName: TENANT_NAMES[DEMO_TENANTS.northstar]!,
    invoiceNumber: "INV-2026-7712",
    vendorName: "Gulf Creative Studio LLC",
    vendorEmail: "finance@gulfcreative.example",
    supplierTaxId: "100459821700003",
    documentLocale: "ar",
    currency: "AED",
    subtotalMillis: 1809524,
    taxRateBps: 500,
    taxMillis: 90476,
    amountMillis: 1900000,
    invoiceDate: "2026-12-24",
    dueDate: "2027-01-08",
    ocrConfidence: 0.96,
    status: "in_review",
    category: "Professional Services",
    source: "email",
    driveFolderPath: `${DRIVE_ROOT_FOLDER}/Lina Studio/2026-12/In Review/INV-2026-7712_Gulf_Creative.pdf`,
    lineItems: [
      {
        id: "li-2",
        description: {
          en: "Monthly brand photography & reels",
          he: "צילום תדמית חודשי ורילסים",
          ar: "تصوير العلامة التجارية الشهري ومقاطع الفيديو",
          es: "Fotografía de marca mensual y reels",
          de: "Monatliche Markenfotografie & Reels",
        },
        quantity: 1,
        unitPriceMillis: 1809524,
      },
    ],
    workflow: [
      { id: "wf-5", labelKey: "ocrScan", status: "done", durationMs: 710 },
      { id: "wf-6", labelKey: "duplicateCheck", status: "done", durationMs: 41 },
      { id: "wf-7", labelKey: "ledgerEntry", status: "done", durationMs: 85 },
    ],
    audit: [
      {
        id: "au-2",
        channel: "web",
        actor: "email-forwarding",
        action: {
          en: "Forwarded vendor PDF via email",
          he: "קובץ PDF הועבר דרך אימייל",
          ar: "تم تحويل ملف PDF عبر البريد الإلكتروني",
          es: "PDF del proveedor reenviado por correo",
          de: "Lieferanten-PDF per E-Mail weitergeleitet",
        },
        outcome: "ok",
        httpStatus: 201,
        timestamp: "2026-12-24T10:30:00Z",
      },
    ],
  },
  {
    id: "inv-3",
    tenantId: DEMO_TENANTS.northstar,
    tenantName: TENANT_NAMES[DEMO_TENANTS.northstar]!,
    invoiceNumber: "INV-2026-2044",
    vendorName: "Workspace Cloud Tools",
    vendorEmail: "billing@cloudtools.example",
    supplierTaxId: "DE298441203",
    documentLocale: "en",
    currency: "EUR",
    subtotalMillis: 125210,
    taxRateBps: 1900,
    taxMillis: 23790,
    amountMillis: 149000,
    invoiceDate: "2026-12-19",
    dueDate: "2026-12-29",
    ocrConfidence: 0.99,
    status: "approved",
    category: "Software & Cloud",
    source: "telegram",
    driveFolderPath: `${DRIVE_ROOT_FOLDER}/Lina Studio/2026-12/Approved/INV-2026-2044_CloudTools.pdf`,
    lineItems: [
      {
        id: "li-3",
        description: {
          en: "Booking calendar & domain renewal",
          he: "יומן תורים וחידוש דומיין",
          ar: "نظام الحجز وتجديد النطاق",
          es: "Calendario de reservas y dominio",
          de: "Buchungskalender & Domainverlängerung",
        },
        quantity: 1,
        unitPriceMillis: 125210,
      },
    ],
    workflow: [
      { id: "wf-9", labelKey: "ocrScan", status: "done", durationMs: 540 },
      { id: "wf-10", labelKey: "duplicateCheck", status: "done", durationMs: 28 },
      { id: "wf-11", labelKey: "ledgerEntry", status: "done", durationMs: 79 },
    ],
    audit: [
      {
        id: "au-3",
        channel: "telegram",
        actor: "telegram (@linastudio)",
        action: {
          en: "Approved receipt synced to Google Sheets",
          he: "הקבלה אושרה וסונכרנה ל-Google Sheets",
          ar: "تمت الموافقة على الإيصال ومزامنته مع Google Sheets",
          es: "Recibo aprobado y sincronizado con Google Sheets",
          de: "Beleg freigegeben und in Google Sheets gespeichert",
        },
        outcome: "ok",
        httpStatus: 200,
        timestamp: "2026-12-20T11:22:00Z",
      },
    ],
  },
  {
    id: "inv-4",
    tenantId: DEMO_TENANTS.northstar,
    tenantName: TENANT_NAMES[DEMO_TENANTS.northstar]!,
    invoiceNumber: "REC-2026-1019",
    vendorName: "Muscat Craft Packaging",
    vendorEmail: "sales@muscatpack.example",
    supplierTaxId: "OM1100492817",
    documentLocale: "ar",
    currency: "OMR",
    subtotalMillis: 40000,
    taxRateBps: 500,
    taxMillis: 2000,
    amountMillis: 42000,
    invoiceDate: "2026-12-18",
    dueDate: "2026-12-28",
    ocrConfidence: 0.78,
    status: "returned",
    category: "Supplies",
    source: "upload",
    driveFolderPath: `${DRIVE_ROOT_FOLDER}/Lina Studio/2026-12/Returned/REC-2026-1019_Muscat_Pack.jpg`,
    notes: "Receipt corner blurred — verify VATIN before filing.",
    lineItems: [
      {
        id: "li-4",
        description: {
          en: "Custom paper bags (200 pcs)",
          he: "שקיות נייר ממותגות (200 יח׳)",
          ar: "أكياس ورقية مخصصة (200 قطعة)",
          es: "Bolsas de papel personalizadas (200 uds)",
          de: "Bedruckte Papiertüten (200 Stk.)",
        },
        quantity: 200,
        unitPriceMillis: 200,
      },
    ],
    workflow: [
      { id: "wf-13", labelKey: "ocrScan", status: "done", durationMs: 920 },
      { id: "wf-14", labelKey: "duplicateCheck", status: "done", durationMs: 41 },
      { id: "wf-15", labelKey: "ledgerEntry", status: "rolled_back", durationMs: 74 },
    ],
    audit: [
      {
        id: "au-4",
        channel: "web",
        actor: "owner@linastudio.example",
        action: {
          en: "Returned: blurry tax ID on receipt",
          he: "הוחזר: מספר עוסק מטושטש בקבלה",
          ar: "أُعيدت: الرقم الضريبي غير واضح",
          es: "Devuelto: NIF borroso en el recibo",
          de: "Zurückgegeben: USt-IdNr unleserlich",
        },
        outcome: "ok",
        httpStatus: 200,
        timestamp: "2026-12-19T14:05:00Z",
      },
    ],
  },
  {
    id: "inv-5",
    tenantId: DEMO_TENANTS.harbor,
    tenantName: TENANT_NAMES[DEMO_TENANTS.harbor]!,
    invoiceNumber: "RE-2026-309",
    vendorName: "Kreuzberg Coworking GmbH",
    vendorEmail: "buchhaltung@kb-cowork.example",
    supplierTaxId: "DE314159265",
    documentLocale: "de",
    currency: "EUR",
    subtotalMillis: 650000,
    taxRateBps: 1900,
    taxMillis: 123500,
    amountMillis: 773500,
    invoiceDate: "2026-12-01",
    dueDate: "2026-12-15",
    ocrConfidence: 0.99,
    status: "in_review",
    category: "Rent & Studio",
    source: "email",
    driveFolderPath: `${DRIVE_ROOT_FOLDER}/Studio Mitte GmbH/2026-12/In Review/RE-2026-309_Coworking.pdf`,
    lineItems: [
      {
        id: "li-5",
        description: {
          en: "Dedicated studio desk (December)",
          he: "עמדת עבודה קבועה בסטודיו (דצמבר)",
          ar: "مكتب استوديو مخصص (ديسمبر)",
          es: "Puesto fijo en estudio (diciembre)",
          de: "Fester Studio-Arbeitsplatz (Dezember)",
        },
        quantity: 1,
        unitPriceMillis: 650000,
      },
    ],
    workflow: [
      { id: "wf-17", labelKey: "ocrScan", status: "done", durationMs: 490 },
      { id: "wf-18", labelKey: "duplicateCheck", status: "done", durationMs: 31 },
      { id: "wf-19", labelKey: "ledgerEntry", status: "done", durationMs: 74 },
    ],
    audit: [
      {
        id: "au-5",
        channel: "web",
        actor: "email-forwarding",
        action: {
          en: "Forwarded German studio rent invoice via email",
          he: "חשבונית שכירות מגרמניה הועברה באימייל",
          ar: "تم تحويل فاتورة إيجار الاستوديو عبر البريد",
          es: "Factura de alquiler reenviada por correo",
          de: "Mietrechnung per E-Mail weitergeleitet",
        },
        outcome: "ok",
        httpStatus: 201,
        timestamp: "2026-12-02T08:15:00Z",
      },
    ],
  },
];

const MAX_EPHEMERAL_DEMO_SESSIONS = 250;
const EPHEMERAL_DEMO_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_EPHEMERAL_INVOICES_PER_SESSION = 50;

let records: StoredInvoice[] = createSeedInvoices();
const ephemeralSessions = new LRUCache<string, StoredInvoice[]>({
  max: MAX_EPHEMERAL_DEMO_SESSIONS,
  ttl: EPHEMERAL_DEMO_TTL_MS,
});

const clone = <T,>(value: T): T => structuredClone(value);

const createEphemeralSeed = (tenantId: string): StoredInvoice[] =>
  createSeedInvoices()
    .filter((item) => item.tenantId === DEMO_TENANTS.northstar)
    .map((item) => ({ ...item, tenantId }));

const ensureEphemeralSession = (tenantId: string): StoredInvoice[] => {
  const existing = ephemeralSessions.get(tenantId);
  if (existing) return existing;
  const seed = createEphemeralSeed(tenantId);
  ephemeralSessions.set(tenantId, seed);
  return seed;
};

export const demoStore = {
  getStaticSeedByTenant(tenantId: string): StoredInvoice[] {
    return createSeedInvoices()
      .filter((item) => item.tenantId === tenantId)
      .map(clone);
  },

  listByTenant(tenantId: string): StoredInvoice[] {
    if (isEphemeralDemoWorkspaceId(tenantId)) {
      return ensureEphemeralSession(tenantId).map(clone);
    }
    return records.filter((item) => item.tenantId === tenantId).map(clone);
  },

  getById(id: string, tenantId?: string): StoredInvoice | undefined {
    const list =
      tenantId && isEphemeralDemoWorkspaceId(tenantId)
        ? ensureEphemeralSession(tenantId)
        : records;
    const found = list.find((item) => item.id === id);
    return found ? clone(found) : undefined;
  },

  findByNumber(tenantId: string, invoiceNumber: string): StoredInvoice | undefined {
    const normalized = invoiceNumber.trim().toUpperCase();
    const list = isEphemeralDemoWorkspaceId(tenantId)
      ? ensureEphemeralSession(tenantId)
      : records;
    const found = list.find(
      (item) =>
        item.tenantId === tenantId &&
        item.invoiceNumber.trim().toUpperCase() === normalized,
    );
    return found ? clone(found) : undefined;
  },

  create(invoice: StoredInvoice): StoredInvoice {
    if (isEphemeralDemoWorkspaceId(invoice.tenantId)) {
      const list = ensureEphemeralSession(invoice.tenantId);
      const next = [clone(invoice), ...list].slice(0, MAX_EPHEMERAL_INVOICES_PER_SESSION);
      ephemeralSessions.set(invoice.tenantId, next);
      return clone(invoice);
    }
    records = [clone(invoice), ...records];
    return clone(invoice);
  },

  remove(id: string, tenantId?: string): void {
    if (tenantId && isEphemeralDemoWorkspaceId(tenantId)) {
      const next = ensureEphemeralSession(tenantId).filter((item) => item.id !== id);
      ephemeralSessions.set(tenantId, next);
      return;
    }
    records = records.filter((item) => item.id !== id);
  },

  update(
    id: string,
    patch: Partial<StoredInvoice>,
    tenantId?: string,
  ): StoredInvoice | undefined {
    const list =
      tenantId && isEphemeralDemoWorkspaceId(tenantId)
        ? ensureEphemeralSession(tenantId)
        : records;
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return undefined;
    const updated: StoredInvoice = { ...list[idx]!, ...clone(patch) };
    list[idx] = updated;
    return clone(updated);
  },

  prependAudit(
    invoiceId: string,
    entry: AuditEntry,
    tenantId?: string,
  ): AuditEntry | undefined {
    const list =
      tenantId && isEphemeralDemoWorkspaceId(tenantId)
        ? ensureEphemeralSession(tenantId)
        : records;
    const target = list.find((item) => item.id === invoiceId);
    if (!target) return undefined;
    target.audit = [clone(entry), ...target.audit];
    return clone(entry);
  },

  removeAudit(invoiceId: string, auditId: string, tenantId?: string): void {
    const list =
      tenantId && isEphemeralDemoWorkspaceId(tenantId)
        ? ensureEphemeralSession(tenantId)
        : records;
    const target = list.find((item) => item.id === invoiceId);
    if (!target) return;
    target.audit = target.audit.filter((item) => item.id !== auditId);
  },

  resetTenant(tenantId: string): void {
    if (isEphemeralDemoWorkspaceId(tenantId)) {
      ephemeralSessions.set(tenantId, createEphemeralSeed(tenantId));
      return;
    }
    const seed = createSeedInvoices().filter((item) => item.tenantId === tenantId);
    records = [...seed, ...records.filter((item) => item.tenantId !== tenantId)];
  },

  reset(): void {
    records = createSeedInvoices();
    ephemeralSessions.clear();
  },
};
