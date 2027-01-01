import { InlineKeyboard } from "grammy";
import { formatMoney } from "@ledgertray/shared";
import { buildAccountantSummary } from "./accountant-export";
import type { AppLocale, StoredInvoice } from "./demo-store";
import { getAppLocaleUrl, getWebBaseUrl } from "./google-oauth";
import { getTelegramMessage, getTelegramUi, type TelegramUiLabels } from "./telegram-i18n";

export interface TelegramView {
  text: string;
  parseMode?: "HTML";
  replyMarkup?: InlineKeyboard;
}

export type StatusFilterCode = "a" | "r" | "p" | "f";
export type SummaryPeriodCode = "t" | "m" | "lm";
export const PAGE_SIZE = 4;

const STATUS_FROM_CODE: Record<StatusFilterCode, "all" | "in_review" | "approved" | "returned"> = {
  a: "all",
  r: "in_review",
  p: "approved",
  f: "returned",
};

const CODE_FROM_STATUS: Record<"all" | "in_review" | "approved" | "returned", StatusFilterCode> = {
  all: "a",
  in_review: "r",
  approved: "p",
  returned: "f",
};

export const statusFromCode = (
  raw: string | undefined,
): "all" | "in_review" | "approved" | "returned" =>
  STATUS_FROM_CODE[(raw as StatusFilterCode) ?? "a"] ?? "all";

export const codeFromStatus = (
  status: "all" | "in_review" | "approved" | "returned" | undefined,
): StatusFilterCode => CODE_FROM_STATUS[status ?? "all"];

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const getLedgerUrl = (
  locale: AppLocale,
  isDemo: boolean,
  query?: string,
): string | undefined => {
  const raw = isDemo
    ? `${getWebBaseUrl()}/${locale}/demo${query ? `?${query}` : ""}`
    : getAppLocaleUrl(locale, query);
  return raw.startsWith("https://") ? raw : undefined;
};

/** Uses `|` delimiter + URI-encoded ID so Google Sheet IDs containing `:` stay unambiguous. */
export const encodeCallback = (
  prefix: "view" | "act|a" | "act|f",
  id: string,
  backStatus: StatusFilterCode = "a",
  backPage = 0,
): string => {
  const encId = encodeURIComponent(id);
  const full = `${prefix}|${encId}|${backStatus}|${backPage}`;
  if (Buffer.byteLength(full, "utf8") <= 64) return full;
  const compact = `${prefix}|${encId}`;
  if (Buffer.byteLength(compact, "utf8") <= 64) return compact;
  return `${prefix}|${encId.slice(0, 48)}`;
};

const countByStatus = (invoices: StoredInvoice[]) => {
  let r = 0;
  let p = 0;
  let f = 0;
  for (const inv of invoices) {
    if (inv.status === "in_review") r += 1;
    else if (inv.status === "approved") p += 1;
    else if (inv.status === "returned") f += 1;
  }
  return { a: invoices.length, r, p, f };
};

const filterName = (code: StatusFilterCode, ui: TelegramUiLabels): string =>
  code === "r" ? ui.filterReview : code === "p" ? ui.filterApproved : code === "f" ? ui.filterFlagged : ui.filterAll;

const truncateLabel = (text: string, max = 22): string =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;

export const buildActionLinkKeyboard = (label: string, url: string | undefined): InlineKeyboard | undefined =>
  url && url.startsWith("https://") ? new InlineKeyboard().url(label, url) : undefined;

export const renderUnlinkedView = (locale: AppLocale): TelegramView => ({
  text: getTelegramMessage("unlinked", locale),
  replyMarkup: buildActionLinkKeyboard(getTelegramUi(locale).connectTelegram, getAppLocaleUrl(locale, "tab=messaging")),
});

export const renderConnectedView = (locale: AppLocale, isDemo: boolean): TelegramView => {
  const ui = getTelegramUi(locale);
  const kb = new InlineKeyboard()
    .text(ui.reviewQueue, "list|r|0")
    .text(ui.summary, "sum|a")
    .row()
    .text(ui.allReceipts, "list|a|0");
  const appUrl = getLedgerUrl(locale, isDemo);
  if (appUrl) kb.url(ui.openApp, appUrl);
  return { text: getTelegramMessage("connected", locale), replyMarkup: kb };
};

