import type { Tables, SubscriptionStatus, BillingMode } from "@/lib/database.types";

export type SubscriptionInfo = {
  isActive: boolean;
  isTrial: boolean;
  daysRemaining: number | null;
  status: SubscriptionStatus;
  billingMode: BillingMode;
  statusLabel: string;
  planTier: string;
  formattedExpiration: string | null;
};

const BRT_TIMEZONE = "America/Sao_Paulo";

/**
 * Converte data de vencimento/trial para Date.
 * Registros antigos salvos só como data ou meia-noite UTC (`T00:00:00Z`) são
 * tratados como fim do dia em Brasília (`23:59:59-03:00`) para não expirar 1 dia antes.
 */
function parseExpirationDate(raw: string): Date {
  const trimmed = raw.trim();
  if (
    /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ||
    /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?(?:Z|\+00:00)$/.test(trimmed)
  ) {
    return new Date(`${trimmed.slice(0, 10)}T23:59:59-03:00`);
  }
  return new Date(trimmed);
}

function formatBrtDate(date: Date): string {
  return date.toLocaleDateString("pt-BR", { timeZone: BRT_TIMEZONE });
}

export function getSubscriptionInfo(tenant: Tables<"tenants">): SubscriptionInfo {
  const status = tenant.subscription_status ?? "trialing";
  const billingMode = tenant.billing_mode ?? "manual";
  const planTier = tenant.plan_tier ?? "pro";
  const now = new Date();

  // 1. Empresa explicitamente suspensa
  if (status === "suspended") {
    return {
      isActive: false,
      isTrial: false,
      daysRemaining: null,
      status: "suspended",
      billingMode,
      statusLabel: "Assinatura Suspensa",
      planTier,
      formattedExpiration: null,
    };
  }

  // 2. Modo manual ativo
  if (status === "manual_active") {
    if (tenant.current_period_end) {
      const expirationDate = parseExpirationDate(tenant.current_period_end);
      const diffDays = Math.ceil((expirationDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      const hasExpired = expirationDate.getTime() < now.getTime();

      return {
        isActive: !hasExpired,
        isTrial: false,
        daysRemaining: Math.max(0, diffDays),
        status: hasExpired ? "past_due" : "manual_active",
        billingMode,
        statusLabel: hasExpired ? "Vencido" : "Ativo (Manual)",
        planTier,
        formattedExpiration: formatBrtDate(expirationDate),
      };
    }

    return {
      isActive: true,
      isTrial: false,
      daysRemaining: null,
      status: "manual_active",
      billingMode,
      statusLabel: "Ativo (Manual)",
      planTier,
      formattedExpiration: "Sem prazo (vitalício/recorrente)",
    };
  }

  // 3. Em período de teste (Trial)
  if (status === "trialing") {
    const trialEnd = tenant.trial_ends_at ? parseExpirationDate(tenant.trial_ends_at) : new Date(0);
    const diffDays = Math.ceil((trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    const isExpired = trialEnd.getTime() <= now.getTime();

    return {
      isActive: !isExpired,
      isTrial: true,
      daysRemaining: Math.max(0, diffDays),
      status: "trialing",
      billingMode,
      statusLabel: isExpired ? "Teste Expirado" : `Em teste (${Math.max(0, diffDays)} dias)`,
      planTier,
      formattedExpiration: formatBrtDate(trialEnd),
    };
  }

  // 4. Assinatura ativa (ex: Stripe ou aprovada)
  if (status === "active") {
    let formattedExp = null;
    let daysRemaining = null;
    let isExpired = false;

    if (tenant.current_period_end) {
      const expirationDate = parseExpirationDate(tenant.current_period_end);
      daysRemaining = Math.max(0, Math.ceil((expirationDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      isExpired = expirationDate.getTime() < now.getTime();
      formattedExp = formatBrtDate(expirationDate);
    }

    return {
      isActive: !isExpired,
      isTrial: false,
      daysRemaining,
      status: isExpired ? "past_due" : "active",
      billingMode,
      statusLabel: isExpired ? "Renovação Pendente" : "Ativo",
      planTier,
      formattedExpiration: formattedExp,
    };
  }

  // 5. Outros status (past_due, canceled)
  return {
    isActive: false,
    isTrial: false,
    daysRemaining: null,
    status,
    billingMode,
    statusLabel: status === "canceled" ? "Cancelado" : "Pagamento Pendente",
    planTier,
    formattedExpiration: tenant.current_period_end
      ? formatBrtDate(parseExpirationDate(tenant.current_period_end))
      : null,
  };
}

export const DEFAULT_SUPER_ADMIN_EMAILS = [
  "joaovvt@gmail.com",
  "joaovictor@binariconsultoria.com.br",
  "thiago@binariconsultoria.com.br",
];

export function getConfiguredSuperAdminEmails(): string[] {
  return (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isSuperAdminEmail(
  email?: string | null,
  options?: { includeDefaults?: boolean },
): boolean {
  if (!email) return false;
  const normalized = email.toLowerCase().trim();
  const configured = getConfiguredSuperAdminEmails();
  if (configured.includes(normalized)) return true;

  if (options?.includeDefaults ?? true) {
    return DEFAULT_SUPER_ADMIN_EMAILS.includes(normalized);
  }
  return false;
}
