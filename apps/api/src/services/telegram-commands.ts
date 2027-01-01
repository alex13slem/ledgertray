import type { corge } from "@corgelabs/corge";
import { formatMoney } from "@ledgertray/shared";
import { accountStore } from "./account-store";
import { filterInvoicesForPeriod } from "./accountant-export";
import { EXPENSE_CATEGORIES, getWorkspaceName, type AppLocale } from "./demo-store";
import {
  emitDecisionSideEffects,
  executeInvoiceDecision,
  validateInvoiceDecisionTransition,
  type DecisionStepRunner,
} from "./invoice-decisions";
import { listWorkspaceInvoices } from "./ledger-repository";
import { getTelegramMessage, getTelegramUi } from "./telegram-i18n";
import {
  buildActionLinkKeyboard,
  codeFromStatus,
  getLedgerUrl,
  renderHomeView,
  renderListView,
  renderReceiptDetailView,
  renderSearchResultsView,
  renderSummaryView,
  statusFromCode,
  type StatusFilterCode,
  type SummaryPeriodCode,
  type TelegramView,
} from "./telegram-ui";
import { isValidIsoDate } from "./validation";

export interface TelegramListFilters {
  status?: "all" | "approved" | "in_review" | "returned";
  fromDate?: string;
  toDate?: string;
  category?: string;
}

