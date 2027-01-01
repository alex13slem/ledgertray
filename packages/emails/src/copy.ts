import type {
  BillingStatusEvent,
  EmailLocale,
  FeedbackCategory,
  InboundFailureReason,
} from "./types";

export interface LocaleEmailCopy {
  openApp: string;
  manageNotifications: string;
  unsubscribe: string;
  operatorLine: string;
  marketingFooterNote: string;
  transactionalFooterNote: string;
  welcome: {
    subject: string;
    preheader: string;
    heading: string;
    greeting: (name?: string) => string;
    intro: string;
    inboundLabel: string;
    stepsHeading: string;
    steps: [string, string, string];
    cta: string;
  };
  proActivated: {
    subject: (planLabel: string) => string;
    preheader: string;
    badge: string;
    heading: string;
    greeting: (name?: string) => string;
    bodyRecurring: string;
    bodyLifetime: string;
    planLabel: string;
    billingLabel: string;
    billingLifetime: string;
    billingRecurring: string;
    unlockedLabel: string;
    unlockedValue: string;
    receiptNote: string;
    cta: string;
  };
  inboundFailed: {
    subject: string;
    preheader: string;
    badge: string;
    heading: string;
    intro: string;
    reasonLabel: string;
    subjectLabel: string;
    reasons: Record<InboundFailureReason, string>;
    nextStep: string;
    cta: string;
  };
  doubleOptIn: {
    subject: string;
    preheader: string;
    heading: string;
    intro: string;
    detailLabel: string;
    detailValue: string;
    cta: string;
    expiryNote: string;
  };
  billingStatus: {
    planLabel: string;
    statusLabel: string;
    effectiveLabel: string;
    driveSafeNote: string;
    events: Record<
      BillingStatusEvent,
      {
        subject: string;
        preheader: string;
        badge: string;
        heading: string;
        body: string;
        statusValue: string;
        cta: string;
      }
    >;
  };
}

export const FEEDBACK_LABELS: {
  subjectPrefix: Record<FeedbackCategory, string>;
  badge: Record<FeedbackCategory, string>;
  heading: string;
  preheader: string;
  categoryLabel: string;
  senderLabel: string;
  modeLabel: string;
  planLabel: string;
  localeLabel: string;
  pageLabel: string;
  browserLabel: string;
  messageHeading: string;
  anonymous: string;
} = {
  subjectPrefix: {
    bug: "Bug report",
    feature: "Feature request",
    question: "Question",
  },
  badge: {
    bug: "Bug report",
    feature: "Feature request",
    question: "Question",
  },
  heading: "New in-app feedback",
  preheader: "Submitted via the LedgerTray Feedback dialog.",
  categoryLabel: "Category",
  senderLabel: "From",
  modeLabel: "Mode",
  planLabel: "Plan",
  localeLabel: "Locale & Country",
  pageLabel: "Page",
  browserLabel: "Browser",
  messageHeading: "Message",
  anonymous: "No email provided",
};

