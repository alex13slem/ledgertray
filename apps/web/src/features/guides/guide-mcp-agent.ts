import type { AppLocale } from "@/i18n/routing";
import type { GuideDoc } from "./types";

const MCP_SNIPPET = `{
  "mcpServers": {
    "ledgertray": {
      "url": "https://api.ledgertray.com/api/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_LT_MCP_TOKEN>"
      }
    }
  }
}`;

export const MCP_AGENT_GUIDE: Record<AppLocale, GuideDoc> = {
  en: {
    slug: "mcp-accounting-agent",
    metaTitle: "Connect Receipts to Claude & Cursor via MCP",
    metaDescription:
      "Connect your LedgerTray receipt ledger to Claude Desktop, Cursor, or AI agents using scoped Bearer tokens and the built-in MCP server.",
    title: "Connect your receipts to Claude & Cursor via MCP",
    summary:
      "LedgerTray ships a native MCP endpoint behind revocable, scoped Bearer tokens so your AI assistant can inspect receipts, summarize totals, and optionally approve items in review.",
    readTime: "3 min read",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. What your AI assistant can do",
        paragraphs: [
          "Three focused MCP tools are exposed at https://api.ledgertray.com/api/mcp — no raw database credentials or Google OAuth tokens ever leave LedgerTray:",
        ],
        bullets: [
          "invoice-list (invoices:read) — filter receipts by status, currency, vendor, or date range.",
          "invoice-summary (invoices:read) — return aggregated approved/in-review totals and tax splits.",
          "invoice-decide (invoices:decide, read_write tokens only) — approve or flag a pending receipt.",
        ],
        externalLink: {
          href: "https://glama.ai/mcp/connectors/com.ledgertray/ledgertray",
          label: "View LedgerTray MCP connector on Glama",
        },
      },
      {
        heading: "2. Create a scoped MCP token",
        paragraphs: [
          "Tokens are hashed with SHA-256 at rest, displayed only once at creation, and revocable anytime.",
        ],
        steps: [
          "Open Connections → Automations (Pro plan required).",
          "Enter a label (e.g. Claude Desktop) and choose read or read_write scope.",
          "Click Create token and copy the Bearer token.",
        ],
      },
      {
        heading: "3. Add the endpoint to Claude Desktop or Cursor",
        paragraphs: [
          "Paste the configuration below into your MCP client settings and replace the placeholder with your token:",
        ],
        code: MCP_SNIPPET,
      },
      {
        heading: "4. Combine with signed webhooks",
        paragraphs: [
          "In the same Automations tab, enable HMAC-SHA256 outbound webhooks for receipt.received, receipt.approved, and receipt.returned to trigger Make, Zapier, or n8n workflows automatically.",
        ],
      },
    ],
  },
  he: {
    slug: "mcp-accounting-agent",
    metaTitle: "חיבור קבלות ל-Claude ו-Cursor דרך MCP",
    metaDescription:
      "חברו את LedgerTray ל-Claude Desktop או Cursor באמצעות שרת MCP מובנה וטוקנים עם הרשאות מוגבלות.",
    title: "איך לחבר את הקבלות שלכם ל-Claude ו-Cursor דרך MCP",
    summary:
      "LedgerTray כולל שרת MCP מובנה מאחורי טוקנים מוצפנים שניתנים לביטול בכל רגע, כדי שעוזר ה-AI שלכם יוכל לשלוף נתונים ולסכם הוצאות בבטחה.",
    readTime: "3 דקות קריאה",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. אילו כלים זמינים דרך MCP",
        paragraphs: [
          "הכתובת https://api.ledgertray.com/api/mcp חושפת 3 כלים ממוקדים בלבד:",
        ],
        bullets: [
          "invoice-list (קריאה) — סינון קבלות לפי סטטוס, ספק או טווח תאריכים.",
          "invoice-summary (קריאה) — סיכום סכומים ומע״מ לפי מטבע.",
          "invoice-decide (כתיבה, read_write בלבד) — אישור או סימון קבלה לבדיקה.",
        ],
        externalLink: {
          href: "https://glama.ai/mcp/connectors/com.ledgertray/ledgertray",
          label: "צפו במחבר ה-MCP של LedgerTray ב-Glama",
        },
      },
      {
        heading: "2. יצירת טוקן מאובטח",
        paragraphs: [
          "הטוקנים נשמרים כ-SHA-256 בלבד וניתן לבטל אותם בלחיצה אחת.",
        ],
        steps: [
          "פתחו חיבורים ← אוטומציות (נדרש מסלול Pro).",
          "בחרו שם והרשאת read או read_write.",
          "לחצו צור טוקן והעתיקו אותו.",
        ],
      },
      {
        heading: "3. הגדרה ב-Claude Desktop או Cursor",
        paragraphs: ["הדביקו את ההגדרה הבאה בקובץ ה-MCP של הלקוח:"],
        code: MCP_SNIPPET,
      },
      {
        heading: "4. שילוב עם Webhooks חתומים",
        paragraphs: [
          "באותה לשונית ניתן להפעיל webhooks חתומים ב-HMAC-SHA256 עבור Make, Zapier או n8n.",
        ],
      },
    ],
  },
  ar: {
    slug: "mcp-accounting-agent",
    metaTitle: "ربط الإيصالات مع Claude وCursor عبر MCP",
    metaDescription:
      "اربط سجل إيصالاتك في LedgerTray مع Claude Desktop أو Cursor باستخدام خادم MCP المدمج ورموز وصول محدودة الصلاحية.",
    title: "ربط الإيصالات مع Claude وCursor عبر MCP",
    summary:
      "يوفر LedgerTray نقطة نهاية MCP مدمجة محمية برموز Bearer قابلة للإلغاء وبصلاحيات دقيقة لكي يتمكن مساعدك الذكي من استعراض الملخصات بأمان.",
    readTime: "3 دقائق للقراءة",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. الأدوات المتاحة عبر MCP",
        paragraphs: [
          "توفر النقطة https://api.ledgertray.com/api/mcp ثلاث أدوات مركزة دون كشف بيانات Google OAuth:",
        ],
        bullets: [
          "invoice-list (قراءة) — تصفية الإيصالات حسب الحالة أو المورد أو التاريخ.",
          "invoice-summary (قراءة) — ملخص الإجماليات والضرائب حسب العملة.",
          "invoice-decide (كتابة، لرموز read_write فقط) — اعتماد أو تعليم إيصال قيد المراجعة.",
        ],
        externalLink: {
          href: "https://glama.ai/mcp/connectors/com.ledgertray/ledgertray",
          label: "عرض موصل LedgerTray MCP على Glama",
        },
      },
      {
        heading: "2. إنشاء رمز MCP محدود الصلاحية",
        paragraphs: [
          "تُحفظ الرموز كتجزئة SHA-256 فقط ويمكن إلغاؤها في أي وقت.",
        ],
        steps: [
          "افتح الاتصالات ← الأتمتة (يتطلب باقة Pro).",
          "أدخل اسماً واختر read أو read_write.",
          "اضغط إنشاء رمز وانسخه.",
        ],
      },
      {
        heading: "3. الإضافة إلى Claude Desktop أو Cursor",
        paragraphs: ["أضف الإعداد التالي إلى عميل MCP لديك واستبدل الرمز:"],
        code: MCP_SNIPPET,
      },
      {
        heading: "4. التكامل مع Webhooks الموقعة",
        paragraphs: [
          "يمكنك أيضاً تفعيل webhooks موقّعة بـ HMAC-SHA256 لأحداث receipt.received و receipt.approved و receipt.returned مع Make أو Zapier أو n8n.",
        ],
      },
    ],
  },
  es: {
    slug: "mcp-accounting-agent",
    metaTitle: "Conecta tus Recibos a Claude y Cursor vía MCP",
    metaDescription:
      "Conecta LedgerTray a Claude Desktop o Cursor mediante el servidor MCP nativo con tokens Bearer revocables.",
    title: "Conecta tus recibos a Claude y Cursor vía MCP",
    summary:
      "LedgerTray incluye un servidor MCP nativo protegido por tokens Bearer con permisos limitados para que tu asistente de IA consulte totales o apruebe recibos.",
    readTime: "3 min de lectura",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Herramientas MCP incluidas",
        paragraphs: [
          "El endpoint https://api.ledgertray.com/api/mcp expone 3 herramientas concretas:",
        ],
        bullets: [
          "invoice-list (lectura) — filtra recibos por estado, divisa, proveedor o fecha.",
          "invoice-summary (lectura) — resume importes e IVA por divisa.",
          "invoice-decide (escritura, solo tokens read_write) — aprueba o marca un recibo pendiente.",
        ],
        externalLink: {
          href: "https://glama.ai/mcp/connectors/com.ledgertray/ledgertray",
          label: "Ver el conector MCP de LedgerTray en Glama",
        },
      },
      {
        heading: "2. Crea un token MCP",
        paragraphs: [
          "Los tokens se guardan como hash SHA-256 y se pueden revocar en cualquier momento.",
        ],
        steps: [
          "Ve a Conexiones → Automatizaciones (requiere plan Pro).",
          "Elige un nombre y alcance read o read_write.",
          "Pulsa Crear token y cópialo.",
        ],
      },
      {
        heading: "3. Configura Claude Desktop o Cursor",
        paragraphs: ["Añade esta configuración a tu cliente MCP y sustituye el token:"],
        code: MCP_SNIPPET,
      },
      {
        heading: "4. Combínalo con webhooks firmados",
        paragraphs: [
          "En la misma pestaña puedes activar webhooks HMAC-SHA256 para conectar Make, Zapier o n8n.",
        ],
      },
    ],
  },
  de: {
    slug: "mcp-accounting-agent",
    metaTitle: "Belege per MCP mit Claude & Cursor verbinden",
    metaDescription:
      "Verbinde LedgerTray per eingebautem MCP-Server und widerrufbaren Bearer-Tokens sicher mit Claude Desktop oder Cursor.",
    title: "So verbindest du deine Belege per MCP mit Claude & Cursor",
    summary:
      "LedgerTray bringt einen nativen MCP-Endpunkt mit begrenzten, widerrufbaren Bearer-Tokens mit – dein KI-Assistent sieht nie deine Google-OAuth-Tokens.",
    readTime: "3 Min. Lesezeit",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Verfügbare MCP-Tools",
        paragraphs: [
          "Unter https://api.ledgertray.com/api/mcp stehen 3 fokussierte Tools bereit:",
        ],
        bullets: [
          "invoice-list (Lesen) — Belege nach Status, Währung, Lieferant oder Zeitraum filtern.",
          "invoice-summary (Lesen) — Summen und MwSt. nach Währung abfragen.",
          "invoice-decide (Schreiben, nur read_write-Tokens) — offenen Beleg freigeben oder markieren.",
        ],
        externalLink: {
          href: "https://glama.ai/mcp/connectors/com.ledgertray/ledgertray",
          label: "LedgerTray MCP-Connector auf Glama ansehen",
        },
      },
      {
        heading: "2. MCP-Token erstellen",
        paragraphs: [
          "Tokens werden ausschließlich als SHA-256-Hash gespeichert und lassen sich jederzeit widerrufen.",
        ],
        steps: [
          "Öffne Verbindungen → Automatisierungen (Pro-Tarif).",
          "Vergib einen Namen und wähle read oder read_write.",
          "Klicke auf Token erstellen und kopiere ihn.",
        ],
      },
      {
        heading: "3. In Claude Desktop oder Cursor eintragen",
        paragraphs: ["Füge die folgende Konfiguration in deinen MCP-Client ein:"],
        code: MCP_SNIPPET,
      },
      {
        heading: "4. Mit signierten Webhooks kombinieren",
        paragraphs: [
          "Im selben Tab aktivierst du HMAC-SHA256-Webhooks für Make, Zapier oder n8n.",
        ],
      },
    ],
  },
};
