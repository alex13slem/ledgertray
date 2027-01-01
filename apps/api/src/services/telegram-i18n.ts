import type { AppLocale } from "./demo-store";

export type TelegramMessageKey =
  | "rateLimited"
  | "invalidCode"
  | "relinkedElsewhere"
  | "connected"
  | "unlinked"
  | "upgradeRequired"
  | "fileTooLarge"
  | "downloadFailed"
  | "duplicateReceipt"
  | "unsupportedFileType"
  | "ingestFailed"
  | "unknownCommand"
  | "googleNotConnected"
  | "noReceipts"
  | "receiptNotFound"
  | "alreadyApproved"
  | "alreadyReturned"
  | "cannotReturnApproved"
  | "approveUsage"
  | "returnUsage"
  | "decideUsage"
  | "decideFailed"
  | "commandFailed"
  | "helpUnlinkedNote";

export interface TelegramBotCommandDef {
  command: string;
  description: string;
}

export const TELEGRAM_BOT_COMMANDS: Record<AppLocale, TelegramBotCommandDef[]> = {
  en: [
    { command: "start", description: "Connect this chat to LedgerTray" },
    { command: "list", description: "List receipts (optional: status, YYYY-MM, category)" },
    { command: "summary", description: "Totals & VAT summary by currency and category" },
    { command: "approve", description: "Approve a receipt (/approve <id> [note])" },
    { command: "return", description: "Flag a receipt for edits (/return <id> [note])" },
    { command: "help", description: "Show available bot commands" },
  ],
  he: [
    { command: "start", description: "חיבור צ׳אט Telegram ל-LedgerTray" },
    { command: "list", description: "רשימת קבלות (אופציונלי: סטטוס, YYYY-MM, קטגוריה)" },
    { command: "summary", description: "סיכום סכומים ומע״מ לפי מטבע וקטגוריה" },
    { command: "approve", description: "אישור קבלה (/approve <id> [הערה])" },
    { command: "return", description: "החזרת קבלה לתיקון (/return <id> [הערה])" },
    { command: "help", description: "הצגת פקודות הבוט הזמינות" },
  ],
  ar: [
    { command: "start", description: "ربط محادثة Telegram بحساب LedgerTray" },
    { command: "list", description: "عرض الإيصالات (اختياري: الحالة، YYYY-MM، الفئة)" },
    { command: "summary", description: "ملخص الإجماليات والضريبة حسب العملة والفئة" },
    { command: "approve", description: "الموافقة على إيصال (/approve <id> [ملاحظة])" },
    { command: "return", description: "إعادة إيصال للتعديل (/return <id> [ملاحظة])" },
    { command: "help", description: "عرض أوامر البوت المتاحة" },
  ],
  es: [
    { command: "start", description: "Conecta este chat de Telegram con LedgerTray" },
    { command: "list", description: "Listar recibos (opcional: estado, YYYY-MM, categoría)" },
    { command: "summary", description: "Resumen de totales e IVA por moneda y categoría" },
    { command: "approve", description: "Aprobar un recibo (/approve <id> [nota])" },
    { command: "return", description: "Marcar un recibo para revisión (/return <id> [nota])" },
    { command: "help", description: "Mostrar los comandos disponibles" },
  ],
  de: [
    { command: "start", description: "Verbinde diesen Telegram-Chat mit LedgerTray" },
    { command: "list", description: "Belege auflisten (optional: Status, YYYY-MM, Kategorie)" },
    { command: "summary", description: "Summen & MwSt nach Währung und Kategorie" },
    { command: "approve", description: "Beleg freigeben (/approve <id> [Notiz])" },
    { command: "return", description: "Beleg zur Korrektur markieren (/return <id> [Notiz])" },
    { command: "help", description: "Verfügbare Bot-Befehle anzeigen" },
  ],
};

