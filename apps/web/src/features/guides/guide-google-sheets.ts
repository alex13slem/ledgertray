import type { AppLocale } from "@/i18n/routing";
import type { GuideDoc } from "./types";

export const GOOGLE_SHEETS_GUIDE: Record<AppLocale, GuideDoc> = {
  en: {
    slug: "google-sheets-receipt-tracker",
    metaTitle: "Receipt Tracker Inside Google Drive & Sheets",
    metaDescription:
      "How LedgerTray organizes receipt files in Google Drive and structured VAT rows in a 2-tab Google Sheet you fully own.",
    title: "How LedgerTray turns Google Drive & Sheets into a calm receipt ledger",
    summary:
      "Instead of trapping years of accounting records inside a proprietary SaaS database, LedgerTray files every original scan in your Google Drive and keeps every row inside your own Google Sheet.",
    readTime: "3 min read",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Narrow drive.file permission only",
        paragraphs: [
          "When you connect Google Drive, LedgerTray requests only the non-sensitive drive.file scope. It can see only the folder and spreadsheet it creates — never your existing files, photos, or Gmail inbox.",
        ],
      },
      {
        heading: "2. Clean folder structure & 2-tab spreadsheet",
        paragraphs: [
          "Every receipt is filed automatically into monthly folders separated by review status, while the linked Google Sheet stays clean and formula-safe for Excel and accountants.",
        ],
        bullets: [
          "LedgerTray/YYYY-MM/Approved and LedgerTray/YYYY-MM/In Review hold your original PDFs and photos.",
          "Tab 1 (Invoices) records Invoice #, Dates, Vendor, Supplier Tax ID, Category, Currency, Subtotal, Tax %, Tax Amount, Total, Status, Source, and a direct Drive link.",
          "Tab 2 (Summary) aggregates approved totals by month and currency without mixing currencies together.",
        ],
      },
      {
        heading: "3. Integer-millis math & 11 country tax profiles",
        paragraphs: [
          "Financial amounts are stored in exact integer thousandths (millis) so currencies with 3 decimals like Omani Rial (OMR 12.600) are never rounded incorrectly to 2 decimals.",
          "Country presets cover IL (18% VAT / Osek Patur), AE (5% / TRN), OM (5% / 3 decimals), SA (15%), DE (19%/7% / Kleinunternehmer), AT, CH, ES, GB, US, and International.",
        ],
      },
      {
        heading: "4. Accountant-ready PDF & CSV exports",
        paragraphs: [
          "On Pro plans you can generate a clean period summary PDF (with full Hebrew and Arabic RTL shaping) plus a formula-safe Excel CSV in one click — and leave anytime while keeping every file and row in Google Drive.",
        ],
      },
    ],
  },
  he: {
    slug: "google-sheets-receipt-tracker",
    metaTitle: "ניהול קבלות בתוך Google Drive ו-Google Sheets",
    metaDescription:
      "כיצד LedgerTray מסדר קובצי קבלות ב-Google Drive וטבלת מע״מ נקייה ב-Google Sheets שבבעלותכם המלאה.",
    title: "איך LedgerTray הופך את Google Drive ו-Sheets ליומן קבלות מסודר",
    summary:
      "במקום לנעול שנים של מסמכים אצל ספק SaaS, כל קבלה נשמרת ישירות ב-Google Drive שלכם וכל שורה נרשמת בגיליון Google Sheets פרטי.",
    readTime: "3 דקות קריאה",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. הרשאת drive.file מצומצמת בלבד",
        paragraphs: [
          "המערכת אינה קוראת את שאר הקבצים ב-Drive או את תיבת ה-Gmail שלכם — יש לה גישה רק לתיקייה ולגיליון שהיא יוצרת.",
        ],
      },
      {
        heading: "2. מבנה תיקיות נקי וגיליון עם 2 לשוניות",
        paragraphs: [
          "המסמכים ממוינים לפי חודש וסטטוס אישור, והגיליון נשאר קריא ומוכן לרואה החשבון.",
        ],
        bullets: [
          "תיקיות LedgerTray/YYYY-MM/Approved ו-In Review שומרות את הסריקות המקוריות.",
          "לשונית Invoices מרכזת ספק, ח.פ./עוסק מורשה, תאריכים, נטו, מע״מ, סה״כ, קטגוריה וקישור לקובץ.",
          "לשונית Summary מסכמת הוצאות מאושרות לפי חודש ומטבע ללא ערבוב מטבעות.",
        ],
      },
      {
        heading: "3. חישוב מדויק ל-11 מדינות ומע״מ",
        paragraphs: [
          "סכומים נשמרים בדיוק של אלפיות (כולל 3 ספרות למטבע כמו OMR), עם פרופילים מוכנים לישראל (18% מע״מ / עוסק פטור), איחוד האמירויות, עומאן, גרמניה, ארה״ב ועוד.",
        ],
      },
      {
        heading: "4. דוח PDF ו-CSV לרואה חשבון",
        paragraphs: [
          "במסלול Pro ניתן לייצא סיכום תקופתי ב-PDF (כולל עברית וערבית RTL תקינים) וקובץ CSV בטוח ל-Excel.",
        ],
      },
    ],
  },
  ar: {
    slug: "google-sheets-receipt-tracker",
    metaTitle: "تتبع الإيصالات داخل Google Drive وGoogle Sheets",
    metaDescription:
      "كيف ينظم LedgerTray ملفات الإيصالات داخل Google Drive وجدول Google Sheets ثنائي التبويبات مملوك لك بالكامل.",
    title: "كيف يحوّل LedgerTray حسابك في Google Drive إلى سجل إيصالات منظم",
    summary:
      "بدلاً من حبس بياناتك المحاسبية في قاعدة بيانات خارجية، يحفظ LedgerTray كل إيصال أصلي داخل Google Drive وكل سجل في Google Sheets الخاص بك.",
    readTime: "3 دقائق للقراءة",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. صلاحية drive.file المحدودة فقط",
        paragraphs: [
          "لا يصل التطبيق إلى بقية ملفاتك أو بريد Gmail؛ تقتصر الصلاحية على المجلد والجدول اللذين ينشئهما.",
        ],
      },
      {
        heading: "2. هيكل مجلدات واضح وجدول من تبويبين",
        paragraphs: [
          "تُحفظ الإيصالات شهرياً حسب الحالة لتبقى جاهزة للمراجعة والمحاسب.",
        ],
        bullets: [
          "المجلدات LedgerTray/YYYY-MM/Approved و In Review تضم ملفات PDF والصور الأصلية.",
          "التبويب الأول Invoices يحوي المورد والرقم الضريبي والتاريخ والصافي والضريبة والإجمالي ورابط الملف.",
          "التبويب الثاني Summary يجمع الإجماليات المعتمدة حسب الشهر والعملة دون خلط العملات.",
        ],
      },
      {
        heading: "3. دقة 3 خانات للريال العُماني و11 ملفاً ضريبياً",
        paragraphs: [
          "تُخزَّن المبالغ بدقة الألفية حتى لا تُقرَّب عملات مثل OMR (12.600) خطأً إلى خانتين عشريتين، مع إعدادات جاهزة للإمارات وعُمان والسعودية وإسرائيل وألمانيا وأمريكا وغيرها.",
        ],
      },
      {
        heading: "4. تصدير PDF وCSV جاهز للمحاسب",
        paragraphs: [
          "في باقة Pro يمكنك إنشاء تقرير PDF يدعم العربية والعبرية من اليمين إلى اليسار مع ملف CSV آمن لـ Excel.",
        ],
      },
    ],
  },
  es: {
    slug: "google-sheets-receipt-tracker",
    metaTitle: "Control de Recibos en Google Drive y Sheets",
    metaDescription:
      "Cómo LedgerTray organiza recibos originales en Google Drive y desgloses de IVA en una hoja de Google Sheets propia.",
    title: "Cómo LedgerTray convierte Google Drive y Sheets en tu registro de gastos",
    summary:
      "En lugar de bloquear tus documentos en una plataforma cerrada, LedgerTray guarda cada recibo en tu Google Drive y cada asiento en tu hoja de cálculo.",
    readTime: "3 min de lectura",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Solo permiso drive.file",
        paragraphs: [
          "LedgerTray nunca accede a tu Gmail ni a otros archivos de tu Drive: únicamente gestiona su propia carpeta y hoja de cálculo.",
        ],
      },
      {
        heading: "2. Carpetas por mes y hoja con 2 pestañas",
        paragraphs: [
          "Tus documentos quedan listos para tu gestoría o contable en cualquier momento.",
        ],
        bullets: [
          "Carpetas LedgerTray/YYYY-MM/Approved e In Review con los archivos originales.",
          "Pestaña Invoices con proveedor, NIF/CIF, fechas, base imponible, IVA, total, categoría y enlace directo.",
          "Pestaña Summary con totales aprobados por mes y divisa sin mezclar monedas.",
        ],
      },
      {
        heading: "3. Cálculo exacto y 11 perfiles fiscales",
        paragraphs: [
          "Los importes se guardan en milésimas enteras (incluidos 3 decimales para OMR) con perfiles para España (IVA 21%/10%/4%), Alemania, Reino Unido, EE. UU., Israel, EAU y Omán.",
        ],
      },
      {
        heading: "4. Exportación PDF y CSV para tu gestoría",
        paragraphs: [
          "Con Pro puedes descargar resúmenes en PDF (LTR y RTL) y CSV seguro para Excel en un clic.",
        ],
      },
    ],
  },
  de: {
    slug: "google-sheets-receipt-tracker",
    metaTitle: "Belegverwaltung direkt in Google Drive & Sheets",
    metaDescription:
      "So organisiert LedgerTray Originalbelege in Google Drive und MwSt.-Zeilen in einem eigenen Google Sheet mit 2 Tabs.",
    title: "So macht LedgerTray Google Drive & Sheets zur ruhigen Belegablage",
    summary:
      "Statt Belege jahrelang in einer fremden Cloud einzuschließen, liegen alle Scans in deinem eigenen Google Drive und alle Zeilen in deinem Google Sheet.",
    readTime: "3 Min. Lesezeit",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Nur die schmale drive.file-Berechtigung",
        paragraphs: [
          "LedgerTray hat keinen Zugriff auf Gmail oder andere Drive-Dateien – ausschließlich auf den selbst angelegten Ordner und das Sheet.",
        ],
      },
      {
        heading: "2. Monatsordner & 2-Tab-Tabelle",
        paragraphs: [
          "Belege sind sofort nach Monat und Prüfstatus geordnet und jederzeit für den Steuerberater exportierbar.",
        ],
        bullets: [
          "Ordner LedgerTray/YYYY-MM/Approved und In Review speichern Original-PDFs und Fotos.",
          "Tab Invoices führt Lieferant, USt-IdNr., Datum, Netto, MwSt., Brutto, Kategorie und Drive-Link.",
          "Tab Summary summiert freigegebene Beträge sauber nach Monat und Währung.",
        ],
      },
      {
        heading: "3. Exakte Integer-Arithmetik & 11 Steuerprofile",
        paragraphs: [
          "Beträge werden exakt in Tausendsteln gespeichert (inkl. 3 Nachkommastellen für OMR) – mit Profilen für Deutschland (19%/7% / Kleinunternehmer §19), Österreich, Schweiz, Spanien, UK, USA, Israel, VAE und Oman.",
        ],
      },
      {
        heading: "4. PDF- & CSV-Export für die Steuerberatung",
        paragraphs: [
          "Mit Pro erstellst du mit einem Klick saubere Periodenberichte als PDF und formelsicheres Excel-CSV.",
        ],
      },
    ],
  },
};
