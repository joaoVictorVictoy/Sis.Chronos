import Link from "next/link";
import {
  ArrowRightIcon,
  CalendarClockIcon,
  CalendarX2Icon,
  CheckCircle2Icon,
  ClipboardCheckIcon,
  UserXIcon,
} from "lucide-react";
import { InfoTooltip } from "@/components/info-tooltip";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { requireContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate, formatHours, formatPercent, todayISO } from "@/lib/format";
import { interpolate, type Dictionary, type Locale } from "@/lib/i18n";
import { getServerI18n } from "@/lib/i18n/server";
import { addDays, businessDaysBetween, endOfMonth, startOfMonth } from "@/lib/time";
import { resolvePeriod } from "@/lib/periods";
import { getEmployeeMetrics, getProfitabilityReport } from "@/lib/server/metrics";
import { calculateSalaryProjection, type SalaryProjection } from "@/lib/salary-projection";
import type { HealthStatus } from "@/lib/profitability";
import type { HeatmapRawEntry, HeatmapRawLeave } from "@/lib/heatmap";
import { LeavesDialog, type LeaveRecord } from "../minhas-analises/leaves-dialog";
import { ActivityHeatmap } from "./activity-heatmap";

export const metadata = { title: "Início | Apontamento" };

const LEAVE_TYPE_LABELS: Record<string, string> = {
  ferias: "Férias",
  recesso: "Recesso",
  falta: "Falta",
  atestado: "Atestado",
  folga: "Folga",
  outro: "Outro",
};

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="bg-muted/40 shadow-none ring-foreground/5">
      <CardHeader className="gap-1">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardHeader>
    </Card>
  );
}

export default async function HomePage() {
  const [{ profile, tenant, employeeId, employeeMonthlyHours }, { locale, dict }] = await Promise.all([
    requireContext(),
    getServerI18n(),
  ]);
  const isManager = profile.role === "admin" || profile.role === "gestor";
  const canSeeCosts = profile.role === "admin" || profile.can_view_costs;
  const effectiveMonthlyHours = employeeMonthlyHours ?? Number(tenant.monthly_hours);

  const today = todayISO();
  let rawEntries: HeatmapRawEntry[] = [];
  let rawLeaves: HeatmapRawLeave[] = [];
  let projection: SalaryProjection | null = null;

  if (employeeId) {
    const fromDate = addDays(today, -150);
    const monthStart = startOfMonth(today);
    const monthEnd = endOfMonth(today);
    const supabase = await createClient();
    const [{ data: breakdownData }, { data: leavesData }] = await Promise.all([
      supabase.rpc("my_hours_breakdown", { p_from: fromDate, p_to: today }),
      supabase
        .from("employee_leaves")
        .select("id, start_date, end_date, type, notes")
        .eq("employee_id", employeeId)
        .lte("start_date", monthEnd)
        .gte("end_date", fromDate),
    ]);
    rawEntries = (breakdownData ?? []) as HeatmapRawEntry[];
    rawLeaves = (leavesData ?? []) as HeatmapRawLeave[];

    const monthEntries = rawEntries.filter(
      (e) => e.entry_date >= monthStart && e.entry_date <= monthEnd,
    );
    const hoursLoggedMonth = monthEntries.reduce((sum, e) => sum + Number(e.hours), 0);

    projection = calculateSalaryProjection({
      baseSalary: null,
      monthlyHours: effectiveMonthlyHours,
      hoursLogged: hoursLoggedMonth,
      leaves: rawLeaves,
      monthISO: today,
    });
  }

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {interpolate(dict.home.greeting, { name: profile.full_name.split(" ")[0] })}
        </h1>
        <p className="text-muted-foreground">
          {locale === "en-US" ? (
            <>
              You are in <span className="font-medium text-foreground">{tenant.name}</span> as{" "}
              {dict.common.roles[profile.role]}.
            </>
          ) : (
            <>
              Você está em <span className="font-medium text-foreground">{tenant.name}</span> como{" "}
              {dict.common.roles[profile.role]}.
            </>
          )}
        </p>
      </header>

      {isManager ? (
        <>
          <ManagerDailyRadar today={today} locale={locale} dict={dict} />
          <ManagerSummary canSeeCosts={canSeeCosts} locale={locale} dict={dict} />
          {employeeId && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-lg font-semibold tracking-tight">{dict.home.yourPersonalEntries}</h2>
                  <InfoTooltip text={dict.home.yourPersonalEntriesTooltip} />
                </div>
                <Button nativeButton={false} render={<Link href="/apontamentos" />} variant="outline" size="sm">
                  {dict.home.logHours}
                  <ArrowRightIcon />
                </Button>
              </div>
              <ActivityHeatmap
                entries={rawEntries}
                leaves={rawLeaves}
                today={today}
                monthlyHours={effectiveMonthlyHours}
              />
            </div>
          )}
        </>
      ) : (
        <CollaboratorSummary
          monthlyHours={effectiveMonthlyHours}
          isCustomHours={employeeMonthlyHours !== null}
          entries={rawEntries}
          leaves={rawLeaves}
          today={today}
          projection={projection}
          locale={locale}
          dict={dict}
        />
      )}
    </div>
  );
}

