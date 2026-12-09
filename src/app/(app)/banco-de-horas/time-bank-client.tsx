"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState, useTransition } from "react";
import {
  AlertTriangleIcon,
  CalendarIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  DownloadIcon,
  Loader2Icon,
  MinusCircleIcon,
  PlusCircleIcon,
  PlusIcon,
  ScaleIcon,
  SearchIcon,
  Trash2Icon,
  TrendingDownIcon,
  TrendingUpIcon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/components/i18n-provider";
import { InfoTooltip } from "@/components/info-tooltip";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Locale } from "@/lib/i18n/config";
import {
  TIME_BANK_MIN_START_MONTH,
  formatSignedMinutes,
  formatUnsignedMinutes,
  formatWorkDaysShort,
  formatYearMonthLabel,
  formatYearMonthShort,
  getAdjustmentKindLabel,
  parseDurationToMinutes,
  shiftYearMonth,
  type EmployeeTimeBankSummary,
  type TeamTimeBankReport,
  type TimeBankAdjustmentKind,
} from "@/lib/time-bank";
import { cn } from "@/lib/utils";
import { createTimeBankAdjustmentAction, deleteTimeBankAdjustmentAction } from "./actions";

type BalanceFilter = "all" | "positive" | "negative" | "zero";

function balanceColor(minutes: number): string {
  if (minutes > 0) return "text-emerald-600 dark:text-emerald-400";
  if (minutes < 0) return "text-rose-600 dark:text-rose-400";
  return "text-muted-foreground";
}

function balanceBadgeClass(minutes: number): string {
  if (minutes > 0) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (minutes < 0) {
    return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";
  }
  return "border-border bg-muted/50 text-muted-foreground";
}

