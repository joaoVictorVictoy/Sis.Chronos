"use client";

import Link from "next/link";
import {
  AlertOctagonIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  DollarSignIcon,
  ShieldAlertIcon,
  TrendingDownIcon,
  UsersIcon,
} from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTooltip } from "@/components/info-tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatDate, formatPercent } from "@/lib/format";
import {
  getTerminationReasonLabels,
  getTerminationSubReasonLabels,
  type TerminationReason,
  type TerminationSubReason,
} from "@/lib/contracts";
import type { ChurnReport } from "@/lib/server/churn";

export function ChurnAnalysisCard({
  report,
  canManageContracts = false,
}: {
  report: ChurnReport;
  canManageContracts?: boolean;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const reasonLabels = getTerminationReasonLabels(locale);
  const subReasonLabels = getTerminationSubReasonLabels(locale);
  const hasChurn = report.totalTerminatedCount > 0;
  const perMonth = isEn ? "/mo" : "/mês";

  function localizeGroupLabel(key: string, fallback: string) {
    if (!isEn) return fallback;
    if (key in subReasonLabels) return subReasonLabels[key as TerminationSubReason];
    if (key in reasonLabels) return reasonLabels[key as TerminationReason];
    if (key === "outro") return "Other reason";
    return fallback;
  }

  function localizeBottleneck(b: ChurnReport["bottlenecks"][number]) {
    if (!isEn) return { title: b.title, description: b.description };
    if (b.type === "entrega") {
      return {
        title: "Operational or Delivery Bottleneck",
        description: `${b.count} contract(s) terminated due to delivery dissatisfaction or technical scope misalignment. Align with leadership to curb churn.`,
      };
    }
    if (b.type === "financeiro") {
      return {
        title: "Default or Operational Loss Risk",
        description: `${b.count} contract(s) terminated due to non-payment or negative profitability. Review preventive billing rules.`,
      };
    }
    return {
      title: "Cost Pressure or Competition",
      description: `${b.count} contract(s) cancelled due to client budget constraints or migration to another vendor.`,
    };
  }

  return (
    <Card className="border-border/80 shadow-xs">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-xl font-bold tracking-tight">
            {isEn ? "Churn Intelligence & Contract Attrition" : "Inteligência de Churn & Evasão de Contratos"}
          </CardTitle>
          {hasChurn ? (
            <Badge variant="destructive" className="gap-1 text-xs">
              <TrendingDownIcon className="size-3" />
              {formatPercent(report.churnRate, locale)} churn rate
            </Badge>
          ) : (
            <Badge variant="default" className="gap-1 text-xs bg-emerald-600 hover:bg-emerald-600 text-white">
              <CheckCircle2Icon className="size-3" />
              0% churn rate
            </Badge>
          )}
          <InfoTooltip
            side="right"
            text={
              isEn
                ? `Lost recurring revenue (MRR), exit causes, and service bottleneck diagnostics for the period (${report.period.label}).`
                : `Receita recorrente perdida (MRR), causas de saída e diagnóstico de gargalos de atendimento no período (${report.period.label}).`
            }
          />
        </div>

        {hasChurn ? (
          <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground">
            <span>{isEn ? "Lost MRR:" : "MRR Perdido:"}</span>
            <strong className="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
              {formatCurrency(report.lostMrr, locale)}{perMonth}
            </strong>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="grid gap-6">
        {!hasChurn ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 py-8 px-4 text-center">
            <div className="rounded-full bg-emerald-500/10 p-3 text-emerald-600 dark:text-emerald-400 mb-3">
              <CheckCircle2Icon className="size-6" />
            </div>
            <h4 className="font-semibold text-base text-foreground">
              {isEn ? "No client churn in this period" : "Nenhuma evasão de clientes neste período"}
            </h4>
            <p className="mt-1 max-w-md text-xs sm:text-sm text-muted-foreground">
              {isEn ? (
                <>
                  All contracts remained active or were renewed. The active portfolio continues generating{" "}
                  <strong>{formatCurrency(report.activeMrr, locale)}{perMonth}</strong> in recurring revenue.
                </>
              ) : (
                <>
                  Todos os contratos permaneceram ativos ou foram renovados. A carteira ativa segue gerando{" "}
                  <strong>{formatCurrency(report.activeMrr, locale)}{perMonth}</strong> em receita recorrente.
                </>
              )}
            </p>
          </div>
        ) : (
          <>
            {/* 4 Cards de Métricas de Churn */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border bg-card p-4 grid gap-1 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>{isEn ? "Lost MRR" : "MRR Perdido"}</span>
                  <TrendingDownIcon className="size-3.5 text-rose-500" />
                </div>
                <p className="text-2xl font-bold tabular-nums tracking-tight text-rose-600 dark:text-rose-400">
                  {formatCurrency(report.lostMrr, locale)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isEn ? "Annual impact:" : "Impacto anual:"}{" "}
                  <strong>{formatCurrency(report.lostAnnualRevenue, locale)}</strong>
                </p>
              </div>

              <div className="rounded-xl border bg-card p-4 grid gap-1 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>{isEn ? "MRR Churn Rate" : "Taxa de Churn de MRR"}</span>
                  <span className="font-mono text-[10px] uppercase">{isEn ? "Revenue" : "Receita"}</span>
                </div>
                <p className="text-2xl font-bold tabular-nums tracking-tight">
                  {formatPercent(report.churnRate, locale)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isEn ? "Active base:" : "Base ativa:"} {formatCurrency(report.activeMrr, locale)}{perMonth}
                </p>
              </div>

              <div className="rounded-xl border bg-card p-4 grid gap-1 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>{isEn ? "Ended Contracts" : "Contratos Encerrados"}</span>
                  <UsersIcon className="size-3.5 text-muted-foreground" />
                </div>
                <p className="text-2xl font-bold tabular-nums tracking-tight">
                  {report.totalTerminatedCount}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isEn
                    ? `${report.actualChurnCount} early termination(s) · ${report.regularEndCount} regular end`
                    : `${report.actualChurnCount} rescisão(ões) antecipada(s) · ${report.regularEndCount} fim regular`}
                </p>
              </div>

              <div className="rounded-xl border bg-card p-4 grid gap-1 shadow-xs">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    {isEn ? "Recovered Penalties" : "Multas Recuperadas"}
                    <InfoTooltip
                      text={isEn ? "Extraordinary termination fee revenue" : "Receita extraordinária de rescisão"}
                    />
                  </span>
                  <DollarSignIcon className="size-3.5 text-emerald-500" />
                </div>
                <p className="text-2xl font-bold tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(report.totalPenalties, locale)}
                </p>
              </div>
            </div>

            {/* Diagnóstico de Gargalos (Entrega, Financeiro ou Concorrência) */}
            {report.bottlenecks.length > 0 ? (
              <div className="grid gap-3">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                  {isEn ? "Strategic Bottleneck Diagnostics" : "Diagnóstico Estratégico de Gargalos"}
                </h4>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {report.bottlenecks.map((b) => {
                    const isDelivery = b.type === "entrega";
                    const isFinance = b.type === "financeiro";
                    const localized = localizeBottleneck(b);

                    return (
                      <div
                        key={b.type}
                        className={`rounded-xl border p-4 grid gap-2 ${
                          isDelivery
                            ? "border-rose-500/40 bg-rose-500/5 text-rose-950 dark:text-rose-100"
                            : isFinance
                              ? "border-amber-500/40 bg-amber-500/5 text-amber-950 dark:text-amber-100"
                              : "border-blue-500/40 bg-blue-500/5 text-blue-950 dark:text-blue-100"
                        }`}
                      >
                        <div className="flex items-center gap-2 font-semibold text-sm">
                          {isDelivery ? (
                            <ShieldAlertIcon className="size-4 text-rose-600 shrink-0" />
                          ) : isFinance ? (
                            <AlertTriangleIcon className="size-4 text-amber-600 shrink-0" />
                          ) : (
                            <AlertOctagonIcon className="size-4 text-blue-600 shrink-0" />
                          )}
                          <span>{localized.title}</span>
                        </div>
                        <p className="text-xs leading-relaxed opacity-90">{localized.description}</p>
                        <div className="mt-1 pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                          <span>{isEn ? "Impacted revenue:" : "Receita impactada:"}</span>
                          <strong className="font-semibold tabular-nums">
                            {formatCurrency(b.lostMrr, locale)}{perMonth}
                          </strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Motivos de Saída (Ranking / Distribuição) */}
            {report.reasonsBreakdown.length > 0 ? (
              <div className="grid gap-3">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                  {isEn ? "Top Exit Reasons" : "Principais Motivos de Saída"}
                </h4>
                <div className="grid gap-2">
                  {report.reasonsBreakdown.map((group) => (
                    <div
                      key={group.key}
                      className="flex flex-col gap-1.5 rounded-lg border bg-background/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="grid gap-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-foreground">
                            {localizeGroupLabel(group.key, group.label)}
                          </span>
                          <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                            {group.count}{" "}
                            {isEn
                              ? group.count === 1
                                ? "contract"
                                : "contracts"
                              : group.count === 1
                                ? "contrato"
                                : "contratos"}
                          </Badge>
                        </div>
                        <div className="h-1.5 w-48 rounded-full bg-muted overflow-hidden mt-1">
                          <div
                            className={`h-full rounded-full ${
                              group.category === "cliente"
                                ? "bg-rose-500"
                                : group.category === "consultoria"
                                  ? "bg-amber-500"
                                  : "bg-muted-foreground"
                            }`}
                            style={{ width: `${Math.min(group.percentage, 100)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-auto text-right">
                        <div>
                          <p className="text-sm font-semibold tabular-nums text-foreground">
                            {formatCurrency(group.lostMrr, locale)}{perMonth}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {isEn ? `${group.percentage.toFixed(1)}% of loss` : `${group.percentage.toFixed(1)}% da perda`}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Lista Detalhada dos Contratos Evasores */}
            <div className="grid gap-3">
              <h4 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                {isEn ? "Contracts Ended in Period" : "Contratos Encerrados no Período"}
              </h4>
              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{isEn ? "Client / Contract" : "Cliente / Contrato"}</TableHead>
                      <TableHead>{isEn ? "Date" : "Data"}</TableHead>
                      <TableHead>{isEn ? "Main Reason" : "Motivo Principal"}</TableHead>
                      <TableHead>{isEn ? "Specific Cause" : "Causa Específica"}</TableHead>
                      <TableHead className="text-right">{isEn ? "Lost MRR" : "MRR Perdido"}</TableHead>
                      <TableHead className="text-right">{isEn ? "Penalty" : "Multa"}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.contracts.map((c) => {
                      const reasonText = c.terminationReason
                        ? reasonLabels[c.terminationReason] ?? c.terminationReason
                        : isEn
                          ? "Not informed"
                          : "Não informado";
                      const subReasonText = c.terminationSubReason
                        ? subReasonLabels[c.terminationSubReason] ?? c.terminationSubReason
                        : "—";

                      const isCritical =
                        c.terminationSubReason === "insatisfacao" || c.terminationSubReason === "escopo_inviavel";

                      return (
                        <TableRow key={c.id}>
                          <TableCell>
                            {canManageContracts ? (
                              <Link href={`/contratos/${c.id}`} className="font-medium hover:underline block">
                                {c.name}
                              </Link>
                            ) : (
                              <span className="font-medium block">{c.name}</span>
                            )}
                            <span className="text-xs text-muted-foreground">{c.clientName}</span>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {c.terminatedAt
                              ? formatDate(c.terminatedAt, locale)
                              : c.endDate
                                ? formatDate(c.endDate, locale)
                                : "—"}
                          </TableCell>
                          <TableCell className="text-xs">
                            <span className="line-clamp-1">{reasonText}</span>
                          </TableCell>
                          <TableCell>
                            {c.terminationSubReason ? (
                              <Badge
                                variant={isCritical ? "destructive" : "secondary"}
                                className="text-[11px] font-normal"
                              >
                                {subReasonText}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            {formatCurrency(c.monthlyRevenue, locale)}{perMonth}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {c.terminationPenalty ? formatCurrency(c.terminationPenalty, locale) : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
