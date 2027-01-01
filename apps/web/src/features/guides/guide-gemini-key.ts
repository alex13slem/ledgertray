import type { AppLocale } from "@/i18n/routing";
import type { GuideDoc } from "./types";

export const GEMINI_KEY_GUIDE: Record<AppLocale, GuideDoc> = {
  en: {
    slug: "gemini-free-api-key",
    metaTitle: "Get a Free Gemini API Key in 60 Seconds",
    metaDescription:
      "Step-by-step guide to creating a free Google AI Studio Gemini API key and connecting it to LedgerTray with zero AI markup.",
    title: "How to get a free Gemini API key in 60 seconds",
    summary:
      "LedgerTray uses strict BYOK (Bring Your Own Key). Connecting your own Google Gemini key takes about a minute, eliminates AI surcharges, and keeps billing direct with Google.",
    readTime: "2 min read",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Create your key in Google AI Studio",
        paragraphs: [
          "You do not need a credit card or Google Cloud billing setup to test or run light receipt scanning on the Gemini free tier.",
        ],
        steps: [
          "Open Google AI Studio at https://aistudio.google.com/app/apikey and sign in with your Google account.",
          "Click Create API key and pick any default project.",
          "Copy the generated key (starts with AIza...).",
        ],
        externalLink: {
          href: "https://aistudio.google.com/app/apikey",
          label: "Open Google AI Studio",
        },
      },
      {
        heading: "2. Connect the key in LedgerTray",
        paragraphs: [
          "Your key is encrypted at rest using AES-256-GCM on our server and sent exclusively to Google Gemini when scanning a receipt or PDF.",
        ],
        steps: [
          "Open LedgerTray and go to Connections → AI Key.",
          "Select Google Gemini (recommended).",
          "Paste your key and click Test & save.",
        ],
      },
      {
        heading: "3. Free tier vs paid business API tier",
        paragraphs: [
          "On the Google AI Studio free tier, Google may review or use submitted prompts and images to improve its models. For everyday studio supplies or testing, the free tier is convenient and costs $0.",
          "If your business processes sensitive supplier contracts or requires zero-data-retention / no-training guarantees, enable paid billing on your Gemini project or switch to a paid OpenAI, Anthropic Claude, or OpenRouter key inside Connections at any time.",
        ],
      },
    ],
  },
  he: {
    slug: "gemini-free-api-key",
    metaTitle: "מפתח Gemini API חינמי ב-60 שניות",
    metaDescription:
      "מדריך קצר ליצירת מפתח Gemini חינמי ב-Google AI Studio וחיבורו ל-LedgerTray ללא עמלות AI.",
    title: "איך לקבל מפתח Gemini API חינמי ב-60 שניות",
    summary:
      "ב-LedgerTray אתם מחברים מפתח AI משלכם (BYOK). החיבור לוקח דקה, מונע תוספות מחיר על סריקות, ושומר על שליטה מלאה בחשבון שלכם.",
    readTime: "2 דקות קריאה",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. יצירת מפתח ב-Google AI Studio",
        paragraphs: [
          "אין צורך בכרטיס אשראי כדי להתחיל לסרוק קבלות במסלול החינמי של Gemini.",
        ],
        steps: [
          "פתחו את https://aistudio.google.com/app/apikey והתחברו עם חשבון Google.",
          "לחצו על Create API key ובחרו פרויקט ברירת מחדל.",
          "העתיקו את המפתח שנוצר (מתחיל ב-AIza...).",
        ],
        externalLink: {
          href: "https://aistudio.google.com/app/apikey",
          label: "פתיחת Google AI Studio",
        },
      },
      {
        heading: "2. חיבור המפתח ב-LedgerTray",
        paragraphs: [
          "המפתח מוצפן באמצעות AES-256-GCM ונשלח אך ורק לספק שבחרתם בזמן סריקת מסמך.",
        ],
        steps: [
          "היכנסו ל-LedgerTray ופתחו חיבורים ← מפתח AI.",
          "בחרו Google Gemini (מומלץ).",
          "הדביקו את המפתח ולחצו בדוק ושמור.",
        ],
      },
      {
        heading: "3. מסלול חינמי מול מסלול עסקי בתשלום",
        paragraphs: [
          "במסלול החינמי של Google AI Studio, גוגל עשויה להשתמש בקבצים הנשלחים לשיפור המודלים.",
          "אם העסק שלכם דורש התחייבות לאי-אימון מודלים או פרטיות מוגברת, הפעילו חיוב בתשלום ב-Gemini או עברו למפתח בתשלום של OpenAI, Claude או OpenRouter.",
        ],
      },
    ],
  },
  ar: {
    slug: "gemini-free-api-key",
    metaTitle: "مفتاح Gemini API مجاني في 60 ثانية",
    metaDescription:
      "دليل عملي لإنشاء مفتاح Google AI Studio Gemini مجاني وربطه مع LedgerTray بدون رسوم إضافية.",
    title: "كيف تحصل على مفتاح Gemini API مجاني في 60 ثانية",
    summary:
      "يعتمد LedgerTray على نظام BYOK (مفتاحك الخاص). يستغرق الربط دقيقة واحدة فقط ويمنع أي رسوم إضافية على استخراج بيانات الإيصالات.",
    readTime: "دقيقتان للقراءة",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. إنشاء المفتاح في Google AI Studio",
        paragraphs: [
          "لا تحتاج إلى بطاقة بنكية لبدء مسح الإيصالات على الباقة المجانية من Gemini.",
        ],
        steps: [
          "افتح https://aistudio.google.com/app/apikey وسجّل الدخول بحساب Google.",
          "اضغط على Create API key واختر المشروع الافتراضي.",
          "انسخ المفتاح الذي تم إنشاؤه (يبدأ بـ AIza...).",
        ],
        externalLink: {
          href: "https://aistudio.google.com/app/apikey",
          label: "افتح Google AI Studio",
        },
      },
      {
        heading: "2. ربط المفتاح داخل LedgerTray",
        paragraphs: [
          "يُشفَّر مفتاحك بخوارزمية AES-256-GCM ويُرسل حصرياً إلى المزوّد الذي اخترته عند معالجة الفاتورة.",
        ],
        steps: [
          "افتح LedgerTray ثم انتقل إلى الاتصالات ← مفتاح AI.",
          "اختر Google Gemini (موصى به).",
          "ألصق المفتاح واضغط اختبار وحفظ.",
        ],
      },
      {
        heading: "3. الباقة المجانية مقابل باقة الأعمال المدفوعة",
        paragraphs: [
          "في الباقة المجانية من Google AI Studio قد تستخدم Google الملفات والصور المرسلة لتحسين نماذجها.",
          "إذا كان نشاطك يتطلب ضمان عدم استخدام البيانات للتدريب، فعّل الفوترة المدفوعة أو استخدم مفتاحاً مدفوعاً من OpenAI أو Anthropic Claude أو OpenRouter.",
        ],
      },
    ],
  },
  es: {
    slug: "gemini-free-api-key",
    metaTitle: "Clave API de Gemini Gratis en 60 Segundos",
    metaDescription:
      "Guía paso a paso para crear una clave gratuita de Google AI Studio Gemini y conectarla a LedgerTray sin recargos de IA.",
    title: "Cómo conseguir una clave API de Gemini gratis en 60 segundos",
    summary:
      "LedgerTray funciona con BYOK (tu propia clave). Conectar tu clave de Gemini lleva un minuto y evita cualquier sobrecoste por escaneo.",
    readTime: "2 min de lectura",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Crea tu clave en Google AI Studio",
        paragraphs: [
          "No necesitas tarjeta de crédito para probar o procesar recibos ligeros en el nivel gratuito de Gemini.",
        ],
        steps: [
          "Abre https://aistudio.google.com/app/apikey e inicia sesión con Google.",
          "Pulsa Create API key y selecciona un proyecto por defecto.",
          "Copia la clave generada (empieza por AIza...).",
        ],
        externalLink: {
          href: "https://aistudio.google.com/app/apikey",
          label: "Abrir Google AI Studio",
        },
      },
      {
        heading: "2. Conéctala en LedgerTray",
        paragraphs: [
          "Tu clave se cifra con AES-256-GCM y solo se envía al proveedor seleccionado al extraer un documento.",
        ],
        steps: [
          "Abre LedgerTray y ve a Conexiones → Clave IA.",
          "Elige Google Gemini (recomendado).",
          "Pega tu clave y pulsa Probar y guardar.",
        ],
      },
      {
        heading: "3. Nivel gratuito vs API de pago",
        paragraphs: [
          "En el nivel gratuito de Google AI Studio, Google puede revisar o usar los archivos enviados para mejorar sus modelos.",
          "Si tu negocio exige garantías de no entrenamiento o retención cero, activa la facturación en tu proyecto Gemini o usa una clave de pago de OpenAI, Claude u OpenRouter.",
        ],
      },
    ],
  },
  de: {
    slug: "gemini-free-api-key",
    metaTitle: "Kostenlosen Gemini API-Key in 60 Sekunden erstellen",
    metaDescription:
      "Schritt-für-Schritt-Anleitung für einen kostenlosen Google AI Studio Gemini-Key und die Anbindung an LedgerTray ohne KI-Aufschlag.",
    title: "So erstellst du einen kostenlosen Gemini API-Key in 60 Sekunden",
    summary:
      "LedgerTray nutzt striktes BYOK (Bring Your Own Key). Die Verbindung dauert rund eine Minute und vermeidet KI-Aufschläge.",
    readTime: "2 Min. Lesezeit",
    updatedDate: "2026-12-30",
    sections: [
      {
        heading: "1. Key in Google AI Studio anlegen",
        paragraphs: [
          "Für erste Tests und kleinere Belegmengen im Gemini Free Tier ist keine Kreditkarte erforderlich.",
        ],
        steps: [
          "Öffne https://aistudio.google.com/app/apikey und melde dich mit deinem Google-Konto an.",
          "Klicke auf Create API key und wähle ein Standardprojekt.",
          "Kopiere den erzeugten Schlüssel (beginnt mit AIza...).",
        ],
        externalLink: {
          href: "https://aistudio.google.com/app/apikey",
          label: "Google AI Studio öffnen",
        },
      },
      {
        heading: "2. Key in LedgerTray verbinden",
        paragraphs: [
          "Dein Schlüssel wird per AES-256-GCM verschlüsselt gespeichert und ausschließlich an deinen gewählten KI-Anbieter gesendet.",
        ],
        steps: [
          "Öffne LedgerTray und gehe zu Verbindungen → KI-Key.",
          "Wähle Google Gemini (empfohlen).",
          "Füge den Key ein und klicke auf Testen & speichern.",
        ],
      },
      {
        heading: "3. Free Tier vs. bezahlter Business-API-Tarif",
        paragraphs: [
          "Im kostenlosen Google AI Studio Free Tier darf Google übermittelte Belege ggf. zur Modellverbesserung auswerten.",
          "Wenn du strikte No-Training- oder Zero-Retention-Zusagen brauchst, aktiviere die Abrechnung in deinem Gemini-Projekt oder nutze einen bezahlten Key von OpenAI, Anthropic Claude oder OpenRouter.",
        ],
      },
    ],
  },
};
