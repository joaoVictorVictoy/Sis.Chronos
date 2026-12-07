import { EmptyState } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { formatCurrency, formatDate, formatHours, formatPercent, todayISO } from "@/lib/format";
import { monthsInRange, resolvePeriod, type Period } from "@/lib/periods";
import { computeProfitability, projectClosing, suggestedRevenue, type ContractMetricsRow } from "@/lib/profitability";
import { getMonthlyEvolution } from "@/lib/server/metrics";
import { BarList, MarginEvolutionChart, MonthlyResultChart } from "../../dashboard/charts";

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="grid gap-0.5 rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-medium tabular-nums">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export async function ContractProfitability({ contractId, period }: { contractId: string; period: Period }) {
  const [{ tenant, profile }, { locale }] = await Promise.all([requireRole(["admin", "gestor"]), getServerI18n()]);
  const isEn = locale === "en-US";
  const canSeeCosts = profile.role === "admin" || profile.can_view_costs;
  const supabase = await createClient();
  const options = { attentionTolerancePoints: Number(tenant.margin_attention_tolerance) || 0 };
  const today = todayISO();

  const [{ data: metrics }, { data: breakdown }, { data: entries }, evolution] = await Promise.all([
    supabase.rpc("contract_metrics", { p_from: period.from, p_to: period.to }),
    supabase.rpc("contract_hours_breakdown", { p_contract_id: contractId, p_from: period.from, p_to: period.to }),
    supabase
      .from("time_entries")
      .select("id, entry_date, minutes, description, status, billable, employees(full_name), activities(name)")
      .eq("contract_id", contractId)
      .gte("entry_date", period.from)
      .lte("entry_date", period.to)
      .order("entry_date", { ascending: false })
      .limit(20),
    canSeeCosts
      ? getMonthlyEvolution(monthsInRange(resolvePeriod(today, { periodo: "ano" }, locale).from, period.to), contractId)
      : Promise.resolve([]),
  ]);

  const row = ((metrics ?? []) as ContractMetricsRow[]).find((m) => m.contract_id === contractId);
  if (!row) return null;

  const p = computeProfitability(row, options);
  const projection = projectClosing(row, p, { ...period, today }, options);
  const needed = suggestedRevenue(row, p);

  const byEmployee = new Map<string, number>();
  const byActivity = new Map<string, number>();
  const byArea = new Map<string, number>();
  for (const item of breakdown ?? []) {
    byEmployee.set(item.employee_name, (byEmployee.get(item.employee_name) ?? 0) + Number(item.hours));
    byActivity.set(item.activity_name, (byActivity.get(item.activity_name) ?? 0) + Number(item.hours));
    const area = item.area_name ?? (isEn ? "No area" : "Sem área");
    byArea.set(area, (byArea.get(area) ?? 0) + Number(item.hours));
  }
  const toItems = (map: Map<string, number>) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ id: label, label, value }));

  const statusLabels: Record<string, string> = isEn
    ? { aprovado: "approved", pendente: "pending", reprovado: "rejected" }
    : { aprovado: "aprovado", pendente: "pendente", reprovado: "reprovado" };

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <CardTitle>
              {canSeeCosts
                ? `${isEn ? "Profitability" : "Rentabilidade"} · ${period.label}`
                : `${isEn ? "Hours & time entries" : "Horas e apontamentos"} · ${period.label}`}
            </CardTitle>
            {canSeeCosts ? (
              <CardDescription>
                {isEn ? "Actual margin " : "Margem real "}
                {p.realMargin === null
                  ? p.totalCost > 0
                    ? isEn
                      ? "Loss (-100%)"
                      : "Prejuízo (-100%)"
                    : "—"
                  : formatPercent(p.realMargin, locale)}{" "}
                {isEn ? "vs. target of " : "contra meta de "}
                {formatPercent(p.desiredMargin, locale)}
                {p.marginGapPoints !== null
                  ? ` (${p.marginGapPoints >= 0 ? "+" : ""}${p.marginGapPoints.toFixed(1)} p.p.)`
                  : ""}
                .
              </CardDescription>
            ) : (
              <CardDescription>
                {isEn
                  ? "Tracking hours and contractual limit consumption in the period."
                  : "Acompanhamento de horas e consumo do limite contratual no período."}
              </CardDescription>
            )}
          </div>
          {canSeeCosts ? <StatusBadge status={p.status} /> : null}
        </CardHeader>
        <CardContent className="grid gap-4">
          {canSeeCosts ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric
                label={isEn ? "Net revenue" : "Receita líquida"}
                value={formatCurrency(p.netRevenue, locale)}
                hint={
                  p.taxAmount > 0
                    ? isEn
                      ? `Gross ${formatCurrency(p.revenue, locale)} − taxes ${formatCurrency(p.taxAmount, locale)}`
                      : `Bruta ${formatCurrency(p.revenue, locale)} − impostos ${formatCurrency(p.taxAmount, locale)}`
                    : undefined
                }
              />
              <Metric
                label={isEn ? "Total cost" : "Custo total"}
                value={formatCurrency(p.totalCost, locale)}
                hint={
                  isEn
                    ? `Hours ${formatCurrency(p.laborCost, locale)} · extras ${formatCurrency(p.expenseCost, locale)}`
                    : `Horas ${formatCurrency(p.laborCost, locale)} · extras ${formatCurrency(p.expenseCost, locale)}`
                }
              />
              <Metric
                label={isEn ? "Profit" : "Lucro"}
                value={formatCurrency(p.profit, locale)}
                hint={
                  isEn
                    ? `Effective hourly rate ${p.effectiveHourlyRate === null ? "—" : formatCurrency(p.effectiveHourlyRate, locale)}`
                    : `Valor hora efetivo ${p.effectiveHourlyRate === null ? "—" : formatCurrency(p.effectiveHourlyRate, locale)}`
                }
              />
              <Metric
                label={isEn ? "Logged hours" : "Horas apontadas"}
                value={formatHours(p.hours)}
                hint={
                  p.hoursLimit === null
                    ? isEn
                      ? "No limit set"
                      : "Sem limite definido"
                    : isEn
                      ? `Limit ${formatHours(p.hoursLimit)} · ${formatPercent(p.hoursConsumption ?? 0, locale)} used`
                      : `Limite ${formatHours(p.hoursLimit)} · ${formatPercent(p.hoursConsumption ?? 0, locale)} consumido`
                }
              />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Metric
                label={isEn ? "Logged hours" : "Horas apontadas"}
                value={formatHours(p.hours)}
                hint={
                  isEn
                    ? `${row.entries_count} time ${row.entries_count === 1 ? "entry" : "entries"} in period`
                    : `${row.entries_count} apontamento(s) no período`
                }
              />
              {p.hoursLimit !== null ? (
                <Metric
                  label={isEn ? "Hours limit" : "Limite de horas"}
                  value={formatHours(p.hoursLimit)}
                  hint={
                    isEn
                      ? `${formatPercent(p.hoursConsumption ?? 0, locale)} used`
                      : `${formatPercent(p.hoursConsumption ?? 0, locale)} consumido`
                  }
                />
              ) : null}
            </div>
          )}

          {p.hoursLimit !== null ? (
            <div className="grid gap-1">
              <div className="h-2 rounded-full bg-muted">
                <div
                  className="h-2 rounded-full"
                  style={{
                    width: `${Math.min((p.hoursConsumption ?? 0) * 100, 100)}%`,
                    background:
                      (p.hoursConsumption ?? 0) >= 1
                        ? "var(--viz-critical)"
                        : (p.hoursConsumption ?? 0) >= 0.8
                          ? "var(--viz-warning)"
                          : "var(--viz-1)",
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {isEn
                  ? `Hours limit: ${formatHours(p.hoursLimit)} · logged ${formatHours(p.hours)}`
                  : `Limite de horas: ${formatHours(p.hoursLimit)} · apontadas ${formatHours(p.hours)}`}
              </p>
            </div>
          ) : null}

          {canSeeCosts ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {projection ? (
                <div className="grid gap-1 rounded-lg border p-3">
                  <p className="text-sm font-medium">{isEn ? "Closing projection" : "Projeção de fechamento"}</p>
                  <p className="text-sm text-muted-foreground">
                    {isEn ? (
                      <>
                        {formatPercent(projection.elapsed, locale)} of period elapsed. At current pace:{" "}
                        {formatHours(projection.projectedHours)}, cost of{" "}
                        {formatCurrency(projection.projectedTotalCost, locale)} and margin of{" "}
                        {projection.projectedMargin === null ? "—" : formatPercent(projection.projectedMargin, locale)}.
                      </>
                    ) : (
                      <>
                        {formatPercent(projection.elapsed, locale)} do período decorrido. No ritmo atual:{" "}
                        {formatHours(projection.projectedHours)}, custo de{" "}
                        {formatCurrency(projection.projectedTotalCost, locale)} e margem de{" "}
                        {projection.projectedMargin === null ? "—" : formatPercent(projection.projectedMargin, locale)}.
                      </>
                    )}
                  </p>
                  <StatusBadge status={projection.projectedStatus} className="w-fit" />
                </div>
              ) : null}

              {needed !== null ? (
                <div className="grid gap-1 rounded-lg border p-3">
                  <p className="text-sm font-medium">{isEn ? "To hit target" : "Para bater a meta"}</p>
                  <p className="text-sm text-muted-foreground">
                    {isEn ? (
                      <>
                        At current hours consumption, the contract would need to bill {formatCurrency(needed, locale)}{" "}
                        in the period
                        {p.revenue > 0 ? ` (${formatPercent(needed / p.revenue - 1, locale)} adjustment)` : ""}.
                      </>
                    ) : (
                      <>
                        Com o consumo atual de horas, o contrato precisaria faturar {formatCurrency(needed, locale)} no
                        período
                        {p.revenue > 0 ? ` (${formatPercent(needed / p.revenue - 1, locale)} de reajuste)` : ""}.
                      </>
                    )}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {canSeeCosts ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{isEn ? "Monthly evolution" : "Evolução mensal"}</CardTitle>
              <CardDescription>
                {isEn
                  ? "Net revenue, cost, and profit for this contract over the year."
                  : "Receita líquida, custo e lucro deste contrato no ano."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MonthlyResultChart data={evolution} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{isEn ? "Month-by-month margin" : "Margem mês a mês"}</CardTitle>
              <CardDescription>
                {isEn ? "Compared against the contract target margin." : "Contra a margem desejada do contrato."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MarginEvolutionChart data={evolution} />
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "Hours by employee" : "Horas por colaborador"}</CardTitle>
          </CardHeader>
          <CardContent>
            {byEmployee.size === 0 ? (
              <EmptyState>{isEn ? "No hours in period." : "Sem horas no período."}</EmptyState>
            ) : (
              <BarList items={toItems(byEmployee)} format="hours" />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "Hours by activity" : "Horas por atividade"}</CardTitle>
          </CardHeader>
          <CardContent>
            {byActivity.size === 0 ? (
              <EmptyState>{isEn ? "No hours in period." : "Sem horas no período."}</EmptyState>
            ) : (
              <BarList items={toItems(byActivity)} format="hours" />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "Hours by area" : "Horas por área"}</CardTitle>
          </CardHeader>
          <CardContent>
            {byArea.size === 0 ? (
              <EmptyState>{isEn ? "No hours in period." : "Sem horas no período."}</EmptyState>
            ) : (
              <BarList items={toItems(byArea)} format="hours" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{isEn ? "Recent time entries" : "Últimos apontamentos"}</CardTitle>
          <CardDescription>
            {isEn ? "The 20 most recent entries in the period." : "Os 20 lançamentos mais recentes do período."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {(entries ?? []).length === 0 ? (
            <EmptyState>{isEn ? "No time entries in period." : "Nenhum apontamento no período."}</EmptyState>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{isEn ? "Date" : "Data"}</TableHead>
                  <TableHead>{isEn ? "Employee" : "Colaborador"}</TableHead>
                  <TableHead>{isEn ? "Activity" : "Atividade"}</TableHead>
                  <TableHead className="text-right">{isEn ? "Hours" : "Horas"}</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(entries ?? []).map((entry) => {
                  const employee = entry.employees as { full_name: string } | null;
                  const activity = entry.activities as { name: string } | null;
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>{formatDate(entry.entry_date, locale)}</TableCell>
                      <TableCell>{employee?.full_name ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {activity?.name}
                        {entry.billable ? "" : isEn ? " (non-billable)" : " (não faturável)"}
                        {entry.description ? <span className="block text-xs">{entry.description}</span> : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatHours(entry.minutes / 60)}</TableCell>
                      <TableCell className="text-muted-foreground">{statusLabels[entry.status] ?? entry.status}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
