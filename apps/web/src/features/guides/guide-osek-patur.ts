import {
  DRIVE_ROOT_FOLDER,
  DRIVE_STATUS_FOLDERS,
  INVOICES_TAB,
  SUMMARY_TAB,
} from "@ledgertray/shared";
import type { AppLocale } from "@/i18n/routing";
import type { GuideDoc } from "./types";

export const OSEK_PATUR_GUIDE: Record<AppLocale, GuideDoc> = {
  en: {
    slug: "osek-patur-receipt-tracker",
    metaTitle: "Osek Patur & Murshe Receipt Tracker (Israel)",
    metaDescription:
      "Organize Israeli receipts (18% VAT / Osek Patur) in Google Drive & Sheets with email, Telegram, and accountant PDF.",
    title: "Receipt & expense tracker for Osek Patur and Osek Murshe in Google Drive",
    summary:
      "Stop digging through WhatsApp chats and email threads before your bi-monthly VAT or annual report. Collect incoming supplier receipts via camera, email, or Telegram, store originals in your own Google Drive, and export a clean RTL Hebrew PDF for your accountant.",
    readTime: "4 min read",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Important scope notice (not an invoicing system)",
        paragraphs: [
          "LedgerTray is strictly for collecting and organizing incoming supplier receipts and business expenses (הוצאות וקבלות) before handing them to your accountant (רו״ח / יועץ מס).",
          "It is NOT a replacement for an Israel Tax Authority-certified invoicing system (מערכת הפקת חשבוניות מאושרת / allocation numbers) and does not issue sales invoices, file reports, or provide tax advice. Always verify totals against original documents before filing.",
        ],
      },
      {
        heading: "2. Built-in Israel tax preset: 18% VAT & Osek Patur",
        paragraphs: [
          "Select Israel (IL) under Connections → Tax & Country to apply Israeli defaults automatically:",
        ],
        bullets: [
          "Osek Murshe / Ltd: toggle VAT registered on to split Subtotal, 18% VAT (מע״מ), and Gross Total, while capturing Supplier Dealer ID (עוסק מורשה / ח.פ.).",
          "Osek Patur / VAT-exempt: toggle VAT registered off so expenses log at 0% tax rate and 0.00 tax amount, keeping totals equal to what you actually paid.",
          `Multi-currency ready: ILS (₪) by default alongside USD, EUR, and other currencies without ever mixing currencies in the ${SUMMARY_TAB} tab.`,
        ],
      },
      {
        heading: "3. Capture receipts via email, Telegram, or phone camera",
        paragraphs: [
          "Every receipt lands in one calm review queue instead of scattered folders:",
        ],
        steps: [
          "Free tier: upload PDFs/photos from mobile or desktop, or forward digital supplier receipts to your personal LedgerTray email address.",
          "Pro tier ($6/mo, $49/yr, or $99 Lifetime): forward photos and PDFs straight to the Telegram bot while on the go.",
          "Extract fields with your own BYOK AI key (Gemini free tier works with no credit card), double-check the vendor, date, Dealer ID, and 18% VAT split, and click Approve.",
          `Originals move to ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} in your Google Drive and sync to the English ${INVOICES_TAB} and ${SUMMARY_TAB} tabs in your linked Google Sheet.`,
        ],
      },
      {
        heading: "4. Hand off a clean RTL Hebrew PDF & CSV to your accountant",
        paragraphs: [
          "At month-end or bi-monthly reporting time, open Export on Pro plans to download a properly shaped RTL Hebrew (or LTR English) period summary PDF grouped by tax rate and category, plus a formula-safe Excel CSV. Your Google Drive folder stays organized permanently even if you cancel Pro.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "Download the free Israel Google Sheets CSV template",
        },
      },
    ],
  },
  he: {
    slug: "osek-patur-receipt-tracker",
    metaTitle: "ניהול קבלות לעוסק פטור ומורשה ב-Drive",
    metaDescription:
      "ריכוז קבלות והוצאות לעוסק פטור ומורשה ב-Google Drive ו-Sheets, כולל מע״מ 18%, טלגרם ו-PDF לרואה חשבון.",
    title: "ניהול קבלות והוצאות לעוסק פטור ועוסק מורשה ב-Google Drive ו-Sheets",
    summary:
      "במקום לחפש קבלות ב-WhatsApp ובמיילים רגע לפני הדיווח הדו-חודשי או השנתי, מרכזים את כל ההוצאות הנכנסות במייל או בטלגרם, שומרים את הקבצים ב-Google Drive הפרטי שלכם ומייצאים דוח PDF נקי בעברית לרואה החשבון.",
    readTime: "4 דקות קריאה",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. הבהרה חשובה: איסוף הוצאות בלבד, לא הפקת חשבוניות",
        paragraphs: [
          "LedgerTray מיועדת אך ורק לאיסוף, סידור וסיכום של קבלות וחשבוניות הוצאה נכנסות כהכנה לרואה חשבון או יועץ מס.",
          "המערכת אינה תחליף למערכת הפקת חשבוניות מאושרת של רשות המסים (כולל מספרי הקצאה), אינה מפיקה חשבוניות ללקוחות, אינה מגישה דוחות ואינה מהווה ייעוץ מס. יש לאמת תמיד את הנתונים מול המסמכים המקוריים לפני הגשה.",
        ],
      },
      {
        heading: "2. פרופיל מס לישראל: 18% מע״מ ועוסק פטור",
        paragraphs: [
          "בחרו ישראל (IL) תחת חיבורים ← מס ומדינה כדי להתאים את ברירות המחדל לעסק שלכם:",
        ],
        bullets: [
          "עוסק מורשה / חברה בע״מ: השאירו רישום מע״מ פעיל כדי להפריד נטו, 18% מע״מ וסה״כ ולשמור מספר עוסק מורשה / ח.פ. של הספק.",
          "עוסק פטור: כבו את רישום המע״מ כך שהוצאות יירשמו עם 0% מע״מ וסכום מס 0.00 בהתאם למה ששולם בפועל.",
          "ריבוי מטבעות: שקל חדש (ILS) כברירת מחדל לצד USD, EUR ומטבעות נוספים, ללא ערבוב מטבעות בלשונית הסיכום.",
        ],
      },
      {
        heading: "3. העברת קבלות במצלמה, במייל או בטלגרם",
        paragraphs: [
          "כל מסמך נכנס לתור בדיקה אחד ומסודר לפני השמירה הסופית:",
        ],
        steps: [
          "במסלול החינמי (Free): צלמו מהנייד, העלו קובץ PDF, או העבירו קבלות ספקים לכתובת המייל האישית שלכם ב-LedgerTray.",
          "במסלול Pro ($6 לחודש, $49 לשנה או $99 חד-פעמי): שלחו תמונות ו-PDF ישירות לבוט הטלגרם מכל מקום.",
          "חלצו נתונים עם מפתח AI אישי (למשל Gemini חינמי ללא כרטיס אשראי), בדקו ספק, תאריך, ח.פ. ופיצול 18% מע״מ, ולחצו אישור.",
          `הקבצים המקוריים נשמרים בתיקיית ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} ב-Google Drive שלכם ונרשמים בגיליון Sheets בלשוניות ${INVOICES_TAB} ו-${SUMMARY_TAB}.`,
        ],
      },
      {
        heading: "4. דוח PDF בעברית RTL ו-CSV לרואה החשבון",
        paragraphs: [
          "בסוף כל חודש או תקופת דיווח ניתן לייצא במסלול Pro דוח סיכום תקופתי ב-PDF עם עברית RTL תקינה (או אנגלית LTR) לצד קובץ CSV בטוח ל-Excel לפי שיעור מע״מ וקטגוריה. גם אם תבטלו את המנוי, כל הקבצים והשורות נשארים ב-Drive שלכם לתמיד.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "הורדת תבנית CSV חינמית לישראל ב-Google Sheets",
        },
      },
    ],
  },
  ar: {
    slug: "osek-patur-receipt-tracker",
    metaTitle: "تتبع إيصالات Osek Patur وMurshe",
    metaDescription:
      "نظّم إيصالات المصروفات في إسرائيل (ضريبة 18% أو Osek Patur) داخل Google Drive وSheets مع PDF للمحاسب.",
    title: "تتبع إيصالات ومصروفات Osek Patur وOsek Murshe في Google Drive وSheets",
    summary:
      "بدلاً من البحث عن الإيصالات في المحادثات والبريد الإلكتروني قبل موعد التقرير، اجمع إيصالات الموردين عبر الكاميرا أو البريد أو Telegram واحفظها داخل Google Drive الخاص بك مع تقرير PDF منظّم للمحاسب.",
    readTime: "4 دقائق للقراءة",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. تنويه مهم: جمع مصروفات فقط وليس نظام فوترة معتمد",
        paragraphs: [
          "يُستخدم LedgerTray حصرياً لجمع وتنظيم الإيصالات والفواتير الواردة (المصروفات) تمهيداً لإرسالها إلى المحاسب أو المستشار الضريبي.",
          "التطبيق ليس بديلاً عن نظام إصدار الفواتير المعتمد من سلطة الضرائب الإسرائيلية (أو أرقام التخصيص الضريبي)، ولا يُصدر فواتير مبيعات ولا يقدّم استشارات ضريبية.",
        ],
      },
      {
        heading: "2. إعداد إسرائيل المدمج: ضريبة 18% وOsek Patur",
        paragraphs: [
          "اختر إسرائيل (IL) من الاتصالات ← الضريبة والدولة لتطبيق الإعدادات المناسبة:",
        ],
        bullets: [
          "Osek Murshe / شركة: أبقِ خيار التسجيل الضريبي مفعّلاً لفصل الصافي وضريبة 18% والإجمالي مع حفظ الرقم الضريبي للمورد.",
          "Osek Patur (معفى من الضريبة): عطّل خيار الضريبة لتُسجّل المصروفات بنسبة 0% ومبلغ ضريبة 0.00.",
          "تعدد العملات: الشيكل ILS افتراضياً مع دعم USD وEUR وغيرها دون دمج العملات في الملخص.",
        ],
      },
      {
        heading: "3. التقاط الإيصالات عبر البريد أو Telegram أو الكاميرا",
        paragraphs: [
          "تصل جميع الإيصالات إلى قائمة مراجعة واحدة قبل الأرشفة:",
        ],
        steps: [
          "في الباقة المجانية: ارفع الصور أو ملفات PDF، أو أعد توجيه فواتير الموردين إلى بريدك الشخصي في LedgerTray.",
          "في باقة Pro (6 دولارات شهرياً أو 49 دولاراً سنوياً أو 99 دولاراً دفعة واحدة): أرسل الإيصالات مباشرة إلى بوت Telegram.",
          "استخرج البيانات بمفتاح AI خاص بك (مفتاح Gemini المجاني متاح بدون بطاقة)، راجع التفاصيل ثم اعتمد الإيصال.",
          `تُحفظ الملفات الأصلية داخل ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} في Google Drive مع مزامنة تبويبي ${INVOICES_TAB} و${SUMMARY_TAB} في Google Sheets.`,
        ],
      },
      {
        heading: "4. تصدير PDF بضبط RTL وملف CSV للمحاسب",
        paragraphs: [
          "عند نهاية الفترة، صدّر من باقة Pro ملخصاً بصيغة PDF (مع دعم كامل للعبرية والعربية من اليمين إلى اليسار) وملف CSV آمن لبرنامج Excel، مع بقاء جميع ملفاتك دائماً في Google Drive.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "تحميل قالب CSV المجاني لـ Google Sheets",
        },
      },
    ],
  },
  es: {
    slug: "osek-patur-receipt-tracker",
    metaTitle: "Control de recibos Osek Patur y Murshe",
    metaDescription:
      "Organiza gastos en Israel (18% IVA / Osek Patur) en Google Drive y Sheets con Telegram, email y PDF contable.",
    title: "Control de recibos y gastos para Osek Patur y Osek Murshe en Google Drive",
    summary:
      "Reúne recibos de proveedores por cámara, email o Telegram, archívalos en tu propio Google Drive y entrega a tu contador un resumen PDF limpio en hebreo RTL o inglés LTR sin depender de chats dispersos.",
    readTime: "4 min de lectura",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Aviso importante: solo gastos entrantes, no facturación certificada",
        paragraphs: [
          "LedgerTray sirve exclusivamente para recopilar y organizar recibos y facturas de gastos entrantes antes de enviarlos a tu contador.",
          "NO sustituye a un sistema de emisión de facturas certificado por la Autoridad Tributaria de Israel (ni números de asignación de facturas) ni constituye asesoría fiscal. Verifica siempre las cifras frente a los documentos originales.",
        ],
      },
      {
        heading: "2. Perfil fiscal de Israel: 18% IVA y Osek Patur",
        paragraphs: [
          "Selecciona Israel (IL) en Conexiones → Impuestos y país:",
        ],
        bullets: [
          "Osek Murshe / Ltd: mantén activo el registro de IVA para desglosar neto, 18% de IVA y total junto con el Dealer ID del proveedor.",
          "Osek Patur / exento: desactiva el registro de IVA para registrar gastos con 0% y 0.00 de impuesto.",
          "Multidivisa real: ILS (₪) por defecto junto con USD, EUR y otras monedas sin mezclarlas en el resumen.",
        ],
      },
      {
        heading: "3. Captura por email, Telegram o cámara móvil",
        paragraphs: [
          "Cada comprobante pasa por una cola de revisión única antes de archivarse:",
        ],
        steps: [
          "Plan Free: sube PDF o fotos, o reenvía recibos digitales a tu dirección de email personal en LedgerTray.",
          "Plan Pro ($6/mes, $49/año o $99 Lifetime): envía recibos directamente al bot de Telegram desde el móvil.",
          "Extrae datos con tu propia clave BYOK (Gemini gratis sin tarjeta), revisa los importes y pulsa Aprobar.",
          `El original se archiva en ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} dentro de tu Drive y se refleja en las pestañas ${INVOICES_TAB} y ${SUMMARY_TAB} de Google Sheets.`,
        ],
      },
      {
        heading: "4. Exporta PDF (RTL/LTR) y CSV para tu contador",
        paragraphs: [
          "Al cierre de mes o bimestre, exporta desde Pro un resumen PDF agrupado por tipo de impuesto y categoría más un CSV seguro para Excel. Todos los archivos permanecen en tu Google Drive para siempre.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "Descargar la plantilla CSV gratuita para Israel",
        },
      },
    ],
  },
  de: {
    slug: "osek-patur-receipt-tracker",
    metaTitle: "Beleg-Tracker für Osek Patur & Murshe (Israel)",
    metaDescription:
      "Eingangsbelege in Israel (18% MwSt. / Osek Patur) in Google Drive & Sheets mit Telegram und PDF.",
    title: "Eingangsbelege für Osek Patur und Osek Murshe in Google Drive verwalten",
    summary:
      "Statt Belege vor dem Berichtstermin aus Chats und Postfächern zusammenzusuchen, leitest du Eingangsrechnungen per Kamera, E-Mail oder Telegram weiter, speicherst Originale im eigenen Google Drive und exportierst ein sauberes PDF (RTL/LTR) für deine Steuerberatung.",
    readTime: "4 Min. Lesezeit",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Wichtiger Hinweis: kein zertifiziertes Rechnungssystem",
        paragraphs: [
          "LedgerTray dient ausschließlich zur Sammlung und Vor-Sortierung von Eingangsbelegen und Ausgaben für den Steuerberater.",
          "Es ersetzt ausdrücklich KEIN von der israelischen Steuerbehörde zertifiziertes Fakturierungsprogramm (inkl. Zuteilungsnummern), stellt keine Ausgangsrechnungen aus und leistet keine Steuerberatung.",
        ],
      },
      {
        heading: "2. Israel-Steuerprofil: 18% MwSt. & Osek Patur",
        paragraphs: [
          "Wähle unter Verbindungen → Steuern & Land das Profil Israel (IL):",
        ],
        bullets: [
          "Osek Murshe / Ltd: MwSt.-Registrierung aktiv lassen, um Netto, 18% MwSt. und Brutto inklusive Lieferanten-ID getrennt zu erfassen.",
          "Osek Patur / steuerbefreit: MwSt.-Registrierung deaktivieren, damit Ausgaben mit 0% und 0.00 Steuerbetrag gebucht werden.",
          "Mehrwährungsfähig: ILS (₪) als Standard neben USD, EUR und weiteren Währungen – sauber getrennt in der Übersicht.",
        ],
      },
      {
        heading: "3. Belege per E-Mail, Telegram oder Kamera erfassen",
        paragraphs: [
          "Alle Dokumente landen zunächst in einer übersichtlichen Prüfliste:",
        ],
        steps: [
          "Free-Tarif: PDFs/Fotos hochladen oder digitale Belege an deine persönliche LedgerTray-E-Mail weiterleiten.",
          "Pro-Tarif ($6/Monat, $49/Jahr oder $99 einmalig Lifetime): Belege unterwegs direkt an den Telegram-Bot senden.",
          "Felder per eigenem BYOK-KI-Key (z. B. Gemini Free Tier ohne Karte) auslesen, prüfen und freigeben.",
          `Originale werden in ${DRIVE_ROOT_FOLDER}/YYYY-MM/${DRIVE_STATUS_FOLDERS.approved} im eigenen Drive abgelegt und in die englischen Tabellenreiter ${INVOICES_TAB} und ${SUMMARY_TAB} synchronisiert.`,
        ],
      },
      {
        heading: "4. PDF-Übersicht (RTL/LTR) und CSV für die Steuerberatung",
        paragraphs: [
          "Zum Monats- oder Berichtsabschluss exportierst du in Pro ein übersichtliches PDF (inkl. korrektem hebräischen RTL-Layout) sowie ein formelsicheres Excel-CSV. Alle Dateien verbleiben dauerhaft in deinem Google Drive.",
        ],
        internalLink: {
          href: "/guides/free-receipt-spreadsheet-template",
          label: "Kostenlose Israel-CSV-Vorlage für Google Sheets herunterladen",
        },
      },
    ],
  },
};