const MESSAGES: Record<TelegramMessageKey, Record<AppLocale, string>> = {
  rateLimited: {
    en: "Too many invalid link attempts. Wait 15 minutes and try again.",
    he: "יותר מדי ניסיונות חיבור שגויים. המתינו 15 דקות ונסו שוב.",
    ar: "محاولات ربط غير صالحة كثيرة جدًا. انتظر 15 دقيقة وحاول مرة أخرى.",
    es: "Demasiados intentos de conexión inválidos. Espera 15 minutos e inténtalo de nuevo.",
    de: "Zu viele ungültige Verbindungsversuche. Warte 15 Minuten und versuche es erneut.",
  },
  invalidCode: {
    en: "Link code is invalid or expired. Generate a fresh code in LedgerTray → Connections → Telegram.",
    he: "קוד החיבור אינו תקף או שפג תוקפו. צרו קוד חדש ב-LedgerTray ← חיבורים ← Telegram.",
    ar: "رمز الربط غير صالح أو منتهي الصلاحية. أنشئ رمزًا جديدًا من LedgerTray ← الربط ← Telegram.",
    es: "El código de conexión no es válido o ha caducado. Genera uno nuevo en LedgerTray → Conexiones → Telegram.",
    de: "Der Verbindungscode ist ungültig oder abgelaufen. Erstelle einen neuen Code unter LedgerTray → Verbindungen → Telegram.",
  },
  relinkedElsewhere: {
    en: "Your LedgerTray workspace was linked to another Telegram account. Open LedgerTray → Connections → Telegram if this wasn't you.",
    he: "סביבת העבודה שלכם ב-LedgerTray חוברה לחשבון Telegram אחר. פתחו את LedgerTray ← חיבורים ← Telegram אם לא אתם ביצעתם זאת.",
    ar: "تم ربط مساحة عمل LedgerTray الخاصة بك بحساب Telegram آخر. افتح LedgerTray ← الربط ← Telegram إذا لم تكن أنت من فعل ذلك.",
    es: "Tu espacio de LedgerTray se vinculó a otra cuenta de Telegram. Abre LedgerTray → Conexiones → Telegram si no fuiste tú.",
    de: "Dein LedgerTray-Workspace wurde mit einem anderen Telegram-Konto verbunden. Öffne LedgerTray → Verbindungen → Telegram, falls du das nicht warst.",
  },
  connected: {
    en: "Connected to LedgerTray. Forward a receipt photo/PDF or type /help to view commands.",
    he: "חובר ל-LedgerTray. העבירו תמונת קבלה/PDF או כתבו /help לצפייה בפקודות.",
    ar: "تم الربط مع LedgerTray. أرسل صورة إيصال/PDF أو اكتب /help لعرض الأوامر.",
    es: "Conectado a LedgerTray. Envía una foto de recibo/PDF o escribe /help para ver los comandos.",
    de: "Mit LedgerTray verbunden. Sende ein Belegfoto/PDF oder schreibe /help für alle Befehle.",
  },
  unlinked: {
    en: "Open LedgerTray → Connections → Telegram and tap Connect to link this chat.",
    he: "פתחו את LedgerTray ← חיבורים ← Telegram ולחצו על חיבור כדי לקשר את הצ׳אט הזה.",
    ar: "افتح LedgerTray ← الربط ← Telegram واضغط على ربط لربط هذه المحادثة.",
    es: "Abre LedgerTray → Conexiones → Telegram y pulsa Conectar para vincular este chat.",
    de: "Öffne LedgerTray → Verbindungen → Telegram und tippe auf Verbinden, um diesen Chat zu verknüpfen.",
  },
  upgradeRequired: {
    en: "Telegram bot commands and receipt intake require LedgerTray Pro. Upgrade in LedgerTray → Connections → Billing.",
    he: "פקודות וקליטת קבלות דרך Telegram זמינות במנוי LedgerTray Pro. שדרגו ב-LedgerTray ← חיבורים ← מנוי ותשלום.",
    ar: "أوامر واستقبال الإيصالات عبر Telegram تتطلب باقة LedgerTray Pro. قم بالترقية من LedgerTray ← الربط ← الاشتراك والفوترة.",
    es: "Los comandos y el envío de recibos por Telegram requieren LedgerTray Pro. Mejora tu plan en LedgerTray → Conexiones → Suscripción.",
    de: "Telegram-Befehle und Belegempfang erfordern LedgerTray Pro. Upgrade unter LedgerTray → Verbindungen → Abo & Zahlung.",
  },
  fileTooLarge: {
    en: "File is too large (max 5 MB). Please send a smaller photo or PDF.",
    he: "הקובץ גדול מדי (עד 5 MB). אנא שלחו תמונה או קובץ PDF קטן יותר.",
    ar: "حجم الملف كبير جدًا (الحد الأقصى 5 MB). يرجى إرسال صورة أو ملف PDF أصغر.",
    es: "El archivo es demasiado grande (máx. 5 MB). Envía una foto o un PDF más pequeño.",
    de: "Die Datei ist zu groß (max. 5 MB). Bitte sende ein kleineres Foto oder PDF.",
  },
  downloadFailed: {
    en: "Could not download file from Telegram.",
    he: "לא ניתן להוריד את הקובץ מ-Telegram.",
    ar: "تعذّر تنزيل الملف من Telegram.",
    es: "No se pudo descargar el archivo desde Telegram.",
    de: "Die Datei konnte nicht von Telegram heruntergeladen werden.",
  },
  duplicateReceipt: {
    en: "This receipt is already in your ledger (same vendor and invoice number).",
    he: "הקבלה הזו כבר קיימת בפנקס שלכם (אותו ספק ומספר חשבונית).",
    ar: "هذا الإيصال موجود بالفعل في دفترك (نفس المورد ورقم الفاتورة).",
    es: "Este recibo ya existe en tu registro (mismo proveedor y número de factura).",
    de: "Dieser Beleg ist bereits im Journal vorhanden (gleicher Anbieter und Rechnungsnummer).",
  },
  unsupportedFileType: {
    en: "Unsupported file type. Send a JPG, PNG, WebP, HEIC photo, or PDF.",
    he: "סוג קובץ לא נתמך. שלחו תמונת JPG, PNG, WebP, HEIC או PDF.",
    ar: "نوع الملف غير مدعوم. أرسل صورة JPG أو PNG أو WebP أو HEIC أو ملف PDF.",
    es: "Tipo de archivo no compatible. Envía una foto JPG, PNG, WebP, HEIC o un PDF.",
    de: "Dateityp nicht unterstützt. Sende ein Foto (JPG, PNG, WebP, HEIC) oder ein PDF.",
  },
  ingestFailed: {
    en: "Could not save this receipt right now. Please check your LedgerTray connections and try again.",
    he: "לא ניתן לשמור את הקבלה כרגע. אנא בדקו את החיבורים ב-LedgerTray ונסו שוב.",
    ar: "تعذّر حفظ هذا الإيصال الآن. يرجى التحقق من إعدادات الربط في LedgerTray والمحاولة مرة أخرى.",
    es: "No se pudo guardar este recibo ahora mismo. Revisa tus conexiones en LedgerTray e inténtalo de nuevo.",
    de: "Dieser Beleg konnte gerade nicht gespeichert werden. Bitte prüfe deine LedgerTray-Verbindungen und versuche es erneut.",
  },
  unknownCommand: {
    en: "Unknown command. Type /help to see available commands.",
    he: "פקודה לא מוכרת. כתבו /help לצפייה בפקודות הזמינות.",
    ar: "أمر غير معروف. اكتب /help لعرض الأوامر المتاحة.",
    es: "Comando desconocido. Escribe /help para ver los comandos disponibles.",
    de: "Unbekannter Befehl. Schreibe /help für verfügbare Befehle.",
  },
  googleNotConnected: {
    en: "Connect Google Drive & Sheets in LedgerTray → Connections before using this command.",
    he: "חברו את Google Drive ו-Sheets ב-LedgerTray ← חיבורים לפני השימוש בפקודה זו.",
    ar: "اربط Google Drive وGoogle Sheets من LedgerTray ← الربط قبل استخدام هذا الأمر.",
    es: "Conecta Google Drive y Sheets en LedgerTray → Conexiones antes de usar este comando.",
    de: "Verbinde Google Drive & Sheets unter LedgerTray → Verbindungen, bevor du diesen Befehl nutzt.",
  },
  noReceipts: {
    en: "No matching receipts found.",
    he: "לא נמצאו קבלות תואמות.",
    ar: "لم يتم العثور على إيصالات مطابقة.",
    es: "No se encontraron recibos que coincidan.",
    de: "Keine passenden Belege gefunden.",
  },
  receiptNotFound: {
    en: "Receipt not found in this workspace. Run /list to check receipt IDs.",
    he: "הקבלה לא נמצאה בסביבת העבודה הזו. הריצו /list לבדיקת מזהי קבלות.",
    ar: "لم يتم العثور على الإيصال في مساحة العمل هذه. استخدم /list للتحقق من المعرّفات.",
    es: "Recibo no encontrado en este espacio. Ejecuta /list para ver los ID.",
    de: "Beleg in diesem Workspace nicht gefunden. Nutze /list für Beleg-IDs.",
  },
  alreadyApproved: {
    en: "This receipt is already approved.",
    he: "הקבלה כבר אושרה.",
    ar: "تمت الموافقة على هذا الإيصال بالفعل.",
    es: "Este recibo ya está aprobado.",
    de: "Dieser Beleg ist bereits freigegeben.",
  },
  alreadyReturned: {
    en: "This receipt is already flagged for edits.",
    he: "הקבלה כבר סומנה להחזרה/תיקון.",
    ar: "هذا الإيصال مُعاد بالفعل للتعديل.",
    es: "Este recibo ya está marcado para revisión.",
    de: "Dieser Beleg ist bereits zur Korrektur markiert.",
  },
  cannotReturnApproved: {
    en: "Approved receipts cannot be flagged or returned.",
    he: "לא ניתן להחזיר או לסמן קבלה שכבר אושרה.",
    ar: "لا يمكن إعادة أو تعديل إيصال تمت الموافقة عليه.",
    es: "Los recibos aprobados no se pueden devolver ni marcar.",
    de: "Freigegebene Belege können nicht zurückgegeben werden.",
  },
  approveUsage: {
    en: "Usage: /approve <id-or-invoice#> [optional note]",
    he: "שימוש: /approve <מזהה-או-מספר> [הערה אופציונלית]",
    ar: "الاستخدام: /approve <المعرّف-أو-رقم-الفاتورة> [ملاحظة اختيارية]",
    es: "Uso: /approve <id-o-número> [nota opcional]",
    de: "Verwendung: /approve <ID-oder-Nr> [optionale Notiz]",
  },
  returnUsage: {
    en: "Usage: /return <id-or-invoice#> [optional note]",
    he: "שימוש: /return <מזהה-או-מספר> [הערה אופציונלית]",
    ar: "الاستخدام: /return <المعرّف-أو-رقم-الفاتورة> [ملاحظة اختيارية]",
    es: "Uso: /return <id-o-número> [nota opcional]",
    de: "Verwendung: /return <ID-oder-Nr> [optionale Notiz]",
  },
  decideUsage: {
    en: "Usage: /decide <id-or-invoice#> <approve|return> [optional note]",
    he: "שימוש: /decide <מזהה-או-מספר> <approve|return> [הערה אופציונלית]",
    ar: "الاستخدام: /decide <المعرّف-أو-رقم-الفاتورة> <approve|return> [ملاحظة اختيارية]",
    es: "Uso: /decide <id-o-número> <approve|return> [nota opcional]",
    de: "Verwendung: /decide <ID-oder-Nr> <approve|return> [optionale Notiz]",
  },
  decideFailed: {
    en: "Could not update this receipt right now. Please try again.",
    he: "לא ניתן לעדכן את הקבלה כרגע. אנא נסו שוב.",
    ar: "تعذّر تحديث هذا الإيصال الآن. يرجى المحاولة مرة أخرى.",
    es: "No se pudo actualizar este recibo ahora mismo. Inténtalo de nuevo.",
    de: "Dieser Beleg konnte gerade nicht aktualisiert werden. Bitte versuche es erneut.",
  },
  commandFailed: {
    en: "Could not load your ledger right now. Please try again.",
    he: "לא ניתן לטעון את התיעוד כרגע. אנא נסו שוב.",
    ar: "تعذّر تحميل سجلك الآن. يرجى المحاولة مرة أخرى.",
    es: "No se pudo cargar tu registro ahora mismo. Inténtalo de nuevo.",
    de: "Dein Buch konnte gerade nicht geladen werden. Bitte versuche es erneut.",
  },
  helpUnlinkedNote: {
    en: "Link this chat in LedgerTray → Connections → Telegram to use commands.",
    he: "קשרו את הצ׳אט הזה ב-LedgerTray ← חיבורים ← Telegram כדי להשתמש בפקודות.",
    ar: "اربط هذه المحادثة من LedgerTray ← الربط ← Telegram لاستخدام الأوامر.",
    es: "Vincula este chat en LedgerTray → Conexiones → Telegram para usar los comandos.",
    de: "Verknüpfe diesen Chat unter LedgerTray → Verbindungen → Telegram, um Befehle zu nutzen.",
  },
};

