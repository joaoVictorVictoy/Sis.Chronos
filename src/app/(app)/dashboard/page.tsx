import Link from "next/link";
import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { InfoTooltip } from "@/components/info-tooltip";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { interpolate } from "@/lib/i18n";
import { getServerI18n } from "@/lib/i18n/server";
import { formatCurrency, formatHours, formatPercent, todayISO } from "@/lib/format";
import { monthsInRange, resolvePeriod } from "@/lib/periods";
import { buildAlerts } from "@/lib/alerts";
import { HEALTH_LABELS, type HealthStatus } from "@/lib/profitability";
import {
  getActivityMetrics,
  getAreaReport,
  getClientHoursReport,
  getEmployeeClientCost,
  getEmployeeMetrics,
  getMissingCosts,
  getMonthlyEvolution,
  getPendingApprovalsCount,
  getProfitabilityReport,
  getTeamOperationalReport,
} from "@/lib/server/metrics";
import { getChurnReport } from "@/lib/server/churn";
import { BarList, MarginEvolutionChart, MonthlyResultChart, RevenueMarginScatter } from "./charts";
import { ChurnAnalysisCard } from "./churn-analysis";
import { ClientsPanel, type PanelItem } from "./clients-panel";
import { PeriodFilter } from "./period-filter";
import { TeamOperationalView } from "./team-operational-view";
import { DashboardViewTabs, type DashboardTab } from "./dashboard-view-tabs";
import { DashboardAlerts } from "./dashboard-alerts";

export const metadata = { title: "Rentabilidade | Apontamento" };

