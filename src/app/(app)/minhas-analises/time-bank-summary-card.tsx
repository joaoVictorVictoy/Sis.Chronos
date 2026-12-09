"use client";

import { useState } from "react";
import { ChevronDownIcon, ChevronUpIcon, ScaleIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTooltip } from "@/components/info-tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  formatSignedMinutes,
  formatUnsignedMinutes,
  formatWorkDaysShort,
  formatYearMonthLabel,
  formatYearMonthShort,
  getAdjustmentKindLabel,
  type EmployeeTimeBankSummary,
} from "@/lib/time-bank";
import { cn } from "@/lib/utils";

function balanceColorClass(minutes: number): string {
  if (minutes > 0) return "text-emerald-600 dark:text-emerald-400";
  if (minutes < 0) return "text-rose-600 dark:text-rose-400";
  return "text-muted-foreground";
}

export function TimeBankSummaryCard({ summary }: { summary: EmployeeTimeBankSummary }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [expanded, setExpanded] = useState(false);

  const cur = summary.currentMonth;
  const monthLabel = formatYearMonthLabel(summary.selectedMonth, locale);
  const acc = cur.accumulatedBalanceMinutes;

  return (
    <Card className="border-primary/20 shadow-xs">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3">
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <ScaleIcon className="size-4 text-primary" />
            <CardTitle className="text-base font-semibold">
              {isEn ? "Time Bank" : "Banco de Horas"}
            </CardTitle>
            <Badge variant="outline" className="text-xs font-normal">
              {monthLabel}
            </Badge>
            <InfoTooltip
              side="right"
              text={
                isEn
                  ? "Monthly balance (logged hours minus expected business days, excluding approved vacations/recess/medical leave) plus carried-over balance and manager adjustments."
                  : "Saldo mensal (horas apontadas menos dias úteis esperados, descontando férias/recesso/atestado) somado ao saldo acumulado de meses anteriores e eventuais ajustes do gestor."
              }
            />
          </div>
          <CardDescription>
            {isEn
              ? `Daily schedule: ${formatUnsignedMinutes(Math.round(summary.dailyTargetHours * 60))}/day${summary.hasCustomSchedule ? ` · ${formatWorkDaysShort(summary.workDays, locale)}` : ""} (${summary.effectiveMonthlyHours}h/mo)`
              : `Jornada diária: ${formatUnsignedMinutes(Math.round(summary.dailyTargetHours * 60))}/dia${summary.hasCustomSchedule ? ` · ${formatWorkDaysShort(summary.workDays, locale)}` : ""} (${summary.effectiveMonthlyHours}h/mês)`}
          </CardDescription>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setExpanded((prev) => !prev)}
          className="h-8 gap-1.5 text-xs self-start sm:self-auto cursor-pointer"
        >
          {expanded ? (
            <>
              <ChevronUpIcon className="size-3.5" />
              {isEn ? "Hide history" : "Ocultar histórico"}
            </>
          ) : (
            <>
              <ChevronDownIcon className="size-3.5" />
              {isEn
                ? `Monthly history (${summary.history.length})`
                : `Histórico mensal (${summary.history.length})`}
            </>
          )}
        </Button>
      </CardHeader>

      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border bg-muted/25 p-3">
            <span className="text-xs text-muted-foreground flex items-center justify-between">
              <span>{isEn ? "Accumulated Balance" : "Saldo Acumulado"}</span>
              {acc > 0 ? (
                <TrendingUpIcon className="size-3.5 text-emerald-500" />
              ) : acc < 0 ? (
                <TrendingDownIcon className="size-3.5 text-rose-500" />
              ) : null}
            </span>
            <p className={cn("mt-1 text-2xl font-bold tabular-nums tracking-tight", balanceColorClass(acc))}>
              {formatSignedMinutes(acc)}
            </p>
            <span className="text-[11px] text-muted-foreground">
              {acc > 0
                ? isEn
                  ? "Positive credit"
                  : "Crédito positivo"
                : acc < 0
                  ? isEn
                    ? "Hours to compensate"
                    : "Horas a compensar"
                  : isEn
                    ? "Balanced"
                    : "Zerado"}
            </span>
          </div>

          <div className="rounded-lg border bg-muted/25 p-3">
            <span className="text-xs text-muted-foreground block">
              {isEn ? "Month Balance" : "Saldo do Mês"}
            </span>
            <p
              className={cn(
                "mt-1 text-2xl font-bold tabular-nums tracking-tight",
                balanceColorClass(cur.monthBalanceMinutes),
              )}
            >
              {formatSignedMinutes(cur.monthBalanceMinutes)}
            </p>
            <span className="text-[11px] text-muted-foreground">
              {isEn
                ? `${formatUnsignedMinutes(cur.workedMinutes)} worked · ${formatUnsignedMinutes(cur.expectedMinutes)} expected`
                : `${formatUnsignedMinutes(cur.workedMinutes)} trab. · ${formatUnsignedMinutes(cur.expectedMinutes)} esp.`}
            </span>
          </div>

          <div className="rounded-lg border bg-muted/25 p-3">
            <span className="text-xs text-muted-foreground block">
              {isEn ? "Carried Over" : "Saldo Anterior"}
            </span>
            <p
              className={cn(
                "mt-1 text-2xl font-bold tabular-nums tracking-tight",
                balanceColorClass(cur.previousAccumulatedMinutes),
              )}
            >
              {formatSignedMinutes(cur.previousAccumulatedMinutes)}
            </p>
            <span className="text-[11px] text-muted-foreground">
              {isEn ? "From previous months" : "De meses anteriores"}
            </span>
          </div>

          <div className="rounded-lg border bg-muted/25 p-3">
            <span className="text-xs text-muted-foreground block">
              {isEn ? "Adjustments (Month)" : "Ajustes no Mês"}
            </span>
            <p
              className={cn(
                "mt-1 text-2xl font-bold tabular-nums tracking-tight",
                balanceColorClass(cur.adjustmentsMinutes),
              )}
            >
              {formatSignedMinutes(cur.adjustmentsMinutes)}
            </p>
            <span className="text-[11px] text-muted-foreground">
              {cur.adjustments.length > 0
                ? isEn
                  ? `${cur.adjustments.length} record(s)`
                  : `${cur.adjustments.length} lançamento(s)`
                : isEn
                  ? "No adjustments"
                  : "Sem ajustes"}
            </span>
          </div>
        </div>

        {expanded ? (
          <div className="grid gap-4 pt-2 border-t">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{isEn ? "Month" : "Mês"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Worked" : "Trabalhadas"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Expected" : "Esperadas"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Adjustments" : "Ajustes"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Month Balance" : "Saldo Mês"}</TableHead>
                    <TableHead className="text-right">{isEn ? "Accumulated" : "Acumulado"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...summary.history].reverse().map((row) => (
                    <TableRow key={row.month}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {formatYearMonthShort(row.month, locale)}
                        {row.isCurrentMonth ? (
                          <Badge variant="outline" className="ml-2 text-[10px] py-0 px-1.5 font-normal">
                            {isEn ? "in progress" : "em andamento"}
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatUnsignedMinutes(row.workedMinutes)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatUnsignedMinutes(row.expectedMinutes)}
                      </TableCell>
                      <TableCell className={cn("text-right tabular-nums", balanceColorClass(row.adjustmentsMinutes))}>
                        {row.adjustmentsMinutes === 0 ? "—" : formatSignedMinutes(row.adjustmentsMinutes)}
                      </TableCell>
                      <TableCell
                        className={cn("text-right font-medium tabular-nums", balanceColorClass(row.monthBalanceMinutes))}
                      >
                        {formatSignedMinutes(row.monthBalanceMinutes)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          balanceColorClass(row.accumulatedBalanceMinutes),
                        )}
                      >
                        {formatSignedMinutes(row.accumulatedBalanceMinutes)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {summary.allAdjustments.length > 0 ? (
              <div className="grid gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {isEn ? "Recorded Adjustments & Compensations" : "Ajustes e Compensações Registrados"}
                </p>
                <div className="grid gap-1.5">
                  {summary.allAdjustments.slice(0, 8).map((adj) => (
                    <div
                      key={adj.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                          {formatYearMonthShort(adj.reference_month.slice(0, 7), locale)}
                        </Badge>
                        <span className="font-medium text-foreground">
                          {getAdjustmentKindLabel(adj.kind, locale)}
                        </span>
                        {adj.notes ? <span className="text-muted-foreground">· {adj.notes}</span> : null}
                      </div>
                      <span className={cn("font-semibold tabular-nums", balanceColorClass(adj.minutes))}>
                        {formatSignedMinutes(adj.minutes)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