export interface TelegramUiLabels {
  in_review: string;
  approved: string;
  returned: string;
  net: string;
  vat: string;
  total: string;
  reviewQueue: string;
  allReceipts: string;
  summary: string;
  home: string;
  backToList: string;
  approve: string;
  flag: string;
  openApp: string;
  openReceipt: string;
  connectTelegram: string;
  connectGoogle: string;
  upgradePro: string;
  prev: string;
  next: string;
  filterAll: string;
  filterReview: string;
  filterApproved: string;
  filterFlagged: string;
  receiptsTitle: string;
  waitingReview: (count: number) => string;
  allCaughtUp: string;
  sendPrompt: string;
  invoiceLabel: string;
  dateLabel: string;
  dueLabel: string;
  taxIdLabel: string;
  categoryLabel: string;
  noteLabel: string;
  showing: (from: number, to: number, total: number) => string;
  addedForReview: string;
  manualDraftHint: string;
  scanningReceipt: string;
  nextInReview: (remaining: number) => string;
  viewExistingReceipt: string;
  periodAll: string;
  periodThisMonth: string;
  periodLastMonth: string;
  searchTitle: (query: string) => string;
  searchNoMatches: (query: string) => string;
  helpHeader: string;
  summaryHeader: (count: number) => string;
  categoriesHeader: string;
  approvedConfirmation: (vendor: string, invoiceNumber: string, amount: string) => string;
  returnedConfirmation: (vendor: string, invoiceNumber: string, amount: string) => string;
}