function Kpi({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="gap-1">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        {children}
      </CardHeader>
    </Card>
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const [params, { profile }, { locale, dict }] = await Promise.all([
    searchParams,
    requireRole(["admin", "gestor"]),
    getServerI18n(),
  ]);
  const d = dict.dashboard;
  const isAdmin = profile.role === "admin";
  const canSeeCosts = isAdmin || profile.can_view_costs;

  const rawAba = typeof params.aba === "string" ? params.aba : undefined;
  const initialTab: DashboardTab =
    rawAba === "cliente" || rawAba === "horas-cliente"
      ? "horas-cliente"
      : rawAba === "equipe"
        ? "equipe"
        : rawAba === "churn" && canSeeCosts
          ? "churn"
          : "rentabilidade";
  const initialClientId = typeof params.cliente === "string" ? params.cliente : undefined;

  const today = todayISO();
  const period = resolvePeriod(
    today,
    {
      periodo: typeof params.periodo === "string" ? params.periodo : undefined,
      de: typeof params.de === "string" ? params.de : undefined,
      ate: typeof params.ate === "string" ? params.ate : undefined,
    },
    locale,
  );

  const report = await getProfitabilityReport(period);
  const [
    employees,
    missingCosts,
    pendingCount,
    areas,
    activities,
    employeeClients,
    evolution,
    teamOperationalReport,
    churnReport,
    clientHoursReport,
  ] = await Promise.all([
    getEmployeeMetrics(period),
    getMissingCosts(),
    getPendingApprovalsCount(),
    getAreaReport(period, report.contracts),
    getActivityMetrics(period),
    getEmployeeClientCost(period),
    getMonthlyEvolution(monthsInRange(monthsBack(period.from, 5), period.to)),
    getTeamOperationalReport(period),
    getChurnReport(period),
    getClientHoursReport(period),
  ]);

  const totals = report.totals;
  const alerts = buildAlerts({
    contracts: report.contracts,
    employees: employees.map((e) => ({
      employee_id: e.employee_id,
      employee_name: e.employee_name,
      hours: Number(e.hours),
      last_entry_date: e.last_entry_date,
    })),
    missingCosts: canSeeCosts ? missingCosts : [],
    pendingCount,
    today,
    canManageContracts: isAdmin,
    canSeeCosts,
    locale,
  });

  const byStatus = report.contracts.reduce<Record<HealthStatus, number>>(
    (acc, item) => {
      acc[item.profitability.status] += 1;
      return acc;
    },
    { saudavel: 0, atencao: 0, critico: 0 },
  );

  const panelItems: PanelItem[] = report.contracts.map(({ row, profitability }) => ({
    contractId: row.contract_id,
    clientId: row.client_id,
    clientName: row.client_name,
    contractName: row.contract_name,
    periodicity: row.periodicity,
    revenue: canSeeCosts ? profitability.netRevenue : 0,
    cost: canSeeCosts ? profitability.totalCost : 0,
    profit: canSeeCosts ? profitability.profit : 0,
    margin: canSeeCosts ? profitability.realMargin : null,
    desiredMargin: canSeeCosts ? profitability.desiredMargin : 0,
    hours: profitability.hours,
    hoursLimit: profitability.hoursLimit,
    consumption: profitability.hoursConsumption,
    status: canSeeCosts ? profitability.status : "saudavel",
  }));

  const safeTeamOperationalReport = canSeeCosts
    ? teamOperationalReport
    : {
        ...teamOperationalReport,
        totalLaborCost: 0,
        members: teamOperationalReport.members.map((m) => ({
          ...m,
          totalCost: 0,
          entries: m.entries.map((e) => ({ ...e, cost: 0 })),
        })),
        topConsumingActivities: teamOperationalReport.topConsumingActivities.map((a) => ({
          ...a,
          totalCost: 0,
        })),
      };

  const safeClientHoursReport = canSeeCosts
    ? clientHoursReport
    : {
        ...clientHoursReport,
        totalCost: 0,
        clients: clientHoursReport.clients.map((c) => ({
          ...c,
          totalCost: 0,
          byEmployee: c.byEmployee.map((e) => ({ ...e, cost: 0 })),
          byArea: c.byArea.map((a) => ({ ...a, cost: 0 })),
          byActivity: c.byActivity.map((a) => ({ ...a, cost: 0 })),
          byContract: c.byContract.map((ct) => ({ ...ct, cost: 0 })),
          entries: c.entries.map((e) => ({ ...e, costAmount: 0 })),
        })),
      };

  const scatter = report.contracts
    .filter((c) => c.profitability.realMargin !== null)
    .map((c) => ({
      name: c.row.client_name,
      revenue: c.profitability.netRevenue,
      marginPct: (c.profitability.realMargin ?? 0) * 100,
      desiredPct: c.profitability.desiredMargin * 100,
      status: c.profitability.status,
    }));

  const ranking = [...report.contracts].sort((a, b) => b.profitability.profit - a.profitability.profit);
  const worstMargin = [...report.contracts]
    .filter((c) => c.profitability.realMargin !== null)
    .sort((a, b) => (a.profitability.realMargin ?? 0) - (b.profitability.realMargin ?? 0));

  const totalHours = employees.reduce((sum, e) => sum + Number(e.hours), 0);
  const availableHours = employees.reduce((sum, e) => sum + Number(e.available_hours), 0);
  const billableShare = totals.hours > 0 ? totals.billableHours / totals.hours : 0;

  // Concentração: participação dos 3 maiores clientes na receita
  const revenueByClient = new Map<string, number>();
  for (const { row, profitability } of report.contracts) {
    revenueByClient.set(row.client_name, (revenueByClient.get(row.client_name) ?? 0) + profitability.netRevenue);
  }
  const topClients = [...revenueByClient.entries()].sort((a, b) => b[1] - a[1]);
  const concentration =
    totals.netRevenue > 0 ? topClients.slice(0, 3).reduce((sum, [, v]) => sum + v, 0) / totals.netRevenue : 0;

  const adjustments = report.contracts
    .filter((c) => c.adjustment !== null && c.adjustment > 0.01)
    .sort((a, b) => (b.adjustment ?? 0) - (a.adjustment ?? 0))
    .slice(0, 6);

  return (
    <div className="grid gap-6">
      <PageHeader
        title={canSeeCosts ? d.titleFinancial : d.titleOperational}
        description={`${period.label} · ${interpolate(d.contractsCount, { count: report.contracts.length })}`}
      >
        <div className="flex flex-wrap gap-2">
          {canSeeCosts ? <ExportMenu dataset="rentabilidade" label={d.exportProfitability} /> : null}
          <ExportMenu dataset="apontamentos" label={d.exportEntries} scope="todos" />
          <ExportMenu dataset="equipe" label={d.exportTeam} />
        </div>
      </PageHeader>

      <PeriodFilter preset={period.preset} from={period.from} to={period.to} />

      <DashboardViewTabs
        initialTab={initialTab}
        initialClientId={initialClientId}
        clientHoursReport={safeClientHoursReport}
        canSeeCosts={canSeeCosts}
        overviewContent={
          <>
            <DashboardAlerts alerts={alerts} />

            {canSeeCosts ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                  label={d.kpis.netRevenue}
                  value={formatCurrency(totals.netRevenue, locale)}
                  hint={interpolate(d.kpis.netRevenueHint, {
                    gross: formatCurrency(totals.revenue, locale),
                    tax: formatCurrency(totals.taxAmount, locale),
                  })}
                />
                <Kpi
                  label={d.kpis.totalCost}
                  value={formatCurrency(totals.totalCost, locale)}
                  hint={interpolate(d.kpis.totalCostHint, {
                    labor: formatCurrency(totals.laborCost, locale),
                    extra: formatCurrency(totals.expenseCost, locale),
                  })}
                />
                <Kpi label={d.kpis.profit} value={formatCurrency(totals.profit, locale)}>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    {(totals.marginGapPoints ?? 0) >= 0 ? (
                      <TrendingUpIcon className="size-3 text-[--viz-good]" />
                    ) : (
                      <TrendingDownIcon className="size-3 text-[--viz-critical]" />
                    )}
                    {interpolate(d.kpis.marginLine, {
                      real: totals.realMargin === null ? "—" : formatPercent(totals.realMargin, locale),
                      target: formatPercent(totals.desiredMargin, locale),
                    })}
                  </p>
                </Kpi>
                <Kpi
                  label={d.kpis.hoursLogged}
                  value={formatHours(totals.hours)}
                  hint={interpolate(d.kpis.hoursLoggedHint, {
                    billable: formatPercent(billableShare, locale),
                    rate: totals.effectiveHourlyRate === null ? "—" : formatCurrency(totals.effectiveHourlyRate, locale),
                  })}
                >
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(Object.keys(byStatus) as HealthStatus[]).map((status) =>
                      byStatus[status] > 0 ? (
                        <span key={status} className="flex items-center gap-1">
                          <StatusBadge status={status} />
                          <span className="text-xs text-muted-foreground">
                            {byStatus[status]}{" "}
                            {byStatus[status] === 1 ? d.kpis.contractSingular : d.kpis.contractPlural}
                          </span>
                        </span>
                      ) : null,
                    )}
                  </div>
                </Kpi>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                  label={d.kpis.totalHoursLogged}
                  value={formatHours(totals.hours)}
                  hint={interpolate(d.kpis.billableSuffix, { pct: formatPercent(billableShare, locale) })}
                />
                <Kpi
                  label={d.kpis.billableHours}
                  value={formatHours(totals.billableHours)}
                  hint={interpolate(d.kpis.ofLogged, { hours: formatHours(totals.hours) })}
                />
                <Kpi
                  label={d.kpis.teamUtilization}
                  value={availableHours > 0 ? formatPercent(totalHours / availableHours, locale) : "—"}
                  hint={interpolate(d.kpis.ofAvailable, {
                    logged: formatHours(totalHours),
                    available: formatHours(availableHours),
                  })}
                />
                <Kpi
                  label={d.kpis.contractsWithActivity}
                  value={String(report.contracts.length)}
                  hint={d.kpis.inSelectedPeriod}
                />
              </div>
            )}

            <ClientsPanel items={panelItems} canSeeCosts={canSeeCosts} canManageContracts={isAdmin} />

            {canSeeCosts ? (
              <>
                <div className="grid gap-6 xl:grid-cols-3">
                  <Card>
                    <CardHeader className="flex flex-row items-center gap-2">
                      <CardTitle>{d.panels.mostProfitable}</CardTitle>
                      <InfoTooltip side="right" text={d.panels.mostProfitableTooltip} />
                    </CardHeader>
                    <CardContent className="grid gap-2">
                      {ranking.slice(0, 5).map(({ row, profitability }) => {
                        const inner = (
                          <>
                            <span className="min-w-0 truncate font-medium">{row.client_name}</span>
                            <span className="shrink-0 tabular-nums font-medium">
                              {formatCurrency(profitability.profit, locale)}
                            </span>
                          </>
                        );
                        return isAdmin ? (
                          <Link
                            key={row.contract_id}
                            href={`/contratos/${row.contract_id}`}
                            className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/40"
                            title={row.client_name}
                          >
                            {inner}
                          </Link>
                        ) : (
                          <div
                            key={row.contract_id}
                            className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-sm"
                            title={row.client_name}
                          >
                            {inner}
                          </div>
                        );
                      })}
                      {ranking.length === 0 ? <EmptyState>{dict.common.noData}</EmptyState> : null}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center gap-2">
                      <CardTitle>{d.panels.lowestMargins}</CardTitle>
                      <InfoTooltip side="right" text={d.panels.lowestMarginsTooltip} />
                    </CardHeader>
                    <CardContent className="grid gap-2">
                      {worstMargin.slice(0, 5).map(({ row, profitability }) => {
                        const inner = (
                          <>
                            <span className="min-w-0 truncate font-medium">{row.client_name}</span>
                            <span className="flex shrink-0 items-center gap-2">
                              <span className="tabular-nums font-medium">
                                {formatPercent(profitability.realMargin ?? 0, locale)}
                              </span>
                              <StatusBadge status={profitability.status} />
                            </span>
                          </>
                        );
                        return isAdmin ? (
                          <Link
                            key={row.contract_id}
                            href={`/contratos/${row.contract_id}`}
                            className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/40"
                            title={row.client_name}
                          >
                            {inner}
                          </Link>
                        ) : (
                          <div
                            key={row.contract_id}
                            className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-sm"
                            title={row.client_name}
                          >
                            {inner}
                          </div>
                        );
                      })}
                      {worstMargin.length === 0 ? <EmptyState>{dict.common.noData}</EmptyState> : null}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center gap-2">
                      <CardTitle>{d.panels.adjustmentSuggestion}</CardTitle>
                      <InfoTooltip side="right" text={d.panels.adjustmentTooltip} />
                    </CardHeader>
                    <CardContent className="grid gap-2">
                      {adjustments.map(({ row, adjustment, profitability }) => {
                        const inner = (
                          <>
                            <span className="flex min-w-0 items-center justify-between gap-2.5">
                              <span className="min-w-0 truncate font-medium">{row.client_name}</span>
                              <span className="shrink-0 tabular-nums font-medium">
                                +{formatPercent(adjustment ?? 0, locale)}
                              </span>
                            </span>
                            <span className="truncate text-xs text-muted-foreground">
                              {interpolate(d.panels.adjustmentDetail, {
                                from: formatCurrency(profitability.revenue, locale),
                                to: formatCurrency(profitability.revenue * (1 + (adjustment ?? 0)), locale),
                              })}
                            </span>
                          </>
                        );
                        return isAdmin ? (
                          <Link
                            key={row.contract_id}
                            href={`/contratos/${row.contract_id}`}
                            className="grid min-w-0 gap-0.5 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/40"
                            title={row.client_name}
                          >
                            {inner}
                          </Link>
                        ) : (
                          <div
                            key={row.contract_id}
                            className="grid min-w-0 gap-0.5 rounded-lg border px-3 py-2 text-sm"
                            title={row.client_name}
                          >
                            {inner}
                          </div>
                        );
                      })}
                      {adjustments.length === 0 ? (
                        <EmptyState>{d.panels.allCoverMargin}</EmptyState>
                      ) : null}
                    </CardContent>
                  </Card>
                </div>

                <div className="grid gap-6 xl:grid-cols-2">
                  <Card>
                    <CardHeader className="flex flex-row items-center gap-2">
                      <CardTitle>{d.panels.monthlyEvolution}</CardTitle>
                      <InfoTooltip side="right" text={d.panels.monthlyEvolutionTooltip} />
                    </CardHeader>
                    <CardContent>
                      <MonthlyResultChart data={evolution} />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center gap-2">
                      <CardTitle>{d.panels.companyMargin}</CardTitle>
                      <InfoTooltip side="right" text={d.panels.companyMarginTooltip} />
                    </CardHeader>
                    <CardContent>
                      <MarginEvolutionChart data={evolution} />
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader className="flex flex-row items-center gap-2">
                    <CardTitle>{d.panels.revenueVsMargin}</CardTitle>
                    <InfoTooltip side="right" text={d.panels.revenueVsMarginTooltip} />
                  </CardHeader>
                  <CardContent>
                    {scatter.length === 0 ? (
                      <EmptyState>{d.panels.noRevenueInPeriod}</EmptyState>
                    ) : (
                      <RevenueMarginScatter data={scatter} targetPct={totals.desiredMargin * 100} />
                    )}
                  </CardContent>
                </Card>

                <div className="grid gap-6 xl:grid-cols-2">
                  <Card>
                    <CardHeader className="flex flex-row items-center gap-2">
                      <CardTitle>{d.panels.profitabilityByArea}</CardTitle>
                      <InfoTooltip side="right" text={d.panels.profitabilityByAreaTooltip} />
                    </CardHeader>
                    <CardContent>
                      {areas.length === 0 ? (
                        <EmptyState>{d.panels.noHoursInPeriod}</EmptyState>
                      ) : (
                        <BarList
                          items={areas.map((area) => ({
                            id: area.id,
                            label: area.name,
                            value: area.profit,
                            hint: `${formatHours(area.hours)} · ${dict.common.margin.toLowerCase()} ${area.margin === null ? "—" : formatPercent(area.margin, locale)}`,
                          }))}
                          format="currency"
                        />
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>{d.panels.revenueConcentration}</CardTitle>
                      <CardDescription>
                        {interpolate(d.panels.revenueConcentrationDesc, {
                          pct: formatPercent(concentration, locale),
                        })}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {topClients.length === 0 ? (
                        <EmptyState>{d.panels.noRevenue}</EmptyState>
                      ) : (
                        <BarList
                          items={topClients.slice(0, 8).map(([name, value]) => ({
                            id: name,
                            label: name,
                            value,
                            hint: totals.netRevenue > 0 ? formatPercent(value / totals.netRevenue, locale) : undefined,
                          }))}
                          format="currency"
                        />
                      )}
                    </CardContent>
                  </Card>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span>{d.panels.statusCriteria}</span>
                  <InfoTooltip
                    side="right"
                    text={
                      locale === "en-US"
                        ? `🟢 ${dict.common.health.saudavel} (actual margin at or above target) · 🟡 ${dict.common.health.atencao} (up to ${report.tolerance} percentage points below target) · 🔴 ${dict.common.health.critico} (further below target, or operating at a loss). Adjust this limit in Settings → Company.`
                        : `🟢 ${HEALTH_LABELS.saudavel} (margem real igual ou acima da meta) · 🟡 ${HEALTH_LABELS.atencao} (até ${report.tolerance} pontos percentuais abaixo da meta) · 🔴 ${HEALTH_LABELS.critico} (mais do que isso abaixo, ou prejuízo). Ajuste esse limite em Configurações → Empresa.`
                    }
                  />
                </div>
              </>
            ) : null}
          </>
        }
        teamContent={
          <>
            <TeamOperationalView report={safeTeamOperationalReport} canSeeCosts={canSeeCosts} />

            {canSeeCosts ? (
              <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-center gap-2">
                    <CardTitle>{d.panels.topCostByClient}</CardTitle>
                    <InfoTooltip side="right" text={d.panels.topCostByClientTooltip} />
                  </CardHeader>
                  <CardContent>
                    {employeeClients.length === 0 ? (
                      <EmptyState>{d.panels.noContractHours}</EmptyState>
                    ) : (
                      <BarList
                        items={employeeClients.slice(0, 8).map((e) => ({
                          id: `${e.employee_id}-${e.client_id}`,
                          label: `${e.employee_name} → ${e.client_name}`,
                          value: Number(e.labor_cost),
                          hint: formatHours(Number(e.hours)),
                        }))}
                        format="currency"
                      />
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center gap-2">
                    <CardTitle>{d.panels.costByActivity}</CardTitle>
                    <InfoTooltip side="right" text={d.panels.costByActivityTooltip} />
                  </CardHeader>
                  <CardContent>
                    {activities.length === 0 ? (
                      <EmptyState>{d.panels.noHoursInPeriod}</EmptyState>
                    ) : (
                      <BarList
                        items={activities.slice(0, 8).map((a) => ({
                          id: a.activity_id,
                          label: a.activity_name,
                          value: Number(a.labor_cost),
                          hint: `${formatHours(Number(a.hours))} · ${a.billable ? dict.common.billable.toLowerCase() : dict.common.nonBillable.toLowerCase()} · ${a.area_name}`,
                        }))}
                        format="currency"
                      />
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : null}
          </>
        }
        churnContent={
          canSeeCosts ? (
            <ChurnAnalysisCard report={churnReport} canManageContracts={isAdmin} />
          ) : undefined
        }
      />
    </div>
  );
}

/** Primeiro dia do mês, `count` meses antes da data informada. */
function monthsBack(iso: string, count: number): string {
  const [year, month] = iso.split("-").map(Number);
  const total = year * 12 + (month - 1) - count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}
