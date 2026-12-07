"use client";

import { useState } from "react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  DollarSignIcon,
  TrendingUpIcon,
  LayersIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { InfoTooltip } from "@/components/info-tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";
import { interpolate } from "@/lib/i18n";
import { formatCurrency, formatDate, formatHours, formatPercent } from "@/lib/format";
import type { TeamOperationalReport } from "@/lib/server/metrics";

export function TeamOperationalView({
  report,
  canSeeCosts = true,
}: {
  report: TeamOperationalReport;
  canSeeCosts?: boolean;
}) {
  const { locale, dict } = useI18n();
  const tv = dict.dashboard.teamView;
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeMembers = report.members.filter((member) => member.active);

  return (
    <div className="grid gap-6">
      {/* 1. Blocos Resumo no Topo */}
      <div className={cn("grid gap-4 sm:grid-cols-2", canSeeCosts ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        <Card className="border-border/60 bg-card/60 backdrop-blur-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-muted-foreground">{tv.totalHours}</CardDescription>
            <div className="rounded-md bg-primary/10 p-2 text-primary">
              <ClockIcon className="size-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight">{formatHours(report.totalHours)}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.totalAvailableHours > 0
                ? interpolate(tv.ofAvailable, {
                    pct: formatPercent(report.teamUtilizationPct, locale),
                    available: formatHours(report.totalAvailableHours),
                  })
                : `${report.uniqueDaysWorked} ${report.uniqueDaysWorked === 1 ? tv.uniqueDaySingular : tv.uniqueDayPlural}`}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/60 bg-card/60 backdrop-blur-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div className="flex items-center gap-1.5">
              <CardDescription className="font-medium text-muted-foreground">{tv.avgPerDay}</CardDescription>
              <InfoTooltip text={tv.avgPerDayTooltip} />
            </div>
            <div className="rounded-md bg-blue-500/10 p-2 text-blue-600 dark:text-blue-400">
              <TrendingUpIcon className="size-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tracking-tight">
              {formatHours(report.averageDailyHours)}
              <span className="text-xs font-normal text-muted-foreground">{tv.perDaySuffix}</span>
            </div>
          </CardContent>
        </Card>

        {canSeeCosts ? (
          <Card className="border-border/60 bg-card/60 backdrop-blur-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="flex items-center gap-1.5">
                <CardDescription className="font-medium text-muted-foreground">{tv.totalAccumulatedCost}</CardDescription>
                <InfoTooltip text={tv.totalCostTooltip} />
              </div>
              <div className="rounded-md bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
                <DollarSignIcon className="size-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight">{formatCurrency(report.totalLaborCost, locale)}</div>
            </CardContent>
          </Card>
        ) : null}

        <Card className="border-border/60 bg-card/60 backdrop-blur-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="font-medium text-muted-foreground">{tv.topAvgConsumption}</CardDescription>
            <div className="rounded-md bg-amber-500/10 p-2 text-amber-600 dark:text-amber-400">
              <LayersIcon className="size-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {report.topConsumingActivities.length === 0 ? (
              <p className="text-xs text-muted-foreground">{tv.noActivityData}</p>
            ) : (
              report.topConsumingActivities.slice(0, 2).map((act, i) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <div className="min-w-0 pr-2">
                    <span className="truncate block font-medium" title={`${act.name} (${act.clientName})`}>
                      {act.name}
                    </span>
                    <span className="text-[10px] text-muted-foreground truncate block">
                      {act.clientName}
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums text-foreground shrink-0">
                    {formatHours(act.avgHours)}
                    <span className="text-[10px] text-muted-foreground font-normal">{tv.perEntrySuffix}</span>
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* 2. Lista por Colaborador Abaixo dos Blocos (Accordion) */}
      <Card className="border-border/60 shadow-xs">
        <CardHeader className="border-b bg-muted/10 pb-4">
          <div className="flex items-center gap-2">
            <CardTitle className="text-lg font-semibold tracking-tight">{tv.performanceByEmployee}</CardTitle>
            <InfoTooltip
              side="right"
              text={canSeeCosts ? tv.performanceTooltipFinancial : tv.performanceTooltipOperational}
            />
          </div>
        </CardHeader>
        <CardContent className="divide-y p-0">
          {activeMembers.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              {tv.noActiveEmployees}
            </div>
          ) : (
            activeMembers.map((member) => {
              const isExpanded = !!expandedIds[member.id];
              return (
                <div key={member.id} className="transition-colors hover:bg-muted/15">
                  {/* Linha Cabeçalho */}
                  <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                      onClick={() => toggleExpand(member.id)}
                    >
                      <button
                        type="button"
                        aria-label={isExpanded ? tv.collapseDetails : tv.expandDetails}
                        className="flex size-7 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted"
                      >
                        {isExpanded ? (
                          <ChevronUpIcon className="size-4" />
                        ) : (
                          <ChevronDownIcon className="size-4" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-semibold text-foreground">
                            {member.name}
                          </span>
                          {!member.active ? (
                            <Badge variant="destructive" className="h-5 text-[10px]">
                              {dict.common.inactive}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="h-5 text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
                              {dict.common.active}
                            </Badge>
                          )}
                        </div>
                        {member.jobTitle ? (
                          <p className="text-xs text-muted-foreground">{member.jobTitle}</p>
                        ) : null}
                      </div>
                    </div>

                    {/* Métricas do Colaborador */}
                    <div className="flex flex-wrap items-center gap-4 text-sm sm:gap-6">
                      {member.availableHours > 0 ? (
                        <div className="min-w-[140px]">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium uppercase tracking-wider text-muted-foreground">
                              {tv.utilization}
                            </span>
                            <span className="font-semibold tabular-nums text-foreground">
                              {formatPercent(member.utilizationPct, locale)}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all",
                                member.utilizationPct >= 1.05
                                  ? "bg-amber-500"
                                  : member.utilizationPct >= 0.75
                                    ? "bg-emerald-500"
                                    : "bg-primary",
                              )}
                              style={{ width: `${Math.min(100, Math.round(member.utilizationPct * 100))}%` }}
                            />
                          </div>
                          <span className="mt-0.5 block text-[10px] text-muted-foreground tabular-nums">
                            {formatHours(member.totalHours)} / {formatHours(member.availableHours)}
                            {member.totalHours > 0
                              ? ` · ${formatPercent(member.billableShare, locale)} ${tv.billableShort}`
                              : ""}
                          </span>
                        </div>
                      ) : null}

                      <div className="text-left sm:text-right">
                        <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                          {tv.totalHoursCol}
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatHours(member.totalHours)}
                        </span>
                      </div>

                      <div className="text-left sm:text-right">
                        <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                          {tv.dailyAverage}
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">
                          {formatHours(member.dailyAverage)}
                          <span className="text-xs font-normal text-muted-foreground">{tv.perDaySuffix}</span>
                        </span>
                      </div>

                      {canSeeCosts ? (
                        <div className="text-left sm:text-right">
                          <span className="block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                            {tv.totalCostCol}
                          </span>
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatCurrency(member.totalCost, locale)}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Conteúdo Expandido: Apontamentos Individuais */}
                  {isExpanded ? (
                    <div className="border-t bg-muted/20 px-4 py-3 sm:px-6">
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {interpolate(tv.periodEntries, { count: member.entries.length })}
                      </h4>
                      {member.entries.length === 0 ? (
                        <p className="py-3 text-xs text-muted-foreground">
                          {tv.noEntriesForEmployee}
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border bg-background">
                          <Table>
                            <TableHeader>
                              <TableRow className="text-xs">
                                <TableHead className="w-28">{dict.common.date}</TableHead>
                                <TableHead>{dict.common.client}</TableHead>
                                <TableHead>{dict.common.area}</TableHead>
                                <TableHead>{dict.common.activity}</TableHead>
                                <TableHead className="text-right">{dict.common.hours}</TableHead>
                                {canSeeCosts ? <TableHead className="text-right">{dict.common.cost}</TableHead> : null}
                                <TableHead className="text-center w-24">{dict.common.status}</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody className="text-xs">
                              {member.entries.map((entry) => (
                                <TableRow key={entry.id}>
                                  <TableCell className="font-medium whitespace-nowrap">
                                    {formatDate(entry.date, locale)}
                                  </TableCell>
                                  <TableCell className="font-medium text-foreground">
                                    {entry.clientName === "Interno" ? dict.common.internal : entry.clientName}
                                  </TableCell>
                                  <TableCell className="text-muted-foreground">
                                    {entry.areaName}
                                  </TableCell>
                                  <TableCell className="text-muted-foreground">
                                    {entry.activityName}
                                    {!entry.billable ? (
                                      <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                                        {tv.nonBillableTag}
                                      </span>
                                    ) : null}
                                  </TableCell>
                                  <TableCell className="text-right font-semibold tabular-nums">
                                    {formatHours(entry.hours)}
                                  </TableCell>
                                  {canSeeCosts ? (
                                    <TableCell className="text-right tabular-nums text-foreground">
                                      {formatCurrency(entry.cost, locale)}
                                    </TableCell>
                                  ) : null}
                                  <TableCell className="text-center">
                                    <Badge
                                      variant={
                                        entry.status === "aprovado"
                                          ? "default"
                                          : entry.status === "rejeitado"
                                            ? "destructive"
                                            : "secondary"
                                      }
                                      className="text-[10px]"
                                    >
                                      {dict.common.entryStatus[entry.status as keyof typeof dict.common.entryStatus] ?? entry.status}
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* 3. Análise de Hora Média e Consumo por Atividade */}
      {report.topConsumingActivities.length > 0 ? (
        <Card className="border-border/60 shadow-xs">
          <CardHeader className="border-b bg-muted/10 pb-4">
            <CardTitle className="text-lg font-semibold tracking-tight">{tv.avgHourAnalysisTitle}</CardTitle>
            <CardDescription>
              {canSeeCosts ? tv.avgHourAnalysisDescFinancial : tv.avgHourAnalysisDescOperational}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead>{dict.common.activity}</TableHead>
                    <TableHead>{tv.companyCol}</TableHead>
                    <TableHead>{dict.common.area}</TableHead>
                    <TableHead className="text-right">{tv.avgHourPerEntryCol}</TableHead>
                    <TableHead className="text-right">{tv.totalHoursCol}</TableHead>
                    {canSeeCosts ? <TableHead className="text-right">{tv.totalCostCol}</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.topConsumingActivities.map((act, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium text-foreground">{act.name}</TableCell>
                      <TableCell className="font-medium text-foreground">
                        {act.clientName === "Interno" ? (
                          <span className="text-muted-foreground text-xs italic">{dict.common.internal}</span>
                        ) : (
                          act.clientName
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{act.areaName}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-foreground">
                        {formatHours(act.avgHours)}
                        <span className="ml-1 text-[11px] font-normal text-muted-foreground">{tv.perEntrySuffix}</span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatHours(act.totalHours)}
                      </TableCell>
                      {canSeeCosts ? (
                        <TableCell className="text-right font-medium tabular-nums text-foreground">
                          {formatCurrency(act.totalCost, locale)}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
