import { DRIVE_ROOT_FOLDER, DRIVE_STATUS_FOLDERS } from "@ledgertray/shared";
import type { AppLocale } from "@/i18n/routing";
import type { GuideDoc } from "./types";

export const DEXT_ALTERNATIVE_GUIDE: Record<AppLocale, GuideDoc> = {
  en: {
    slug: "dext-expensify-alternative",
    metaTitle: "Dext & Expensify Alternative for Freelancers",
    metaDescription:
      "Honest comparison of BYOK + Google Drive & Sheets vs Dext and Expensify for US, UK, and EU solo freelancers.",
    title: "Dext & Expensify alternative for freelancers who want to own their data",
    summary:
      "Dext and Expensify work well for teams tied to Xero, QuickBooks, or corporate cards. If you are a solo freelancer who prefers paying zero AI markup and keeping every receipt inside your own Google Drive and Sheets, LedgerTray offers a calmer, lower-cost option.",
    readTime: "4 min read",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Honest side-by-side comparison",
        paragraphs: [
          "Public vendor pricing changes by region and billing cycle — check each vendor's pricing page before subscribing. As of late 2026, here is how the core workflows compare for a solo freelancer:",
        ],
        bullets: [
          "Dext (approx. $25–$32/mo on entry business plans, typically bundled for up to 5 users and 250 documents/mo): strong direct Xero/QuickBooks publishing and accountant portals, built primarily for practices and multi-user SMBs.",
          "Expensify (Submit $0/mo for basic snaps, mileage, and CSV export without live accounting sync; Collect $5/member/mo for Xero/QuickBooks sync): built around expense reports, reimbursements, and corporate cards.",
          "LedgerTray (Free $0 forever with BYOK + email forwarding + Drive & Sheets; Pro $6/mo, $49/yr, or $99 one-time Lifetime): focused on incoming receipt/invoice capture into your own Google Drive and a 2-tab Google Sheet, plus Telegram intake, RTL/LTR VAT PDFs, webhooks, and MCP on Pro.",
        ],
      },
      {
        heading: "2. Where LedgerTray wins (and where it does not)",
        paragraphs: [
          "Choose LedgerTray when you want lightweight incoming receipt capture without vendor lock-in or per-document pricing tiers:",
        ],
        bullets: [
          "Strict BYOK: connect your own Gemini (free tier available), OpenAI, Claude, or OpenRouter key — zero AI markup and no expiring scan credits.",
          `Full file ownership: every original PDF/photo lands in ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} or ${DRIVE_STATUS_FOLDERS.in_review} inside your own Google Drive using only the narrow drive.file permission.`,
          "AI & automation ready: native MCP endpoint (Claude Desktop, Cursor) plus HMAC-signed webhooks for n8n, Make, or Zapier on Pro.",
          "Not the right fit if you need: live bank-feed reconciliation, bank cashflow forecasting, corporate card issuing, employee reimbursement approvals, or direct Xero/QuickBooks publishing.",
        ],
      },
      {
        heading: "3. Regional scope & compliance guardrails",
        paragraphs: [
          "LedgerTray handles incoming receipt/invoice capture and pre-accounting organization only. It is not full accounting software or tax advice:",
        ],
        bullets: [
          "United Kingdom: receipt collection and expense summaries to prepare for Self Assessment — not MTD-certified (Making Tax Digital) filing software.",
          "Germany: strictly Beleg-Vorerfassung / Belegablage für den Steuerberater (pre-accounting receipt filing before handing records to your tax advisor) — not GoBD-Buchhaltung.",
          "United States & EU freelancers: structured expense rows, tax/VAT splits, multi-currency totals stored in exact integer thousandths (millis), and clean PDF/CSV exports for your CPA or bookkeeper.",
        ],
      },
      {
        heading: "4. Try the workflow before switching",
        paragraphs: [
          "You can test receipt review, VAT splits, and the 2-tab Google Sheet layout in an isolated sandbox — no login or credit card required.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "Download free Google Sheets receipt CSV templates",
        },
      },
    ],
  },
  he: {
    slug: "dext-expensify-alternative",
    metaTitle: "חלופה ל-Dext ו-Expensify לעצמאים",
    metaDescription:
      "השוואה כנה בין LedgerTray (BYOK ו-Google Sheets) לבין Dext ו-Expensify לעצמאים ופרילנסרים.",
    title: "חלופה ל-Dext ו-Expensify לעצמאים שרוצים בעלות מלאה על הקבלות",
    summary:
      "Dext ו-Expensify מתאימות בעיקר לצוותים שעובדים עם Xero, QuickBooks או כרטיסי חברה. אם אתם עצמאים שמעדיפים לשמור כל קבלה ב-Google Drive וב-Google Sheets שלכם ללא עמלות AI, LedgerTray מציעה מסלול פשוט ומשתלם יותר.",
    readTime: "4 דקות קריאה",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. השוואה כנה בין הכלים",
        paragraphs: [
          "מחירי הספקים משתנים לפי אזור ומסלול חיוב — בדקו תמיד את עמוד התמחור העדכני. כך נראות האפשרויות המרכזיות לעצמאי יחיד נכון לסוף 2026:",
        ],
        bullets: [
          "Dext (כ-$25–$32 לחודש בחבילת בסיס לעסקים קטנים, לרוב עד 5 משתמשים ו-250 מסמכים בחודש): חזקה בחיבור ישיר ל-Xero ו-QuickBooks ובפורטל לרואי חשבון.",
          "Expensify (מסלול Submit חינמי לצילום קבלות וייצוא CSV ללא סנכרון חשבונאי חי; Collect ב-$5 למשתמש בחודש לחיבור ל-Xero/QuickBooks): בנויה לדוחות הוצאות, החזרים וכרטיסי אשראי עסקיים.",
          "LedgerTray (מסלול Free חינמי לתמיד עם BYOK, מייל אישי ו-Google Drive/Sheets; מסלול Pro ב-$6 לחודש, $49 לשנה או $99 חד-פעמי Lifetime): מתמקדת באיסוף קבלות והוצאות, טלגרם, דוח PDF בעברית/אנגלית RTL/LTR, webhooks ו-MCP.",
        ],
      },
      {
        heading: "2. מתי LedgerTray מתאימה — ומתי פחות",
        paragraphs: [
          "בחרו ב-LedgerTray אם חשוב לכם איסוף קבלות רגוע בלי נעילת נתונים אצל ספק SaaS:",
        ],
        bullets: [
          "מודל BYOK מלא: מחברים מפתח אישי של Gemini (יש מסלול חינמי), OpenAI, Claude או OpenRouter — אפס עמלות תיווך על AI.",
          "בעלות מלאה על הקבצים: כל סריקה נשמרת בתיקיית LedgerTray ב-Google Drive שלכם עם הרשאת drive.file המצומצמת בלבד.",
          "מוכן לאוטומציה: שרת MCP מובנה (ל-Claude Desktop ו-Cursor) ו-webhooks חתומים ל-n8n, Make או Zapier במסלול Pro.",
          "פחות מתאים אם אתם צריכים: התאמות בנק אוטומטיות, ניהול תזרים מזומנים בנקאי, כרטיסי אשראי לעובדים או סנכרון ישיר ל-Xero/QuickBooks.",
        ],
      },
      {
        heading: "3. גבולות המוצר ודיוק רגולטורי",
        paragraphs: [
          "LedgerTray מיועדת לאיסוף וארגון של קבלות והוצאות נכנסות כהכנה לרואה החשבון בלבד:",
        ],
        bullets: [
          "בריטניה (UK): איסוף קבלות לקראת Self Assessment בלבד — אינה תוכנת MTD-certified.",
          "גרמניה (DE): Beleg-Vorerfassung / Belegablage für den Steuerberater בלבד — אינה GoBD-Buchhaltung.",
          "ישראל: ריכוז הוצאות וקבלות נכנסות (18% מע״מ / עוסק פטור) — אינה תחליף למערכת הפקת חשבוניות מאושרת.",
        ],
      },
      {
        heading: "4. התנסו לפני שמחליטים",
        paragraphs: [
          "אפשר לבדוק את כל תהליך הבדיקה, חישוב המס ומבנה הגיליון ב-Google Sheets גם בלי להירשם.",
        ],
        internalLink: {
          href: "/guides/osek-patur-receipt-tracker",
          label: "מדריך ניהול קבלות לעוסק פטור ומורשה בישראל",
        },
      },
    ],
  },
  ar: {
    slug: "dext-expensify-alternative",
    metaTitle: "بديل Dext وExpensify للمستقلين",
    metaDescription:
      "مقارنة صريحة بين LedgerTray مع Google Drive وSheets وبين Dext وExpensify للمستقلين.",
    title: "بديل Dext وExpensify للمستقلين الذين يريدون ملكية كاملة لبياناتهم",
    summary:
      "تناسب أدوات Dext وExpensify الفرق المرتبطة بـ Xero أو QuickBooks أو بطاقات الشركات. أما إذا كنت مستقلاً وتفضل حفظ كل إيصال داخل Google Drive وSheets بدون هامش ربح على الذكاء الاصطناعي، فإن LedgerTray تقدم خياراً أبسط وأقل تكلفة.",
    readTime: "4 دقائق للقراءة",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. مقارنة عملية وصريحة",
        paragraphs: [
          "تتغير الأسعار المنشورة حسب المنطقة ودورة الفوترة — يُرجى مراجعة صفحة كل مزوّد قبل الاشتراك. هكذا تبدو الفروق الأساسية للمستقل الفردي حتى نهاية 2026:",
        ],
        bullets: [
          "Dext (نحو 25–32 دولاراً شهرياً في خطة الأعمال الأساسية، غالباً حتى 5 مستخدمين و250 مستنداً شهرياً): ممتازة للربط المباشر مع Xero وQuickBooks ومكاتب المحاسبة.",
          "Expensify (خطة Submit مجانية لالتقاط الإيصالات وتصدير CSV بدون مزامنة محاسبية حية؛ وCollect بسعر 5 دولارات للمستخدم شهرياً للمزامنة مع Xero/QuickBooks): مصممة لتقارير المصروفات وبطاقات الشركات.",
          "LedgerTray (خطة Free مجانية دائماً مع BYOK والبريد الشخصي وGoogle Drive وSheets؛ وPro بسعر 6 دولارات شهرياً أو 49 دولاراً سنوياً أو 99 دولاراً دفعة واحدة Lifetime): تركز على جمع إيصالات المصروفات الواردة، وTelegram، وتقارير PDF بضريبة القيمة المضافة RTL/LTR، وwebhooks، وMCP.",
        ],
      },
      {
        heading: "2. أين تتفوق LedgerTray ومتى لا تكون الخيار الأنسب",
        paragraphs: [
          "اختر LedgerTray عندما تريد أرشفة إيصالات واضحة دون احتكار البيانات:",
        ],
        bullets: [
          "نظام BYOK صارم: استخدم مفتاحك من Gemini (مع باقة مجانية) أو OpenAI أو Claude أو OpenRouter دون رسوم إضافية لكل مسح.",
          "ملكية كاملة للملفات: تُحفظ ملفاتك داخل مجلد LedgerTray في Google Drive بصلاحية drive.file المحدودة فقط.",
          "جاهزة للأتمتة والوكلاء: نقطة MCP أصلية لـ Claude Desktop وCursor وروابط webhooks موقّعة لـ n8n وMake وZapier في Pro.",
          "غير مناسبة إذا كنت تحتاج إلى: مطابقة بنكية مباشرة، أو إدارة تدفق نقدي بنكي، أو إصدار بطاقات شركة، أو ربط مباشر مع Xero/QuickBooks.",
        ],
      },
      {
        heading: "3. نطاق الاستخدام والضوابط الإقليمية",
        paragraphs: [
          "يقتصر LedgerTray على جمع الإيصالات والفواتير الواردة وتنظيمها قبل إرسالها للمحاسب، وليس برنامج محاسبة كاملاً أو استشارة ضريبية:",
        ],
        bullets: [
          "المملكة المتحدة: جمع إيصالات لإعداد Self Assessment فقط — وليس برنامج MTD-certified.",
          "ألمانيا: Beleg-Vorerfassung / Belegablage für den Steuerberater فقط — وليس GoBD-Buchhaltung.",
          "دول أخرى بما فيها الخليج والولايات المتحدة: صفوف منظمة بدقة ثلاث خانات عشرية لعملات مثل OMR وKWD وتقارير PDF/CSV جاهزة للمراجعة.",
        ],
      },
      {
        heading: "4. جرّب سير العمل بنفسك",
        paragraphs: [
          "يمكنك استكشاف مراجعة الإيصالات وتقسيم الضرائب وبنية جدول Google Sheets في النسخة التجريبية دون تسجيل دخول.",
        ],
        internalLink: {
          href: "/guides/google-sheets-receipt-tracker",
          label: "كيف تعمل المزامنة مع Google Drive وSheets",
        },
      },
    ],
  },
  es: {
    slug: "dext-expensify-alternative",
    metaTitle: "Alternativa a Dext y Expensify para Freelancers",
    metaDescription:
      "Comparativa honesta de BYOK + Google Drive y Sheets frente a Dext y Expensify para freelancers en EE. UU., UK y UE.",
    title: "Alternativa a Dext y Expensify para freelancers que quieren ser dueños de sus datos",
    summary:
      "Dext y Expensify brillan en equipos conectados a Xero, QuickBooks o tarjetas corporativas. Si trabajas por tu cuenta y prefieres cero recargos de IA y guardar cada recibo en tu propio Google Drive y Sheets, LedgerTray es una alternativa más sencilla y económica.",
    readTime: "4 min de lectura",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Comparativa honesta para autónomos y freelancers",
        paragraphs: [
          "Las tarifas públicas pueden variar según región y ciclo de pago — confirma siempre el precio actual en la web de cada proveedor. Así se comparan a finales de 2026:",
        ],
        bullets: [
          "Dext (aprox. $25–$32/mes en el plan base, pensado para hasta 5 usuarios y 250 documentos/mes): muy sólida en publicación directa a Xero/QuickBooks y flujos con gestorías.",
          "Expensify (Submit $0/mes para fotos, kilometraje y CSV sin sincronización contable; Collect $5/miembro/mes para conectar Xero/QuickBooks): orientada a notas de gastos, reembolsos y tarjetas corporativas.",
          "LedgerTray (Free $0 para siempre con BYOK, email de reenvío y Google Drive/Sheets; Pro $6/mes, $49/año o $99 pago único Lifetime): enfocada en capturar recibos/facturas recibidas en tu propio Google Drive, más Telegram, PDF de IVA RTL/LTR, webhooks y MCP en Pro.",
        ],
      },
      {
        heading: "2. Cuándo elegir LedgerTray (y cuándo no)",
        paragraphs: [
          "Elige LedgerTray si buscas simplicidad sin atarte a una base de datos cerrada:",
        ],
        bullets: [
          "BYOK estricto: conecta tu clave de Gemini (nivel gratuito disponible), OpenAI, Claude u OpenRouter sin sobreprecios ni créditos que caducan.",
          `Propiedad real de los archivos: cada PDF o foto se guarda en ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} o ${DRIVE_STATUS_FOLDERS.in_review} dentro de tu Google Drive con el alcance mínimo drive.file.`,
          "Automatización y agentes: servidor MCP nativo (Claude Desktop, Cursor) y webhooks HMAC para n8n, Make o Zapier en Pro.",
          "No es la opción adecuada si necesitas: conciliación bancaria automática, flujo de caja bancario, emisión de tarjetas corporativas o sincronización nativa con Xero/QuickBooks.",
        ],
      },
      {
        heading: "3. Alcance regional y límites de cumplimiento",
        paragraphs: [
          "LedgerTray cubre únicamente la captura y organización previa de recibos y gastos entrantes. No sustituye a un asesor fiscal ni a un software contable completo:",
        ],
        bullets: [
          "Reino Unido: recopilación de recibos para Self Assessment — no es software MTD-certified.",
          "Alemania: exclusivamente Beleg-Vorerfassung / Belegablage für den Steuerberater — no es GoBD-Buchhaltung.",
          "EE. UU. y resto de Europa: registros limpios en Google Sheets con importes exactos en milésimas (millis) y exportación PDF/CSV para tu asesor.",
        ],
      },
      {
        heading: "4. Pruébalo antes de cambiar",
        paragraphs: [
          "Explora el flujo de revisión de recibos y la estructura de 2 pestañas de Google Sheets en la demo aislada sin crear cuenta.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "Descargar plantillas CSV gratuitas para Google Sheets",
        },
      },
    ],
  },
  de: {
    slug: "dext-expensify-alternative",
    metaTitle: "Dext- & Expensify-Alternative für Freelancer",
    metaDescription:
      "Ehrlicher Vergleich: BYOK + Google Drive & Sheets vs. Dext und Expensify für Beleg-Vorerfassung.",
    title: "Dext- & Expensify-Alternative für Freelancer mit eigenem Google Drive",
    summary:
      "Dext und Expensify sind stark für Teams mit Xero, QuickBooks oder Firmenkarten. Wenn du als Solo-Freelancer Belege ohne KI-Aufschlag direkt im eigenen Google Drive und Google Sheet sammeln möchtest, bietet LedgerTray einen schlanken, günstigen Weg.",
    readTime: "4 Min. Lesezeit",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Ehrlicher Vergleich für Solo-Selbstständige",
        paragraphs: [
          "Öffentliche Preise variieren je nach Region und Abrechnungszeitraum — prüfe vor dem Abschluss die jeweilige Preisseite. Stand Ende 2026 ergibt sich dieses Bild:",
        ],
        bullets: [
          "Dext (ca. $25–$32/Monat im Einstiegstarif, meist für bis zu 5 Nutzer und 250 Belege/Monat): sehr stark bei direkter Anbindung an Xero/QuickBooks und Kanzlei-Workflows.",
          "Expensify (Submit $0/Monat für einfache Belegfotos, Kilometer und CSV ohne Live-Buchhaltungssync; Collect $5/Nutzer/Monat für Xero/QuickBooks): ausgelegt auf Reisekostenabrechnungen und Firmenkarten.",
          "LedgerTray (Free $0 dauerhaft mit BYOK, E-Mail-Weiterleitung und Google Drive/Sheets; Pro $6/Monat, $49/Jahr oder $99 einmalig Lifetime): spezialisiert auf Eingangsbelege im eigenen Google Drive plus Telegram, PDF-Übersicht, Webhooks und MCP in Pro.",
        ],
      },
      {
        heading: "2. Wann LedgerTray passt – und wann nicht",
        paragraphs: [
          "Wähle LedgerTray für ruhige, eigentümergeführte Belegablage ohne Anbieter-Bindung:",
        ],
        bullets: [
          "Striktes BYOK: verbinde deinen eigenen Gemini-Key (Free Tier verfügbar), OpenAI, Claude oder OpenRouter ohne KI-Marge und ohne verfallende Guthaben.",
          `Volle Dateihoheit: Originale landen in ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} oder ${DRIVE_STATUS_FOLDERS.in_review} in deinem Google Drive – ausschließlich über die schmale drive.file-Berechtigung.`,
          "KI- & Automations-Schnittstellen: nativer MCP-Endpunkt (Claude Desktop, Cursor) und HMAC-signierte Webhooks für n8n, Make oder Zapier im Pro-Tarif.",
          "Nicht geeignet, wenn du Bankkontenabgleich, Liquiditätsplanung/Cashflow, Firmenkarten oder direkte Xero/QuickBooks-Synchronisation benötigst.",
        ],
      },
      {
        heading: "3. Wichtige Einordnung & Compliance-Grenzen",
        paragraphs: [
          "LedgerTray übernimmt ausschließlich die Erfassung und Vor-Sortierung von Eingangsbelegen und Ausgaben:",
        ],
        bullets: [
          "Deutschland: strikt Beleg-Vorerfassung / Belegablage für den Steuerberater – ausdrücklich keine GoBD-Buchhaltung, kein Steuerberatungsersatz und keine Rechnungsstellung.",
          "Vereinigtes Königreich (UK): Belegsammlung zur Vorbereitung auf Self Assessment – nicht MTD-certified.",
          "USA & internationale Freelancer: strukturierte Tabellenzeilen mit exakter Tausendstel-Logik (Millis) und saubere PDF-/CSV-Exporte für die Steuerberatung.",
        ],
      },
      {
        heading: "4. Vor dem Wechsel direkt testen",
        paragraphs: [
          "Teste die Belegprüfung und das 2-Tab-Schema für Google Sheets unverbindlich in der isolierten Demo ohne Login.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "Kostenlose CSV-Vorlagen für Google Sheets herunterladen",
        },
      },
    ],
  },
};