const UI_LABELS: Record<AppLocale, TelegramUiLabels> = {
  en: {
    in_review: "In review", approved: "Approved", returned: "Flagged",
    net: "Net", vat: "VAT", total: "Total",
    reviewQueue: "Review queue", allReceipts: "All receipts", summary: "Summary", home: "Home",
    backToList: "← Back to list", approve: "✓ Approve", flag: "⚑ Flag",
    openApp: "Open LedgerTray", openReceipt: "Open receipt",
    connectTelegram: "Connect Telegram", connectGoogle: "Connect Google Drive", upgradePro: "Upgrade to Pro",
    prev: "← Prev", next: "Next →",
    filterAll: "All", filterReview: "Review", filterApproved: "Approved", filterFlagged: "Flagged",
    receiptsTitle: "Receipts", waitingReview: (n) => `${n} waiting for review`, allCaughtUp: "All receipts reviewed",
    sendPrompt: "Send a photo or PDF anytime to add it to your ledger.",
    invoiceLabel: "Invoice", dateLabel: "Date", dueLabel: "Due", taxIdLabel: "Tax ID", categoryLabel: "Category", noteLabel: "Note",
    showing: (from, to, total) => `Showing ${from}-${to} of ${total}`,
    addedForReview: "Added for review",
    manualDraftHint: "Manual draft — connect an AI key in LedgerTray for auto-OCR, or open the receipt to fill totals.",
    scanningReceipt: "Scanning receipt…",
    nextInReview: (n) => (n > 1 ? `Next in review (${n}) →` : "Next in review →"),
    viewExistingReceipt: "View existing receipt",
    periodAll: "All time",
    periodThisMonth: "This month",
    periodLastMonth: "Last month",
    searchTitle: (q) => `Search: "${q}"`,
    searchNoMatches: (q) => `No receipts matching "${q}". Send a photo or PDF to add one, or browse your ledger.`,
    helpHeader: "LedgerTray bot commands:",
    summaryHeader: (n) => `Summary (${n} receipts)`, categoriesHeader: "By category:",
    approvedConfirmation: (v, num, amt) => `Approved: ${v} (${num}) - ${amt}`,
    returnedConfirmation: (v, num, amt) => `Flagged for edits: ${v} (${num}) - ${amt}`,
  },
  he: {
    in_review: "בבדיקה", approved: "אושר", returned: "סומן לתיקון",
    net: "לפני מע״מ", vat: "מע״מ", total: "סה״כ",
    reviewQueue: "תור בדיקה", allReceipts: "כל הקבלות", summary: "סיכום", home: "ראשי",
    backToList: "חזרה לרשימה ←", approve: "✓ אישור", flag: "⚑ סימון לתיקון",
    openApp: "פתיחת LedgerTray", openReceipt: "פתיחת קבלה",
    connectTelegram: "חיבור Telegram", connectGoogle: "חיבור Google Drive", upgradePro: "שדרוג ל-Pro",
    prev: "הקודם →", next: "← הבא",
    filterAll: "הכול", filterReview: "לבדיקה", filterApproved: "אושר", filterFlagged: "לתיקון",
    receiptsTitle: "קבלות", waitingReview: (n) => `${n} ממתינות לבדיקה`, allCaughtUp: "כל הקבלות נבדקו",
    sendPrompt: "שלחו תמונה או PDF בכל רגע כדי להוסיף לתיעוד.",
    invoiceLabel: "חשבונית", dateLabel: "תאריך", dueLabel: "לתשלום", taxIdLabel: "ח.פ. / עוסק", categoryLabel: "קטגוריה", noteLabel: "הערה",
    showing: (from, to, total) => `מציג ${from}-${to} מתוך ${total}`,
    addedForReview: "נוספה לבדיקה",
    manualDraftHint: "טיוטה ידנית — חברו מפתח AI ב-LedgerTray לסריקה אוטומטית או פתחו את הקבלה להשלמת סכומים.",
    scanningReceipt: "סורק קבלה…",
    nextInReview: (n) => (n > 1 ? `← הבאה בתור (${n})` : "← הבאה בתור"),
    viewExistingReceipt: "הצגת הקבלה הקיימת",
    periodAll: "כל התקופה",
    periodThisMonth: "החודש",
    periodLastMonth: "חודש שעבר",
    searchTitle: (q) => `חיפוש: "${q}"`,
    searchNoMatches: (q) => `לא נמצאו קבלות עבור "${q}". שלחו תמונה או PDF להוספה, או עיינו בקבלות.`,
    helpHeader: "פקודות הבוט של LedgerTray:",
    summaryHeader: (n) => `סיכום (${n} קבלות)`, categoriesHeader: "לפי קטגוריה:",
    approvedConfirmation: (v, num, amt) => `אושרה: ${v} (${num}) - ${amt}`,
    returnedConfirmation: (v, num, amt) => `סומנה לתיקון: ${v} (${num}) - ${amt}`,
  },
  ar: {
    in_review: "قيد المراجعة", approved: "معتمد", returned: "يحتاج مراجعة",
    net: "الصافي", vat: "الضريبة", total: "الإجمالي",
    reviewQueue: "قائمة المراجعة", allReceipts: "كل الإيصالات", summary: "الملخص", home: "الرئيسية",
    backToList: "رجوع للقائمة ←", approve: "✓ اعتماد", flag: "⚑ إعادة للتعديل",
    openApp: "فتح LedgerTray", openReceipt: "فتح الإيصال",
    connectTelegram: "ربط Telegram", connectGoogle: "ربط Google Drive", upgradePro: "الترقية إلى Pro",
    prev: "السابق →", next: "← التالي",
    filterAll: "الكل", filterReview: "مراجعة", filterApproved: "معتمد", filterFlagged: "تعديل",
    receiptsTitle: "الإيصالات", waitingReview: (n) => `${n} بانتظار المراجعة`, allCaughtUp: "تمت مراجعة جميع الإيصالات",
    sendPrompt: "أرسل صورة أو ملف PDF في أي وقت لإضافته إلى سجلك.",
    invoiceLabel: "الفاتورة", dateLabel: "التاريخ", dueLabel: "الاستحقاق", taxIdLabel: "الرقم الضريبي", categoryLabel: "الفئة", noteLabel: "ملاحظة",
    showing: (from, to, total) => `عرض ${from}-${to} من ${total}`,
    addedForReview: "تمت الإضافة للمراجعة",
    manualDraftHint: "مسودة يدوية — اربط مفتاح AI في LedgerTray للقراءة التلقائية أو افتح الإيصال لإدخال المبالغ.",
    scanningReceipt: "جارٍ فحص الإيصال…",
    nextInReview: (n) => (n > 1 ? `← التالي للمراجعة (${n})` : "← التالي للمراجعة"),
    viewExistingReceipt: "عرض الإيصال الموجود",
    periodAll: "كل الفترات",
    periodThisMonth: "هذا الشهر",
    periodLastMonth: "الشهر الماضي",
    searchTitle: (q) => `بحث: "${q}"`,
    searchNoMatches: (q) => `لا توجد إيصالات مطابقة لـ "${q}". أرسل صورة أو PDF لإضافة إيصال أو تصفّح سجلك.`,
    helpHeader: "أوامر بوت LedgerTray:",
    summaryHeader: (n) => `الملخص (${n} إيصالات)`, categoriesHeader: "حسب الفئة:",
    approvedConfirmation: (v, num, amt) => `تم الاعتماد: ${v} (${num}) - ${amt}`,
    returnedConfirmation: (v, num, amt) => `أُعيد للتعديل: ${v} (${num}) - ${amt}`,
  },
  es: {
    in_review: "En revisión", approved: "Aprobado", returned: "Marcado",
    net: "Neto", vat: "IVA", total: "Total",
    reviewQueue: "Por revisar", allReceipts: "Todos los recibos", summary: "Resumen", home: "Inicio",
    backToList: "← Volver a la lista", approve: "✓ Aprobar", flag: "⚑ Marcar",
    openApp: "Abrir LedgerTray", openReceipt: "Abrir recibo",
    connectTelegram: "Conectar Telegram", connectGoogle: "Conectar Google Drive", upgradePro: "Mejorar a Pro",
    prev: "← Ant.", next: "Sig. →",
    filterAll: "Todos", filterReview: "Revisión", filterApproved: "Aprobados", filterFlagged: "Marcados",
    receiptsTitle: "Recibos", waitingReview: (n) => `${n} pendientes de revisión`, allCaughtUp: "Todos los recibos revisados",
    sendPrompt: "Envía una foto o PDF en cualquier momento para añadirlo.",
    invoiceLabel: "Factura", dateLabel: "Fecha", dueLabel: "Vence", taxIdLabel: "NIF / CIF", categoryLabel: "Categoría", noteLabel: "Nota",
    showing: (from, to, total) => `Mostrando ${from}-${to} de ${total}`,
    addedForReview: "Añadido para revisión",
    manualDraftHint: "Borrador manual — conecta una clave de IA en LedgerTray para OCR automático o abre el recibo.",
    scanningReceipt: "Escaneando recibo…",
    nextInReview: (n) => (n > 1 ? `Siguiente (${n}) →` : "Siguiente →"),
    viewExistingReceipt: "Ver recibo existente",
    periodAll: "Todo",
    periodThisMonth: "Este mes",
    periodLastMonth: "Mes pasado",
    searchTitle: (q) => `Buscar: "${q}"`,
    searchNoMatches: (q) => `Sin recibos para "${q}". Envía una foto o PDF para añadir uno, o explora tu registro.`,
    helpHeader: "Comandos del bot LedgerTray:",
    summaryHeader: (n) => `Resumen (${n} recibos)`, categoriesHeader: "Por categoría:",
    approvedConfirmation: (v, num, amt) => `Aprobado: ${v} (${num}) - ${amt}`,
    returnedConfirmation: (v, num, amt) => `Marcado para revisión: ${v} (${num}) - ${amt}`,
  },
  de: {
    in_review: "In Prüfung", approved: "Freigegeben", returned: "Markiert",
    net: "Netto", vat: "MwSt", total: "Gesamt",
    reviewQueue: "Prüfqueue", allReceipts: "Alle Belege", summary: "Übersicht", home: "Start",
    backToList: "← Zur Liste", approve: "✓ Freigeben", flag: "⚑ Markieren",
    openApp: "LedgerTray öffnen", openReceipt: "Beleg öffnen",
    connectTelegram: "Telegram verbinden", connectGoogle: "Google Drive verbinden", upgradePro: "Auf Pro upgraden",
    prev: "← Zurück", next: "Weiter →",
    filterAll: "Alle", filterReview: "Prüfung", filterApproved: "Freigegeben", filterFlagged: "Markiert",
    receiptsTitle: "Belege", waitingReview: (n) => `${n} warten auf Prüfung`, allCaughtUp: "Alle Belege geprüft",
    sendPrompt: "Sende jederzeit ein Foto oder PDF für deinen Posteingang.",
    invoiceLabel: "Belegnr.", dateLabel: "Datum", dueLabel: "Fällig", taxIdLabel: "USt-IdNr.", categoryLabel: "Kategorie", noteLabel: "Notiz",
    showing: (from, to, total) => `${from}-${to} von ${total}`,
    addedForReview: "Zur Prüfung hinzugefügt",
    manualDraftHint: "Manueller Entwurf — verbinde einen KI-Key in LedgerTray für Auto-OCR oder öffne den Beleg.",
    scanningReceipt: "Beleg wird gescannt…",
    nextInReview: (n) => (n > 1 ? `Nächster (${n}) →` : "Nächster →"),
    viewExistingReceipt: "Vorhandenen Beleg anzeigen",
    periodAll: "Gesamt",
    periodThisMonth: "Diesen Monat",
    periodLastMonth: "Letzter Monat",
    searchTitle: (q) => `Suche: "${q}"`,
    searchNoMatches: (q) => `Keine Belege für "${q}". Sende ein Foto oder PDF, oder öffne dein Journal.`,
    helpHeader: "LedgerTray-Bot-Befehle:",
    summaryHeader: (n) => `Zusammenfassung (${n} Belege)`, categoriesHeader: "Nach Kategorie:",
    approvedConfirmation: (v, num, amt) => `Freigegeben: ${v} (${num}) - ${amt}`,
    returnedConfirmation: (v, num, amt) => `Zur Korrektur markiert: ${v} (${num}) - ${amt}`,
  },
};

export const resolveTelegramLocale = (
  telegramLanguageCode?: string,
  workspaceLocale?: AppLocale,
): AppLocale => {
  if (workspaceLocale && workspaceLocale !== "en") return workspaceLocale;
  const rawBase = (telegramLanguageCode ?? "").trim().toLowerCase().split(/[-_]/)[0];
  const base = rawBase === "iw" ? "he" : rawBase;
  if (base === "he" || base === "ar" || base === "es" || base === "de") return base;
  return workspaceLocale ?? "en";
};

export const getTelegramMessage = (key: TelegramMessageKey, locale: AppLocale): string =>
  MESSAGES[key][locale];

export const getTelegramUi = (locale: AppLocale): TelegramUiLabels => UI_LABELS[locale];

export const formatTelegramHelp = (locale: AppLocale, linked: boolean): string => {
  const lines = [
    UI_LABELS[locale].helpHeader,
    ...TELEGRAM_BOT_COMMANDS[locale].map((c) => `/${c.command} — ${c.description}`),
  ];
  if (!linked) lines.push("", getTelegramMessage("helpUnlinkedNote", locale));
  return lines.join("\n");
};
