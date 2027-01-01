import {
  buildMonthlySummaryFormula,
  INVOICE_SHEET_HEADERS,
  INVOICES_TAB,
  MONTHLY_SUMMARY_HEADERS,
  SUMMARY_TAB,
} from "@ledgertray/shared";
import type { AppLocale } from "@/i18n/routing";
import { TEMPLATE_DOWNLOADS } from "./guide-free-template-downloads";
import type { GuideDoc } from "./types";

const INVOICES_HEADERS_CODE = `LedgerTray-compatible Tab 1 name: ${INVOICES_TAB}
Columns (A to R, English headers):
${INVOICE_SHEET_HEADERS.join(" | ")}`;

const SUMMARY_SETUP_CODE = `# LedgerTray-compatible Tab 2 name: ${SUMMARY_TAB}
# Paste headers into A1:F1:
${MONTHLY_SUMMARY_HEADERS.join("\t")}

# Paste this formula into cell A2:
${buildMonthlySummaryFormula()}`;

const DE_LOCAL_SUMMARY_CODE = `# Deutsch standalone Tab 1: Belege & Ausgaben
# Deutsch standalone Tab 2: Monatsübersicht
Monat\tWährung\tAnzahl genehmigt\tNetto genehmigt\tMwSt. genehmigt\tBrutto genehmigt

# Formel für Zelle A2 (deutsches Google-Sheets-Gebietsschema mit ';' und '\\'):
${buildMonthlySummaryFormula({
  invoicesTab: "Belege & Ausgaben",
  approvedStatus: "Genehmigt",
  emptyLabel: "Noch keine genehmigten Belege",
  argSep: ";",
  colSep: "\\",
})}`;

const HE_LOCAL_SUMMARY_CODE = `# עברית standalone Tab 1: חשבוניות והוצאות
# עברית standalone Tab 2: סיכום חודשי
חודש\tמטבע\tכמות מאושרות\tנטו מאושר\tמע״מ מאושר\tסה״כ מאושר

# נוסחה לתא A2:
${buildMonthlySummaryFormula({
  invoicesTab: "חשבוניות והוצאות",
  approvedStatus: "אושר",
  emptyLabel: "אין עדיין קבלות מאושרות",
})}`;

const AR_LOCAL_SUMMARY_CODE = `# العربية standalone Tab 1: الفواتير والمصروفات
# العربية standalone Tab 2: الملخص الشهري
الشهر\tالعملة\tعدد المعتمد\tالصافي المعتمد\tالضريبة المعتمدة\tالإجمالي المعتمد

# صيغة الخلية A2:
${buildMonthlySummaryFormula({
  invoicesTab: "الفواتير والمصروفات",
  approvedStatus: "معتمد",
  emptyLabel: "لا توجد إيصالات معتمدة بعد",
})}`;