export const renderHomeView = (input: {
  workspaceName: string;
  invoices: StoredInvoice[];
  locale: AppLocale;
  isDemo: boolean;
}): TelegramView => {
  const ui = getTelegramUi(input.locale);
  const counts = countByStatus(input.invoices);
  const kb = new InlineKeyboard()
    .text(counts.r > 0 ? `${ui.reviewQueue} (${counts.r})` : ui.reviewQueue, "list|r|0")
    .text(ui.summary, "sum|a")
    .row()
    .text(`${ui.allReceipts} (${counts.a})`, "list|a|0");
  const appUrl = getLedgerUrl(input.locale, input.isDemo);
  if (appUrl) kb.url(ui.openApp, appUrl);
  return {
    text: [
      `<b>${escapeHtml(input.workspaceName)}</b>`,
      `<i>${escapeHtml(counts.r > 0 ? ui.waitingReview(counts.r) : ui.allCaughtUp)}</i>`,
      "",
      escapeHtml(ui.sendPrompt),
    ].join("\n"),
    parseMode: "HTML",
    replyMarkup: kb,
  };
};

export const renderListView = (input: {
  allInvoices: StoredInvoice[];
  filtered: StoredInvoice[];
  statusCode: StatusFilterCode;
  page: number;
  locale: AppLocale;
}): TelegramView => {
  const { allInvoices, filtered, statusCode, locale } = input;
  const ui = getTelegramUi(locale);
  const counts = countByStatus(allInvoices);
  const sorted = [...filtered].sort((a, b) =>
    (b.invoiceDate || b.dueDate || "").localeCompare(a.invoiceDate || a.dueDate || ""),
  );
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(input.page, totalPages - 1));
  const start = safePage * PAGE_SIZE;
  const pageItems = sorted.slice(start, start + PAGE_SIZE);

  const kb = new InlineKeyboard()
    .text(`${statusCode === "r" ? "• " : ""}${ui.filterReview} ${counts.r}`, "list|r|0")
    .text(`${statusCode === "p" ? "• " : ""}${ui.filterApproved} ${counts.p}`, "list|p|0")
    .text(`${statusCode === "f" ? "• " : ""}${ui.filterFlagged} ${counts.f}`, "list|f|0")
    .text(`${statusCode === "a" ? "• " : ""}${ui.filterAll} ${counts.a}`, "list|a|0");

  const lines = [`<b>${escapeHtml(ui.receiptsTitle)}</b>  <i>${escapeHtml(filterName(statusCode, ui))}</i>`];
  if (pageItems.length === 0) {
    lines.push("", escapeHtml(getTelegramMessage("noReceipts", locale)));
  } else {
    lines.push(`<i>${escapeHtml(ui.showing(start + 1, start + pageItems.length, sorted.length))}</i>`, "");
    pageItems.forEach((inv, idx) => {
      const num = start + idx + 1;
      const date = (inv.invoiceDate || inv.dueDate || "").slice(0, 10);
      const amount = formatMoney(inv.amountMillis, inv.currency, locale);
      const marker = inv.status === "approved" ? "✓ " : inv.status === "returned" ? "⚑ " : "";
      lines.push(
        `<b>${num}. ${marker}${escapeHtml(inv.vendorName)}</b>\n<code>${escapeHtml(inv.invoiceNumber)}</code>  ${escapeHtml(date)}  <b>${escapeHtml(amount)}</b>`,
      );
      if (idx < pageItems.length - 1) lines.push("");
      kb.row().text(`${num}. ${truncateLabel(inv.vendorName)} · ${amount}`, encodeCallback("view", inv.id, statusCode, safePage));
    });
  }

  if (totalPages > 1) {
    kb.row();
    if (safePage > 0) kb.text(ui.prev, `list|${statusCode}|${safePage - 1}`);
    kb.text(`${safePage + 1} / ${totalPages}`, "noop");
    if (safePage < totalPages - 1) kb.text(ui.next, `list|${statusCode}|${safePage + 1}`);
  }
  kb.row().text(ui.summary, `sum|${statusCode}`).text(ui.home, "nav|home");

  return { text: lines.join("\n"), parseMode: "HTML", replyMarkup: kb };
};

export const renderDuplicateReceiptView = (input: {
  existingId?: string;
  locale: AppLocale;
  isDemo: boolean;
}): TelegramView => {
  const ui = getTelegramUi(input.locale);
  if (!input.existingId) {
    return {
      text: getTelegramMessage("duplicateReceipt", input.locale),
      replyMarkup: renderConnectedView(input.locale, input.isDemo).replyMarkup,
    };
  }
  const kb = new InlineKeyboard()
    .text(ui.viewExistingReceipt, encodeCallback("view", input.existingId, "a", 0));
  const openUrl = getLedgerUrl(input.locale, input.isDemo, `invoice=${encodeURIComponent(input.existingId)}`);
  if (openUrl) kb.url(ui.openReceipt, openUrl);
  kb.row().text(ui.reviewQueue, "list|r|0").text(ui.home, "nav|home");
  return {
    text: getTelegramMessage("duplicateReceipt", input.locale),
    replyMarkup: kb,
  };
};

