import type { ContractReport } from "@/lib/server/metrics.types";
import { formatCurrency, formatDate } from "@/lib/format";
import { businessDaysBetween } from "@/lib/time";
import type { Locale } from "@/lib/i18n/config";

export type AlertLevel = "critico" | "atencao" | "info";

export type Alert = {
  id: string;
  level: AlertLevel;
  title: string;
  detail: string;
  href?: string;
};

export type EmployeeMetric = {
  employee_id: string;
  employee_name: string;
  hours: number;
  last_entry_date: string | null;
};

export type AlertInput = {
  contracts: ContractReport[];
  employees: EmployeeMetric[];
  missingCosts: { employee_id: string; employee_name: string; hours_last_90_days: number }[];
  pendingCount: number;
  today: string;
  /** Dias úteis sem apontamento que disparam alerta. */
  idleBusinessDays?: number;
  canManageContracts?: boolean;
  canSeeCosts?: boolean;
  locale?: Locale;
};

const pct = (value: number) => `${Math.round(value * 100)}%`;

/** Alertas do período, do mais grave para o menos grave. */
export function buildAlerts({
  contracts,
  employees,
  missingCosts,
  pendingCount,
  today,
  idleBusinessDays = 3,
  canManageContracts = false,
  canSeeCosts = true,
  locale = "pt-BR",
}: AlertInput): Alert[] {
  const isEn = locale === "en-US";
  const alerts: Alert[] = [];

  // Colaborador sem custo cadastrado distorce toda a rentabilidade:
  // as horas dele entram como custo zero.
  if (canSeeCosts && missingCosts.length > 0) {
    const withHours = missingCosts.filter((e) => Number(e.hours_last_90_days) > 0);
    alerts.push({
      id: "sem-custo",
      level: withHours.length > 0 ? "critico" : "atencao",
      title: isEn
        ? `${missingCosts.length} team member(s) without registered cost`
        : `${missingCosts.length} colaborador(es) sem custo cadastrado`,
      detail:
        withHours.length > 0
          ? isEn
            ? `${withHours.map((e) => e.employee_name).join(", ")} logged hours without an hourly cost defined — these hours count as zero cost and inflate margin. Register salary, taxes, and benefits.`
            : `${withHours.map((e) => e.employee_name).join(", ")} apontaram horas sem custo hora definido — essas horas entram como custo zero e inflam a margem. Cadastre salário, encargos e benefícios.`
          : isEn
            ? `Register the cost for ${missingCosts.map((e) => e.employee_name).join(", ")} so logged hours reflect real cost.`
            : `Cadastre o custo de ${missingCosts.map((e) => e.employee_name).join(", ")} para que as horas virem custo real.`,
      href: "/colaboradores",
    });
  }

  for (const { row, profitability, projection } of contracts) {
    const href = canManageContracts ? `/contratos/${row.contract_id}` : undefined;
    const name = `${row.client_name} · ${row.contract_name}`;

    if (canSeeCosts) {
      if (profitability.status === "critico") {
        alerts.push({
          id: `critico-${row.contract_id}`,
          level: "critico",
          title: isEn ? `${name} is critical` : `${name} está crítico`,
          detail:
            profitability.profit < 0
              ? isEn
                ? `Loss of ${formatCurrency(Math.abs(profitability.profit), locale)} in the period.`
                : `Prejuízo de ${formatCurrency(Math.abs(profitability.profit), locale)} no período.`
              : isEn
                ? `Actual margin of ${pct(profitability.realMargin ?? 0)} against ${pct(profitability.desiredMargin)} target.`
                : `Margem real de ${pct(profitability.realMargin ?? 0)} contra meta de ${pct(profitability.desiredMargin)}.`,
          href,
        });
      } else if (profitability.status === "atencao") {
        alerts.push({
          id: `atencao-${row.contract_id}`,
          level: "atencao",
          title: isEn ? `${name} below target` : `${name} abaixo da meta`,
          detail: isEn
            ? `Actual margin of ${pct(profitability.realMargin ?? 0)} against ${pct(profitability.desiredMargin)} target.`
            : `Margem real de ${pct(profitability.realMargin ?? 0)} contra meta de ${pct(profitability.desiredMargin)}.`,
          href,
        });
      }
    }

    const consumption = profitability.hoursConsumption;
    if (consumption !== null && consumption >= 1) {
      alerts.push({
        id: `limite-100-${row.contract_id}`,
        level: "critico",
        title: isEn ? `${name} exceeded the hours limit` : `${name} estourou o limite de horas`,
        detail: isEn
          ? `${profitability.hours.toFixed(1)}h logged against a ${profitability.hoursLimit?.toFixed(1)}h budget (${pct(consumption)}).`
          : `${profitability.hours.toFixed(1)}h apontadas para um limite de ${profitability.hoursLimit?.toFixed(1)}h (${pct(consumption)}).`,
        href,
      });
    } else if (consumption !== null && consumption >= 0.8) {
      alerts.push({
        id: `limite-80-${row.contract_id}`,
        level: "atencao",
        title: isEn
          ? `${name} reached ${pct(consumption)} of the hours limit`
          : `${name} chegou a ${pct(consumption)} do limite de horas`,
        detail: isEn
          ? `${profitability.hours.toFixed(1)}h of ${profitability.hoursLimit?.toFixed(1)}h budgeted to meet the target.`
          : `${profitability.hours.toFixed(1)}h de ${profitability.hoursLimit?.toFixed(1)}h previstas para bater a meta.`,
        href,
      });
    }

    // Risco pela projeção: hoje está ok, mas o ritmo atual derruba a margem
    if (
      canSeeCosts &&
      projection &&
      profitability.status !== "critico" &&
      projection.projectedStatus === "critico" &&
      projection.elapsed < 1
    ) {
      alerts.push({
        id: `projecao-${row.contract_id}`,
        level: "atencao",
        title: isEn
          ? `${name} may close the period off target`
          : `${name} pode fechar o período fora da meta`,
        detail: isEn
          ? `At the current pace, margin will close at ${pct(projection.projectedMargin ?? 0)} (${pct(profitability.desiredMargin)} target).`
          : `No ritmo atual, a margem fecha em ${pct(projection.projectedMargin ?? 0)} (meta de ${pct(profitability.desiredMargin)}).`,
        href,
      });
    }

    // Régua preventiva de renovação / término de vigência (45 e 30 dias)
    if (row.contract_status === "ativo" && row.end_date) {
      const todayMs = new Date(`${today}T00:00:00`).getTime();
      const endMs = new Date(`${row.end_date}T00:00:00`).getTime();
      const diffDays = Math.round((endMs - todayMs) / (1000 * 60 * 60 * 24));
      const formattedEndDate = formatDate(row.end_date, locale);

      if (diffDays < 0) {
        alerts.push({
          id: `vencido-${row.contract_id}`,
          level: "critico",
          title: isEn ? `${name} has expired` : `${name} com vigência vencida`,
          detail: isEn
            ? `Expired ${Math.abs(diffDays)} day(s) ago (on ${formattedEndDate}). Close or renew the contract term.`
            : `Venceu há ${Math.abs(diffDays)} dia(s) (em ${formattedEndDate}). Encerre o contrato ou adite o prazo de vigência.`,
          href,
        });
      } else if (diffDays <= 30) {
        alerts.push({
          id: `renovacao-30-${row.contract_id}`,
          level: "atencao",
          title: isEn
            ? `${name} expires ${diffDays === 0 ? "today" : `in ${diffDays} day(s)`}`
            : `${name} vence em ${diffDays === 0 ? "hoje" : `${diffDays} dia(s)`}`,
          detail: isEn
            ? `Term ends on ${formattedEndDate} (less than 30 days). Start renewal or amendment discussions.`
            : `Vigência encerra em ${formattedEndDate} (menos de 30 dias). Inicie a negociação de renovação ou aditivo.`,
          href,
        });
      } else if (diffDays <= 45) {
        alerts.push({
          id: `renovacao-45-${row.contract_id}`,
          level: "info",
          title: isEn ? `${name} expires in ${diffDays} days` : `${name} vence em ${diffDays} dias`,
          detail: isEn
            ? `Expected end on ${formattedEndDate} (45-day notice). Plan continuity or renewal.`
            : `Término previsto para ${formattedEndDate} (aviso de 45 dias). Planeje a continuidade ou renovação.`,
          href,
        });
      }
    }
  }

  for (const employee of employees) {
    if (!employee.last_entry_date) continue;
    const idle = businessDaysBetween(employee.last_entry_date, today) - 1;
    if (idle >= idleBusinessDays) {
      alerts.push({
        id: `sem-apontar-${employee.employee_id}`,
        level: "info",
        title: isEn
          ? `${employee.employee_name} has ${idle} business days without time entries`
          : `${employee.employee_name} está há ${idle} dias úteis sem apontar`,
        detail: isEn
          ? `Last time entry on ${formatDate(employee.last_entry_date, locale)}.`
          : `Último apontamento em ${formatDate(employee.last_entry_date, locale)}.`,
        href: "/aprovacoes",
      });
    }
  }

  if (pendingCount > 0) {
    alerts.push({
      id: "pendentes",
      level: "info",
      title: isEn
        ? `${pendingCount} time entry(ies) waiting for approval`
        : `${pendingCount} apontamento(s) aguardando aprovação`,
      detail: isEn
        ? "Review them so hours are accurately included in reporting."
        : "Revise para que as horas entrem na apuração com segurança.",
      href: "/aprovacoes",
    });
  }

  const order: Record<AlertLevel, number> = { critico: 0, atencao: 1, info: 2 };
  return alerts.sort((a, b) => order[a.level] - order[b.level]);
}
