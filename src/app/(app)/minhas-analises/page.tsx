import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireContext } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { formatHours, formatPercent, todayISO } from "@/lib/format";
import { resolvePeriod } from "@/lib/periods";
import { analyzeMyHours, type MyHoursRow } from "@/lib/personal-analytics";
import { getMyTimeBankSummary } from "@/lib/server/time-bank";
import { BarList } from "../dashboard/charts";
import { PeriodFilter } from "../dashboard/period-filter";
import { DailyHoursChart } from "./daily-hours-chart";
import { MissingDaysCard } from "./missing-days-card";
import { TimeBankSummaryCard } from "./time-bank-summary-card";
import type { LeaveRecord } from "./leaves-dialog";

export const metadata = { title: "Minhas análises | Apontamento" };

function Kpi({
  label,
  value,
  expected,
  hint,
  locale,
}: {
  label: string;
  value: number;
  expected?: number;
  hint?: string;
  locale: Locale;
}) {
  const ratio = expected && expected > 0 ? Math.min(value / expected, 1) : null;
  const isEn = locale === "en-US";
  return (
    <Card>
      <CardHeader className="gap-1">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{formatHours(value)}</CardTitle>
        {expected !== undefined ? (
          <>
            <div className="h-1.5 rounded-full bg-muted">
              <div
                className="h-1.5 rounded-full"
                style={{ width: `${(ratio ?? 0) * 100}%`, background: "var(--viz-1)" }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {isEn ? "Expected" : "Esperado"} {formatHours(expected)}
              {expected > 0 ? ` · ${formatPercent(value / expected, locale)}` : ""}
            </p>
          </>
        ) : null}
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardHeader>
    </Card>
  );
}

export default async function MyAnalyticsPage({ searchParams }: PageProps<"/minhas-analises">) {
  const [params, { tenant, employeeId, employeeMonthlyHours, profile }, { locale, dict }] = await Promise.all([
    searchParams,
    requireContext(),
    getServerI18n(),
  ]);
  const isEn = locale === "en-US";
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

  if (!employeeId) {
    return (
      <div className="grid gap-6">
        <PageHeader title={dict.myAnalytics.pageTitle} />
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "No team member record" : "Sem cadastro de colaborador"}</CardTitle>
            <CardDescription>
              {isEn
                ? "Your login is not linked to a team member yet, so there are no hours to analyze."
                : "Seu login ainda não está vinculado a um colaborador, então não há horas para analisar."}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: breakdownData }, { data: leavesData }, timeBankData] = await Promise.all([
    supabase.rpc("my_hours_breakdown", { p_from: period.from, p_to: period.to }),
    supabase
      .from("employee_leaves")
      .select("id, start_date, end_date, type, notes")
      .eq("employee_id", employeeId)
      .lte("start_date", period.to)
      .gte("end_date", period.from)
      .order("start_date", { ascending: true }),
    getMyTimeBankSummary(period.to.slice(0, 7)),
  ]);
  const rows = (breakdownData ?? []) as MyHoursRow[];
  const leaves = (leavesData ?? []) as LeaveRecord[];

  // Jornada diária = jornada mensal do colaborador (ou padrão da empresa) ÷ 21 dias úteis
  const effectiveMonthlyHours = employeeMonthlyHours ?? Number(tenant.monthly_hours);
  const dailyTarget = effectiveMonthlyHours / 21;
  const a = analyzeMyHours(rows, { from: period.from, to: period.to, today }, dailyTarget, leaves);

  const showBillable = profile.role !== "colaborador";

  return (
    <div className="grid gap-6">
      <PageHeader
        title={dict.myAnalytics.pageTitle}
        description={
          isEn
            ? `${profile.full_name.split(" ")[0]}, here is your summary for ${period.label}.`
            : `${profile.full_name.split(" ")[0]}, aqui está o seu ${period.label.toLowerCase()}.`
        }
      >
        <ExportMenu
          dataset="apontamentos"
          label={isEn ? "Export my hours" : "Exportar minhas horas"}
          scope="meus"
        />
      </PageHeader>

      <PeriodFilter preset={period.preset} from={period.from} to={period.to} />

      <div className={`grid gap-4 sm:grid-cols-2 ${showBillable ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        <Kpi label={dict.common.today} value={a.hoursToday} expected={a.expectedToday} locale={locale} />
        <Kpi
          label={isEn ? "This week" : "Esta semana"}
          value={a.hoursThisWeek}
          expected={a.expectedThisWeek}
          locale={locale}
        />
        <Kpi
          label={isEn ? "In period" : "No período"}
          value={a.totalHours}
          expected={a.expectedHoursTotal}
          locale={locale}
          hint={
            a.leaveDays.length > 0
              ? isEn
                ? `${a.leaveDays.length} ${a.leaveDays.length === 1 ? "business day" : "business days"} on leave · balance ${a.balance >= 0 ? "+" : ""}${formatHours(a.balance)} to date`
                : `${a.leaveDays.length} ${a.leaveDays.length === 1 ? "dia útil" : "dias úteis"} férias/recesso · saldo ${a.balance >= 0 ? "+" : ""}${formatHours(a.balance)} até hoje`
              : isEn
                ? `Balance of ${a.balance >= 0 ? "+" : ""}${formatHours(a.balance)} to date`
                : `Saldo de ${a.balance >= 0 ? "+" : ""}${formatHours(a.balance)} até hoje`
          }
        />
        {showBillable ? (
          <Card>
            <CardHeader className="gap-1">
              <CardDescription>{dict.home.managerSummary.billableHours}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{formatPercent(a.billableShare, locale)}</CardTitle>
              <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-muted">
                <div style={{ width: `${a.billableShare * 100}%`, background: "var(--viz-1)" }} />
                <div style={{ width: `${(1 - a.billableShare) * 100}%`, background: "var(--viz-2)" }} />
              </div>
              <p className="text-xs text-muted-foreground">
                {formatHours(a.billableHours)} {dict.common.billable.toLowerCase()} ·{" "}
                {formatHours(a.totalHours - a.billableHours)} {dict.common.nonBillable.toLowerCase()}
              </p>
            </CardHeader>
          </Card>
        ) : null}
      </div>

      {timeBankData ? <TimeBankSummaryCard summary={timeBankData.summary} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>{isEn ? "Hours per day" : "Horas por dia"}</CardTitle>
          <CardDescription>
            {isEn
              ? `The dashed line shows your expected daily schedule (${formatHours(dailyTarget)}).`
              : `A linha tracejada é a jornada diária esperada (${formatHours(dailyTarget)}).`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {a.byDay.length === 0 ? (
            <EmptyState>
              {isEn ? "No hours logged in this period. " : "Nenhuma hora apontada no período. "}
              <Link href="/apontamentos" className="font-medium text-foreground underline">
                {dict.home.logHours}
              </Link>
              .
            </EmptyState>
          ) : (
            <DailyHoursChart data={a.byDay} dailyTarget={dailyTarget} />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{isEn ? "By client" : "Por cliente"}</CardTitle>
            <CardDescription>
              {isEn ? "Hours without a contract appear as internal." : "Horas sem contrato aparecem como internas."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {a.byClient.length === 0 ? (
              <EmptyState>{dict.common.noData}</EmptyState>
            ) : (
              <BarList
                items={a.byClient.map((d) => ({
                  id: d.id,
                  label: d.label,
                  value: d.hours,
                  hint: formatPercent(d.share, locale),
                }))}
                format="hours"
              />
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{isEn ? "By activity" : "Por atividade"}</CardTitle>
            <CardDescription>
              {isEn ? "Distribution of hours across logged activities." : "Distribuição de horas pelas atividades apontadas."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {a.byActivity.length === 0 ? (
              <EmptyState>{dict.common.noData}</EmptyState>
            ) : (
              <BarList
                items={a.byActivity.map((d) => ({
                  id: d.id,
                  label: d.label,
                  value: d.hours,
                  hint: formatPercent(d.share, locale),
                }))}
                format="hours"
              />
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{isEn ? "By area" : "Por área"}</CardTitle>
            <CardDescription>
              {isEn ? "Distribution of hours across practice areas." : "Distribuição de horas pelas áreas de atuação."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {a.byArea.length === 0 ? (
              <EmptyState>{dict.common.noData}</EmptyState>
            ) : (
              <BarList
                items={a.byArea.map((d) => ({
                  id: d.id,
                  label: d.label,
                  value: d.hours,
                  hint: formatPercent(d.share, locale),
                }))}
                format="hours"
              />
            )}
          </CardContent>
        </Card>
      </div>

      <MissingDaysCard
        missingDays={a.missingDays}
        lastEntryDate={a.lastEntryDate}
        leaves={leaves}
        leaveDays={a.leaveDays}
      />
    </div>
  );
}