/** Radar operacional do dia para gestores e administradores. */
async function ManagerDailyRadar({
  today,
  locale,
  dict,
}: {
  today: string;
  locale: Locale;
  dict: Dictionary;
}) {
  const period = resolvePeriod(today, {}, locale);
  const weekAhead = addDays(today, 7);
  const supabase = await createClient();

  const [pendingRes, deletionRes, upcomingLeavesRes, employeeMetrics] = await Promise.all([
    supabase
      .from("time_entries")
      .select("id", { count: "exact", head: true })
      .eq("status", "pendente"),
    supabase
      .from("time_entries")
      .select("id", { count: "exact", head: true })
      .not("deletion_requested_at", "is", null),
    supabase
      .from("employee_leaves")
      .select("id, employee_id, start_date, end_date, type, employees(full_name, active)")
      .lte("start_date", weekAhead)
      .gte("end_date", today)
      .order("start_date", { ascending: true }),
    getEmployeeMetrics(period),
  ]);

  const pendingCount = pendingRes.count ?? 0;
  const deletionCount = deletionRes.count ?? 0;
  const totalApprovals = pendingCount + deletionCount;

  const activeLeaves = (upcomingLeavesRes.data ?? [])
    .map((row) => {
      const emp = row.employees as unknown as { full_name: string; active: boolean } | null;
      return {
        id: row.id,
        employeeId: row.employee_id,
        employeeName: emp?.full_name ?? "Colaborador",
        employeeActive: emp?.active ?? true,
        startDate: row.start_date,
        endDate: row.end_date,
        type: row.type,
      };
    })
    .filter((l) => l.employeeActive);

  const onLeaveTodayIds = new Set(
    activeLeaves
      .filter((l) => l.startDate <= today && l.endDate >= today)
      .map((l) => l.employeeId),
  );

  const activeMissingMonthEntry = employeeMetrics.filter(
    (emp) => emp.active && !emp.last_entry_date && !onLeaveTodayIds.has(emp.employee_id),
  );

  const historicalLastDateByEmp = new Map<string, string | null>();
  const createdDateByEmp = new Map<string, string>();

  if (activeMissingMonthEntry.length > 0) {
    const missingIds = activeMissingMonthEntry.map((e) => e.employee_id);
    const [empCreatedRes, ...latestResults] = await Promise.all([
      supabase.from("employees").select("id, created_at").in("id", missingIds),
      ...missingIds.map((empId) =>
        supabase
          .from("time_entries")
          .select("entry_date")
          .eq("employee_id", empId)
          .lte("entry_date", today)
          .order("entry_date", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ),
    ]);

    for (const row of empCreatedRes.data ?? []) {
      createdDateByEmp.set(row.id, row.created_at.slice(0, 10));
    }
    missingIds.forEach((empId, idx) => {
      historicalLastDateByEmp.set(empId, latestResults[idx]?.data?.entry_date ?? null);
    });
  }

  const overdueEmployees = employeeMetrics
    .filter((emp) => emp.active && !onLeaveTodayIds.has(emp.employee_id))
    .map((emp) => {
      const effectiveLastDate = emp.last_entry_date ?? historicalLastDateByEmp.get(emp.employee_id) ?? null;
      const refDate = effectiveLastDate ?? createdDateByEmp.get(emp.employee_id) ?? null;
      const idleDays = refDate ? businessDaysBetween(refDate, today) - 1 : 0;
      return {
        id: emp.employee_id,
        name: emp.employee_name,
        lastEntryDate: effectiveLastDate,
        idleDays,
      };
    })
    .filter((emp) => emp.idleDays > 2)
    .sort((a, b) => b.idleDays - a.idleDays);

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {/* Bloco 1: Aprovações Pendentes */}
      <Card className={totalApprovals > 0 ? "border-amber-500/40 bg-amber-500/5" : ""}>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheckIcon className="size-4 text-primary" />
              {dict.home.radar.pendingApprovals}
            </CardTitle>
            {totalApprovals > 0 ? (
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" variant="outline">
                {totalApprovals}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                {dict.home.radar.upToDate}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {totalApprovals === 0 ? (
            <p className="text-xs text-muted-foreground">
              {dict.home.radar.noPendingApprovals}
            </p>
          ) : (
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>
                <strong className="font-semibold text-foreground">{pendingCount}</strong>{" "}
                {pendingCount === 1 ? dict.home.radar.entryToApproveSingular : dict.home.radar.entryToApprovePlural}
              </p>
              <p>
                <strong className="font-semibold text-foreground">{deletionCount}</strong>{" "}
                {deletionCount === 1 ? dict.home.radar.deletionRequestSingular : dict.home.radar.deletionRequestPlural}
              </p>
            </div>
          )}
          <Button
            nativeButton={false}
            render={<Link href="/aprovacoes" />}
            variant={totalApprovals > 0 ? "default" : "outline"}
            size="sm"
            className="w-full justify-between"
          >
            {totalApprovals > 0 ? dict.home.radar.reviewPending : dict.home.radar.openApprovals}
            <ArrowRightIcon className="size-3.5" />
          </Button>
        </CardContent>
      </Card>

      {/* Bloco 2: Equipe sem apontar (>2 dias úteis) */}
      <Card className={overdueEmployees.length > 0 ? "border-orange-500/30 bg-orange-500/5" : ""}>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserXIcon className="size-4 text-orange-600 dark:text-orange-400" />
                {dict.home.radar.overdueTitle}
              </CardTitle>
              <InfoTooltip text={dict.home.radar.overdueTooltip} />
            </div>
            <Badge variant={overdueEmployees.length > 0 ? "secondary" : "outline"}>
              {overdueEmployees.length}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {overdueEmployees.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {dict.home.radar.teamUpToDate}
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {overdueEmployees.slice(0, 3).map((emp) => (
                <li key={emp.id} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-foreground">{emp.name}</span>
                  <span className="shrink-0 text-orange-700 dark:text-orange-400 font-medium tabular-nums">
                    {emp.lastEntryDate
                      ? interpolate(dict.home.radar.businessDaysShort, { days: emp.idleDays })
                      : dict.home.radar.noEntriesYet}
                  </span>
                </li>
              ))}
              {overdueEmployees.length > 3 ? (
                <li className="text-[11px] text-muted-foreground">
                  {interpolate(dict.home.radar.moreEmployees, { count: overdueEmployees.length - 3 })}
                </li>
              ) : null}
            </ul>
          )}
          <Button
            nativeButton={false}
            render={<Link href="/dashboard?aba=equipe" />}
            variant="outline"
            size="sm"
            className="w-full justify-between"
          >
            {dict.home.radar.viewTeamInDashboard}
            <ArrowRightIcon className="size-3.5" />
          </Button>
        </CardContent>
      </Card>

      {/* Bloco 3: Férias e Ausências (hoje e próximos 7 dias) */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClockIcon className="size-4 text-blue-600 dark:text-blue-400" />
                {dict.home.radar.leavesTitle}
              </CardTitle>
              <InfoTooltip text={dict.home.radar.leavesTooltip} />
            </div>
            <Badge variant="outline">{activeLeaves.length}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {activeLeaves.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {dict.home.radar.noUpcomingLeaves}
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {activeLeaves.slice(0, 3).map((leave) => {
                const isToday = leave.startDate <= today && leave.endDate >= today;
                return (
                  <li key={leave.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-foreground">{leave.employeeName}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {dict.common.leaveTypes[leave.type] ?? LEAVE_TYPE_LABELS[leave.type] ?? leave.type} ·{" "}
                      {isToday ? (
                        <strong className="text-blue-600 dark:text-blue-400">{dict.common.today}</strong>
                      ) : (
                        formatDate(leave.startDate, locale)
                      )}
                    </span>
                  </li>
                );
              })}
              {activeLeaves.length > 3 ? (
                <li className="text-[11px] text-muted-foreground">
                  {interpolate(dict.home.radar.moreLeavesInWeek, { count: activeLeaves.length - 3 })}
                </li>
              ) : null}
            </ul>
          )}
          <Button
            nativeButton={false}
            render={<Link href="/colaboradores" />}
            variant="outline"
            size="sm"
            className="w-full justify-between"
          >
            {dict.home.radar.manageTeam}
            <ArrowRightIcon className="size-3.5" />
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

/** Resumo do mês (até hoje) para quem gerencia a empresa. */
async function ManagerSummary({
  canSeeCosts,
  locale,
  dict,
}: {
  canSeeCosts: boolean;
  locale: Locale;
  dict: Dictionary;
}) {
  const period = resolvePeriod(todayISO(), {}, locale);
  const report = await getProfitabilityReport(period);
  const totals = report.totals;

  const byStatus = report.contracts.reduce<Record<HealthStatus, number>>(
    (acc, item) => {
      acc[item.profitability.status] += 1;
      return acc;
    },
    { saudavel: 0, atencao: 0, critico: 0 },
  );

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <CardTitle>
            {canSeeCosts ? dict.home.managerSummary.titleFinancial : dict.home.managerSummary.titleOperational}
          </CardTitle>
          <CardDescription>{period.label}</CardDescription>
        </div>
        <Button nativeButton={false} render={<Link href="/dashboard" />} variant="outline" size="sm">
          {canSeeCosts ? dict.home.managerSummary.viewFullFinancial : dict.home.managerSummary.viewOperational}
          <ArrowRightIcon />
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4">
        {canSeeCosts ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label={dict.home.managerSummary.netRevenue} value={formatCurrency(totals.netRevenue, locale)} />
            <Kpi label={dict.home.managerSummary.totalCost} value={formatCurrency(totals.totalCost, locale)} />
            <Kpi
              label={dict.home.managerSummary.profit}
              value={formatCurrency(totals.profit, locale)}
              hint={interpolate(dict.home.managerSummary.marginHint, {
                real: totals.realMargin === null ? "—" : formatPercent(totals.realMargin, locale),
                target: formatPercent(totals.desiredMargin, locale),
              })}
            />
            <Kpi label={dict.home.managerSummary.hoursLogged} value={formatHours(totals.hours)} />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Kpi label={dict.home.managerSummary.hoursLogged} value={formatHours(totals.hours)} />
            <Kpi
              label={dict.home.managerSummary.billableHours}
              value={formatHours(totals.billableHours)}
              hint={interpolate(dict.home.managerSummary.ofLogged, { hours: formatHours(totals.hours) })}
            />
            <Kpi
              label={dict.home.managerSummary.activeContracts}
              value={String(report.contracts.length)}
              hint={dict.home.managerSummary.inCurrentMonth}
            />
          </div>
        )}

        {report.contracts.length > 0 ? (
          canSeeCosts ? (
          <div className="flex flex-wrap items-center gap-3">
            {(Object.keys(byStatus) as HealthStatus[]).map((status) =>
              byStatus[status] > 0 ? (
                <span key={status} className="flex items-center gap-1.5 text-sm">
                  <StatusBadge status={status} />
                  <span className="text-muted-foreground">
                    {byStatus[status]}{" "}
                    {byStatus[status] === 1
                      ? dict.home.managerSummary.contractSingular
                      : dict.home.managerSummary.contractPlural}
                  </span>
                </span>
              ) : null,
            )}
          </div>
          ) : null
        ) : (
          <p className="text-sm text-muted-foreground">{dict.home.managerSummary.noContracts}</p>
        )}
      </CardContent>
    </Card>
  );
}

function CollaboratorSummary({
  monthlyHours,
  isCustomHours,
  entries,
  leaves,
  today,
  projection,
  dict,
}: {
  monthlyHours: number;
  isCustomHours: boolean;
  entries: HeatmapRawEntry[];
  leaves: HeatmapRawLeave[];
  today: string;
  projection: SalaryProjection | null;
  locale: Locale;
  dict: Dictionary;
}) {
  const c = dict.home.collaborator;
  const hoursLogged = projection?.hoursLogged ?? 0;
  const targetHours = projection?.targetHours ?? monthlyHours;
  const leaveHours = projection?.leaveHours ?? 0;
  const leaveDaysCount = projection?.leaveDaysCount ?? 0;
  const hoursRemaining = projection?.hoursRemaining ?? Math.max(0, targetHours - hoursLogged);
  const progressPercent = projection?.progressPercent ?? 0;

  return (
    <div className="grid gap-6">
      {/* Cards de Métricas Principais: Jornada e Previsão Salarial */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Card 1: Horas Contratadas, Apontadas e Restantes */}
        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">{c.monthJourneyTitle}</CardTitle>
              <div className="flex items-center gap-1.5">
                {leaveHours > 0 && (
                  <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs px-2.5 py-0.5 font-medium">
                    {c.leaveApplied}
                  </span>
                )}
                {isCustomHours && (
                  <span className="rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300 text-xs px-2.5 py-0.5 font-medium">
                    {c.customJourney}
                  </span>
                )}
              </div>
            </div>
            <CardDescription className="text-xs">{c.monthJourneyDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-3xl font-semibold tabular-nums">
                  {formatHours(hoursLogged)}
                </span>
                <span className="text-xs text-muted-foreground ml-1.5">{c.loggedSuffix}</span>
              </div>
              <div className="text-right">
                <span className="text-xs font-semibold text-foreground">
                  {interpolate(c.toWorkOf, { hours: formatHours(targetHours) })}
                </span>
                {leaveHours > 0 ? (
                  <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    🏖️ {interpolate(c.leaveDeducted, { hours: formatHours(leaveHours), days: leaveDaysCount })}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {interpolate(c.contractedOf, { hours: formatHours(monthlyHours) })}
                  </p>
                )}
              </div>
            </div>

            {/* Barra de Progresso Visual */}
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{interpolate(c.completedPct, { pct: progressPercent.toFixed(1) })}</span>
                <span className="font-semibold text-foreground">
                  {hoursRemaining > 0
                    ? interpolate(c.remainingToWork, { hours: formatHours(hoursRemaining) })
                    : c.goalAchieved}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button nativeButton={false} render={<Link href="/apontamentos" />} size="sm">
                {dict.home.logHours}
                <ArrowRightIcon className="size-3.5" />
              </Button>
              <Button nativeButton={false} render={<Link href="/minhas-analises" />} variant="outline" size="sm">
                {dict.home.myAnalytics}
                <ArrowRightIcon className="size-3.5" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Ausências e Regularidade */}
        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">{c.absencesTitle}</CardTitle>
              <span className="rounded-full bg-muted text-muted-foreground text-xs px-2.5 py-0.5 font-medium">
                {c.currentMonthBadge}
              </span>
            </div>
            <CardDescription className="text-xs">{c.absencesDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border p-3 space-y-2 text-xs bg-muted/30">
              {projection && projection.absenceDaysCount > 0 ? (
                <div className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
                  <CalendarX2Icon className="size-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {projection.absenceDaysCount}{" "}
                      {projection.absenceDaysCount === 1 ? c.absencesCountSingular : c.absencesCountPlural}{" "}
                      {c.inMonth}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{c.absencesHint}</p>
                  </div>
                </div>
              ) : leaveDaysCount > 0 ? (
                <div className="flex items-start gap-2 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2Icon className="size-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {leaveDaysCount} {leaveDaysCount === 1 ? c.leaveDaysSingular : c.leaveDaysPlural}{" "}
                      {c.inLeave}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {interpolate(c.adjustedJourneyHint, { hours: formatHours(targetHours) })}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2Icon className="size-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{c.regularityOkTitle}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{c.regularityOkDesc}</p>
                  </div>
                </div>
              )}
            </div>

            <p className="text-xs text-muted-foreground">{c.registerLeaveHint}</p>

            <div className="pt-1">
              <LeavesDialog
                currentLeaves={leaves as LeaveRecord[]}
                triggerText={c.registerLeaveButton}
                triggerVariant="outline"
                triggerClassName="h-8 text-xs font-medium w-full sm:w-auto"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{c.yourActivityTitle}</h2>
          <p className="text-sm text-muted-foreground">{c.yourActivityDesc}</p>
        </div>
        <ActivityHeatmap
          entries={entries}
          leaves={leaves}
          today={today}
          monthlyHours={monthlyHours}
          showBillable={false}
        />
      </div>
    </div>
  );
}
