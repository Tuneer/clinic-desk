export type PlanKey = "trial" | "solo" | "clinic" | "multi";
export type PlanStatus = "trialing" | "active" | "expired" | "cancelled";

export const PLAN_LABELS: Record<string, string> = {
  trial: "Free trial",
  solo: "Solo",
  clinic: "Clinic",
  multi: "Multi-clinic",
};

export const PLAN_PRICES: Record<string, string> = {
  trial: "Free trial",
  solo: "₹599 / month",
  clinic: "₹1,199 / month",
  multi: "Custom",
};

export const PLANS = [
  {
    key: "solo",
    name: "Solo",
    price: "₹599",
    period: "per clinic / month",
    note: "For a single-doctor clinic.",
    features: ["2 staff accounts (1 doctor + 1 front desk)", "All clinical & billing features", "Email reminders included", "Web + Android"],
    highlight: false,
  },
  {
    key: "clinic",
    name: "Clinic",
    price: "₹1,199",
    period: "per clinic / month",
    note: "For growing clinics with a team.",
    features: ["Up to 5 staff accounts", "Roles for doctor & receptionist", "Everything in Solo", "Printable prescriptions & GST invoices", "Email reminders included", "Web + Android"],
    highlight: true,
  },
  {
    key: "multi",
    name: "Multi-clinic",
    price: "Custom",
    period: "talk to us",
    note: "For clinics with multiple branches.",
    features: ["Unlimited staff accounts", "Priority onboarding & training", "Guided data entry for your first patients", "Annual billing"],
    highlight: false,
  },
] as const;

/** Bank transfer details shown to clients so they can pay directly. */
export const BANK = {
  holder: "Mr. Babu Rao Mahatpure",
  bank: "IDFC First Bank",
  account: "10071139253",
  ifsc: "IDFB0041381",
};

export const CONTACT_EMAIL = "worktuneer@gmail.com";

export function staffLimitFor(plan: string | null | undefined): number | null {
  if (plan === "clinic") return 5;
  if (plan === "multi") return null;
  return 2;
}

export type PlanInfo = {
  plan: PlanKey;
  rawStatus: PlanStatus;
  effectiveStatus: "trialing" | "active" | "expired" | "cancelled";
  hasAccess: boolean;
  endsAt: Date | null;
  daysLeft: number | null;
  label: string;
  staffLimit: number | null;
};

export function getPlanInfo(
  clinic: {
    plan?: string | null;
    plan_status?: string | null;
    trial_ends_at?: string | null;
    paid_until?: string | null;
  } | null,
): PlanInfo {
  const plan = (clinic?.plan ?? "trial") as PlanKey;
  const rawStatus = (clinic?.plan_status ?? "trialing") as PlanStatus;
  const now = Date.now();

  let effectiveStatus: PlanInfo["effectiveStatus"] = rawStatus;
  let endsAt: Date | null = null;

  if (rawStatus === "trialing") {
    endsAt = clinic?.trial_ends_at ? new Date(clinic.trial_ends_at) : null;
    if (!endsAt || endsAt.getTime() <= now) effectiveStatus = "expired";
  } else if (rawStatus === "active") {
    endsAt = clinic?.paid_until ? new Date(clinic.paid_until) : null;
    if (!endsAt || endsAt.getTime() <= now) effectiveStatus = "expired";
  }

  const hasAccess = effectiveStatus === "trialing" || effectiveStatus === "active";
  const daysLeft =
    endsAt && hasAccess
      ? Math.max(0, Math.ceil((endsAt.getTime() - now) / 86_400_000))
      : null;

  return {
    plan,
    rawStatus,
    effectiveStatus,
    hasAccess,
    endsAt,
    daysLeft,
    label: PLAN_LABELS[plan] ?? plan,
    staffLimit: staffLimitFor(plan),
  };
}