export const FREE_TEMPLATE_GUIDE: Record<AppLocale, GuideDoc> = {
  en: {
    slug: "free-receipt-spreadsheet-template",
    metaTitle: "Free Receipt Spreadsheet Template (Google Sheets)",
    metaDescription:
      "Free formula-safe Google Sheets receipt CSV templates for US, Israel, Germany, UAE, and Oman (3-decimal OMR).",
    title: "Free Google Sheets receipt spreadsheet template (5 tax profiles)",
    summary:
      "Download formula-safe CSV templates in two options: English LedgerTray-compatible files matching our exact 2-tab sync schema, plus localized standalone CSVs (German, Hebrew, Arabic) for sharing directly with a local accountant. No signup or email required.",
    readTime: "4 min read",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Download a formula-safe CSV template",
        paragraphs: [
          "Each CSV uses UTF-8 with BOM, CRLF line endings, and 18 columns in identical A to R order. Sample rows use fictional .example vendors so you can check the math before replacing them with your own receipts.",
          "Pick English (LedgerTray) if you want direct compatibility with LedgerTray's Google Sheets sync. Pick the localized CSV (Deutsch, עברית, العربية) if you want native headers, categories, and status labels for standalone tracking.",
          "Leading =, +, -, and @ characters in text cells are neutralized with a leading apostrophe to prevent spreadsheet formula injection in Excel or Google Sheets.",
        ],
        downloads: TEMPLATE_DOWNLOADS.en,
      },
      {
        heading: "2. Set up the 2-tab Google Sheet",
        paragraphs: [
          `For LedgerTray compatibility, keep the English tab names (${INVOICES_TAB}, ${SUMMARY_TAB}), column headers, and status/category values below. Standalone localized tabs (DE, HE, AR) have their own formulas in each localized version of this guide.`,
        ],
        steps: [
          `Create a blank Google Sheet and rename Sheet1 to ${INVOICES_TAB}.`,
          "Go to File -> Import -> Upload, pick your English CSV template, and choose Replace current sheet.",
          `Add a second tab named ${SUMMARY_TAB}, paste the header row into A1:F1, and paste the formula below into A2.`,
          `Optional: delete the sample rows starting at row 2 once you verify ${SUMMARY_TAB} aggregates only Approved rows.`,
        ],
        code: `${INVOICES_HEADERS_CODE}\n\n${SUMMARY_SETUP_CODE}`,
      },
      {
        heading: "3. Regional notes: Germany, Israel, and 3-decimal OMR",
        paragraphs: [
          "Check these details before sharing the spreadsheet with an accountant or tax advisor:",
        ],
        bullets: [
          "Germany: both German templates are strictly for Beleg-Vorerfassung / Belegablage für den Steuerberater (pre-accounting receipt organization before handing documents to your tax advisor). They are not GoBD-certified bookkeeping software and do not replace your Steuerberater.",
          "Israel: Osek Murshe rows split net, 18% VAT, and gross total; Osek Patur / exempt receipts use 0% Tax % and 0.00 Tax Amount so totals match what you paid.",
          "Oman (OMR) and Kuwait (KWD): after importing into Google Sheets, format columns I, K, and L (Subtotal, Tax Amount, Total) as #,##0.000 so trailing zeros stay visible. LedgerTray stores exact integer thousandths (millis) internally, while its default Sheets styling applies #,##0.00 visually.",
          "Comma-decimal locales (DE/ES): if Google Sheets uses semicolons (;) for formula arguments in your account locale, set File -> Settings -> Locale to United States before pasting the English formula, or use the German standalone formula on the /de version of this page.",
        ],
      },
      {
        heading: "4. Formula-safe rules and status workflow",
        paragraphs: [
          `Every row tracks one status value in column M: In Review, Approved, or Returned (localized in standalone files). The ${SUMMARY_TAB} tab counts only approved rows and groups them separately by Month and Currency so ILS, AED, OMR, EUR, and USD are never summed together.`,
          "For LedgerTray-compatible sheets, keep the English category enums: Supplies, Software & Cloud, Meals & Entertainment, Marketing & Ads, Hardware & Equipment, Rent & Studio, Utilities, Professional Services, Travel & Transport, Bank & Insurance, or Other.",
        ],
      },
      {
        heading: "5. Skip manual typing when you are ready",
        paragraphs: [
          "These spreadsheets are free to use on their own forever. When you get tired of copying vendor names, tax IDs, and net/VAT splits by hand, LedgerTray reads receipt photos and PDFs using your own BYOK AI key, flags duplicates per vendor and invoice number (and supplier Tax ID when present), lets you review fields side by side, and writes directly into the English LedgerTray-compatible 2-tab layout inside your Google Drive.",
          "You can test the full approval flow right now in an isolated sandbox with no login or credit card required.",
        ],
        internalLink: {
          href: "/demo",
          label: "Try the interactive LedgerTray demo (no login)",
        },
      },
    ],
  },
  he: {
    slug: "free-receipt-spreadsheet-template",
    metaTitle: "תבנית Google Sheets חינמית למעקב קבלות ומע״מ",
    metaDescription:
      "קובצי CSV בעברית ובאנגלית ל-Google Sheets: ארה״ב, ישראל (עוסק פטור / 18%), גרמניה, איחוד האמירויות ועומאן (OMR).",
    title: "תבנית Google Sheets חינמית לניהול קבלות (5 פרופילי מס)",
    summary:
      "הורידו קובצי CSV בטוחים מנוסחאות בשתי גרסאות: גרסה מקומית בעברית (וגם גרמנית/ערבית) לעבודה עצמאית ונוחה עם רואה חשבון, וגרסה אנגלית תואמת-LedgerTray עבור סנכרון אוטומטי עתידי. ללא הרשמה או מסירת אימייל.",
    readTime: "4 דקות קריאה",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. הורדת תבנית CSV בטוחה מנוסחאות",
        paragraphs: [
          "כל קובץ מגיע בקידוד UTF-8 עם BOM, סיומות שורה CRLF ו-18 עמודות באותו סדר (A עד R). שורות הדוגמה משתמשות בספקים פיקטיביים עם סיומת .example לבדיקה מהירה לפני החלפה לקבלות אמיתיות.",
          "תווים פותחים כמו =, +, - ו-@ בתאי טקסט מנוטרלים בגרש כדי למנוע הרצת נוסחאות זדוניות ב-Excel או ב-Google Sheets.",
        ],
        downloads: TEMPLATE_DOWNLOADS.he,
      },
      {
        heading: "2. הקמת גיליון Google Sheets עם 2 לשוניות",
        paragraphs: [
          `לשימוש עצמאי בעברית, בחרו בנוסחת הסיכום בעברית שלמטה (שסופרת שורות בסטטוס 'אושר'). אם אתם מתכננים לחבר בעתיד סנכרון אוטומטי מ-LedgerTray, השתמשו בקובץ English (LedgerTray) ובמבנה הלשוניות ${INVOICES_TAB} ו-${SUMMARY_TAB}.`,
        ],
        steps: [
          `צרו גיליון Google Sheets חדש ושנו את שם הלשונית הראשונה ל-חשבוניות והוצאות (או ${INVOICES_TAB} לגרסה האנגלית).`,
          "בחרו File -> Import -> Upload, העלו את קובץ ה-CSV שבחרתם והחליפו את הלשונית הנוכחית.",
          `הוסיפו לשונית שנייה בשם סיכום חודשי (או ${SUMMARY_TAB}), הדביקו את שורת הכותרות ב-A1:F1 ואת הנוסחה המתאימה בתא A2.`,
          "לאחר שבדקתם שהסיכום סופר רק שורות מאושרות, אפשר למחוק את שורות הדוגמה משורה 2 ומטה.",
        ],
        code: `${HE_LOCAL_SUMMARY_CODE}\n\n${INVOICES_HEADERS_CODE}\n\n${SUMMARY_SETUP_CODE}`,
      },
      {
        heading: "3. דגשים אזוריים: ישראל, גרמניה ו-OMR עם 3 ספרות",
        paragraphs: [
          "לפני העברת הקובץ לרואה החשבון או יועץ המס, בדקו את הנקודות הבאות:",
        ],
        bullets: [
          "גרמניה: שתי התבניות מיועדות אך ורק ל-Beleg-Vorerfassung / Belegablage für den Steuerberater (סידור וארגון מקדים של קבלות לפני מסירה ליועץ המס), ואינן מערכת הנהלת חשבונות מוסמכת GoBD.",
          "ישראל: שורות לעוסק מורשה מפרידות בין נטו, 18% מע״מ וסה״כ; קבלות מעוסק פטור מסומנות ב-0% מע״מ וסכום מס 0.00.",
          "עומאן (OMR) וכווית (KWD): לאחר הייבוא ב-Google Sheets, הגדירו תבנית מספר #,##0.000 לעמודות I, K ו-L כדי שהאפסים השלישיים יישארו גלויים. ב-LedgerTray עצמו הסכומים נשמרים בדיוק של אלפיות (millis), בעוד העיצוב הדיפולטיבי בגיליון מציג #,##0.00.",
        ],
      },
      {
        heading: "4. סטטוסים וקטגוריות עקביים",
        paragraphs: [
          "בגרסה העברית העצמאית הסטטוסים הם אושר, בבדיקה ומסומן לבדיקה. בגרסה האנגלית תואמת-LedgerTray השאירו את שמות הסטטוסים (In Review, Approved, Returned) והקטגוריות באנגלית כדי לשמור על תאימות לסנכרון.",
        ],
      },
      {
        heading: "5. מוכנים לוותר על ההקלדה הידנית?",
        paragraphs: [
          `הגיליונות חינמיים לשימוש עצמאי ללא הגבלה. כשתרצו לחסוך העתקה ידנית של ספקים, מספרי עוסק ופיצול מע״מ, LedgerTray קורא תמונות ו-PDF עם מפתח ה-AI שלכם (BYOK), מזהה כפילויות לפי ספק ומספר חשבונית, מציג בדיקה זו לצד זו ושומר ישירות למבנה האנגלי (${INVOICES_TAB} / ${SUMMARY_TAB}) ב-Google Drive שלכם.`,
          "אפשר לבדוק את תהליך האישור המלא בסביבת דמו מבודדת ללא התחברות.",
        ],
        internalLink: {
          href: "/demo",
          label: "נסו את הדמו האינטראקטיבי של LedgerTray (ללא הרשמה)",
        },
      },
    ],
  },
  ar: {
    slug: "free-receipt-spreadsheet-template",
    metaTitle: "قالب Google Sheets مجاني لتتبع الإيصالات والضريبة",
    metaDescription:
      "قوالب CSV عربية وإنجليزية لـ Google Sheets: أمريكا، إسرائيل، ألمانيا، الإمارات، وعُمان (3 خانات OMR).",
    title: "قالب Google Sheets مجاني لتتبع الإيصالات (5 ملفات ضريبية)",
    summary:
      "حمّل قوالب CSV آمنة ضد حقن الصيغ بخيارين: نسخة عربية محلية (أو ألمانية/عبرية) للاستخدام المستقل مع المحاسب، ونسخة إنجليزية متوافقة مع مزامنة LedgerTray. بدون تسجيل أو بريد إلكتروني.",
    readTime: "4 دقائق للقراءة",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. تحميل قالب CSV آمن ضد حقن الصيغ",
        paragraphs: [
          "كل ملف بترميز UTF-8 مع BOM وفواصل أسطر CRLF و18 عموداً بنفس الترتيب (A إلى R). الصفوف التجريبية تستخدم موردين وهميين بامتداد .example لتتمكن من مراجعة الحسابات قبل إدخال إيصالاتك.",
          "أي خلية نصية تبدأ بـ = أو + أو - أو @ يتم تحييدها بفاصلة عليا لمنع تنفيذ الصيغ تلقائياً في Excel أو Google Sheets.",
        ],
        downloads: TEMPLATE_DOWNLOADS.ar,
      },
      {
        heading: "2. إعداد جدول Google Sheets من تبويبين",
        paragraphs: [
          `للاستخدام العربي المستقل اختر الصيغة العربية أدناه (تجمع الصفوف ذات الحالة 'معتمد'). وللمزامنة التلقائية المستقبلية مع LedgerTray استخدم ملف English (LedgerTray) مع التبويبين ${INVOICES_TAB} و${SUMMARY_TAB}.`,
        ],
        steps: [
          `أنشئ جدول Google Sheets جديداً وسمّ التبويب الأول الفواتير والمصروفات (أو ${INVOICES_TAB} للنسخة الإنجليزية).`,
          "افتح File -> Import -> Upload، واختر ملف CSV، ثم حدد استبدال الورقة الحالية.",
          `أضف تبويباً ثانياً باسم الملخص الشهري (أو ${SUMMARY_TAB})، والصق العناوين في A1:F1 ثم الصيغة المناسبة في A2.`,
          "بعد التأكد من أن الملخص يجمع الصفوف المعتمدة فقط، احذف الصفوف التجريبية ابتداءً من الصف 2.",
        ],
        code: `${AR_LOCAL_SUMMARY_CODE}\n\n${INVOICES_HEADERS_CODE}\n\n${SUMMARY_SETUP_CODE}`,
      },
      {
        heading: "3. ملاحظات مهمة: عُمان (OMR) وألمانيا وإسرائيل",
        paragraphs: [
          "راجع هذه التفاصيل قبل إرسال الجدول إلى المحاسب:",
        ],
        bullets: [
          "ألمانيا: كلا القالبين مخصصان فقط لـ Beleg-Vorerfassung / Belegablage für den Steuerberater (ترتيب الإيصالات المسبق للمستشار الضريبي)، وليسا برنامج محاسبة معتمداً لمعيار GoBD.",
          "عُمان (OMR) والكويت (KWD): بعد الاستيراد في Google Sheets، غيّر تنسيق الأعمدة I وK وL إلى #,##0.000 حتى تبقى الأصفار الثلاثة ظاهرة. داخلياً يخزن LedgerTray المبالغ بألفية صحيحة (millis)، بينما يطبق تنسيق العرض الافتراضي في الجدول #,##0.00.",
          "إسرائيل: تفصل صفوف Osek Murshe الصافي وضريبة 18% والإجمالي، بينما تضع صفوف Osek Patur نسبة 0% ومبلغ ضريبة 0.00.",
        ],
      },
      {
        heading: "4. الحالات والفئات الموحدة",
        paragraphs: [
          "في القوالب العربية المستقلة تكون الحالات: معتمد، قيد المراجعة، مُعلَّم للمراجعة. في النسخة الإنجليزية المتوافقة مع LedgerTray تبقى الحالات (In Review, Approved, Returned) والفئات بالإنجليزية.",
        ],
      },
      {
        heading: "5. عندما تريد التوقف عن الإدخال اليدوي",
        paragraphs: [
          "يمكنك استخدام هذه القوالب مجاناً بمفردك إلى الأبد. وعندما تملّ من نسخ الموردين والأرقام الضريبية وتفصيل الضريبة يدوياً، يستخرج LedgerTray البيانات باستخدام مفتاح AI الخاص بك (BYOK)، ويكشف التكرارات حسب المورد ورقم الفاتورة، ويتيح لك المراجعة جنباً إلى جنب مع الكتابة المباشرة في الجدول الإنجليزي داخل Google Drive.",
          "يمكنك تجربة دورة المراجعة والاعتماد الآن في بيئة تجريبية معزولة دون تسجيل دخول.",
        ],
        internalLink: {
          href: "/demo",
          label: "جرّب العرض التفاعلي لـ LedgerTray بدون تسجيل",
        },
      },
    ],
  },
  es: {
    slug: "free-receipt-spreadsheet-template",
    metaTitle: "Plantilla gratis de recibos para Google Sheets",
    metaDescription:
      "Plantillas CSV seguras para Google Sheets: EE. UU., Israel, Alemania, EAU y Omán (inglés y locales, 3 decimales OMR).",
    title: "Plantilla gratuita de recibos para Google Sheets (5 perfiles fiscales)",
    summary:
      "Descarga plantillas CSV seguras en dos versiones: archivos en inglés compatibles con LedgerTray (2 pestañas exactas) y archivos localizados independientes (alemán, hebreo y árabe). Sin registro ni correo.",
    readTime: "4 min de lectura",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Descarga una plantilla CSV segura frente a fórmulas",
        paragraphs: [
          "Cada archivo CSV incluye UTF-8 con BOM, saltos CRLF y 18 columnas en el mismo orden (A a R). Las filas de ejemplo usan proveedores ficticios (.example) para que compruebes las sumas antes de sustituirlas.",
          "Usa la versión English (LedgerTray) si más adelante quieres sincronización automática con LedgerTray, o la versión localizada (Deutsch, עברית, العربية) para llevar el registro de forma independiente.",
          "Los textos que empiezan por =, +, - o @ llevan un apóstrofo inicial para evitar la ejecución de fórmulas maliciosas en Excel o Google Sheets.",
        ],
        downloads: TEMPLATE_DOWNLOADS.es,
      },
      {
        heading: "2. Configura la hoja de Google Sheets de 2 pestañas",
        paragraphs: [
          "Para mantener compatibilidad con LedgerTray, conserva los nombres de pestaña y encabezados en inglés. Las fórmulas localizadas para DE, HE y AR están en sus respectivas versiones de esta guía.",
        ],
        steps: [
          `Crea una hoja nueva de Google Sheets y renombra la primera pestaña a ${INVOICES_TAB}.`,
          "Abre File -> Import -> Upload, selecciona el CSV en inglés y elige reemplazar la hoja actual.",
          `Añade una segunda pestaña llamada ${SUMMARY_TAB}, pega los encabezados en A1:F1 y pega la fórmula en A2.`,
          "Borra las filas de ejemplo desde la fila 2 cuando confirmes que el resumen agrupa solo filas con estado Approved.",
        ],
        code: `${INVOICES_HEADERS_CODE}\n\n${SUMMARY_SETUP_CODE}`,
      },
      {
        heading: "3. Notas regionales: Alemania, Israel y Omán (OMR)",
        paragraphs: [
          "Revisa estos puntos antes de compartir el archivo con tu gestoría o contable:",
        ],
        bullets: [
          "Alemania: ambas plantillas alemanas están pensadas únicamente para Beleg-Vorerfassung / Belegablage für den Steuerberater (organización previa de recibos para tu asesor). No son software contable certificado GoBD.",
          "Israel: las filas de Osek Murshe desglosan neto, 18% de IVA y total; las de Osek Patur usan 0% y 0.00 de impuesto.",
          "Omán (OMR) y Kuwait (KWD): tras importar el CSV en Google Sheets, formatea las columnas I, K y L (Subtotal, Tax Amount, Total) como #,##0.000 para conservar los 3 decimales visibles. LedgerTray almacena los importes en milésimas enteras internamente, mientras que el estilo por defecto de Sheets muestra #,##0.00.",
          "Configuración regional con punto y coma: si tu hoja de Google Sheets usa ; como separador de argumentos, cambia File -> Settings -> Locale a United States antes de pegar la fórmula en inglés, o sustituye las comas de separación por punto y coma.",
        ],
      },
      {
        heading: "4. Flujo de estados y categorías",
        paragraphs: [
          `La columna M admite tres estados: In Review, Approved y Returned (o sus equivalentes traducidos en los archivos locales). La pestaña ${SUMMARY_TAB} suma únicamente filas aprobadas separadas por mes y divisa para no mezclar monedas distintas.`,
          "Para las hojas compatibles con LedgerTray, conserva las categorías en inglés: Supplies, Software & Cloud, Meals & Entertainment, Marketing & Ads, Hardware & Equipment, Rent & Studio, Utilities, Professional Services, Travel & Transport, Bank & Insurance u Other.",
        ],
      },
      {
        heading: "5. Automatiza la carga cuando quieras",
        paragraphs: [
          "Puedes usar estas plantillas gratis por tu cuenta siempre. Cuando te canses de transcribir proveedores, NIF e IVA a mano, LedgerTray extrae datos de fotos y PDF con tu propia clave de IA (BYOK), detecta duplicados por proveedor y número de factura, ofrece revisión lado a lado y escribe directamente en la hoja inglesa dentro de tu Google Drive.",
          "Prueba el flujo completo ahora mismo en el sandbox interactivo sin iniciar sesión.",
        ],
        internalLink: {
          href: "/demo",
          label: "Probar la demo interactiva de LedgerTray (sin registro)",
        },
      },
    ],
  },
  de: {
    slug: "free-receipt-spreadsheet-template",
    metaTitle: "Kostenlose Beleg-Vorlage für Google Sheets (CSV)",
    metaDescription:
      "Formelsichere CSV-Vorlagen (Deutsch & Englisch) für Beleg-Vorerfassung: Deutschland (§19/19%/7%), USA, Israel, VAE und Oman.",
    title: "Kostenlose Google-Sheets-Belegvorlage (5 Steuerprofile)",
    summary:
      "Lade formelsichere CSV-Vorlagen in zwei Varianten herunter: lokalisiert für die eigenständige Nutzung mit dem Steuerberater (inkl. Deutsch) sowie auf Englisch kompatibel mit dem LedgerTray-Sync. Ohne Anmeldung oder E-Mail.",
    readTime: "4 Min. Lesezeit",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Formelsichere CSV-Vorlage herunterladen",
        paragraphs: [
          "Jede CSV-Datei nutzt UTF-8 mit BOM, CRLF-Zeilenenden und 18 Spalten in identischer Reihenfolge (A bis R). Alle Beispielzeilen enthalten fiktive .example-Lieferanten, damit du die Summen vor dem Austausch prüfen kannst.",
          "Nutze die lokalisierte Standalone-CSV (z. B. Deutsch) für eine rein deutsche Übersicht mit deinem Steuerberater, oder English (LedgerTray), wenn du das Sheet später automatisch mit LedgerTray verbinden möchtest.",
          "Textzellen mit führendem =, +, - oder @ werden mit einem Apostroph entschärft, damit Excel und Google Sheets keine eingeschleusten Formeln ausführen.",
        ],
        downloads: TEMPLATE_DOWNLOADS.de,
      },
      {
        heading: "2. Das 2-Tab-Google-Sheet einrichten",
        paragraphs: [
          "Für die deutsche Standalone-CSV nutzt die Formel unten Semikolons (;) und Backslashes (\\) für das deutsche Google-Sheets-Gebietsschema und summiert Zeilen mit Status 'Genehmigt'. Für die LedgerTray-kompatible englische CSV findest du die englische Formel direkt darunter (mit Kommas; stelle dafür ggf. Datei -> Einstellungen -> Gebietsschema auf Vereinigte Staaten).",
        ],
        steps: [
          `Lege ein leeres Google Sheet an und benenne das erste Tabellenblatt in Belege & Ausgaben (oder ${INVOICES_TAB} für die englische CSV) um.`,
          "Wähle Datei -> Importieren -> Hochladen, lade deine CSV-Vorlage hoch und ersetze das aktuelle Blatt.",
          `Erstelle einen zweiten Tab namens Monatsübersicht (oder ${SUMMARY_TAB}), füge die Kopfzeile in A1:F1 ein und die passende Formel unten in Zelle A2.`,
          "Lösche die Beispielzeilen ab Zeile 2, sobald du geprüft hast, dass nur genehmigte Zeilen summiert werden.",
        ],
        code: `${DE_LOCAL_SUMMARY_CODE}\n\n${INVOICES_HEADERS_CODE}\n\n${SUMMARY_SETUP_CODE}`,
      },
      {
        heading: "3. Wichtige Hinweise: Deutschland, Israel und OMR",
        paragraphs: [
          "Bitte beachte vor der Weitergabe an deine Steuerberatung diese Punkte:",
        ],
        bullets: [
          "Deutschland (wichtig): Beide deutschen Vorlagen dienen ausschließlich der Beleg-Vorerfassung und Belegablage für den Steuerberater. Sie sind KEINE GoBD-zertifizierte Buchhaltung und ersetzen weder DATEV noch die steuerliche Beratung.",
          "Zahlen mit Punkt im deutschen Gebietsschema: Falls Google Sheets Werte wie 650.00 als Text importiert, ersetze in Spalten I, K und L per Suchen & Ersetzen '.' durch ',' (oder stelle das Gebietsschema auf Vereinigte Staaten).",
          "Deutsches Gebietsschema (Formeln): Falls Google Sheets Funktionsnamen auf Deutsch erwartet, aktiviere unter Einstellungen -> Sprache/Gebietsschema englische Funktionsnamen oder lasse sie beim Einfügen automatisch umwandeln.",
          "Israel: Osek-Murshe-Zeilen trennen Netto, 18% MwSt. und Brutto; Osek-Patur-Belege nutzen 0% und 0.00 Steuerbetrag.",
          "Oman (OMR) und Kuwait (KWD): Formatiere die Spalten I, K und L nach dem Import als #,##0.000, damit alle drei Nachkommastellen sichtbar bleiben. LedgerTray speichert Beträge intern exakt in Tausendsteln (millis), nutzt für das Standard-Sheets-Styling aber #,##0.00.",
        ],
      },
      {
        heading: "4. Statuswerte und Kategorien",
        paragraphs: [
          "Die deutsche Standalone-CSV nutzt die Statuswerte Genehmigt, In Prüfung und Markiert sowie deutsche Kategorien (z. B. Miete & Studio, Material & Bedarf, Dienstleistungen). Die LedgerTray-kompatible englische CSV behält die englischen Status- und Kategoriewerte bei.",
        ],
      },
      {
        heading: "5. Wenn du nicht mehr alles abtippen willst",
        paragraphs: [
          `Diese Vorlagen bleiben dauerhaft kostenlos nutzbar. Wenn du Lieferanten, USt-IdNr. und Netto/MwSt.-Beträge nicht mehr manuell eintragen möchtest, liest LedgerTray Fotos und PDFs mit deinem eigenen KI-Key (BYOK), prüft Duplikate pro Lieferant und Rechnungsnummer, zeigt Scan und Felder nebeneinander und schreibt direkt in die englische 2-Tab-Struktur (${INVOICES_TAB} / ${SUMMARY_TAB}) in deinem Google Drive.`,
          "Du kannst den gesamten Prüf-Workflow jetzt ohne Login in der interaktiven Demo ausprobieren.",
        ],
        internalLink: {
          href: "/demo",
          label: "Interaktive LedgerTray-Demo ohne Login testen",
        },
      },
    ],
  },
};