export const renderReceiptDetailView = (input: {
  invoice: StoredInvoice;
  locale: AppLocale;
  isDemo: boolean;
  vatRegistered: boolean;
  backStatus?: StatusFilterCode;
  backPage?: number;
  headingOverride?: string;
  nextReviewId?: string;
  remainingReviewCount?: number;
}): TelegramView => {
  const {
    invoice,
    locale,
    isDemo,
    vatRegistered,
    backStatus = "r",
    backPage = 0,
    headingOverride,
    nextReviewId,
    remainingReviewCount,
  } = input;
  const ui = getTelegramUi(locale);
  const isEmptyManualDraft = invoice.ocrConfidence === 0 && invoice.amountMillis === 0;
  const statusText =
    invoice.status === "approved" ? `✓ ${ui.approved}` : invoice.status === "returned" ? `⚑ ${ui.returned}` : ui.in_review;

  const subtotal = formatMoney(invoice.subtotalMillis ?? invoice.amountMillis, invoice.currency, locale);
  const tax = formatMoney(invoice.taxMillis ?? 0, invoice.currency, locale);
  const total = formatMoney(invoice.amountMillis, invoice.currency, locale);

  const detail = [
    `${escapeHtml(ui.invoiceLabel)}: <code>${escapeHtml(invoice.invoiceNumber)}</code>`,
    `${escapeHtml(ui.dateLabel)}: ${escapeHtml(invoice.invoiceDate || "-")}${invoice.dueDate ? `  ·  ${escapeHtml(ui.dueLabel)}: ${escapeHtml(invoice.dueDate)}` : ""}`,
  ];
  if (invoice.supplierTaxId) detail.push(`${escapeHtml(ui.taxIdLabel)}: <code>${escapeHtml(invoice.supplierTaxId)}</code>`);
  detail.push(`${escapeHtml(ui.categoryLabel)}: ${escapeHtml(invoice.category)}`);
  if (vatRegistered) detail.push(`${escapeHtml(ui.net)}: ${escapeHtml(subtotal)}  ·  ${escapeHtml(ui.vat)}: ${escapeHtml(tax)}`);
  detail.push(`<b>${escapeHtml(ui.total)}: ${escapeHtml(total)}</b>`);
  if (invoice.notes?.trim()) detail.push(`${escapeHtml(ui.noteLabel)}: <i>${escapeHtml(invoice.notes.trim())}</i>`);

  const lines: string[] = [];
  if (headingOverride) lines.push(`<i>${escapeHtml(headingOverride)}</i>`);
  lines.push(`<b>${escapeHtml(invoice.vendorName)}</b>`, escapeHtml(statusText), "", `<blockquote>${detail.join("\n")}</blockquote>`);
  if (isEmptyManualDraft && invoice.status === "in_review") {
    lines.push("", `<i>${escapeHtml(ui.manualDraftHint)}</i>`);
  }

  const kb = new InlineKeyboard();
  if (invoice.status === "in_review") {
    if (!isEmptyManualDraft) {
      kb.text(ui.approve, encodeCallback("act|a", invoice.id, backStatus, backPage));
    }
    kb.text(ui.flag, encodeCallback("act|f", invoice.id, backStatus, backPage)).row();
  } else if (invoice.status === "returned") {
    kb.text(ui.approve, encodeCallback("act|a", invoice.id, backStatus, backPage)).row();
  }
  if (nextReviewId) {
    kb.text(
      ui.nextInReview(remainingReviewCount ?? 1),
      encodeCallback("view", nextReviewId, backStatus, backPage),
    ).row();
  }
  kb.text(ui.backToList, `list|${backStatus}|${backPage}`);
  const openUrl = getLedgerUrl(locale, isDemo, `invoice=${encodeURIComponent(invoice.id)}`);
  if (openUrl) kb.url(ui.openReceipt, openUrl);

  return { text: lines.join("\n"), parseMode: "HTML", replyMarkup: kb };
};