export const EMAIL_COPY: Record<EmailLocale, LocaleEmailCopy> = {
  en: {
    openApp: "Open workspace",
    manageNotifications: "Manage notifications",
    unsubscribe: "Unsubscribe",
    operatorLine: "LedgerTray · support@ledgertray.com",
    marketingFooterNote:
      "You received this because you confirmed product updates from LedgerTray.",
    transactionalFooterNote:
      "This is an account notification related to your LedgerTray workspace.",
    welcome: {
      subject: "Your LedgerTray workspace is ready",
      preheader: "Three quick steps to route receipts into your Google Drive and Sheets.",
      heading: "Your workspace is ready",
      greeting: (name) => (name ? `Hi ${name},` : "Hello,"),
      intro:
        "Every receipt you upload or forward goes straight into your own Google Drive folders and Google Sheet. LedgerTray never keeps copies of your documents.",
      inboundLabel: "Receipt forwarding address",
      stepsHeading: "Quick setup",
      steps: [
        "Connect your own AI key in Connections to scan photos and PDFs automatically.",
        "Upload a receipt, use Share on Android, or forward an invoice to your personal address.",
        "Review the extracted tax split and approve it to record the row in Google Sheets.",
      ],
      cta: "Open workspace",
    },
    proActivated: {
      subject: (planLabel) => `LedgerTray ${planLabel} is active`,
      preheader: "Your workspace now has full Pro exports, Telegram forwarding, and automations.",
      badge: "Pro active",
      heading: "Pro access is active",
      greeting: (name) => (name ? `Hi ${name},` : "Hello,"),
      bodyRecurring:
        "Your subscription is confirmed and Pro features are unlocked in your workspace.",
      bodyLifetime:
        "Your one-time Pro Lifetime license is confirmed. All Pro features are permanently unlocked with no recurring fees.",
      planLabel: "Plan",
      billingLabel: "Billing",
      billingLifetime: "One-time payment (no renewal)",
      billingRecurring: "Managed via Paddle subscription",
      unlockedLabel: "Unlocked",
      unlockedValue: "Accountant PDF & CSV export, Telegram bot, webhooks, MCP",
      receiptNote:
        "Your official tax invoice is sent separately by Paddle.com Market Limited (Merchant of Record).",
      cta: "Open workspace",
    },
    inboundFailed: {
      subject: "A forwarded receipt could not be imported",
      preheader: "Review the file format or size and re-send your receipt to LedgerTray.",
      badge: "Not imported",
      heading: "Forwarded receipt skipped",
      intro: "We received a forwarded email for your workspace, but no readable receipt could be imported.",
      reasonLabel: "Reason",
      subjectLabel: "Email subject",
      reasons: {
        no_supported_content: "No supported PDF, image attachment, or text body was found.",
        file_too_large: "Attachment exceeded the 5 MB inbound email limit.",
        unsupported_type: "File format is not supported. Use PDF, JPG, PNG, WebP, or HEIC.",
      },
      nextStep: "Compress or re-export the file as PDF/JPG and forward it again, or upload it directly in your workspace.",
      cta: "Open workspace",
    },
    doubleOptIn: {
      subject: "Confirm your LedgerTray updates subscription",
      preheader: "One click to confirm product updates and seasonal bookkeeping checklists.",
      heading: "Confirm your email address",
      intro:
        "You asked to receive occasional product updates and practical bookkeeping checklists from LedgerTray. Confirm below to activate the subscription.",
      detailLabel: "Frequency",
      detailValue: "Occasional product releases & tax-season guides (no spam)",
      cta: "Confirm subscription",
      expiryNote:
        "This confirmation link expires in 48 hours. If you did not request this, you can safely ignore this message.",
    },
    billingStatus: {
      planLabel: "Plan",
      statusLabel: "Status",
      effectiveLabel: "Effective date",
      driveSafeNote: "Your receipts in Google Drive and rows in Google Sheets remain completely untouched.",
      events: {
        subscription_canceled: {
          subject: "Your LedgerTray subscription was canceled",
          preheader: "Your workspace reverts to Free Core with all Drive files intact.",
          badge: "Subscription canceled",
          heading: "Subscription canceled",
          body: "Your recurring LedgerTray Pro subscription has been canceled. You can continue using Free Core (upload, Share Target, forwarding email, BYOK AI, and Drive/Sheets sync) or re-subscribe anytime.",
          statusValue: "Canceled",
          cta: "Manage billing",
        },
        subscription_past_due: {
          subject: "Action needed: LedgerTray payment failed",
          preheader: "Update your payment method in the Paddle portal to keep Pro active.",
          badge: "Payment past due",
          heading: "Payment could not be processed",
          body: "Paddle could not process your latest renewal payment. Update your payment method in the billing portal to avoid losing access to Telegram forwarding, accountant exports, webhooks, and MCP.",
          statusValue: "Past due",
          cta: "Update payment method",
        },
        payment_refunded: {
          subject: "Your LedgerTray refund has been processed",
          preheader: "Paddle confirmed your refund and updated your billing status.",
          badge: "Refund processed",
          heading: "Refund confirmed",
          body: "Your refund has been processed by Paddle.com Market Limited (Merchant of Record). It typically appears on your original payment method within 5 to 10 business days.",
          statusValue: "Refunded",
          cta: "Open workspace",
        },
      },
    },
  },
  de: {
    openApp: "Arbeitsbereich öffnen",
    manageNotifications: "Benachrichtigungen verwalten",
    unsubscribe: "Abmelden",
    operatorLine: "LedgerTray · support@ledgertray.com",
    marketingFooterNote:
      "Du erhältst diese E-Mail, weil du Produkt-Updates von LedgerTray bestätigt hast.",
    transactionalFooterNote:
      "Dies ist eine kontobezogene Benachrichtigung zu deinem LedgerTray-Arbeitsbereich.",
    welcome: {
      subject: "Dein LedgerTray-Arbeitsbereich ist bereit",
      preheader: "Drei kurze Schritte für deine Belege in Google Drive und Google Sheets.",
      heading: "Dein Arbeitsbereich ist bereit",
      greeting: (name) => (name ? `Hallo ${name},` : "Hallo,"),
      intro:
        "Jeder hochgeladene oder weitergeleitete Beleg landet direkt in deinen eigenen Google-Drive-Ordnern und deinem Google Sheet. LedgerTray speichert keine Kopien.",
      inboundLabel: "Weiterleitungsadresse",
      stepsHeading: "Schnelle Einrichtung",
      steps: [
        "Hinterlege unter Verbindungen deinen eigenen API-Schlüssel für automatische Texterkennung.",
        "Lade einen Beleg hoch, teile ihn auf Android oder leite ihn per E-Mail weiter.",
        "Prüfe Netto-, Steuer- und Bruttobetrag und gib den Beleg für Google Sheets frei.",
      ],
      cta: "Arbeitsbereich öffnen",
    },
    proActivated: {
      subject: (planLabel) => `LedgerTray ${planLabel} ist aktiv`,
      preheader: "PDF-/CSV-Exporte für die Steuerberatung, Telegram-Bot und Webhooks sind freigeschaltet.",
      badge: "Pro aktiv",
      heading: "Pro-Zugang ist freigeschaltet",
      greeting: (name) => (name ? `Hallo ${name},` : "Hallo,"),
      bodyRecurring:
        "Dein Abo ist bestätigt und alle Pro-Funktionen stehen sofort in deinem Arbeitsbereich bereit.",
      bodyLifetime:
        "Deine einmalige Pro-Lifetime-Lizenz ist bestätigt. Alle Pro-Funktionen sind dauerhaft ohne laufende Kosten freigeschaltet.",
      planLabel: "Tarif",
      billingLabel: "Abrechnung",
      billingLifetime: "Einmalzahlung (keine Verlängerung)",
      billingRecurring: "Verwaltet über Paddle-Abo",
      unlockedLabel: "Freigeschaltet",
      unlockedValue: "PDF- & CSV-Export, Telegram-Bot, Webhooks, MCP",
      receiptNote:
        "Die offizielle Steuerrechnung erhältst du separat von Paddle.com Market Limited (Merchant of Record).",
      cta: "Arbeitsbereich öffnen",
    },
    inboundFailed: {
      subject: "Ein weitergeleiteter Beleg konnte nicht importiert werden",
      preheader: "Prüfe Dateiformat oder -größe und sende den Beleg erneut.",
      badge: "Nicht importiert",
      heading: "Beleg übersprungen",
      intro:
        "Für deinen Arbeitsbereich ging eine E-Mail ein, daraus konnte jedoch kein lesbarer Beleg importiert werden.",
      reasonLabel: "Grund",
      subjectLabel: "Betreff",
      reasons: {
        no_supported_content: "Kein unterstütztes PDF, Bild oder lesbarer Textinhalt gefunden.",
        file_too_large: "Der Anhang überschreitet das Limit von 5 MB.",
        unsupported_type: "Dateiformat wird nicht unterstützt. Nutze PDF, JPG, PNG, WebP oder HEIC.",
      },
      nextStep:
        "Komprimiere die Datei oder lade sie direkt im Arbeitsbereich hoch.",
      cta: "Arbeitsbereich öffnen",
    },
    doubleOptIn: {
      subject: "Bitte bestätige deine Anmeldung für LedgerTray-Updates",
      preheader: "Ein Klick genügt, um Produkt-Updates und Checklisten zu erhalten.",
      heading: "E-Mail-Adresse bestätigen",
      intro:
        "Du möchtest gelegentliche Produkt-Updates und praktische Checklisten von LedgerTray erhalten. Bestätige deine Adresse mit einem Klick.",
      detailLabel: "Häufigkeit",
      detailValue: "Gelegentliche Releases & Checklisten zur Steuerperiode",
      cta: "Anmeldung bestätigen",
      expiryNote:
        "Dieser Link ist 48 Stunden gültig. Falls du dich nicht angemeldet hast, ignoriere diese Nachricht einfach.",
    },
    billingStatus: {
      planLabel: "Tarif",
      statusLabel: "Status",
      effectiveLabel: "Wirksam ab",
      driveSafeNote: "Deine Belege in Google Drive und dein Google Sheet bleiben vollständig unverändert.",
      events: {
        subscription_canceled: {
          subject: "Dein LedgerTray-Abo wurde gekündigt",
          preheader: "Dein Arbeitsbereich wechselt zu Free Core — alle Drive-Dateien bleiben erhalten.",
          badge: "Abo gekündigt",
          heading: "Abo gekündigt",
          body: "Dein laufendes LedgerTray-Pro-Abo wurde gekündigt. Du kannst Free Core weiterhin nutzen oder jederzeit wieder upgraden.",
          statusValue: "Gekündigt",
          cta: "Abrechnung verwalten",
        },
        subscription_past_due: {
          subject: "Handlung erforderlich: LedgerTray-Zahlung fehlgeschlagen",
          preheader: "Aktualisiere deine Zahlungsmethode im Paddle-Portal, um Pro zu behalten.",
          badge: "Zahlung ausstehend",
          heading: "Zahlung konnte nicht verarbeitet werden",
          body: "Paddle konnte deine letzte Verlängerungszahlung nicht einziehen. Bitte aktualisiere deine Zahlungsmethode im Abrechnungsportal, um Pro-Funktionen ohne Unterbrechung weiterzunutzen.",
          statusValue: "Ausstehend",
          cta: "Zahlungsmethode aktualisieren",
        },
        payment_refunded: {
          subject: "Deine LedgerTray-Rückerstattung wurde bearbeitet",
          preheader: "Paddle hat deine Rückerstattung bestätigt.",
          badge: "Erstattet",
          heading: "Rückerstattung bestätigt",
          body: "Deine Rückerstattung wurde von Paddle.com Market Limited (Merchant of Record) bearbeitet. Der Betrag erscheint in der Regel innerhalb von 5 bis 10 Werktagen auf deinem ursprünglichen Zahlungsmittel.",
          statusValue: "Erstattet",
          cta: "Arbeitsbereich öffnen",
        },
      },
    },
  },
  he: {
    openApp: "פתיחת סביבת העבודה",
    manageNotifications: "ניהול התראות",
    unsubscribe: "הסרה מרשימת התפוצה",
    operatorLine: "LedgerTray · support@ledgertray.com",
    marketingFooterNote:
      "קיבלת הודעה זו לאחר שאישרת קבלת עדכונים מ-LedgerTray.",
    transactionalFooterNote:
      "זוהי התראת חשבון הקשורה לסביבת העבודה שלך ב-LedgerTray.",
    welcome: {
      subject: "סביבת העבודה שלך ב-LedgerTray מוכנה",
      preheader: "שלושה צעדים קצרים להעברת קבלות ישירות ל-Google Drive ול-Sheets.",
      heading: "סביבת העבודה מוכנה",
      greeting: (name) => (name ? `שלום ${name},` : "שלום,"),
      intro:
        "כל קבלה שתעלה או תעביר נשמרת ישירות בתיקיות Google Drive ובגיליון Google Sheets שלך. LedgerTray אינה שומרת עותקים.",
      inboundLabel: "כתובת להעברת קבלות",
      stepsHeading: "הגדרה מהירה",
      steps: [
        "חבר את מפתח ה-AI האישי שלך בלשונית חיבורים לפענוח אוטומטי של צילומים וקובצי PDF.",
        "העלה קבלה, שתף מאנדרואיד או העבר חשבונית לכתובת האישית שלך.",
        "בדוק את פירוט המע\"מ ואשר כדי לשמור את השורה ב-Google Sheets.",
      ],
      cta: "פתיחת סביבת העבודה",
    },
    proActivated: {
      subject: (planLabel) => `תוכנית ${planLabel} ב-LedgerTray פעילה`,
      preheader: "ייצוא PDF/CSV לרואה חשבון, בוט טלגרם ואוטומציות פתוחים כעת.",
      badge: "Pro פעיל",
      heading: "גישת Pro הופעלה",
      greeting: (name) => (name ? `שלום ${name},` : "שלום,"),
      bodyRecurring:
        "המנוי אושר וכל יכולות Pro פתוחות כעת בסביבת העבודה שלך.",
      bodyLifetime:
        "רישיון Pro Lifetime החד-פעמי אושר. כל יכולות Pro פתוחות לצמיתות ללא חיובים חוזרים.",
      planLabel: "תוכנית",
      billingLabel: "חיוב",
      billingLifetime: "תשלום חד-פעמי (ללא חידוש)",
      billingRecurring: "מנוהל דרך מנוי Paddle",
      unlockedLabel: "נפתח לשימוש",
      unlockedValue: "ייצוא PDF ו-CSV לרואה חשבון, טלגרם, Webhooks ו-MCP",
      receiptNote:
        "חשבונית המס הרשמית נשלחת בנפרד על ידי Paddle.com Market Limited (Merchant of Record).",
      cta: "פתיחת סביבת העבודה",
    },
    inboundFailed: {
      subject: "קבלה שהועברה באימייל לא יובאה",
      preheader: "בדוק את פורמט הקובץ או גודלו ושלח שוב ל-LedgerTray.",
      badge: "לא יובא",
      heading: "דילוג על קבלה שהועברה",
      intro: "קיבלנו אימייל עבור סביבת העבודה שלך, אך לא נמצאה קבלה תקינה לייבוא.",
      reasonLabel: "סיבה",
      subjectLabel: "נושא האימייל",
      reasons: {
        no_supported_content: "לא נמצא קובץ PDF, תמונה נתמכת או טקסט קריא.",
        file_too_large: "גודל הקובץ חורג מהמגבלה של 5 MB.",
        unsupported_type: "פורמט הקובץ אינו נתמך. השתמש ב-PDF, JPG, PNG, WebP או HEIC.",
      },
      nextStep: "כווץ או שמור מחדש כ-PDF/JPG ושלח שוב, או העלה ישירות בסביבת העבודה.",
      cta: "פתיחת סביבת העבודה",
    },
    doubleOptIn: {
      subject: "אישור הרשמה לעדכונים מ-LedgerTray",
      preheader: "לחיצה אחת לאישור קבלת עדכוני מוצר ורשימות בדיקה.",
      heading: "אשר את כתובת האימייל",
      intro:
        "ביקשת לקבל עדכוני מוצר ומדריכים פרקטיים לניהול הוצאות מ-LedgerTray. לחץ למטה כדי להפעיל את ההרשמה.",
      detailLabel: "תדירות",
      detailValue: "עדכוני גרסה ומדריכים עונתיים בלבד (ללא ספאם)",
      cta: "אישור הרשמה",
      expiryNote:
        "הקישור תקף ל-48 שעות. אם לא ביקשת זאת, ניתן להתעלם מההודעה.",
    },
    billingStatus: {
      planLabel: "תוכנית",
      statusLabel: "סטטוס",
      effectiveLabel: "תאריך כניסה לתוקף",
      driveSafeNote: "הקבלות שלך ב-Google Drive והשורות ב-Google Sheets נשארות ללא כל שינוי.",
      events: {
        subscription_canceled: {
          subject: "המנוי שלך ב-LedgerTray בוטל",
          preheader: "סביבת העבודה תעבור ל-Free Core וכל הקבצים ב-Drive יישמרו.",
          badge: "המנוי בוטל",
          heading: "המנוי בוטל",
          body: "מנוי LedgerTray Pro המתחדש שלך בוטל. ניתן להמשיך להשתמש בחבילת Free Core או לשדרג מחדש בכל עת.",
          statusValue: "מבוטל",
          cta: "ניהול חיובים",
        },
        subscription_past_due: {
          subject: "נדרשת פעולה: התשלום ל-LedgerTray נכשל",
          preheader: "עדכן את אמצעי התשלום בפורטל Paddle כדי לשמור על גישת Pro.",
          badge: "פיגור בתשלום",
          heading: "לא ניתן לעבד את התשלום",
          body: "Paddle לא הצליחה לגבות את חידוש המנוי האחרון. עדכן את אמצעי התשלום בפורטל החיובים כדי למנוע הפסקה בבוט טלגרם, ייצוא לרואה חשבון ואוטומציות.",
          statusValue: "ממתין לתשלום",
          cta: "עדכון אמצעי תשלום",
        },
        payment_refunded: {
          subject: "ההחזר הכספי מ-LedgerTray טופל",
          preheader: "Paddle אישרה את ההחזר הכספי.",
          badge: "הוחזר",
          heading: "ההחזר הכספי אושר",
          body: "ההחזר הכספי עובד על ידי Paddle.com Market Limited (Merchant of Record). בדרך כלל הוא יופיע באמצעי התשלום המקורי בתוך 5 עד 10 ימי עסקים.",
          statusValue: "הוחזר",
          cta: "פתיחת סביבת העבודה",
        },
      },
    },
  },
  ar: {
    openApp: "فتح مساحة العمل",
    manageNotifications: "إدارة الإشعارات",
    unsubscribe: "إلغاء الاشتراك",
    operatorLine: "LedgerTray · support@ledgertray.com",
    marketingFooterNote:
      "وصلك هذا البريد لأنك أكّدت الاشتراك في تحديثات LedgerTray.",
    transactionalFooterNote:
      "هذا إشعار متعلق بحسابك ومساحة عملك في LedgerTray.",
    welcome: {
      subject: "مساحة عملك في LedgerTray جاهزة",
      preheader: "ثلاث خطوات سريعة لحفظ الإيصالات مباشرة في Google Drive وSheets.",
      heading: "مساحة العمل جاهزة",
      greeting: (name) => (name ? `مرحبًا ${name}،` : "مرحبًا،"),
      intro:
        "كل إيصال ترفعه أو تعيد توجيهه يُحفظ مباشرة في مجلدات Google Drive وجدول Google Sheets الخاص بك. لا يحتفظ LedgerTray بنسخ من مستنداتك.",
      inboundLabel: "عنوان إعادة توجيه الإيصالات",
      stepsHeading: "إعداد سريع",
      steps: [
        "اربط مفتاح الذكاء الاصطناعي الخاص بك من تبويب الاتصالات لقراءة الصور وملفات PDF تلقائيًا.",
        "ارفع إيصالًا أو شاركه من أندرويد أو أعد توجيهه إلى عنوانك الشخصي.",
        "راجع تفاصيل الضريبة واعتمد الإيصال لتسجيله في Google Sheets.",
      ],
      cta: "فتح مساحة العمل",
    },
    proActivated: {
      subject: (planLabel) => `تم تفعيل باقة ${planLabel} في LedgerTray`,
      preheader: "أصبح تصدير PDF وCSV وبوت تيليجرام والأتمتة متاحة الآن.",
      badge: "Pro مفعّلة",
      heading: "تم تفعيل مزايا Pro",
      greeting: (name) => (name ? `مرحبًا ${name}،` : "مرحبًا،"),
      bodyRecurring:
        "تم تأكيد اشتراكك وتفعيل جميع مزايا Pro في مساحة عملك.",
      bodyLifetime:
        "تم تأكيد رخصة Pro Lifetime لمرة واحدة. جميع مزايا Pro مفعّلة بشكل دائم دون رسوم متكررة.",
      planLabel: "الباقة",
      billingLabel: "الفوترة",
      billingLifetime: "دفعة واحدة (بدون تجديد)",
      billingRecurring: "مُدارة عبر اشتراك Paddle",
      unlockedLabel: "المزايا المفتوحة",
      unlockedValue: "تصدير PDF وCSV للمحاسب، تيليجرام، Webhooks وMCP",
      receiptNote:
        "تُرسل الفاتورة الضريبية الرسمية بشكل منفصل من Paddle.com Market Limited (Merchant of Record).",
      cta: "فتح مساحة العمل",
    },
    inboundFailed: {
      subject: "تعذّر استيراد إيصال مُعاد توجيهه",
      preheader: "تحقق من صيغة الملف أو حجمه وأعد الإرسال إلى LedgerTray.",
      badge: "لم يُستورد",
      heading: "تم تخطّي الإيصال",
      intro: "استلمنا رسالة بريد إلكتروني لمساحة عملك، لكن لم نتمكن من استيراد إيصال مقروء.",
      reasonLabel: "السبب",
      subjectLabel: "موضوع الرسالة",
      reasons: {
        no_supported_content: "لم يُعثر على مرفق PDF أو صورة مدعومة أو نص مقروء.",
        file_too_large: "تجاوز المرفق حد 5 ميجابايت المسموح به.",
        unsupported_type: "صيغة الملف غير مدعومة. استخدم PDF أو JPG أو PNG أو WebP أو HEIC.",
      },
      nextStep: "اضغط الملف أو صدّره بصيغة PDF/JPG وأعد إرساله، أو ارفعه مباشرة في مساحة العمل.",
      cta: "فتح مساحة العمل",
    },
    doubleOptIn: {
      subject: "تأكيد اشتراكك في تحديثات LedgerTray",
      preheader: "نقرة واحدة لتأكيد تلقي تحديثات المنتج وقوائم المراجعة.",
      heading: "تأكيد البريد الإلكتروني",
      intro:
        "طلبت تلقي تحديثات المنتج والأدلة العملية لتنظيم المصروفات من LedgerTray. أكّد اشتراكك بالضغط أدناه.",
      detailLabel: "التكرار",
      detailValue: "إصدارات المنتج وأدلة موسم الضرائب فقط (بدون رسائل مزعجة)",
      cta: "تأكيد الاشتراك",
      expiryNote:
        "ينتهي هذا الرابط خلال 48 ساعة. إذا لم تطلب الاشتراك يمكنك تجاهل هذه الرسالة.",
    },
    billingStatus: {
      planLabel: "الباقة",
      statusLabel: "الحالة",
      effectiveLabel: "تاريخ السريان",
      driveSafeNote: "تظل جميع إيصالاتك في Google Drive وصفوف Google Sheets كما هي دون أي تغيير.",
      events: {
        subscription_canceled: {
          subject: "تم إلغاء اشتراكك في LedgerTray",
          preheader: "تعود مساحة عملك إلى باقة Free Core مع بقاء ملفات Drive كاملة.",
          badge: "تم إلغاء الاشتراك",
          heading: "تم إلغاء الاشتراك",
          body: "تم إلغاء اشتراكك المتجدد في LedgerTray Pro. يمكنك الاستمرار في استخدام باقة Free Core أو إعادة الاشتراك في أي وقت.",
          statusValue: "ملغي",
          cta: "إدارة الفوترة",
        },
        subscription_past_due: {
          subject: "إجراء مطلوب: فشل دفع LedgerTray",
          preheader: "حدّث وسيلة الدفع في بوابة Paddle للحفاظ على باقة Pro.",
          badge: "دفع متأخر",
          heading: "تعذّرت معالجة الدفع",
          body: "تعذّر على Paddle تحصيل دفعة التجديد الأخيرة. يرجى تحديث وسيلة الدفع في بوابة الفوترة للاستمرار في استخدام بوت تيليجرام والتصدير والأتمتة.",
          statusValue: "بانتظار الدفع",
          cta: "تحديث وسيلة الدفع",
        },
        payment_refunded: {
          subject: "تمت معالجة استرداد المبلغ من LedgerTray",
          preheader: "أكّدت Paddle استرداد مبلغك.",
          badge: "تم الاسترداد",
          heading: "تم تأكيد الاسترداد",
          body: "تمت معالجة الاسترداد عبر Paddle.com Market Limited (Merchant of Record). يظهر المبلغ عادةً في وسيلة الدفع الأصلية خلال 5 إلى 10 أيام عمل.",
          statusValue: "مُسترد",
          cta: "فتح مساحة العمل",
        },
      },
    },
  },
  es: {
    openApp: "Abrir espacio de trabajo",
    manageNotifications: "Gestionar notificaciones",
    unsubscribe: "Darse de baja",
    operatorLine: "LedgerTray · support@ledgertray.com",
    marketingFooterNote:
      "Recibes este correo porque confirmaste las novedades de LedgerTray.",
    transactionalFooterNote:
      "Esta es una notificación relacionada con tu espacio de trabajo en LedgerTray.",
    welcome: {
      subject: "Tu espacio de trabajo de LedgerTray está listo",
      preheader: "Tres pasos rápidos para guardar recibos en tu Google Drive y Google Sheets.",
      heading: "Tu espacio de trabajo está listo",
      greeting: (name) => (name ? `Hola ${name},` : "Hola,"),
      intro:
        "Cada recibo que subes o reenvías se guarda directamente en tus carpetas de Google Drive y tu hoja de Google Sheets. LedgerTray no almacena copias.",
      inboundLabel: "Dirección para reenviar recibos",
      stepsHeading: "Configuración rápida",
      steps: [
        "Conecta tu propia clave de IA en Conexiones para extraer datos de fotos y PDF automáticamente.",
        "Sube un recibo, compártelo desde Android o reenvía una factura a tu dirección personal.",
        "Revisa el desglose fiscal y apruébalo para registrarlo en Google Sheets.",
      ],
      cta: "Abrir espacio de trabajo",
    },
    proActivated: {
      subject: (planLabel) => `LedgerTray ${planLabel} está activo`,
      preheader: "Las exportaciones PDF/CSV, Telegram y automatizaciones ya están disponibles.",
      badge: "Pro activo",
      heading: "Tu acceso Pro está activo",
      greeting: (name) => (name ? `Hola ${name},` : "Hola,"),
      bodyRecurring:
        "Tu suscripción está confirmada y las funciones Pro ya están desbloqueadas.",
      bodyLifetime:
        "Tu licencia única Pro Lifetime está confirmada. Todas las funciones Pro quedan activas de forma permanente sin pagos recurrentes.",
      planLabel: "Plan",
      billingLabel: "Facturación",
      billingLifetime: "Pago único (sin renovación)",
      billingRecurring: "Gestionado mediante Paddle",
      unlockedLabel: "Desbloqueado",
      unlockedValue: "Exportación PDF y CSV para gestoría, Telegram, webhooks y MCP",
      receiptNote:
        "Paddle.com Market Limited (Merchant of Record) envía tu factura fiscal oficial por separado.",
      cta: "Abrir espacio de trabajo",
    },
    inboundFailed: {
      subject: "No se pudo importar un recibo reenviado",
      preheader: "Revisa el formato o tamaño del archivo y vuelve a enviarlo a LedgerTray.",
      badge: "No importado",
      heading: "Recibo omitido",
      intro:
        "Recibimos un correo para tu espacio de trabajo, pero no se pudo importar ningún recibo legible.",
      reasonLabel: "Motivo",
      subjectLabel: "Asunto",
      reasons: {
        no_supported_content: "No se encontró ningún PDF, imagen compatible ni texto legible.",
        file_too_large: "El archivo adjunto supera el límite de 5 MB.",
        unsupported_type: "Formato no compatible. Usa PDF, JPG, PNG, WebP o HEIC.",
      },
      nextStep: "Comprime el archivo o súbelo directamente en tu espacio de trabajo.",
      cta: "Abrir espacio de trabajo",
    },
    doubleOptIn: {
      subject: "Confirma tu suscripción a las novedades de LedgerTray",
      preheader: "Un clic para confirmar novedades del producto y listas fiscales.",
      heading: "Confirma tu correo electrónico",
      intro:
        "Has solicitado recibir novedades ocasionales y guías prácticas de contabilidad de LedgerTray. Confirma abajo para activar la suscripción.",
      detailLabel: "Frecuencia",
      detailValue: "Lanzamientos y guías fiscales ocasionales (sin spam)",
      cta: "Confirmar suscripción",
      expiryNote:
        "Este enlace caduca en 48 horas. Si no solicitaste la suscripción, puedes ignorar este correo.",
    },
    billingStatus: {
      planLabel: "Plan",
      statusLabel: "Estado",
      effectiveLabel: "Fecha efectiva",
      driveSafeNote: "Tus recibos en Google Drive y las filas de Google Sheets permanecen intactos.",
      events: {
        subscription_canceled: {
          subject: "Tu suscripción de LedgerTray ha sido cancelada",
          preheader: "Tu espacio vuelve a Free Core y tus archivos de Drive siguen intactos.",
          badge: "Suscripción cancelada",
          heading: "Suscripción cancelada",
          body: "Tu suscripción recurrente de LedgerTray Pro ha sido cancelada. Puedes seguir usando Free Core o volver a suscribirte cuando quieras.",
          statusValue: "Cancelada",
          cta: "Gestionar facturación",
        },
        subscription_past_due: {
          subject: "Acción necesaria: fallo en el pago de LedgerTray",
          preheader: "Actualiza tu método de pago en el portal de Paddle para mantener Pro.",
          badge: "Pago pendiente",
          heading: "No se pudo procesar el pago",
          body: "Paddle no pudo procesar tu último pago de renovación. Actualiza tu método de pago en el portal de facturación para mantener Telegram, exportaciones, webhooks y MCP.",
          statusValue: "Pendiente",
          cta: "Actualizar método de pago",
        },
        payment_refunded: {
          subject: "Tu reembolso de LedgerTray ha sido procesado",
          preheader: "Paddle ha confirmado tu reembolso.",
          badge: "Reembolsado",
          heading: "Reembolso confirmado",
          body: "Tu reembolso ha sido procesado por Paddle.com Market Limited (Merchant of Record). Suele reflejarse en tu método de pago original en 5 a 10 días laborables.",
          statusValue: "Reembolsado",
          cta: "Abrir espacio de trabajo",
        },
      },
    },
  },
};