function minutesToInputHHMM(absMinutes: number): string {
  const rounded = Math.max(0, Math.round(Math.abs(absMinutes)));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function TimeBankClient({
  report,
  initialLocale,
}: {
  report: TeamTimeBankReport;
  initialLocale: Locale;
}) {
  const router = useRouter();
  const { locale: ctxLocale } = useI18n();
  const locale = ctxLocale ?? initialLocale;
  const isEn = locale === "en-US";

  const [isNavigating, startNavigate] = useTransition();
  const [search, setSearch] = useState("");
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>("all");
  const [showInactive, setShowInactive] = useState(false);
  const [expandedEmployeeIds, setExpandedEmployeeIds] = useState<Record<string, boolean>>({});

  // Modal de ajuste/compensação
  const [dialogOpen, setDialogOpen] = useState(false);
  const [formEmployeeId, setFormEmployeeId] = useState<string>(report.employees[0]?.employeeId ?? "");
  const [formMonth, setFormMonth] = useState<string>(report.selectedMonth);
  const [formKind, setFormKind] = useState<TimeBankAdjustmentKind>("ajuste");
  const [formDirection, setFormDirection] = useState<"credit" | "debit">("credit");
  const [formDuration, setFormDuration] = useState<string>("");
  const [formNotes, setFormNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const todayMonth = report.today.slice(0, 7);
  const monthLabel = formatYearMonthLabel(report.selectedMonth, locale);

  const navigateToMonth = (ym: string) => {
    startNavigate(() => {
      router.push(`/banco-de-horas?mes=${ym}`);
    });
  };

  const hasInactiveEmployees = useMemo(
    () => report.employees.some((e) => !e.active),
    [report.employees],
  );

  const visibleEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.employees.filter((emp) => {
      if (!showInactive && !emp.active) return false;
      if (q && !emp.fullName.toLowerCase().includes(q) && !(emp.jobTitle ?? "").toLowerCase().includes(q)) {
        return false;
      }
      const acc = emp.currentMonth.accumulatedBalanceMinutes;
      if (balanceFilter === "positive" && acc <= 0) return false;
      if (balanceFilter === "negative" && acc >= 0) return false;
      if (balanceFilter === "zero" && acc !== 0) return false;
      return true;
    });
  }, [report.employees, showInactive, search, balanceFilter]);

  const toggleExpand = (employeeId: string) => {
    setExpandedEmployeeIds((prev) => ({
      ...prev,
      [employeeId]: !prev[employeeId],
    }));
  };

  const openAdjustmentDialog = (opts?: {
    employeeId?: string;
    kind?: TimeBankAdjustmentKind;
    direction?: "credit" | "debit";
    duration?: string;
    notes?: string;
  }) => {
    setFormEmployeeId(opts?.employeeId ?? report.employees[0]?.employeeId ?? "");
    setFormMonth(report.selectedMonth);
    setFormKind(opts?.kind ?? "ajuste");
    setFormDirection(opts?.direction ?? "credit");
    setFormDuration(opts?.duration ?? "");
    setFormNotes(opts?.notes ?? "");
    setDialogOpen(true);
  };

  const openSettleDialog = (emp: EmployeeTimeBankSummary) => {
    const acc = emp.currentMonth.accumulatedBalanceMinutes;
    if (acc === 0) return;
    openAdjustmentDialog({
      employeeId: emp.employeeId,
      kind: "quitacao",
      direction: acc > 0 ? "debit" : "credit",
      duration: minutesToInputHHMM(Math.abs(acc)),
      notes: isEn
        ? `Balance settlement (${formatSignedMinutes(acc)})`
        : `Quitação / zeramento de saldo (${formatSignedMinutes(acc)})`,
    });
  };

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await createTimeBankAdjustmentAction({
        employeeId: formEmployeeId,
        referenceMonth: formMonth,
        direction: formDirection,
        duration: formDuration,
        kind: formKind,
        notes: formNotes,
      });

      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(isEn ? "Adjustment recorded in time bank." : res.success ?? "Ajuste registrado.");
        setDialogOpen(false);
        router.refresh();
      }
    } catch (err) {
      console.error(err);
      toast.error(isEn ? "Error saving adjustment." : "Erro ao salvar ajuste.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAdjustment = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await deleteTimeBankAdjustmentAction(id);
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(isEn ? "Adjustment removed." : res.success ?? "Ajuste removido.");
        router.refresh();
      }
    } catch (err) {
      console.error(err);
      toast.error(isEn ? "Error removing adjustment." : "Erro ao remover ajuste.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = isEn
      ? [
          "Employee",
          "Job Title",
          "Month",
          "Daily Schedule",
          "Worked",
          "Expected",
          "Month Raw Balance",
          "Month Adjustments",
          "Month Net Balance",
          "Carried Over",
          "Accumulated Balance",
        ]
      : [
          "Colaborador",
          "Cargo",
          "Mês",
          "Jornada/Dia",
          "Trabalhadas",
          "Esperadas",
          "Saldo Operacional Mês",
          "Ajustes Mês",
          "Saldo Líquido Mês",
          "Saldo Anterior",
          "Saldo Acumulado",
        ];

    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = visibleEmployees.map((emp) => {
      const m = emp.currentMonth;
      return [
        emp.fullName,
        emp.jobTitle ?? "",
        report.selectedMonth,
        formatUnsignedMinutes(Math.round(emp.dailyTargetHours * 60)),
        formatUnsignedMinutes(m.workedMinutes),
        formatUnsignedMinutes(m.expectedMinutes),
        formatSignedMinutes(m.rawBalanceMinutes),
        formatSignedMinutes(m.adjustmentsMinutes),
        formatSignedMinutes(m.monthBalanceMinutes),
        formatSignedMinutes(m.previousAccumulatedMinutes),
        formatSignedMinutes(m.accumulatedBalanceMinutes),
      ]
        .map(escapeCell)
        .join(";");
    });

    const csv = "\uFEFF" + [headers.map(escapeCell).join(";"), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `banco-de-horas-${report.selectedMonth}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const parsedPreviewMinutes = parseDurationToMinutes(formDuration);
  const previewSigned = parsedPreviewMinutes
    ? formDirection === "debit"
      ? -parsedPreviewMinutes
      : parsedPreviewMinutes
    : null;

  const { totals } = report;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={isEn ? "Time Bank" : "Banco de Horas"}
        description={
          isEn
            ? "Monthly and cumulative hours balance per team member starting October 2026, considering business days, vacations/medical leaves, and manual compensations."
            : "Saldo mensal e acumulado de horas por colaborador a partir de Outubro/2026, considerando dias úteis, férias/atestados abonados e compensações."
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={visibleEmployees.length === 0}
            className="gap-1.5 cursor-pointer"
          >
            <DownloadIcon className="size-4" />
            {isEn ? "Export CSV" : "Exportar CSV"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => openAdjustmentDialog()}
            disabled={report.employees.length === 0 || !report.adjustmentsTableReady}
            className="gap-1.5 cursor-pointer"
          >
            <PlusIcon className="size-4" />
            {isEn ? "Log adjustment" : "Lançar ajuste"}
          </Button>
        </div>
      </PageHeader>

      {!report.adjustmentsTableReady ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-200">
          <AlertTriangleIcon className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              {isEn
                ? "Manual adjustments table pending migration"
                : "Tabela de ajustes manuais aguardando migração no banco"}
            </p>
            <p className="opacity-90">
              {isEn
                ? "Automatic monthly and cumulative balances are already working. To record manual adjustments, comp time, or settlements, run migration 20260917000027_time_bank_adjustments.sql in Supabase."
                : "O cálculo automático mensal e acumulado já está funcionando normalmente. Para lançar ajustes manuais, folgas compensatórias ou quitações, execute a migração 20260917000027_time_bank_adjustments.sql no Supabase."}
            </p>
          </div>
        </div>
      ) : null}

      {/* Navegador de Mês */}
      <Card className="border-primary/20 bg-card/80">
        <CardContent className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => navigateToMonth(shiftYearMonth(report.selectedMonth, -1))}
              disabled={isNavigating || report.selectedMonth <= TIME_BANK_MIN_START_MONTH}
              aria-label={isEn ? "Previous month" : "Mês anterior"}
              className="cursor-pointer"
            >
              <ChevronLeftIcon className="size-4" />
            </Button>

            <div className="flex items-center gap-2 px-2 min-w-44 justify-center">
              <CalendarIcon className="size-4 text-primary shrink-0" />
              <span className="font-semibold text-sm">{monthLabel}</span>
              {report.selectedMonth === todayMonth ? (
                <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                  {isEn ? "current" : "atual"}
                </Badge>
              ) : null}
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => navigateToMonth(shiftYearMonth(report.selectedMonth, 1))}
              disabled={isNavigating || report.selectedMonth >= todayMonth}
              aria-label={isEn ? "Next month" : "Próximo mês"}
              className="cursor-pointer"
            >
              <ChevronRightIcon className="size-4" />
            </Button>

            {report.selectedMonth !== todayMonth ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigateToMonth(todayMonth)}
                disabled={isNavigating}
                className="text-xs h-8 cursor-pointer"
              >
                {isEn ? "Current month" : "Mês atual"}
              </Button>
            ) : null}

            {isNavigating ? <Loader2Icon className="size-4 animate-spin text-muted-foreground" /> : null}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <label htmlFor="month-picker" className="whitespace-nowrap">
              {isEn ? "Go to month:" : "Ir para mês:"}
            </label>
            <Input
              id="month-picker"
              type="month"
              value={report.selectedMonth}
              min={TIME_BANK_MIN_START_MONTH}
              max={todayMonth}
              onChange={(e) => {
                if (e.target.value) navigateToMonth(e.target.value);
              }}
              className="h-8 w-40 text-xs"
            />
          </div>
        </CardContent>
      </Card>

      {/* 4 Cards de KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-medium">
              <span className="flex items-center gap-1.5">
                {isEn ? "Team Accumulated Balance" : "Saldo Acumulado da Equipe"}
                <InfoTooltip
                  text={
                    isEn
                      ? "Net sum of accumulated time bank across all active employees through the selected month."
                      : "Soma líquida do banco de horas acumulado de todos os colaboradores ativos até o mês selecionado."
                  }
                />
              </span>
              <ScaleIcon className="size-4 text-primary" />
            </CardDescription>
            <CardTitle className={cn("text-2xl font-bold tabular-nums", balanceColor(totals.totalAccumulatedMinutes))}>
              {formatSignedMinutes(totals.totalAccumulatedMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {isEn
              ? `${totals.activeEmployeesCount} active team member(s)`
              : `${totals.activeEmployeesCount} colaborador(es) ativo(s)`}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-medium">
              <span>{isEn ? "Selected Month Balance" : "Saldo do Mês"}</span>
              <CalendarIcon className="size-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle
              className={cn("text-2xl font-bold tabular-nums", balanceColor(totals.totalSelectedMonthMinutes))}
            >
              {formatSignedMinutes(totals.totalSelectedMonthMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground tabular-nums">
            {isEn
              ? `${formatUnsignedMinutes(totals.totalWorkedMinutes)} worked / ${formatUnsignedMinutes(totals.totalExpectedMinutes)} expected`
              : `${formatUnsignedMinutes(totals.totalWorkedMinutes)} trab. / ${formatUnsignedMinutes(totals.totalExpectedMinutes)} esp.`}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-medium">
              <span>{isEn ? "Positive Balance (+)" : "Com Crédito (+)"}</span>
              <TrendingUpIcon className="size-4 text-emerald-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatSignedMinutes(totals.totalPositiveMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {isEn
              ? `${totals.positiveCount} ${totals.positiveCount === 1 ? "employee" : "employees"} with credit`
              : `${totals.positiveCount} ${totals.positiveCount === 1 ? "colaborador" : "colaboradores"} com crédito`}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-medium">
              <span>{isEn ? "Negative Balance (-)" : "Em Débito (-)"}</span>
              <TrendingDownIcon className="size-4 text-rose-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
              {formatSignedMinutes(totals.totalNegativeMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {isEn
              ? `${totals.negativeCount} ${totals.negativeCount === 1 ? "employee" : "employees"} in debit`
              : `${totals.negativeCount} ${totals.negativeCount === 1 ? "colaborador" : "colaboradores"} em débito`}
          </CardContent>
        </Card>
      </div>

      {/* Tabela Principal por Colaborador */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3">
          <div className="grid gap-1">
            <div className="flex items-center gap-2">
              <UsersIcon className="size-4 text-primary" />
              <CardTitle className="text-base font-semibold">
                {isEn ? "Balance by Employee" : "Saldo por Colaborador"}
              </CardTitle>
              <InfoTooltip
                side="right"
                text={
                  isEn
                    ? "Click any employee row to view their month-by-month history, adjustments, or settle their balance. Vacations, recess, and medical leaves excuse expected hours; unexcused absences ('falta') deduct from the bank."
                    : "Clique em qualquer colaborador para expandir o histórico mês a mês, ver ajustes ou quitar o saldo. Férias, recesso e atestado abonam a jornada; faltas descontam do banco."
                }
              />
            </div>
            <CardDescription>
              {report.selectedMonth === todayMonth
                ? isEn
                  ? "For the current month, expected hours are calculated through today."
                  : "No mês em andamento, as horas esperadas consideram os dias úteis até hoje."
                : isEn
                  ? `Closed calculation for ${monthLabel}.`
                  : `Apuração fechada referente a ${monthLabel}.`}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isEn ? "Search employee..." : "Buscar colaborador..."}
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="inline-flex items-center gap-0.5 rounded-lg border bg-muted/50 p-0.5 text-xs">
              {(
                [
                  { id: "all", label: isEn ? "All" : "Todos" },
                  { id: "positive", label: isEn ? "Credit (+)" : "Crédito (+)" },
                  { id: "negative", label: isEn ? "Debit (-)" : "Débito (-)" },
                  { id: "zero", label: isEn ? "Zero" : "Zerados" },
                ] as { id: BalanceFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBalanceFilter(tab.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    balanceFilter === tab.id
                      ? "bg-background text-foreground shadow-2xs font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {hasInactiveEmployees ? (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none pl-1">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="rounded border-input"
                />
                {isEn ? "Show inactive" : "Mostrar inativos"}
              </label>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {visibleEmployees.length === 0 ? (
            <div className="p-8">
              <EmptyState>
                {isEn
                  ? "No employees match the selected filters."
                  : "Nenhum colaborador encontrado para os filtros selecionados."}
              </EmptyState>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>{isEn ? "Employee" : "Colaborador"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Worked" : "Trabalhadas"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Expected" : "Esperadas"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Month Balance" : "Saldo Mês"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Adjustments" : "Ajustes"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Accumulated" : "Acumulado"}</TableHead>
                    <TableHead className="text-right w-32">{isEn ? "Actions" : "Ações"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleEmployees.map((emp) => {
                    const m = emp.currentMonth;
                    const isExpanded = !!expandedEmployeeIds[emp.employeeId];

                    return (
                      <Fragment key={emp.employeeId}>
                        <TableRow
                          className={cn(
                            "cursor-pointer transition-colors hover:bg-muted/40",
                            isExpanded && "bg-muted/25",
                            !emp.active && "opacity-70",
                          )}
                          onClick={() => toggleExpand(emp.employeeId)}
                        >
                          <TableCell className="pr-0">
                            <span className="inline-flex text-muted-foreground">
                              {isExpanded ? (
                                <ChevronUpIcon className="size-4 text-primary" />
                              ) : (
                                <ChevronDownIcon className="size-4" />
                              )}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">{emp.fullName}</span>
                              {!emp.active ? (
                                <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                                  {isEn ? "inactive" : "inativo"}
                                </Badge>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {emp.jobTitle ? `${emp.jobTitle} · ` : ""}
                              {formatUnsignedMinutes(Math.round(emp.dailyTargetHours * 60))}
                              {isEn ? "/day" : "/dia"}
                              {emp.hasCustomSchedule
                                ? ` · ${formatWorkDaysShort(emp.workDays, locale)}`
                                : ""}
                            </p>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            <span className="font-medium">{formatUnsignedMinutes(m.workedMinutes)}</span>
                            {m.pendingMinutes > 0 ? (
                              <span className="block text-[11px] text-amber-600 dark:text-amber-400">
                                {formatUnsignedMinutes(m.pendingMinutes)} {isEn ? "pending" : "pend."}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-muted-foreground">
                            <span>{formatUnsignedMinutes(m.expectedMinutes)}</span>
                            <span className="block text-[11px]">
                              {m.workingBusinessDays} {isEn ? "d." : "d.ú."}
                              {m.excusedLeaveDays > 0
                                ? ` · ${m.excusedLeaveDays} ${isEn ? "leave" : "abono"}`
                                : ""}
                              {m.unexcusedAbsenceDays > 0
                                ? ` · ${m.unexcusedAbsenceDays} ${isEn ? "abs." : "falta"}`
                                : ""}
                            </span>
                          </TableCell>
                          <TableCell className={cn("text-right font-medium tabular-nums", balanceColor(m.monthBalanceMinutes))}>
                            {formatSignedMinutes(m.monthBalanceMinutes)}
                            {m.previousAccumulatedMinutes !== 0 ? (
                              <span className="block text-[11px] font-normal text-muted-foreground">
                                {isEn ? "prev." : "ant."} {formatSignedMinutes(m.previousAccumulatedMinutes)}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className={cn("text-right tabular-nums", balanceColor(m.adjustmentsMinutes))}>
                            {m.adjustmentsMinutes === 0 ? "—" : formatSignedMinutes(m.adjustmentsMinutes)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            <Badge
                              variant="outline"
                              className={cn(
                                "font-semibold text-xs px-2 py-0.5 tabular-nums",
                                balanceBadgeClass(m.accumulatedBalanceMinutes),
                              )}
                            >
                              {formatSignedMinutes(m.accumulatedBalanceMinutes)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!report.adjustmentsTableReady}
                                onClick={() => openAdjustmentDialog({ employeeId: emp.employeeId })}
                                className="h-7 px-2 text-xs gap-1 cursor-pointer"
                              >
                                <PlusIcon className="size-3" />
                                {isEn ? "Adjust" : "Ajustar"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>

                        {isExpanded ? (
                          <TableRow className="bg-muted/15 hover:bg-muted/15">
                            <TableCell colSpan={8} className="p-4">
                              <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
                                {/* Histórico Mensal */}
                                <div className="grid gap-2 content-start">
                                  <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                      {isEn
                                        ? `Monthly History (${emp.history.length})`
                                        : `Histórico Mensal (${emp.history.length})`}
                                    </h4>
                                    <Link
                                      href={`/colaboradores/${emp.employeeId}`}
                                      className="text-xs text-primary hover:underline"
                                    >
                                      {isEn ? "Open profile →" : "Abrir ficha →"}
                                    </Link>
                                  </div>
                                  <div className="rounded-lg border bg-card overflow-hidden">
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead className="text-xs">{isEn ? "Month" : "Mês"}</TableHead>
                                          <TableHead className="text-xs text-right">
                                            {isEn ? "Worked" : "Trab."}
                                          </TableHead>
                                          <TableHead className="text-xs text-right">
                                            {isEn ? "Expected" : "Esp."}
                                          </TableHead>
                                          <TableHead className="text-xs text-right">
                                            {isEn ? "Adj." : "Ajustes"}
                                          </TableHead>
                                          <TableHead className="text-xs text-right">
                                            {isEn ? "Month" : "Mês"}
                                          </TableHead>
                                          <TableHead className="text-xs text-right">
                                            {isEn ? "Accum." : "Acum."}
                                          </TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {[...emp.history].reverse().map((h) => (
                                          <TableRow key={h.month} className="text-xs">
                                            <TableCell className="font-medium whitespace-nowrap">
                                              {formatYearMonthShort(h.month, locale)}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                              {formatUnsignedMinutes(h.workedMinutes)}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums text-muted-foreground">
                                              {formatUnsignedMinutes(h.expectedMinutes)}
                                            </TableCell>
                                            <TableCell
                                              className={cn(
                                                "text-right tabular-nums",
                                                balanceColor(h.adjustmentsMinutes),
                                              )}
                                            >
                                              {h.adjustmentsMinutes === 0
                                                ? "—"
                                                : formatSignedMinutes(h.adjustmentsMinutes)}
                                            </TableCell>
                                            <TableCell
                                              className={cn(
                                                "text-right font-medium tabular-nums",
                                                balanceColor(h.monthBalanceMinutes),
                                              )}
                                            >
                                              {formatSignedMinutes(h.monthBalanceMinutes)}
                                            </TableCell>
                                            <TableCell
                                              className={cn(
                                                "text-right font-semibold tabular-nums",
                                                balanceColor(h.accumulatedBalanceMinutes),
                                              )}
                                            >
                                              {formatSignedMinutes(h.accumulatedBalanceMinutes)}
                                            </TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </div>
                                </div>

                                {/* Extrato de Ajustes e Ações Rápidas */}
                                <div className="grid gap-2 content-start">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                      {isEn ? "Adjustments & Settlements" : "Ajustes e Compensações"}
                                    </h4>
                                    {m.accumulatedBalanceMinutes !== 0 && report.adjustmentsTableReady ? (
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => openSettleDialog(emp)}
                                        className="h-7 px-2 text-xs gap-1 cursor-pointer"
                                      >
                                        <CheckCircle2Icon className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                                        {isEn ? "Settle / Zero balance" : "Quitar / Zerar saldo"}
                                      </Button>
                                    ) : null}
                                  </div>

                                  {emp.allAdjustments.length === 0 ? (
                                    <div className="rounded-lg border border-dashed bg-card/50 p-4 text-center text-xs text-muted-foreground">
                                      {isEn
                                        ? "No manual adjustments or compensations recorded yet."
                                        : "Nenhum ajuste manual ou compensação registrado ainda."}
                                    </div>
                                  ) : (
                                    <div className="grid gap-1.5 max-h-64 overflow-y-auto pr-1">
                                      {emp.allAdjustments.map((adj) => (
                                        <div
                                          key={adj.id}
                                          className="flex items-start justify-between gap-2 rounded-lg border bg-card p-2.5 text-xs"
                                        >
                                          <div className="space-y-0.5 min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                                                {formatYearMonthShort(adj.reference_month.slice(0, 7), locale)}
                                              </Badge>
                                              <span className="font-semibold text-foreground">
                                                {getAdjustmentKindLabel(adj.kind, locale)}
                                              </span>
                                            </div>
                                            {adj.notes ? (
                                              <p className="text-muted-foreground break-words">{adj.notes}</p>
                                            ) : null}
                                            {adj.created_by_name ? (
                                              <p className="text-[10px] text-muted-foreground/80">
                                                {isEn ? "By" : "Por"} {adj.created_by_name}
                                              </p>
                                            ) : null}
                                          </div>

                                          <div className="flex items-center gap-1.5 shrink-0">
                                            <span
                                              className={cn(
                                                "font-bold tabular-nums",
                                                balanceColor(adj.minutes),
                                              )}
                                            >
                                              {formatSignedMinutes(adj.minutes)}
                                            </span>
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="icon-xs"
                                              disabled={deletingId === adj.id}
                                              onClick={() => handleDeleteAdjustment(adj.id)}
                                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                                              title={isEn ? "Delete adjustment" : "Excluir ajuste"}
                                            >
                                              {deletingId === adj.id ? (
                                                <Loader2Icon className="size-3.5 animate-spin" />
                                              ) : (
                                                <Trash2Icon className="size-3.5" />
                                              )}
                                            </Button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Lançamento de Ajuste / Compensação */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScaleIcon className="size-5 text-primary" />
              {isEn ? "Time Bank Adjustment" : "Lançar Ajuste no Banco de Horas"}
            </DialogTitle>
            <DialogDescription>
              {isEn
                ? "Record manual hour credits/debits, compensatory time off, payouts/settlements, or an opening balance."
                : "Registre créditos/débitos manuais, folgas compensatórias, quitações/zeramentos ou um saldo inicial."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitAdjustment} className="grid gap-4 py-1">
            <div className="grid gap-1.5">
              <Label htmlFor="adj-employee">{isEn ? "Employee" : "Colaborador"}</Label>
              <select
                id="adj-employee"
                value={formEmployeeId}
                onChange={(e) => setFormEmployeeId(e.target.value)}
                required
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {report.employees.map((emp) => (
                  <option key={emp.employeeId} value={emp.employeeId}>
                    {emp.fullName}
                    {!emp.active ? (isEn ? " (inactive)" : " (inativo)") : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="adj-month">{isEn ? "Reference Month" : "Mês de Referência"}</Label>
                <Input
                  id="adj-month"
                  type="month"
                  value={formMonth}
                  min={TIME_BANK_MIN_START_MONTH}
                  onChange={(e) => setFormMonth(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="adj-kind">{isEn ? "Type" : "Tipo"}</Label>
                <select
                  id="adj-kind"
                  value={formKind}
                  onChange={(e) => {
                    const nextKind = e.target.value as TimeBankAdjustmentKind;
                    setFormKind(nextKind);
                    if (nextKind === "compensacao") {
                      setFormDirection("debit");
                    }
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="ajuste">{getAdjustmentKindLabel("ajuste", locale)}</option>
                  <option value="compensacao">{getAdjustmentKindLabel("compensacao", locale)}</option>
                  <option value="quitacao">{getAdjustmentKindLabel("quitacao", locale)}</option>
                  <option value="saldo_inicial">{getAdjustmentKindLabel("saldo_inicial", locale)}</option>
                </select>
              </div>
            </div>

            {formKind === "saldo_inicial" ? (
              <p className="rounded-md border border-primary/25 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
                {isEn
                  ? "Opening balance sets a clean starting point from the chosen month — earlier months are ignored in the cumulative total."
                  : "O saldo inicial define um marco limpo a partir do mês escolhido — meses anteriores são ignorados no acumulado."}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>{isEn ? "Operation" : "Operação"}</Label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFormDirection("credit")}
                    className={cn(
                      "flex items-center justify-center gap-1 rounded-md border h-9 text-xs font-medium transition-all cursor-pointer",
                      formDirection === "credit"
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold"
                        : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <PlusCircleIcon className="size-3.5" />
                    {isEn ? "Credit" : "Crédito"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormDirection("debit")}
                    className={cn(
                      "flex items-center justify-center gap-1 rounded-md border h-9 text-xs font-medium transition-all cursor-pointer",
                      formDirection === "debit"
                        ? "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold"
                        : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <MinusCircleIcon className="size-3.5" />
                    {isEn ? "Debit" : "Débito"}
                  </button>
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="adj-duration" className="flex items-center justify-between">
                  <span>{isEn ? "Hours" : "Horas"}</span>
                  {previewSigned !== null ? (
                    <span className={cn("text-xs font-bold tabular-nums", balanceColor(previewSigned))}>
                      {formatSignedMinutes(previewSigned)}
                    </span>
                  ) : null}
                </Label>
                <Input
                  id="adj-duration"
                  type="text"
                  placeholder="08:00 ou 2,5"
                  value={formDuration}
                  onChange={(e) => setFormDuration(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="adj-notes">{isEn ? "Reason / Notes" : "Motivo / Observação"}</Label>
              <Input
                id="adj-notes"
                type="text"
                placeholder={
                  isEn
                    ? "E.g.: Compensatory day off, overtime payout, opening balance..."
                    : "Ex.: Folga compensatória, pagamento em folha, saldo migrado..."
                }
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
              />
            </div>

            <DialogFooter className="pt-2">
              <DialogClose
                render={
                  <Button type="button" variant="outline" size="sm" disabled={isSubmitting}>
                    {isEn ? "Cancel" : "Cancelar"}
                  </Button>
                }
              />
              <Button type="submit" size="sm" disabled={isSubmitting} className="cursor-pointer">
                {isSubmitting ? (
                  <>
                    <Loader2Icon className="size-4 mr-1.5 animate-spin" />
                    {isEn ? "Saving..." : "Salvando..."}
                  </>
                ) : isEn ? (
                  "Save adjustment"
                ) : (
                  "Salvar ajuste"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