const lastDayOfMonth = (yearMonth: string): string => {
  const [y, m] = yearMonth.split("-").map(Number) as [number, number];
  return `${yearMonth}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
};

const formatUtcYearMonth = (year: number, monthIndex: number): string => {
  const d = new Date(Date.UTC(year, monthIndex, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

const resolveSummaryPeriod = (
  code: SummaryPeriodCode,
): { fromDate?: string; toDate?: string; label?: string } => {
  if (code === "t") return {};
  const now = new Date();
  const ym =
    code === "m"
      ? formatUtcYearMonth(now.getUTCFullYear(), now.getUTCMonth())
      : formatUtcYearMonth(now.getUTCFullYear(), now.getUTCMonth() - 1);
  return { fromDate: `${ym}-01`, toDate: lastDayOfMonth(ym), label: ym };
};

export const parseListFilters = (args: string): TelegramListFilters => {
  const filters: TelegramListFilters = {};
  if (!args.trim()) return filters;

  const remaining: string[] = [];
  for (const raw of args.trim().split(/\s+/)) {
    const lower = raw.toLowerCase();
    if (lower === "all") filters.status = "all";
    else if (lower === "review" || lower === "in_review") filters.status = "in_review";
    else if (lower === "approved") filters.status = "approved";
    else if (lower === "returned" || lower === "flagged") filters.status = "returned";
    else if (/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) {
      filters.fromDate = `${raw}-01`;
      filters.toDate = lastDayOfMonth(raw);
    } else if (isValidIsoDate(raw)) {
      if (!filters.fromDate) filters.fromDate = raw;
      else if (!filters.toDate) filters.toDate = raw;
    } else {
      remaining.push(raw);
    }
  }

  if (remaining.length > 0) {
    const query = remaining.join(" ").toLowerCase();
    const matched =
      EXPENSE_CATEGORIES.find((c) => c.toLowerCase() === query) ??
      EXPENSE_CATEGORIES.find((c) => c.toLowerCase().includes(query));
    if (matched) filters.category = matched;
  }
  return filters;
};

const runTransactionalSteps = async <T>(
  runner: (step: DecisionStepRunner) => Promise<T>,
): Promise<T> => {
  const completed: Array<() => Promise<void>> = [];
  const step: DecisionStepRunner = async (_name, opts) => {
    const value = await opts.fn();
    if (opts.rollback) {
      const rb = opts.rollback;
      completed.push(async () => {
        await rb(value);
      });
    }
    return value;
  };
  try {
    return await runner(step);
  } catch (err) {
    for (let i = completed.length - 1; i >= 0; i -= 1) {
      await completed[i]!().catch(() => {});
    }
    throw err;
  }
};

const parseDecideArgs = (
  command: string,
  args: string,
):
  | { ok: true; ref: string; decision: "approved" | "returned"; notes?: string }
  | { ok: false; usageKey: "approveUsage" | "returnUsage" | "decideUsage" } => {
  const parts = args.trim().split(/\s+/).filter(Boolean);
  if (command === "approve" || command === "return") {
    if (parts.length < 1) {
      return { ok: false, usageKey: command === "approve" ? "approveUsage" : "returnUsage" };
    }
    const ref = parts[0]!;
    return {
      ok: true,
      ref,
      decision: command === "approve" ? "approved" : "returned",
      notes: args.trim().slice(ref.length).trim() || undefined,
    };
  }
  if (parts.length < 2) return { ok: false, usageKey: "decideUsage" };
  const ref = parts[0]!;
  const raw = parts[1]!.toLowerCase();
  const decision =
    raw === "approve" || raw === "approved"
      ? "approved"
      : raw === "return" || raw === "returned" || raw === "flag"
        ? "returned"
        : null;
  if (!decision) return { ok: false, usageKey: "decideUsage" };
  const afterRef = args.trim().slice(ref.length).trimStart();
  return { ok: true, ref, decision, notes: afterRef.slice(parts[1]!.length).trim() || undefined };
};

export const googleNotConnectedView = (locale: AppLocale): TelegramView => ({
  text: getTelegramMessage("googleNotConnected", locale),
  replyMarkup: buildActionLinkKeyboard(
    getTelegramUi(locale).connectGoogle,
    getLedgerUrl(locale, false, "tab=google"),
  ),
});

const safeDecode = (raw: string): string => {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const asStatusCode = (raw: string | undefined, fallback: StatusFilterCode): StatusFilterCode =>
  raw === "a" || raw === "r" || raw === "p" || raw === "f" ? raw : fallback;

const decideInvoiceFromTelegram = async (input: {
  ref: string;
  decision: "approved" | "returned";
  notes?: string;
  workspaceId: string;
  isDemo: boolean;
  chatId: string;
  locale: AppLocale;
  backStatus?: StatusFilterCode;
  backPage?: number;
  ctx: typeof corge;
}): Promise<{ action: string; toast: string; view: TelegramView; invoiceId?: string }> => {
  const { ref, decision, notes, workspaceId, isDemo, chatId, locale, backStatus = "r", backPage = 0, ctx } = input;
  const mode = isDemo ? "demo" : "live";

  const result = await listWorkspaceInvoices(workspaceId, mode, { fresh: true });
  if (result.requiresGoogleConnect) {
    const view = googleNotConnectedView(locale);
    return { action: "google_not_connected", toast: view.text, view };
  }

  const refLower = ref.toLowerCase();
  const existing = result.invoices.find(
    (inv) => inv.tenantId === workspaceId && (inv.id === ref || inv.invoiceNumber.toLowerCase() === refLower),
  );
  if (!existing) {
    const msg = getTelegramMessage("receiptNotFound", locale);
    return { action: "not_found", toast: msg, view: { text: msg } };
  }
  const transition = validateInvoiceDecisionTransition(existing, decision);
  if (transition === "already_decided") {
    const msg = getTelegramMessage(decision === "approved" ? "alreadyApproved" : "alreadyReturned", locale);
    return { action: "already_decided", toast: msg, view: { text: msg }, invoiceId: existing.id };
  }
  if (transition === "cannot_return_approved") {
    const msg = getTelegramMessage("cannotReturnApproved", locale);
    return { action: "invalid_status_transition", toast: msg, view: { text: msg }, invoiceId: existing.id };
  }

  try {
    const { invoice } = await runTransactionalSteps((step) =>
      executeInvoiceDecision({
        existing,
        tenantId: workspaceId,
        mode,
        decision,
        notes,
        channel: "telegram",
        actorUserId: `telegram:${chatId}`,
        ctx,
        step,
      }),
    );

    const target = invoice ?? existing;
    emitDecisionSideEffects({ ctx, workspaceId, mode, decision, source: "telegram", invoice: target });

    const ui = getTelegramUi(locale);
    const amount = formatMoney(target.amountMillis, target.currency, locale);
    const toast =
      decision === "approved"
        ? ui.approvedConfirmation(target.vendorName, target.invoiceNumber, amount)
        : ui.returnedConfirmation(target.vendorName, target.invoiceNumber, amount);
    const profile = accountStore.getProfile(workspaceId);
    const remainingReview = result.invoices
      .filter((inv) => inv.tenantId === workspaceId && inv.id !== target.id && inv.status === "in_review")
      .sort((a, b) => (b.invoiceDate || b.dueDate || "").localeCompare(a.invoiceDate || a.dueDate || ""));

    return {
      action: decision === "approved" ? "command_approved" : "command_returned",
      toast,
      view: renderReceiptDetailView({
        invoice: target,
        locale,
        isDemo,
        vatRegistered: profile.vatRegistered !== false,
        backStatus,
        backPage,
        headingOverride: toast,
        nextReviewId: remainingReview[0]?.id,
        remainingReviewCount: remainingReview.length,
      }),
      invoiceId: target.id,
    };
  } catch (err) {
    console.error("[telegram] command decide failed:", err instanceof Error ? err.message : err);
    const msg = getTelegramMessage("decideFailed", locale);
    return { action: "decide_failed", toast: msg, view: { text: msg }, invoiceId: existing.id };
  }
};

export const handleTelegramCommand = async (input: {
  command: string;
  args: string;
  workspaceId: string;
  isDemo: boolean;
  chatId: string;
  locale: AppLocale;
  ctx: typeof corge;
}): Promise<{ action: string; view: TelegramView; invoiceId?: string }> => {
  const { command, args, workspaceId, isDemo, chatId, locale, ctx } = input;
  const mode = isDemo ? "demo" : "live";

  if (command === "list" || command === "summary") {
    const result = await listWorkspaceInvoices(workspaceId, mode);
    if (result.requiresGoogleConnect) {
      return { action: "google_not_connected", view: googleNotConnectedView(locale) };
    }
    const filters = parseListFilters(args);
    const filtered = filterInvoicesForPeriod(result.invoices, filters);
    const statusCode = codeFromStatus(filters.status);
    if (command === "list") {
      return {
        action: "command_list",
        view: renderListView({ allInvoices: result.invoices, filtered, statusCode, page: 0, locale }),
      };
    }
    const profile = accountStore.getProfile(workspaceId);
    return {
      action: "command_summary",
      view: renderSummaryView({ filtered, statusCode, locale, vatRegistered: profile.vatRegistered !== false }),
    };
  }

  const parsed = parseDecideArgs(command, args);
  if (!parsed.ok) {
    return { action: "invalid_args", view: { text: getTelegramMessage(parsed.usageKey, locale) } };
  }

  const res = await decideInvoiceFromTelegram({
    ref: parsed.ref, decision: parsed.decision, notes: parsed.notes,
    workspaceId, isDemo, chatId, locale, ctx,
  });
  return { action: res.action, view: res.view, invoiceId: res.invoiceId };
};

export const handleTelegramCallback = async (input: {
  data: string;
  workspaceId: string;
  isDemo: boolean;
  chatId: string;
  locale: AppLocale;
  ctx: typeof corge;
}): Promise<{ action: string; toast?: string; view?: TelegramView; invoiceId?: string }> => {
  const { data, workspaceId, isDemo, chatId, locale, ctx } = input;
  const mode = isDemo ? "demo" : "live";
  if (data === "noop") return { action: "callback_noop" };

  const parts = data.split("|");
  const kind = parts[0];

  if (kind === "nav" && parts[1] === "home") {
    const result = await listWorkspaceInvoices(workspaceId, mode);
    if (result.requiresGoogleConnect) return { action: "google_not_connected", view: googleNotConnectedView(locale) };
    const profile = accountStore.getProfile(workspaceId);
    return {
      action: "callback_home",
      view: renderHomeView({ workspaceName: getWorkspaceName(workspaceId, profile.businessName), invoices: result.invoices, locale, isDemo }),
    };
  }

  if (kind === "list" || kind === "sum") {
    const statusCode = asStatusCode(parts[1], "a");
    const result = await listWorkspaceInvoices(workspaceId, mode);
    if (result.requiresGoogleConnect) return { action: "google_not_connected", view: googleNotConnectedView(locale) };
    if (kind === "list") {
      const filtered = filterInvoicesForPeriod(result.invoices, { status: statusFromCode(statusCode) });
      const page = Math.max(0, Number.parseInt(parts[2] ?? "0", 10) || 0);
      return {
        action: "command_list",
        view: renderListView({ allInvoices: result.invoices, filtered, statusCode, page, locale }),
      };
    }
    const periodCode: SummaryPeriodCode = parts[2] === "m" || parts[2] === "lm" ? parts[2] : "t";
    const period = resolveSummaryPeriod(periodCode);
    const filtered = filterInvoicesForPeriod(result.invoices, {
      status: statusFromCode(statusCode),
      fromDate: period.fromDate,
      toDate: period.toDate,
    });
    const profile = accountStore.getProfile(workspaceId);
    return {
      action: "command_summary",
      view: renderSummaryView({
        filtered,
        statusCode,
        locale,
        vatRegistered: profile.vatRegistered !== false,
        periodCode,
        periodLabel: period.label,
      }),
    };
  }

  if (kind === "view") {
    const id = safeDecode(parts[1] ?? "");
    const backStatus = asStatusCode(parts[2], "r");
    const backPage = Math.max(0, Number.parseInt(parts[3] ?? "0", 10) || 0);
    const result = await listWorkspaceInvoices(workspaceId, mode);
    if (result.requiresGoogleConnect) return { action: "google_not_connected", view: googleNotConnectedView(locale) };
    const invoice = result.invoices.find((inv) => inv.tenantId === workspaceId && inv.id === id);
    if (!invoice) return { action: "not_found", toast: getTelegramMessage("receiptNotFound", locale) };
    const profile = accountStore.getProfile(workspaceId);
    return {
      action: "callback_view",
      view: renderReceiptDetailView({ invoice, locale, isDemo, vatRegistered: profile.vatRegistered !== false, backStatus, backPage }),
      invoiceId: invoice.id,
    };
  }

  if (kind === "act" && (parts[1] === "a" || parts[1] === "f")) {
    const res = await decideInvoiceFromTelegram({
      ref: safeDecode(parts[2] ?? ""),
      decision: parts[1] === "a" ? "approved" : "returned",
      workspaceId, isDemo, chatId, locale,
      backStatus: asStatusCode(parts[3], "r"),
      backPage: Math.max(0, Number.parseInt(parts[4] ?? "0", 10) || 0),
      ctx,
    });
    const edit = res.action === "command_approved" || res.action === "command_returned" || res.action === "google_not_connected";
    return { action: res.action, toast: res.toast, view: edit ? res.view : undefined, invoiceId: res.invoiceId };
  }

  return { action: "callback_unknown" };
};

export const handleTelegramSearch = async (input: {
  query: string;
  workspaceId: string;
  isDemo: boolean;
  locale: AppLocale;
}): Promise<{ action: string; view: TelegramView; invoiceId?: string }> => {
  const { query, workspaceId, isDemo, locale } = input;
  const trimmed = query.trim();
  const mode = isDemo ? "demo" : "live";
  const result = await listWorkspaceInvoices(workspaceId, mode);
  if (result.requiresGoogleConnect) {
    return { action: "google_not_connected", view: googleNotConnectedView(locale) };
  }
  const needle = trimmed.toLowerCase();
  const matches = result.invoices.filter((inv) => {
    const haystack = [
      inv.vendorName,
      inv.invoiceNumber,
      inv.category,
      inv.supplierTaxId ?? "",
      inv.notes ?? "",
      inv.currency,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
  if (matches.length === 1) {
    const profile = accountStore.getProfile(workspaceId);
    return {
      action: "text_search",
      invoiceId: matches[0]!.id,
      view: renderReceiptDetailView({
        invoice: matches[0]!,
        locale,
        isDemo,
        vatRegistered: profile.vatRegistered !== false,
        backStatus: "a",
        backPage: 0,
      }),
    };
  }
  return {
    action: "text_search",
    view: renderSearchResultsView({ query: trimmed, matches, locale }),
  };
};
