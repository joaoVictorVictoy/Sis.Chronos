"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { useI18n } from "@/components/i18n-provider";
import { formatCurrency, formatHours, formatNumber, formatPercent } from "@/lib/format";
import type { MonthPoint } from "@/lib/server/metrics.types";
import type { HealthStatus } from "@/lib/profitability";

const axisStyle = { fontSize: 12, fill: "var(--viz-axis)" };
const gridStyle = { stroke: "var(--viz-grid)" };

function compactCurrency(value: number, locale: "pt-BR" | "en-US") {
  return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-foreground">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center gap-2 text-muted-foreground">
          {row.color ? (
            <span className="size-2 rounded-full" style={{ background: row.color }} aria-hidden />
          ) : null}
          {row.label}: <span className="font-medium text-foreground">{row.value}</span>
        </p>
      ))}
    </div>
  );
}

/** Evolução mensal de receita líquida, custo e lucro (todos em R$: um eixo só). */
export function MonthlyResultChart({ data }: { data: MonthPoint[] }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid vertical={false} {...gridStyle} />
        <XAxis dataKey="label" tick={axisStyle} tickLine={false} axisLine={gridStyle} />
        <YAxis
          tick={axisStyle}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v: number) => compactCurrency(v, locale)}
          width={56}
        />
        <Tooltip
          cursor={{ stroke: "var(--viz-grid)" }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipBox
                title={String(label)}
                rows={payload.map((item) => ({
                  label: String(item.name),
                  value: formatCurrency(Number(item.value), locale),
                  color: item.color,
                }))}
              />
            ) : null
          }
        />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
        <Line
          type="monotone"
          dataKey="revenue"
          name={isEn ? "Net revenue" : "Receita líquida"}
          stroke="var(--viz-1)"
          strokeWidth={2}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="cost"
          name={isEn ? "Total cost" : "Custo total"}
          stroke="var(--viz-2)"
          strokeWidth={2}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="profit"
          name={isEn ? "Profit" : "Lucro"}
          stroke="var(--viz-3)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Evolução da margem real contra a meta (eixo em %). */
export function MarginEvolutionChart({ data }: { data: MonthPoint[] }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const points = data.map((d) => ({
    ...d,
    marginPct: d.margin === null ? null : d.margin * 100,
    targetPct: d.desiredMargin === null ? null : d.desiredMargin * 100,
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid vertical={false} {...gridStyle} />
        <XAxis dataKey="label" tick={axisStyle} tickLine={false} axisLine={gridStyle} />
        <YAxis
          tick={axisStyle}
          tickLine={false}
          axisLine={false}
          width={44}
          tickFormatter={(v: number) => `${Math.round(v)}%`}
        />
        <ReferenceLine y={0} stroke="var(--viz-axis)" />
        <Tooltip
          cursor={{ stroke: "var(--viz-grid)" }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipBox
                title={String(label)}
                rows={payload.map((item) => ({
                  label: String(item.name),
                  value: item.value === null ? "—" : formatPercent(Number(item.value) / 100, locale),
                  color: item.color,
                }))}
              />
            ) : null
          }
        />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
        <Line
          type="monotone"
          dataKey="marginPct"
          name={isEn ? "Actual margin" : "Margem real"}
          stroke="var(--viz-1)"
          strokeWidth={2}
          dot={{ r: 3 }}
          connectNulls
        />
        <Line
          type="monotone"
          dataKey="targetPct"
          name={isEn ? "Target margin" : "Margem desejada"}
          stroke="var(--viz-2)"
          strokeWidth={2}
          strokeDasharray="4 4"
          dot={false}
          connectNulls
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export type ScatterPoint = {
  name: string;
  revenue: number;
  marginPct: number;
  desiredPct: number;
  status: HealthStatus;
};

const STATUS_COLOR: Record<HealthStatus, string> = {
  saudavel: "var(--viz-good)",
  atencao: "var(--viz-warning)",
  critico: "var(--viz-critical)",
};

/** Matriz receita × margem: onde está o dinheiro e onde está a margem. */
export function RevenueMarginScatter({ data, targetPct }: { data: ScatterPoint[]; targetPct: number }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 8 }}>
        <CartesianGrid {...gridStyle} />
        <XAxis
          type="number"
          dataKey="revenue"
          name={isEn ? "Net revenue" : "Receita líquida"}
          tick={axisStyle}
          tickLine={false}
          axisLine={gridStyle}
          tickFormatter={(v: number) => compactCurrency(v, locale)}
        />
        <YAxis
          type="number"
          dataKey="marginPct"
          name={isEn ? "Actual margin" : "Margem real"}
          tick={axisStyle}
          tickLine={false}
          axisLine={false}
          width={48}
          tickFormatter={(v: number) => `${Math.round(v)}%`}
        />
        <ZAxis range={[80, 80]} />
        <ReferenceLine
          y={targetPct}
          stroke="var(--viz-axis)"
          strokeDasharray="4 4"
          label={{ value: isEn ? "target" : "meta", position: "insideTopRight", fill: "var(--viz-axis)", fontSize: 11 }}
        />
        <Tooltip
          cursor={{ strokeDasharray: "3 3", stroke: "var(--viz-grid)" }}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as ScatterPoint | undefined;
            return active && point ? (
              <TooltipBox
                title={point.name}
                rows={[
                  { label: isEn ? "Net revenue" : "Receita líquida", value: formatCurrency(point.revenue, locale) },
                  { label: isEn ? "Actual margin" : "Margem real", value: formatPercent(point.marginPct / 100, locale) },
                  { label: isEn ? "Target" : "Meta", value: formatPercent(point.desiredPct / 100, locale) },
                ]}
              />
            ) : null;
          }}
        />
        <Scatter
          data={data}
          shape={(props: unknown) => {
            const { cx, cy, payload } = props as { cx: number; cy: number; payload: ScatterPoint };
            return (
              <g>
                <circle cx={cx} cy={cy} r={6} fill={STATUS_COLOR[payload.status]} stroke="var(--card)" strokeWidth={2} />
                <text x={cx + 10} y={cy + 4} fontSize={11} fill="var(--viz-axis)">
                  {payload.name}
                </text>
              </g>
            );
          }}
        />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

