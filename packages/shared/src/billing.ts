export type PlanId = "free" | "pro_monthly" | "pro_yearly";
export type BillingTarget = "pro_monthly" | "pro_yearly" | "pro_lifetime";
export type BillingStatusEvent =
  | "subscription_canceled"
  | "subscription_past_due"
  | "payment_refunded";

export const hasProAccess = (
  planId?: string,
  proLifetime?: boolean,
): boolean =>
  planId === "pro_monthly" || planId === "pro_yearly" || Boolean(proLifetime);

export const formatPlanLabel = (
  planId?: string,
  proLifetime?: boolean,
): string => {
  if (proLifetime || planId === "pro_lifetime") return "Pro Lifetime";
  if (planId === "pro_yearly") return "Pro Yearly";
  if (planId === "pro_monthly") return "Pro Monthly";
  return "Free Core";
};
