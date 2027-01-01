import {
  OPERATOR_ADDRESS,
  OPERATOR_EMAIL,
  OPERATOR_NAME,
  OPERATOR_REGISTRY,
  OPERATOR_TAX_ID,
} from "@/config/brand";
import type { AppLocale } from "@/i18n/routing";

export type LegalDocKind = "privacy" | "terms" | "refunds";

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface LegalDocument {
  title: string;
  subtitle: string;
  updatedLabel: string;
  updatedDate: string;
  backLabel: string;
  switchPrivacyLabel: string;
  switchTermsLabel: string;
  switchRefundsLabel: string;
  controllerTitle: string;
  controllerLines: string[];
  sections: LegalSection[];
}

// Wrap Latin product names in LTR isolate marks so Arabic/Hebrew prose never glues them.
const lt = (s: string) => `\u2066${s}\u2069`;

const OPERATOR_EN = [
  OPERATOR_NAME,
  OPERATOR_TAX_ID ? `Tax ID / Identification Number: ${OPERATOR_TAX_ID}` : "",
  OPERATOR_REGISTRY ? `Registered with ${OPERATOR_REGISTRY}` : "",
  OPERATOR_ADDRESS ? `Address: ${OPERATOR_ADDRESS}` : "",
  `Contact email (privacy & DPA requests): ${OPERATOR_EMAIL}`,
].filter(Boolean);

const OPERATOR_HE = [
  lt(OPERATOR_NAME),
  OPERATOR_TAX_ID ? `מספר מס / זיהוי: ${lt(OPERATOR_TAX_ID)}` : "",
  OPERATOR_REGISTRY ? `רשום ב: ${lt(OPERATOR_REGISTRY)}` : "",
  OPERATOR_ADDRESS ? `כתובת: ${lt(OPERATOR_ADDRESS)}` : "",
  `דוא״ל (פרטיות ובקשות ${lt("DPA")}): ${lt(OPERATOR_EMAIL)}`,
].filter(Boolean);

const OPERATOR_AR = [
  lt(OPERATOR_NAME),
  OPERATOR_TAX_ID ? `الرقم الضريبي: ${lt(OPERATOR_TAX_ID)}` : "",
  OPERATOR_REGISTRY ? `مسجل لدى: ${lt(OPERATOR_REGISTRY)}` : "",
  OPERATOR_ADDRESS ? `العنوان: ${lt(OPERATOR_ADDRESS)}` : "",
  `البريد الإلكتروني (الخصوصية وطلبات ${lt("DPA")}): ${lt(OPERATOR_EMAIL)}`,
].filter(Boolean);

const OPERATOR_ES = [
  OPERATOR_NAME,
  OPERATOR_TAX_ID ? `Número fiscal / ID: ${OPERATOR_TAX_ID}` : "",
  OPERATOR_REGISTRY ? `Registrado en: ${OPERATOR_REGISTRY}` : "",
  OPERATOR_ADDRESS ? `Dirección: ${OPERATOR_ADDRESS}` : "",
  `Correo de contacto (privacidad y DPA): ${OPERATOR_EMAIL}`,
].filter(Boolean);

const OPERATOR_DE = [
  OPERATOR_NAME,
  OPERATOR_TAX_ID ? `Steuer-ID / Registernummer: ${OPERATOR_TAX_ID}` : "",
  OPERATOR_REGISTRY ? `Eingetragen bei: ${OPERATOR_REGISTRY}` : "",
  OPERATOR_ADDRESS ? `Anschrift: ${OPERATOR_ADDRESS}` : "",
  `Kontakt-E-Mail (Datenschutz & AVV/DPA): ${OPERATOR_EMAIL}`,
].filter(Boolean);