/**
 * Barras horizontais simples: legíveis sem legenda e sem depender de cor.
 * O formato vem como string (e não como função) porque este componente é
 * renderizado a partir de Server Components — funções não atravessam essa
 * fronteira.
 */
export function BarList({
  items,
  format = "currency",
}: {
  items: { id: string; label: string; value: number; hint?: string }[];
  format?: "currency" | "hours" | "percent" | "number";
}) {
  const { locale } = useI18n();
  const formatValue = (value: number) =>
    format === "hours"
      ? formatHours(value)
      : format === "percent"
        ? formatPercent(value, locale)
        : format === "number"
          ? formatNumber(value, locale)
          : formatCurrency(value, locale);
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1);

  return (
    <div className="w-full space-y-2.5">
      {items.map((item) => {
        const pct = Math.min(100, Math.max(0, (Math.abs(item.value) / max) * 100));
        const isShortHint = item.hint && item.hint.length <= 10;

        return (
          <div
            key={item.id}
            className="group flex flex-col gap-1.5 rounded-lg p-1.5 -mx-1.5 transition-colors hover:bg-muted/40 min-w-0"
          >
            <div className="flex items-baseline justify-between gap-3 text-sm min-w-0">
              <span
                className="min-w-0 truncate font-medium text-foreground group-hover:text-primary transition-colors"
                title={item.label}
              >
                {item.label}
              </span>
              <div className="flex items-baseline gap-1.5 shrink-0 tabular-nums">
                <span className="font-semibold text-foreground">
                  {formatValue(item.value)}
                </span>
                {isShortHint ? (
                  <span className="text-xs text-muted-foreground font-normal">
                    ({item.hint})
                  </span>
                ) : null}
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${pct}%`,
                  minWidth: item.value !== 0 ? "4px" : "0px",
                  background:
                    item.value < 0
                      ? "var(--viz-critical)"
                      : "linear-gradient(90deg, var(--viz-1) 0%, var(--viz-3) 100%)",
                }}
              />
            </div>

            {!isShortHint && item.hint ? (
              <p className="text-xs text-muted-foreground truncate">{item.hint}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
