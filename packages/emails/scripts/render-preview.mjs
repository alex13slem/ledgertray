import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderEmail } from "../dist/index.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = process.argv[2] || join(root, "preview-out");
mkdirSync(outDir, { recursive: true });

const samples = [
  {
    name: "welcome-en",
    rendered: renderEmail("welcome", {
      locale: "en",
      userName: "Alex",
      workspaceUrl: "https://app.ledgertray.com/en",
      inboundEmail: "receipts+demo8f4k2m9x@ledgertray.com",
      manageNotificationsUrl: "https://app.ledgertray.com/en?tab=notifications",
    }),
  },
  {
    name: "pro-lifetime-en",
    rendered: renderEmail("pro_activated", {
      locale: "en",
      userName: "Alex",
      planLabel: "Pro Lifetime",
      isLifetime: true,
      workspaceUrl: "https://app.ledgertray.com/en",
      manageNotificationsUrl: "https://app.ledgertray.com/en?tab=notifications",
    }),
  },
  {
    name: "inbound-failed-de",
    rendered: renderEmail("inbound_failed", {
      locale: "de",
      reason: "file_too_large",
      subject: "RE: Quittung Dezember 2026",
      workspaceUrl: "https://app.ledgertray.com/de",
      manageNotificationsUrl: "https://app.ledgertray.com/de?tab=notifications",
    }),
  },
  {
    name: "double-opt-in-he",
    rendered: renderEmail("double_opt_in", {
      locale: "he",
      confirmUrl: "https://ledgertray.com/he/newsletter/confirm?token=sample",
    }),
  },
  {
    name: "welcome-ar",
    rendered: renderEmail("welcome", {
      locale: "ar",
      userName: "طارق",
      workspaceUrl: "https://app.ledgertray.com/ar",
      inboundEmail: "receipts+demo8f4k2m9x@ledgertray.com",
      manageNotificationsUrl: "https://app.ledgertray.com/ar?tab=notifications",
    }),
  },
  {
    name: "campaign-es",
    rendered: renderEmail("campaign", {
      locale: "es",
      subject: "Nuevo: exportación PDF para tu gestoría",
      preheader: "Ahora puedes enviar el resumen trimestral de IVA en PDF y CSV desde tu Drive.",
      heading: "Exportación PDF lista para tu gestoría",
      paragraphs: [
        "Hemos añadido resúmenes de IVA en PDF con soporte para múltiples monedas y notas de abono.",
        "Todos tus archivos siguen viviendo en tu propio Google Drive y Google Sheets.",
      ],
      highlights: [
        { label: "Formato", value: "PDF + CSV (UTF-8 BOM)" },
        { label: "Incluido en", value: "Pro / Pro Lifetime" },
      ],
      ctaLabel: "Probar exportación",
      ctaUrl: "https://app.ledgertray.com/es",
      unsubscribeUrl: "https://ledgertray.com/es/unsubscribe?token=sample",
      manageNotificationsUrl: "https://app.ledgertray.com/es?tab=notifications",
    }),
  },
];

for (const sample of samples) {
  writeFileSync(join(outDir, `${sample.name}.html`), sample.rendered.html, "utf8");
  writeFileSync(join(outDir, `${sample.name}.txt`), sample.rendered.text, "utf8");
}

console.log(`[emails] rendered ${samples.length} previews to ${outDir}`);