export const renderSummaryView = (input: {
  filtered: StoredInvoice[];
  statusCode: StatusFilterCode;
  locale: AppLocale;
  vatRegistered: boolean;
  periodCode?: SummaryPeriodCode;
  periodLabel?: string;
}): TelegramView => {
  const { filtered, statusCode, locale, vatRegistered, periodCode = "t", periodLabel } = input;
  const ui = getTelegramUi(locale);
  const scopeLabel = periodLabel ? `${filterName(statusCode, ui)} · ${periodLabel}` : filterName(statusCode, ui);
  const kb = new InlineKeyboard()
    .text(`${statusCode === "a" ? "• " : ""}${ui.filterAll}`, `sum|a|${periodCode}`)
    .text(`${statusCode === "r" ? "• " : ""}${ui.filterReview}`, `sum|r|${periodCode}`)
    .text(`${statusCode === "p" ? "• " : ""}${ui.filterApproved}`, `sum|p|${periodCode}`)
    .text(`${statusCode === "f" ? "• " : ""}${ui.filterFlagged}`, `sum|f|${periodCode}`)
    .row()
    .text(`${periodCode === "t" ? "• " : ""}${ui.periodAll}`, `sum|${statusCode}|t`)
    .text(`${periodCode === "m" ? "• " : ""}${ui.periodThisMonth}`, `sum|${statusCode}|m`)
    .text(`${periodCode === "lm" ? "• " : ""}${ui.periodLastMonth}`, `sum|${statusCode}|lm`)
    .row()
    .text(ui.reviewQueue, "list|r|0")
    .text(ui.home, "nav|home");

  if (filtered.length === 0) {
    return {
      text: [`<b>${escapeHtml(ui.summary)}</b>  <i>${escapeHtml(scopeLabel)}</i>`, "", escapeHtml(getTelegramMessage("noReceipts", locale))].join("\n"),
      parseMode: "HTML",
      replyMarkup: kb,
    };
  }

  const summary = buildAccountantSummary(filtered, { vatRegistered });
  const currencyLines = summary.byCurrency.map((b) => {
    const total = formatMoney(b.totalMillis, b.currency, locale);
    if (!vatRegistered) return `<b>${escapeHtml(b.currency)}</b> (${b.count}): <b>${escapeHtml(ui.total)} ${escapeHtml(total)}</b>`;
    const net = formatMoney(b.subtotalMillis, b.currency, locale);
    const vat = formatMoney(b.taxMillis, b.currency, locale);
    return `<b>${escapeHtml(b.currency)}</b> (${b.count})\n${escapeHtml(ui.net)} ${escapeHtml(net)}  ·  ${escapeHtml(ui.vat)} ${escapeHtml(vat)}  ·  <b>${escapeHtml(ui.total)} ${escapeHtml(total)}</b>`;
  });

  const lines = [
    `<b>${escapeHtml(ui.summaryHeader(summary.totalCount))}</b>  <i>${escapeHtml(scopeLabel)}</i>`,
    `${escapeHtml(ui.in_review)}: ${summary.byStatus.in_review}  ·  ${escapeHtml(ui.approved)}: ${summary.byStatus.approved}  ·  ${escapeHtml(ui.returned)}: ${summary.byStatus.returned}`,
    "",
    `<blockquote>${currencyLines.join("\n\n")}</blockquote>`,
  ];
  if (summary.byCategory.length > 0) {
    lines.push("", `<b>${escapeHtml(ui.categoriesHeader)}</b>`);
    for (const cat of summary.byCategory.slice(0, 6)) {
      lines.push(`• ${escapeHtml(cat.category)} (${cat.count})  <b>${escapeHtml(formatMoney(cat.totalMillis, cat.currency, locale))}</b>`);
    }
  }
  return { text: lines.join("\n"), parseMode: "HTML", replyMarkup: kb };
};

export const renderSearchResultsView = (input: {
  query: string;
  matches: StoredInvoice[];
  locale: AppLocale;
}): TelegramView => {
  const { query, matches, locale } = input;
  const ui = getTelegramUi(locale);
  const kb = new InlineKeyboard();
  if (matches.length === 0) {
    kb.text(ui.reviewQueue, "list|r|0").text(ui.summary, "sum|a|t").text(ui.home, "nav|home");
    return { text: ui.searchNoMatches(query), replyMarkup: kb };
  }
  const sorted = [...matches].sort((a, b) =>
    (b.invoiceDate || b.dueDate || "").localeCompare(a.invoiceDate || a.dueDate || ""),
  );
  const shown = sorted.slice(0, 5);
  const lines = [`<b>${escapeHtml(ui.searchTitle(query))}</b>`, `<i>${escapeHtml(ui.showing(1, shown.length, sorted.length))}</i>`, ""];
  shown.forEach((inv, idx) => {
    const num = idx + 1;
    const date = (inv.invoiceDate || inv.dueDate || "").slice(0, 10);
    const amount = formatMoney(inv.amountMillis, inv.currency, locale);
    const marker = inv.status === "approved" ? "✓ " : inv.status === "returned" ? "⚑ " : "";
    lines.push(`<b>${num}. ${marker}${escapeHtml(inv.vendorName)}</b>\n<code>${escapeHtml(inv.invoiceNumber)}</code>  ${escapeHtml(date)}  <b>${escapeHtml(amount)}</b>`);
    if (idx < shown.length - 1) lines.push("");
    kb.text(`${num}. ${truncateLabel(inv.vendorName)} · ${amount}`, encodeCallback("view", inv.id, "a", 0)).row();
  });
  kb.text(ui.reviewQueue, "list|r|0").text(ui.summary, "sum|a|t").text(ui.home, "nav|home");
  return { text: lines.join("\n"), parseMode: "HTML", replyMarkup: kb };
};