export const LEGAL_CONTENT: Record<AppLocale, Record<LegalDocKind, LegalDocument>> = {
  en: {
    privacy: {
      title: "Privacy Policy",
      subtitle:
        "How LedgerTray handles your Google Drive database, subprocessors, BYOK AI keys, and GDPR rights.",
      updatedLabel: "Last updated",
      updatedDate: "December 29, 2026",
      backLabel: "Back to LedgerTray",
      switchPrivacyLabel: "Privacy Policy",
      switchTermsLabel: "Terms & Conditions",
      switchRefundsLabel: "Refund Policy",
      controllerTitle: "Data Controller / Operator",
      controllerLines: OPERATOR_EN,
      sections: [
        {
          heading: "1. Your Google account is your persistent database",
          body: [
            "LedgerTray requests the narrow drive.file permission to create and manage only the LedgerTray folder and spreadsheet inside your Google Drive. Persistent receipt files, vendor records, amounts, and tax rows remain in your Google account.",
            "On our Cloud Run and Firestore infrastructure (region europe-west1), we store account plumbing: profile email and name, country/VAT preferences, optional Business Tax ID, encrypted OAuth/API tokens, optional Telegram chat bindings, deduplication email Message-IDs, last 5 webhook delivery statuses, hashed MCP Bearer tokens, subscription status, and lightweight real-time sync pulse IDs (no vendor names or invoice numbers are persisted to Firestore). Uploaded files and forwarded emails transit API memory transiently during processing, and spreadsheet rows may be cached in server RAM for up to 15 seconds.",
          ],
        },
        {
          heading: "2. Google API Limited Use Disclosure",
          body: [
            "LedgerTray's use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
            "LedgerTray requests only the non-sensitive drive.file scope for the folder and spreadsheet it creates, with no Gmail inbox access. Google Workspace data is never sold, used for advertising, or used by LedgerTray to train AI models.",
          ],
        },
        {
          heading: "3. Bring Your Own AI Key (Strict BYOK) & Free-Tier Notice",
          body: [
            "LedgerTray does not host AI models and never trains AI models on your receipts. When you connect Google Gemini, OpenAI, Anthropic, or OpenRouter, your API key is encrypted at rest using AES-256-GCM and sent exclusively to your selected provider when extracting a document.",
            "Important: Your receipts are governed by the terms of your chosen AI provider. Free API tiers (such as Google AI Studio free tier) may permit that provider to review or use submitted prompts and images to improve its models. If your business requires zero-data-retention or no-training guarantees, connect a paid business API tier.",
          ],
        },
        {
          heading: "4. Subprocessors, Inbound Email, Telegram & Payments",
          body: [
            "Subprocessors used to operate LedgerTray: Google Cloud Platform / Firebase (Cloud Run, Cloud Firestore, Firebase Auth — europe-west1 hosting and real-time sync); Cloudflare (DNS, CDN, and Email Routing Worker that transiently parses inbound receipt emails sent to receipts+<token>@ledgertray.com); Resend (outbound transactional notifications and double opt-in product updates with one-click unsubscribe); Paddle.com Market Limited (Merchant of Record and paddle.js checkout — LedgerTray never sees raw card numbers); Telegram Messenger (optional, only if you link the bot); and your chosen BYOK AI provider.",
            "Optional Pro outbound webhooks send signed HTTPS POST events to the URL you configure; MCP tokens are stored solely as SHA-256 hashes.",
          ],
        },
        {
          heading: "5. GDPR Lawful Bases, Transfers, Retention & Cookies",
          body: [
            "We process personal data to perform our contract with you (Art. 6(1)(b) GDPR), comply with legal/billing obligations (Art. 6(1)(c)), and maintain security and abuse prevention (Art. 6(1)(f)). Because our operator is established in Georgia (no EU/UK adequacy decision), we rely on contract necessity (Art. 49(1)(b)) and EU Standard Contractual Clauses with subprocessors where applicable.",
            "Retention: Account data and encrypted tokens persist until you disconnect or delete your account; deduplication Message-IDs are capped at 500; webhook logs retain the last 5 deliveries; billing records are retained by Paddle per statutory tax law. Strictly necessary storage includes session/auth cookies (lt_session, lt_oauth_nonce), locale preference (NEXT_LOCALE), Firebase Auth IndexedDB, and Paddle checkout cookies.",
          ],
        },
        {
          heading: "6. Your Rights, DPA & Deletion",
          body: [
            `You may disconnect Google Drive, remove your AI key, rotate your inbound email address, revoke MCP tokens, disable webhooks, or unlink Telegram at any time in Connections. Under GDPR/UK GDPR/applicable law you have rights of access, rectification, erasure, restriction, portability, objection, and the right to lodge a complaint with a supervisory authority. For account deletion or a Data Processing Addendum (DPA/AVV), email ${OPERATOR_EMAIL}.`,
          ],
        },
      ],
    },
    terms: {
      title: "Terms & Conditions",
      subtitle:
        "Clear operating rules for LedgerTray, an informational bookkeeping infrastructure tool.",
      updatedLabel: "Last updated",
      updatedDate: "December 29, 2026",
      backLabel: "Back to LedgerTray",
      switchPrivacyLabel: "Privacy Policy",
      switchTermsLabel: "Terms & Conditions",
      switchRefundsLabel: "Refund Policy",
      controllerTitle: "Service Operator",
      controllerLines: OPERATOR_EN,
      sections: [
        {
          heading: "1. Service Scope — Not Certified Accounting or Tax Advice",
          body: [
            "LedgerTray organizes receipts, invoices, tax splits, and export summaries inside your Google Drive and Google Sheets. LedgerTray is software infrastructure only — it is not a bank, licensed accountant, tax advisor, certified bookkeeping system, or statutory archive.",
            "LedgerTray is NOT certified for GoBD immutable archiving (Germany), Israel Bookkeeping Directives (הוראות ניהול ספרים) or Allocation Number (חשבונית ישראל) validation, ZATCA Phase 1/2 (Saudi Arabia), VeriFactu / TicketBAI (Spain), or HMRC Making Tax Digital (UK). You remain solely responsible for statutory record retention (often 4–10 years) and verifying every figure against original supplier documents before tax filing.",
          ],
        },
        {
          heading: "2. Strict BYOK & Accuracy Responsibility",
          body: [
            "Automated OCR extraction requires your own third-party API key (Google Gemini, OpenAI, Anthropic, or OpenRouter). AI extraction can misread amounts, tax rates, currencies, or supplier IDs. You must review all fields, VAT deductibility, and duplicate flags before approving or sharing reports.",
          ],
        },
        {
          heading: "3. Free Core, Pro, Pro Lifetime & Merchant of Record",
          body: [
            "Core manual upload, Android Share Target, personal email forwarding, BYOK extraction, and Google Drive/Sheets sync are free. Optional Pro subscriptions (Telegram forwarding, accountant PDF/CSV exports, outbound webhooks, and MCP access) and the one-time Pro Lifetime license (perpetual Pro access for the operational lifetime of the LedgerTray service, with no recurring charges) are sold through Paddle.com Market Limited as Merchant of Record. Displayed prices exclude applicable VAT/sales tax, which Paddle calculates at checkout.",
          ],
        },
        {
          heading: "4. Warranty Disclaimer, Liability & Acceptable Use",
          body: [
            "The service is provided \"AS IS\" and \"AS AVAILABLE\" without warranties of uninterrupted availability or tax compliance. To the maximum extent permitted by law, LedgerTray's total aggregate liability is limited to the fees you actually paid in the 12 months preceding the claim, and excludes indirect or consequential damages, tax penalties, or losses resulting from editing/deleting files directly in Google Drive.",
            "You may not use LedgerTray for unlawful processing, abuse rate limits, or upload malware. We may suspend accounts violating these terms.",
          ],
        },
        {
          heading: "5. Governing Law, Language & Contact",
          body: [
            `These terms are governed by the laws of Georgia without affecting mandatory consumer protections in your country of residence. In case of any conflict between translations, the English version prevails. Questions: ${OPERATOR_EMAIL}.`,
          ],
        },
      ],
    },
    refunds: {
      title: "Refund Policy",
      subtitle:
        "14-day refund policy for LedgerTray Pro subscriptions and the one-time Pro Lifetime license.",
      updatedLabel: "Last updated",
      updatedDate: "December 29, 2026",
      backLabel: "Back to LedgerTray",
      switchPrivacyLabel: "Privacy Policy",
      switchTermsLabel: "Terms & Conditions",
      switchRefundsLabel: "Refund Policy",
      controllerTitle: "Merchant of Record & Operator",
      controllerLines: [
        ...OPERATOR_EN,
        "Billing / Merchant of Record: Paddle.com Market Limited",
      ],
      sections: [
        {
          heading: "1. 14-Day Refund Window",
          body: [
            "If you are not satisfied with LedgerTray Pro (monthly or yearly) or the one-time Pro Lifetime license, you may request a full refund within 14 calendar days of the initial purchase or renewal charge.",
          ],
        },
        {
          heading: "2. How to Request a Refund",
          body: [
            `Email ${OPERATOR_EMAIL} with the email address used at checkout and your Paddle receipt number, or submit a refund request directly through the link in your Paddle payment receipt email.`,
          ],
        },
        {
          heading: "3. Cancellations & Statutory Consumer Rights",
          body: [
            "You can cancel recurring renewals at any time from Connections → Billing or via the cancellation link in your Paddle receipt. Access continues until the end of your current paid period. Mandatory EU, UK, Israeli, and local statutory withdrawal rights remain unaffected.",
          ],
        },
      ],
    },
  },
  he: {
    privacy: {
      title: "מדיניות פרטיות",
      subtitle: `כיצד ${lt("LedgerTray")} מטפל בתיקיית ${lt("Google Drive")}, ספקי משנה, מפתחות ${lt("AI")} אישיים וזכויות ${lt("GDPR")}.`,
      updatedLabel: "עדכון אחרון",
      updatedDate: "29 בדצמבר 2026",
      backLabel: `חזרה ל-${lt("LedgerTray")}`,
      switchPrivacyLabel: "מדיניות פרטיות",
      switchTermsLabel: "תנאי שימוש",
      switchRefundsLabel: "מדיניות החזרים",
      controllerTitle: "בעל השליטה במאגר / מפעיל השירות",
      controllerLines: OPERATOR_HE,
      sections: [
        {
          heading: `1. חשבון ${lt("Google")} שלכם הוא מסד הנתונים הקבוע`,
          body: [
            `המערכת מבקשת הרשאת ${lt("drive.file")} מצומצמת בלבד לתיקייה ולגיליון ${lt("Google Sheets")} שהיא יוצרת. קובצי הקבלות והרשומות נשארים בחשבון ${lt("Google")} שלכם.`,
            `בשרת שלנו (${lt("europe-west1")}) נשמרים נתוני תשתית: דוא״ל, שם, מדינה והגדרות מע״מ, מספר עוסק/ח.פ. אופציונלי, טוקנים מוצפנים, קישור ${lt("Telegram")}, מזהי ${lt("Message-ID")} למניעת כפילויות, 5 סטטוסי מסירת ${lt("webhook")} אחרונים, האשים של טוקני ${lt("MCP")}, סטטוס מנוי ואירועי סנכרון ללא שמות ספקים או מספרי חשבונית ב-${lt("Firestore")}. קבצים ומיילים עוברים בזיכרון בזמן עיבוד בלבד (ומטמון ${lt("RAM")} של עד 15 שניות).`,
          ],
        },
        {
          heading: `2. גילוי נאות ${lt("Google API Limited Use")}`,
          body: [
            `השימוש במידע מ-${lt("Google APIs")} כפוף למדיניות ${lt("Google API Services User Data Policy")} ודרישות ${lt("Limited Use")}. ללא גישה ל-${lt("Gmail")}, ללא מכירה וללא שימוש לפרסום או אימון מודלי ${lt("AI")} מצד ${lt("LedgerTray")}.`,
          ],
        },
        {
          heading: `3. מפתח ${lt("AI")} אישי (${lt("BYOK")}) והערה על מסלול חינמי`,
          body: [
            `${lt("LedgerTray")} אינו מארח או מאמן מודלי ${lt("AI")}. המפתח שלכם (${lt("Gemini / OpenAI / Claude / OpenRouter")}) מוצפן ב-${lt("AES-256-GCM")} ונשלח אך ורק לספק שבחרתם.`,
            `שימו לב: הקבלות כפופות לתנאי הספק שבחרתם. מסלולים חינמיים (כגון ${lt("Google AI Studio")} חינמי) עשויים לאפשר לספק סקירה או שיפור מודלים באמצעות הנתונים הנשלחים. במידת הצורך, השתמשו במפתח API בתשלום.`,
          ],
        },
        {
          heading: "4. מעבדי משנה ותשלומים",
          body: [
            `מעבדי משנה: ${lt("Google Cloud / Firebase")} (${lt("europe-west1")}), ${lt("Cloudflare")} (${lt("DNS, CDN, Email Routing Worker")}), ${lt("Resend")} (שליחת התראות ועדכונים באישור כפול עם הסרה בלחיצה אחת), ${lt("Paddle.com Market Limited")} (${lt("Merchant of Record")} ו-${lt("paddle.js")}), ${lt("Telegram")} (אופציונלי), וספק ה-${lt("BYOK AI")} שבחרתם.`,
          ],
        },
        {
          heading: `5. ${lt("GDPR")}, העברת מידע ומחיקה`,
          body: [
            `עיבוד המידע מתבסס על ביצוע חוזה (${lt("Art. 6(1)(b)")}), חובות חוקיות (${lt("Art. 6(1)(c)")}) ואבטחה (${lt("Art. 6(1)(f)")}). המפעיל רשום בגאורגיה; העברות נתונים מוגנות באמצעות הכרח חוזי ו-${lt("SCC")} של ספקי המשנה. קוקיז הכרחיים: ${lt("lt_session")}, ${lt("lt_oauth_nonce")}, ${lt("NEXT_LOCALE")}, ${lt("Firebase IndexedDB")} וקוקיז של ${lt("Paddle")}.`,
            `ניתן לנתק חיבורים או לבקש מחיקת חשבון / ${lt("DPA")} במייל ${lt(OPERATOR_EMAIL)}. זכויותיכם כולל גישה, תיקון, מחיקה, העברה ותלונה לרשות פיקוח נשמרות.`,
          ],
        },
      ],
    },
    terms: {
      title: "תנאי שימוש",
      subtitle: `כללי שימוש ברורים ב-${lt("LedgerTray")} ככלי תשתית מידע וארגון קבלות.`,
      updatedLabel: "עדכון אחרון",
      updatedDate: "29 בדצמבר 2026",
      backLabel: `חזרה ל-${lt("LedgerTray")}`,
      switchPrivacyLabel: "מדיניות פרטיות",
      switchTermsLabel: "תנאי שימוש",
      switchRefundsLabel: "מדיניות החזרים",
      controllerTitle: "מפעיל השירות",
      controllerLines: OPERATOR_HE,
      sections: [
        {
          heading: "1. אינו תוכנת הנהלת חשבונות מאושרת או ייעוץ מס",
          body: [
            `${lt("LedgerTray")} מסדר קבלות וחשבוניות בתוך ${lt("Google Drive")} ו-${lt("Google Sheets")} בלבד. השירות אינו בנק, רואה חשבון, יועץ מס או ארכיון סטטוטורי.`,
            `המערכת אינה מאושרת לפי הוראות ניהול ספרים או אימות מספר הקצאה (חשבונית ישראל), ואינה תואמת ${lt("GoBD")}, ${lt("ZATCA")}, ${lt("VeriFactu")} או ${lt("HMRC MTD")}. האחריות לשמירת מסמכים כחוק ולאימות הנתונים מול המסמך המקורי היא על המשתמש בלבד.`,
          ],
        },
        {
          heading: `2. ${lt("BYOK")}, אחריות מוגבלת והיעדר מצגים`,
          body: [
            `השירות מסופק כמות שהוא (${lt("AS IS")}). חילוץ ${lt("OCR")} עשוי לשגות, ובאחריותכם לבדוק כל שדה לפני דיווח. סך האחריות מוגבל לסכום ששולם ב-12 החודשים האחרונים.`,
          ],
        },
        {
          heading: `3. חינם, ${lt("Pro")}, ${lt("Pro Lifetime")} וסליקה`,
          body: [
            `הליבה חינמית. מנויי ${lt("Pro")} והרישיון החד-פעמי ${lt("Pro Lifetime")} (גישת ${lt("Pro")} קבועה לכל משך פעילות השירות ללא חיובים חוזרים) נמכרים דרך ${lt("Paddle.com Market Limited")} (${lt("Merchant of Record")}). המחירים המוצגים אינם כוללים מע״מ/מסים מקומיים, המחושבים בקופה.`,
          ],
        },
        {
          heading: "4. דין חל ושפה קובעת",
          body: [
            `התנאים כפופים לדין בגאורגיה מבלי לפגוע בזכויות צרכן מחייבות במדינת מגוריכם. במקרה של סתירה בין תרגומים, הגרסה האנגלית קובעת. יצירת קשר: ${lt(OPERATOR_EMAIL)}.`,
          ],
        },
      ],
    },
    refunds: {
      title: "מדיניות החזרים",
      subtitle: `מדיניות החזר תוך 14 יום עבור מנויי ${lt("LedgerTray Pro")} ו-${lt("Pro Lifetime")}.`,
      updatedLabel: "עדכון אחרון",
      updatedDate: "29 בדצמבר 2026",
      backLabel: `חזרה ל-${lt("LedgerTray")}`,
      switchPrivacyLabel: "מדיניות פרטיות",
      switchTermsLabel: "תנאי שימוש",
      switchRefundsLabel: "מדיניות החזרים",
      controllerTitle: `ספק סליקה רשמי (${lt("Merchant of Record")})`,
      controllerLines: [
        ...OPERATOR_HE,
        `סליקה: ${lt("Paddle.com Market Limited")}`,
      ],
      sections: [
        {
          heading: "1. חלון החזר של 14 יום",
          body: [
            `ניתן לבקש החזר מלא תוך 14 ימים קלנדריים מהרכישה או מהחידוש האחרון עבור ${lt("Pro")} או ${lt("Pro Lifetime")}.`,
          ],
        },
        {
          heading: "2. איך מבקשים החזר",
          body: [
            `שלחו מייל אל ${lt(OPERATOR_EMAIL)} עם מספר הקבלה של ${lt("Paddle")}, או פנו דרך הקישור בחשבונית שנשלחה אליכם במייל.`,
          ],
        },
        {
          heading: "3. ביטול וזכויות צרכן כחוק",
          body: [
            "ניתן לבטל חידוש בכל עת מתוך חיבורים ← תשלום; הגישה נמשכת עד תום התקופה ששולמה. זכויות ביטול סטטוטוריות חובה באיחוד האירופי, בבריטניה, בישראל ובמדינתכם אינן נפגעות.",
          ],
        },
      ],
    },
  },
  ar: {
    privacy: {
      title: "سياسة الخصوصية",
      subtitle: `كيف يتعامل ${lt("LedgerTray")} مع ${lt("Google Drive")} ومقدمي الخدمة الفرعيين ومفاتيح ${lt("AI")} وحقوق ${lt("GDPR")}.`,
      updatedLabel: "آخر تحديث",
      updatedDate: "29 ديسمبر 2026",
      backLabel: `العودة إلى ${lt("LedgerTray")}`,
      switchPrivacyLabel: "سياسة الخصوصية",
      switchTermsLabel: "الشروط والأحكام",
      switchRefundsLabel: "سياسة الاسترداد",
      controllerTitle: "مشغّل الخدمة / مراقب البيانات",
      controllerLines: OPERATOR_AR,
      sections: [
        {
          heading: `1. حسابك في ${lt("Google")} هو قاعدة بياناتك الدائمة`,
          body: [
            `يطلب ${lt("LedgerTray")} صلاحية ${lt("drive.file")} المحدودة فقط لإدارة مجلد وجدول ${lt("Google Sheets")} اللذين ينشئهما. تبقى ملفات الإيصالات والبيانات المحاسبية داخل حسابك.`,
            `نحتفظ على خوادمنا (${lt("europe-west1")}) بالبيانات التشغيلية فقط: البريد الإلكتروني والاسم، البلد وإعدادات الضريبة، الرقم الضريبي الاختياري، الرموز المشفّرة، ربط ${lt("Telegram")}، معرّفات ${lt("Message-ID")} لمنع التكرار، آخر 5 حالات تسليم ${lt("Webhook")}، تجزئات رموز ${lt("MCP")}، حالة الاشتراك، ونبضات المزامنة الفورية دون حفظ أسماء الموردين أو أرقام الفواتير في ${lt("Firestore")}.`,
          ],
        },
        {
          heading: `2. الاستخدام المحدود لـ ${lt("Google API")}`,
          body: [
            `يلتزم استخدام بيانات ${lt("Google APIs")} بسياسة ${lt("Google API Services User Data Policy")} ومتطلبات ${lt("Limited Use")}. لا نطلب الوصول إلى ${lt("Gmail")} ولا نستخدم بياناتك للإعلانات أو تدريب نماذج ${lt("AI")}.`,
          ],
        },
        {
          heading: `3. مفتاح ${lt("AI")} خاص بك (${lt("BYOK")}) وتنبيه الباقات المجانية`,
          body: [
            `لا يستضيف ${lt("LedgerTray")} أو يدرب نماذج ذكاء اصطناعي. يُشفَّر مفتاحك بـ ${lt("AES-256-GCM")} ويُرسل فقط إلى المزوّد الذي اخترته.`,
            `تنبيه مهم: تخضع الإيصالات لشروط مزوّد الذكاء الاصطناعي الذي تختاره؛ قد تسمح الباقات المجانية (مثل ${lt("Google AI Studio")} المجانية) للمزوّد بمراجعة البيانات أو تحسين نماذجه. استخدم باقة مدفوعة إذا كنت تحتاج ضمان عدم التدريب.`,
          ],
        },
        {
          heading: "4. المعالجون الفرعيون والمدفوعات",
          body: [
            `المعالجون الفرعيون: ${lt("Google Cloud / Firebase")} (${lt("europe-west1")})، و${lt("Cloudflare")} (${lt("DNS, CDN, Email Routing Worker")})، و${lt("Resend")} (إرسال الإشعارات والتحديثات بتأكيد مزدوج وإلغاء اشتراك بنقرة واحدة)، و${lt("Paddle.com Market Limited")} (${lt("Merchant of Record")} و${lt("paddle.js")})، و${lt("Telegram")} (اختياري)، ومزوّد ${lt("BYOK AI")} الخاص بك.`,
          ],
        },
        {
          heading: `5. حقوق ${lt("GDPR")} والنقل والحذف`,
          body: [
            `نعتمد على تنفيذ العقد (${lt("Art. 6(1)(b)")}) والالتزام القانوني (${lt("Art. 6(1)(c)")}) والأمان (${lt("Art. 6(1)(f)")}). يقع المشغّل في جورجيا وتُستخدم بنود تعاقدية قياسية مع المعالجين الفرعيين عند الاقتضاء. ملفات الارتباط الضرورية: ${lt("lt_session")} و${lt("lt_oauth_nonce")} و${lt("NEXT_LOCALE")} و${lt("Firebase IndexedDB")} وملفات ${lt("Paddle")}.`,
            `يمكنك فصل الحسابات أو طلب حذف الحساب أو اتفاقية ${lt("DPA")} عبر ${lt(OPERATOR_EMAIL)}، ولك حقوق الوصول والتصحيح والمحو والاعتراض والتقدم بشكوى للجهة الرقابية.`,
          ],
        },
      ],
    },
    terms: {
      title: "الشروط والأحكام",
      subtitle: `قواعد واضحة لاستخدام ${lt("LedgerTray")} كأداة تنظيمية ومعلوماتية للإيصالات.`,
      updatedLabel: "آخر تحديث",
      updatedDate: "29 ديسمبر 2026",
      backLabel: `العودة إلى ${lt("LedgerTray")}`,
      switchPrivacyLabel: "سياسة الخصوصية",
      switchTermsLabel: "الشروط والأحكام",
      switchRefundsLabel: "سياسة الاسترداد",
      controllerTitle: "مشغّل الخدمة",
      controllerLines: OPERATOR_AR,
      sections: [
        {
          heading: "1. ليس برنامج محاسبة معتمداً ولا استشارة ضريبية",
          body: [
            `ينظّم ${lt("LedgerTray")} الإيصالات داخل ${lt("Google Drive")} و${lt("Google Sheets")} فقط. الخدمة ليست بنكاً ولا محاسباً قانونياً ولا مستشاراً ضريبياً.`,
            `لا يُعدّ التطبيق معتمداً لأنظمة ${lt("ZATCA")} (السعودية) أو ${lt("GoBD")} أو ${lt("VeriFactu")} أو ${lt("HMRC MTD")} أو لوائح مسك الدفاتر الإسرائيلية. تبقى مسؤولية الحفظ النظامي والتحقق من المستندات الأصلية على عاتق المستخدم.`,
          ],
        },
        {
          heading: "2. إخلاء المسؤولية وحدودها",
          body: [
            `تُقدَّم الخدمة "كما هي" (${lt("AS IS")}). قد يُخطئ الاستخراج الآلي ويجب مراجعة كل حقل قبل الإقرار الضريبي. يقتصر الحد الأقصى للمسؤولية على المبالغ المدفوعة خلال آخر 12 شهراً.`,
          ],
        },
        {
          heading: `3. الباقة المجانية و${lt("Pro")} و${lt("Pro Lifetime")}`,
          body: [
            `الوظائف الأساسية مجانية. تُباع باقات ${lt("Pro")} ورخصة ${lt("Pro Lifetime")} لمرة واحدة (وصول دائم لميزات ${lt("Pro")} طوال فترة تشغيل خدمة ${lt("LedgerTray")} بدون رسوم متكررة) عبر ${lt("Paddle.com Market Limited")} (${lt("Merchant of Record")}). الأسعار المعروضة لا تشمل الضرائب المحلية المحسوبة عند الدفع.`,
          ],
        },
        {
          heading: "4. القانون الحاكم واللغة المعتمدة",
          body: [
            `تخضع هذه الشروط لقوانين جورجيا مع حفظ حقوق المستهلك الإلزامية. عند التعارض بين الترجمات تسود النسخة الإنجليزية. للتواصل: ${lt(OPERATOR_EMAIL)}.`,
          ],
        },
      ],
    },
    refunds: {
      title: "سياسة الاسترداد",
      subtitle: `استرداد كامل خلال 14 يوماً لاشتراكات ${lt("LedgerTray Pro")} و${lt("Pro Lifetime")}.`,
      updatedLabel: "آخر تحديث",
      updatedDate: "29 ديسمبر 2026",
      backLabel: `العودة إلى ${lt("LedgerTray")}`,
      switchPrivacyLabel: "سياسة الخصوصية",
      switchTermsLabel: "الشروط والأحكام",
      switchRefundsLabel: "سياسة الاسترداد",
      controllerTitle: `التاجر المسجل (${lt("Merchant of Record")})`,
      controllerLines: [
        ...OPERATOR_AR,
        `الفوترة: ${lt("Paddle.com Market Limited")}`,
      ],
      sections: [
        {
          heading: "1. مهلة الاسترداد (14 يوماً)",
          body: [
            "يمكنك طلب استرداد كامل خلال 14 يوماً تقويمياً من تاريخ الشراء أو التجديد.",
          ],
        },
        {
          heading: "2. كيفية طلب الاسترداد",
          body: [
            `أرسل بريداً إلى ${lt(OPERATOR_EMAIL)} مرفقاً برقم إيصال ${lt("Paddle")} أو استخدم رابط الدعم في بريد الفاتورة.`,
          ],
        },
        {
          heading: "3. الإلغاء وحقوق المستهلك القانونية",
          body: [
            "يمكن الإلغاء في أي وقت من الإعدادات ← الاشتراك وتستمر الخدمة حتى نهاية الفترة المدفوعة. لا تتأثر حقوق الانسحاب الإلزامية في الاتحاد الأوروبي والمملكة المتحدة وإسرائيل وبلدك.",
          ],
        },
      ],
    },
  },
  es: {
    privacy: {
      title: "Política de privacidad",
      subtitle: "Cómo trata LedgerTray tu Google Drive, subencargados, claves de IA BYOK y derechos RGPD.",
      updatedLabel: "Última actualización",
      updatedDate: "29 de diciembre de 2026",
      backLabel: "Volver a LedgerTray",
      switchPrivacyLabel: "Privacidad",
      switchTermsLabel: "Términos",
      switchRefundsLabel: "Reembolsos",
      controllerTitle: "Responsable del tratamiento / Operador",
      controllerLines: OPERATOR_ES,
      sections: [
        {
          heading: "1. Tu cuenta de Google es tu base de datos persistente",
          body: [
            "LedgerTray solicita únicamente el permiso drive.file para su carpeta y hoja de Google Sheets. Los recibos y datos fiscales persisten en tu Google Drive.",
            "En Cloud Run y Firestore (europe-west1) solo almacenamos configuración de cuenta (correo, país/IVA, NIF fiscal opcional), tokens cifrados, vínculos de Telegram, Message-IDs de deduplicación (máx. 500), últimos 5 estados de webhook, hashes SHA-256 de tokens MCP, estado de suscripción y pulsos de sincronización sin nombres de proveedor ni números de factura en Firestore. Los archivos transitan en memoria brevemente (caché RAM máx. 15 s).",
          ],
        },
        {
          heading: "2. Uso limitado de Google API",
          body: [
            "Cumplimos con Google API Services User Data Policy y Limited Use. Solo usamos el alcance drive.file, sin acceso a Gmail, publicidad ni entrenamiento de IA por parte de LedgerTray.",
          ],
        },
        {
          heading: "3. Tu propia clave de IA (BYOK) y aviso de niveles gratuitos",
          body: [
            "LedgerTray no aloja ni entrena modelos de IA. Tu clave se cifra con AES-256-GCM y solo se envía al proveedor que seleccionaste.",
            "Importante: Tus recibos se rigen por los términos de tu proveedor de IA. Los niveles gratuitos (como Google AI Studio free tier) pueden permitir revisar o entrenar modelos con los datos enviados; usa una API de pago si requieres garantías de no entrenamiento.",
          ],
        },
        {
          heading: "4. Subencargados y pagos",
          body: [
            "Subencargados: Google Cloud / Firebase (europe-west1), Cloudflare (DNS, CDN, Email Routing Worker), Resend (correos transaccionales y novedades con doble opt-in y baja en un clic), Paddle.com Market Limited (Merchant of Record y paddle.js), Telegram (opcional) y tu proveedor BYOK de IA.",
          ],
        },
        {
          heading: "5. RGPD, transferencias, cookies y derechos",
          body: [
            "Bases legales: ejecución de contrato (Art. 6(1)(b)), obligación legal (Art. 6(1)(c)) y seguridad (Art. 6(1)(f)). Operador en Georgia; salvaguardas contractuales (Art. 49(1)(b) / SCC). Almacenamiento necesario: lt_session, lt_oauth_nonce, NEXT_LOCALE, Firebase IndexedDB y cookies de Paddle.",
            `Derechos de acceso, rectificación, supresión, portabilidad, oposición y reclamación ante la autoridad de control. Para borrado de cuenta o DPA/AVV: ${OPERATOR_EMAIL}.`,
          ],
        },
      ],
    },
    terms: {
      title: "Términos y condiciones",
      subtitle: "Reglas de uso para LedgerTray como infraestructura informativa de recibos.",
      updatedLabel: "Última actualización",
      updatedDate: "29 de diciembre de 2026",
      backLabel: "Volver a LedgerTray",
      switchPrivacyLabel: "Privacidad",
      switchTermsLabel: "Términos",
      switchRefundsLabel: "Reembolsos",
      controllerTitle: "Operador del servicio",
      controllerLines: OPERATOR_ES,
      sections: [
        {
          heading: "1. No es software contable certificado ni asesoría fiscal",
          body: [
            "LedgerTray organiza recibos en tu Google Drive y Sheets. No es un banco, asesoría fiscal ni archivo oficial.",
            "NO está certificado para VeriFactu / TicketBAI (España), GoBD (Alemania), Israel Bookkeeping Directives / Allocation Number, ZATCA (Arabia Saudí) ni HMRC MTD (Reino Unido). Eres responsable de conservar los originales durante el plazo legal y verificar todos los importes antes de declarar impuestos.",
          ],
        },
        {
          heading: "2. Exclusión de garantías, responsabilidad y BYOK",
          body: [
            "El servicio se ofrece \"TAL CUAL\". El OCR puede cometer errores; revisa siempre cada campo. La responsabilidad máxima se limita a las cuotas pagadas en los últimos 12 meses.",
          ],
        },
        {
          heading: "3. Plan gratuito, Pro, Pro Lifetime y Paddle",
          body: [
            "La base es gratuita. Pro y la licencia única Pro Lifetime (acceso perpetuo a Pro durante toda la vida operativa del servicio LedgerTray, sin cuotas recurrentes) se venden mediante Paddle.com Market Limited (Merchant of Record). Los precios mostrados no incluyen IVA/impuestos locales, calculados al finalizar la compra.",
          ],
        },
        {
          heading: "4. Ley aplicable e idioma prevalente",
          body: [
            `Regido por las leyes de Georgia sin perjuicio de tus derechos imperativos como consumidor. En caso de discrepancia, prevalece la versión en inglés. Contacto: ${OPERATOR_EMAIL}.`,
          ],
        },
      ],
    },
    refunds: {
      title: "Política de reembolso",
      subtitle: "Garantía de reembolso de 14 días para LedgerTray Pro y Pro Lifetime.",
      updatedLabel: "Última actualización",
      updatedDate: "29 de diciembre de 2026",
      backLabel: "Volver a LedgerTray",
      switchPrivacyLabel: "Privacidad",
      switchTermsLabel: "Términos",
      switchRefundsLabel: "Reembolsos",
      controllerTitle: "Merchant of Record y operador",
      controllerLines: [
        ...OPERATOR_ES,
        "Facturación: Paddle.com Market Limited",
      ],
      sections: [
        {
          heading: "1. Plazo de 14 días",
          body: [
            "Puedes solicitar un reembolso completo dentro de los 14 días naturales posteriores al pago o renovación.",
          ],
        },
        {
          heading: "2. Solicitud",
          body: [
            `Escribe a ${OPERATOR_EMAIL} indicando tu número de recibo de Paddle o usa el enlace del correo de confirmación.`,
          ],
        },
        {
          heading: "3. Cancelaciones y derechos legales",
          body: [
            "Cancela en cualquier momento desde Conexiones → Suscripción; el acceso continúa hasta fin del periodo pagado. Los derechos legales obligatorios de desistimiento en la UE, Reino Unido, Israel y tu país permanecen intactos.",
          ],
        },
      ],
    },
  },
  de: {
    privacy: {
      title: "Datenschutzerklärung",
      subtitle: "Wie LedgerTray dein Google Drive, Auftragsverarbeiter, BYOK-KI-Keys und DSGVO-Rechte schützt.",
      updatedLabel: "Stand",
      updatedDate: "29. Dezember 2026",
      backLabel: "Zurück zu LedgerTray",
      switchPrivacyLabel: "Datenschutz",
      switchTermsLabel: "AGB",
      switchRefundsLabel: "Erstattung",
      controllerTitle: "Verantwortlicher / Betreiber",
      controllerLines: OPERATOR_DE,
      sections: [
        {
          heading: "1. Dein Google-Konto ist deine dauerhafte Datenbank",
          body: [
            "LedgerTray fordert ausschließlich die schmale Berechtigung drive.file für den eigenen Ordner und das Google Sheet an. Belegdateien und Steuerzeilen verbleiben in deinem Google Drive.",
            "Auf Cloud Run und Firestore (europe-west1) speichern wir Kontodaten (E-Mail, Name, Land/MwSt, optionale eigene USt-IdNr), verschlüsselte Tokens, Telegram-Verknüpfungen, Message-IDs zur Duplikatprüfung (max. 500), letzte 5 Webhook-Status, SHA-256-Hashes für MCP-Tokens, Abo-Status sowie leichte Sync-Pulse-IDs (ohne Lieferantennamen oder Rechnungsnummern in Firestore). Uploads/E-Mails laufen nur transient durch den Arbeitsspeicher (RAM-Cache max. 15 s).",
          ],
        },
        {
          heading: "2. Google API Limited Use",
          body: [
            "Wir halten die Google API Services User Data Policy inklusive Limited Use ein: nur drive.file, kein Gmail-Postfachzugriff, keine Werbung, kein KI-Training durch LedgerTray.",
          ],
        },
        {
          heading: "3. Eigener KI-Key (BYOK) & Hinweis zu Free-Tiers",
          body: [
            "LedgerTray hostet und trainiert keine KI-Modelle. Dein API-Key wird per AES-256-GCM verschlüsselt und nur an deinen gewählten Anbieter gesendet.",
            "Wichtig: Für Belege gelten die Bedingungen deines gewählten KI-Anbieters. Kostenlose Tarife (z. B. Google AI Studio Free Tier) erlauben teils eine Auswertung/Modellverbesserung durch den Anbieter. Nutze für strenge Datenschutzanforderungen einen kostenpflichtigen Business-API-Tarif.",
          ],
        },
        {
          heading: "4. Auftragsverarbeiter (Subprocessors) & Zahlungen",
          body: [
            "Eingesetzte Dienstleister: Google Cloud / Firebase (europe-west1), Cloudflare (DNS, CDN, Email Routing Worker), Resend (Transaktions-E-Mails und optionale Updates mit Double-Opt-In und Ein-Klick-Abmeldung), Paddle.com Market Limited (Merchant of Record & paddle.js), Telegram (optional) sowie dein gewählter BYOK-KI-Anbieter.",
          ],
        },
        {
          heading: "5. DSGVO, Drittlandtransfer, Cookies & Rechte",
          body: [
            "Rechtsgrundlagen: Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO), rechtliche Pflichten (lit. c) und Sicherheit (lit. f). Sitz des Betreibers ist Georgien; Absicherung über Art. 49 Abs. 1 lit. b sowie EU-Standardvertragsklauseln der Subprocessors. Notwendiger Speicher: lt_session, lt_oauth_nonce, NEXT_LOCALE, Firebase IndexedDB und Paddle-Checkout-Cookies.",
            `Du hast Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit, Widerspruch sowie Beschwerde bei einer Aufsichtsbehörde. Für Löschung oder AVV/DPA: ${OPERATOR_EMAIL}.`,
          ],
        },
      ],
    },
    terms: {
      title: "Nutzungsbedingungen",
      subtitle: "Klare Regeln für LedgerTray als informative Infrastruktur zur Belegorganisation.",
      updatedLabel: "Stand",
      updatedDate: "29. Dezember 2026",
      backLabel: "Zurück zu LedgerTray",
      switchPrivacyLabel: "Datenschutz",
      switchTermsLabel: "AGB",
      switchRefundsLabel: "Erstattung",
      controllerTitle: "Diensteanbieter",
      controllerLines: OPERATOR_DE,
      sections: [
        {
          heading: "1. Keine zertifizierte Buchhaltung oder Steuerberatung",
          body: [
            "LedgerTray organisiert Belege in deinem Google Drive und Google Sheets. Es ist keine Bank, Steuerberatung und kein revisionssicheres Archiv.",
            "LedgerTray ist NICHT GoBD-zertifiziert (Deutschland), nicht für israelische Bookkeeping Directives / Allocation Number, ZATCA (Saudi-Arabien), VeriFactu (Spanien) oder HMRC MTD (UK) zertifiziert. Gesetzliche Aufbewahrungspflichten und die Prüfung aller Werte gegen Originalbelege liegen allein bei dir.",
          ],
        },
        {
          heading: "2. Gewährleistungsausschluss, Haftung & BYOK",
          body: [
            "Der Dienst wird \"wie besehen\" bereitgestellt. OCR-Erkennung kann fehlerhaft sein. Die Gesamthaftung ist auf die in den letzten 12 Monaten gezahlten Entgelte begrenzt.",
          ],
        },
        {
          heading: "3. Kostenlos, Pro, Pro Lifetime & Paddle",
          body: [
            "Der Basiskern ist kostenlos. Pro-Abos und die einmalige Pro-Lifetime-Lizenz (dauerhafter Pro-Zugang für die gesamte Betriebsdauer von LedgerTray ohne wiederkehrende Kosten) werden über Paddle.com Market Limited (Merchant of Record) verkauft. Angezeigte Preise verstehen sich zzgl. anfallender MwSt./Steuern (Berechnung im Checkout).",
          ],
        },
        {
          heading: "4. Anwendbares Recht & Vorrangige Sprache",
          body: [
            `Es gilt das Recht Georgiens unbeschadet zwingender Verbraucherrechte deines Wohnsitzlandes. Bei Abweichungen zwischen Sprachversionen gilt die englische Fassung. Kontakt: ${OPERATOR_EMAIL}.`,
          ],
        },
      ],
    },
    refunds: {
      title: "Widerrufs- & Erstattungsrichtlinie",
      subtitle: "14-Tage-Erstattungsrichtlinie für LedgerTray Pro und Pro Lifetime.",
      updatedLabel: "Stand",
      updatedDate: "29. Dezember 2026",
      backLabel: "Zurück zu LedgerTray",
      switchPrivacyLabel: "Datenschutz",
      switchTermsLabel: "AGB",
      switchRefundsLabel: "Erstattung",
      controllerTitle: "Merchant of Record & Betreiber",
      controllerLines: [
        ...OPERATOR_DE,
        "Abrechnung: Paddle.com Market Limited",
      ],
      sections: [
        {
          heading: "1. 14-Tage-Erstattungsfrist",
          body: [
            "Du kannst innerhalb von 14 Kalendertagen nach Kauf oder Verlängerung eine vollständige Erstattung anfordern.",
          ],
        },
        {
          heading: "2. So beantragst du eine Erstattung",
          body: [
            `Sende eine E-Mail an ${OPERATOR_EMAIL} mit deiner Paddle-Belegnummer oder nutze den Link in deiner Zahlungsbestätigung.`,
          ],
        },
        {
          heading: "3. Kündigung & gesetzliches Widerrufsrecht",
          body: [
            "Jederzeit kündbar unter Verbindungen → Abo & Zahlung; der Zugang bleibt bis zum Ende der bezahlten Laufzeit aktiv. Zwingende gesetzliche Widerrufsrechte in der EU, UK, Israel und deinem Land bleiben unberührt.",
          ],
        },
      ],
    },
  },
};
