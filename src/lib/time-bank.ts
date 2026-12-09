import { addDays, endOfMonth } from "@/lib/time";
import type { Locale } from "@/lib/i18n/config";

export type TimeBankAdjustmentKind = "ajuste" | "compensacao" | "quitacao" | "saldo_inicial";

/** Dias úteis padrão (Seg=1 .. Sex=5), compatível com Date.getUTCDay(). */
export const DEFAULT_WORK_DAYS = [1, 2, 3, 4, 5] as const;

/** Ordem de exibição na semana (Seg a Dom). */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export type TimeBankEmployeeInput = {
  id: string;
  full_name: string;
  job_title: string | null;
  active: boolean;
  monthly_hours: number | null;
  work_days?: number[] | null;
  daily_hours?: number | null;
};

export type TimeBankEntryInput = {
  employee_id: string;
  entry_date: string; // YYYY-MM-DD
  minutes: number;
  status: string; // 'aprovado' | 'pendente' | 'rejeitado'
};

export type TimeBankLeaveInput = {
  employee_id: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  type: string; // 'ferias' | 'recesso' | 'folga' | 'falta' | 'atestado' | 'outro'
};

export type TimeBankAdjustmentRecord = {
  id: string;
  employee_id: string;
  reference_month: string; // YYYY-MM-01
  minutes: number; // signed (+ credit, - debit)
  kind: TimeBankAdjustmentKind;
  notes: string | null;
  created_at: string;
  created_by_name?: string | null;
};

export type MonthlyTimeBankRow = {
  month: string; // YYYY-MM
  workedMinutes: number;
  approvedMinutes: number;
  pendingMinutes: number;
  expectedMinutes: number;
  fullMonthExpectedMinutes: number;
  workingBusinessDays: number;
  fullMonthWorkingBusinessDays: number;
  excusedLeaveDays: number;
  unexcusedAbsenceDays: number;
  rawBalanceMinutes: number; // worked - expected
  adjustmentsMinutes: number;
  monthBalanceMinutes: number; // raw + adjustments
  previousAccumulatedMinutes: number;
  accumulatedBalanceMinutes: number;
  isCurrentMonth: boolean;
  isFutureMonth: boolean;
  adjustments: TimeBankAdjustmentRecord[];
};

export type EmployeeTimeBankSummary = {
  employeeId: string;
  fullName: string;
  jobTitle: string | null;
  active: boolean;
  effectiveMonthlyHours: number;
  dailyTargetHours: number;
  workDays: number[];
  hasCustomSchedule: boolean;
  selectedMonth: string; // YYYY-MM
  currentMonth: MonthlyTimeBankRow;
  history: MonthlyTimeBankRow[]; // ascending by month up to selectedMonth
  allAdjustments: TimeBankAdjustmentRecord[];
};

export type TeamTimeBankTotals = {
  activeEmployeesCount: number;
  positiveCount: number;
  negativeCount: number;
  zeroCount: number;
  totalPositiveMinutes: number;
  totalNegativeMinutes: number;
  totalAccumulatedMinutes: number;
  totalSelectedMonthMinutes: number;
  totalWorkedMinutes: number;
  totalExpectedMinutes: number;
};

export type TeamTimeBankReport = {
  selectedMonth: string; // YYYY-MM
  today: string; // YYYY-MM-DD
  employees: EmployeeTimeBankSummary[];
  totals: TeamTimeBankTotals;
  adjustmentsTableReady: boolean;
};

/** Mês inicial padrão da apuração do Banco de Horas (ignora meses anteriores). */
export const TIME_BANK_MIN_START_MONTH = "2026-10";

/** Tipos de ausência que abonam a jornada esperada do dia útil. */
const EXCUSED_LEAVE_TYPES = new Set(["ferias", "recesso", "atestado", "folga", "outro"]);

/** Normaliza dias de trabalho (0=Dom..6=Sáb) ordenados de Seg a Dom. Vazio/nulo → Seg–Sex. */
export function normalizeWorkDays(days?: readonly number[] | null): number[] {
  if (!days || days.length === 0) return [...DEFAULT_WORK_DAYS];
  const valid = new Set<number>();
  for (const d of days) {
    const n = Number(d);
    if (Number.isInteger(n) && n >= 0 && n <= 6) valid.add(n);
  }
  if (valid.size === 0) return [...DEFAULT_WORK_DAYS];
  return WEEKDAY_ORDER.filter((d) => valid.has(d));
}

/** Retorna true quando a escala difere do padrão Seg–Sex. */
export function isCustomWorkDays(days: readonly number[]): boolean {
  const normalized = normalizeWorkDays(days);
  if (normalized.length !== DEFAULT_WORK_DAYS.length) return true;
  return normalized.some((d, idx) => d !== DEFAULT_WORK_DAYS[idx]);
}

/**
 * Resolve a meta diária esperada (em horas) para cada dia da escala do colaborador:
 * - Se `customDailyHours` (> 0) for informado, usa diretamente (ex.: 7.5 = 7h30/dia).
 * - Caso contrário, redistribui proporcionalmente a carga semanal padrão:
 *   `(effectiveMonthlyHours / 21) * (5 / workDays.length)`.
 *   Ex.: 126h/mês em 4 dias (Seg–Qui) → (126/21) * (5/4) = 7,5h/dia (7h30).
 */
export function resolveDailyTargetHours(
  effectiveMonthlyHours: number,
  workDays: readonly number[],
  customDailyHours?: number | null,
): number {
  const explicit = customDailyHours !== null && customDailyHours !== undefined ? Number(customDailyHours) : NaN;
  if (Number.isFinite(explicit) && explicit > 0 && explicit <= 24) {
    return explicit;
  }
  const normalized = normalizeWorkDays(workDays);
  return (effectiveMonthlyHours / 21) * (5 / normalized.length);
}

const WEEKDAY_SHORT_PT: Record<number, string> = {
  1: "Seg",
  2: "Ter",
  3: "Qua",
  4: "Qui",
  5: "Sex",
  6: "Sáb",
  0: "Dom",
};

const WEEKDAY_SHORT_EN: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  0: "Sun",
};

/** Formata a escala de forma compacta: "Seg–Sex", "Seg–Qui", "Seg, Ter, Qui". */
export function formatWorkDaysShort(days: readonly number[], locale: Locale = "pt-BR"): string {
  const normalized = normalizeWorkDays(days);
  const labels = locale === "en-US" ? WEEKDAY_SHORT_EN : WEEKDAY_SHORT_PT;
  if (normalized.length === 1) return labels[normalized[0]];

  // Verifica se é uma faixa contígua na ordem Seg..Dom
  const indices = normalized.map((d) => WEEKDAY_ORDER.indexOf(d as (typeof WEEKDAY_ORDER)[number]));
  const isContiguous = indices.every((idx, i) => i === 0 || idx === indices[i - 1] + 1);
  if (isContiguous && normalized.length >= 3) {
    return `${labels[normalized[0]]}–${labels[normalized[normalized.length - 1]]}`;
  }
  return normalized.map((d) => labels[d]).join(", ");
}

export function isValidYearMonth(value: string | undefined | null): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function yearMonthToFirstDay(ym: string): string {
  return `${ym}-01`;
}

export function yearMonthToLastDay(ym: string): string {
  return endOfMonth(`${ym}-01`);
}

export function shiftYearMonth(ym: string, offsetMonths: number): string {
  const [y, m] = ym.split("-").map(Number);
  const total = y * 12 + (m - 1) + offsetMonths;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

export function listYearMonthsBetween(startYm: string, endYm: string): string[] {
  if (startYm > endYm) return [];
  const list: string[] = [];
  let cursor = startYm;
  // Guarda contra loops infinitos (> 120 meses = 10 anos)
  let guard = 0;
  while (cursor <= endYm && guard < 120) {
    list.push(cursor);
    cursor = shiftYearMonth(cursor, 1);
    guard++;
  }
  return list;
}

export function formatYearMonthLabel(ym: string, locale: Locale = "pt-BR"): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  const raw = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatYearMonthShort(ym: string, locale: Locale = "pt-BR"): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  const raw = new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(d);
  return raw.replace(".", "").replace(/^./, (c) => c.toUpperCase());
}

/** Formata minutos com sinal explícito: +2h30, -1h15 ou 0h00. */
export function formatSignedMinutes(minutes: number): string {
  const rounded = Math.round(minutes);
  const sign = rounded > 0 ? "+" : rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h}h${m.toString().padStart(2, "0")}`;
}

/** Formata minutos absolutos (sem sinal +): 8h00, 168h00. */
export function formatUnsignedMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(Math.abs(minutes)));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return `${h}h${m.toString().padStart(2, "0")}`;
}

/**
 * Converte texto de duração em minutos positivos.
 * Aceita formatos: "8:30", "08:30", "8h30", "8,5", "8.5", "8".
 * Retorna `null` se inválido ou <= 0.
 */
export function parseDurationToMinutes(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  // Formato HH:MM ou HhMM
  const hmMatch = cleaned.match(/^(\d{1,4})[:h](\d{1,2})$/);
  if (hmMatch) {
    const h = Number(hmMatch[1]);
    const m = Number(hmMatch[2]);
    if (!Number.isFinite(h) || !Number.isFinite(m) || m >= 60) return null;
    const total = h * 60 + m;
    return total > 0 ? total : null;
  }

  // Formato decimal (ex.: 2,5 ou 2.5 ou 8 ou 8h)
  const decStr = cleaned.replace(/h$/, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(decStr)) return null;
  const hours = Number(decStr);
  if (!Number.isFinite(hours) || hours <= 0) return null;
  const total = Math.round(hours * 60);
  return total > 0 ? total : null;
}

export function getAdjustmentKindLabel(kind: TimeBankAdjustmentKind, locale: Locale = "pt-BR"): string {
  if (locale === "en-US") {
    switch (kind) {
      case "compensacao":
        return "Time off / Comp time";
      case "quitacao":
        return "Settlement / Payout";
      case "saldo_inicial":
        return "Opening balance";
      default:
        return "Manual adjustment";
    }
  }
  switch (kind) {
    case "compensacao":
      return "Compensação / Folga";
    case "quitacao":
      return "Quitação / Pagamento";
    case "saldo_inicial":
      return "Saldo inicial";
    default:
      return "Ajuste manual";
  }
}

/**
 * Calcula o banco de horas mensal + acumulado de um colaborador até `selectedMonth`.
 *
 * Regras:
 * 1. Jornada diária esperada = (horas mensais do colaborador ?? padrão empresa) ÷ 21.
 * 2. Dias úteis (seg–sex) descontam férias, recessos, atestados, folgas e outros tipos abonados.
 *    Ausências do tipo `falta` NÃO abonam a jornada (geram débito no banco).
 * 3. No mês atual em andamento, as horas esperadas contam até `today` (não cobra dias futuros).
 * 4. Se existir ajuste do tipo `saldo_inicial` no mês M, o histórico acumulado começa em M
 *    (meses anteriores são ignorados, permitindo iniciar o controle a partir de um marco limpo).
 * 5. Apontamentos rejeitados são desconsiderados.
 */
export function buildEmployeeTimeBank({
  employee,
  tenantDefaultMonthlyHours,
  entries,
  leaves,
  adjustments,
  selectedMonth,
  today,
  minStartMonth = TIME_BANK_MIN_START_MONTH,
}: {
  employee: TimeBankEmployeeInput;
  tenantDefaultMonthlyHours: number;
  entries: TimeBankEntryInput[];
  leaves: TimeBankLeaveInput[];
  adjustments: TimeBankAdjustmentRecord[];
  selectedMonth: string;
  today: string;
  minStartMonth?: string;
}): EmployeeTimeBankSummary {
  const effectiveMonthlyHours = Number(employee.monthly_hours ?? tenantDefaultMonthlyHours) || 168;
  const activeWorkDays = normalizeWorkDays(employee.work_days);
  const workDaySet = new Set(activeWorkDays);
  const customDailyHours =
    employee.daily_hours !== null && employee.daily_hours !== undefined && Number(employee.daily_hours) > 0
      ? Number(employee.daily_hours)
      : null;
  const dailyTargetHours = resolveDailyTargetHours(effectiveMonthlyHours, activeWorkDays, customDailyHours);
  const hasCustomSchedule = isCustomWorkDays(activeWorkDays) || customDailyHours !== null;
  const todayMonth = today.slice(0, 7);
  const clampedSelectedMonth = selectedMonth < minStartMonth ? minStartMonth : selectedMonth;

  const validEntries = entries.filter((e) => {
    const ym = e.entry_date.slice(0, 7);
    return e.employee_id === employee.id && e.status !== "rejeitado" && ym >= minStartMonth && ym <= clampedSelectedMonth;
  });
  const empLeaves = leaves.filter((l) => l.employee_id === employee.id);
  const empAdjustments = adjustments
    .filter((a) => {
      const ym = a.reference_month.slice(0, 7);
      return a.employee_id === employee.id && ym >= minStartMonth && ym <= clampedSelectedMonth;
    })
    .sort((a, b) => a.reference_month.localeCompare(b.reference_month) || a.created_at.localeCompare(b.created_at));

  // Determina o mês inicial de acumulação (nunca anterior a minStartMonth)
  // Se houver um "saldo_inicial", usa o mês do saldo_inicial mais recente (<= clampedSelectedMonth) como ponto de partida
  const openingAdjustments = empAdjustments.filter((a) => a.kind === "saldo_inicial");
  let startMonth = clampedSelectedMonth;

  if (openingAdjustments.length > 0) {
    startMonth = openingAdjustments[openingAdjustments.length - 1].reference_month.slice(0, 7);
  } else {
    let earliest: string | null = null;
    for (const e of validEntries) {
      const m = e.entry_date.slice(0, 7);
      if (!earliest || m < earliest) earliest = m;
    }
    for (const a of empAdjustments) {
      const m = a.reference_month.slice(0, 7);
      if (!earliest || m < earliest) earliest = m;
    }
    if (earliest && earliest < clampedSelectedMonth) {
      startMonth = earliest;
    }
  }
  if (startMonth < minStartMonth) {
    startMonth = minStartMonth;
  }

  // Expande conjuntos de datas abonadas vs faltas
  const excusedDates = new Set<string>();
  const unexcusedDates = new Set<string>();
  for (const leave of empLeaves) {
    const start = leave.start_date <= leave.end_date ? leave.start_date : leave.end_date;
    const end = leave.start_date <= leave.end_date ? leave.end_date : leave.start_date;
    const targetSet = EXCUSED_LEAVE_TYPES.has(leave.type)
      ? excusedDates
      : leave.type === "falta"
        ? unexcusedDates
        : excusedDates;
    for (let d = start; d <= end; d = addDays(d, 1)) {
      targetSet.add(d);
    }
  }

  // Agrupa apontamentos por mês
  const entriesByMonth = new Map<string, { total: number; approved: number; pending: number }>();
  for (const e of validEntries) {
    const ym = e.entry_date.slice(0, 7);
    const curr = entriesByMonth.get(ym) ?? { total: 0, approved: 0, pending: 0 };
    const mins = Number(e.minutes) || 0;
    curr.total += mins;
    if (e.status === "aprovado") curr.approved += mins;
    else if (e.status === "pendente") curr.pending += mins;
    entriesByMonth.set(ym, curr);
  }

  // Agrupa ajustes por mês
  const adjustmentsByMonth = new Map<string, TimeBankAdjustmentRecord[]>();
  for (const adj of empAdjustments) {
    const ym = adj.reference_month.slice(0, 7);
    const arr = adjustmentsByMonth.get(ym) ?? [];
    arr.push(adj);
    adjustmentsByMonth.set(ym, arr);
  }

  const isScheduledWorkDay = (iso: string) => workDaySet.has(new Date(`${iso}T12:00:00Z`).getUTCDay());
  const months = listYearMonthsBetween(startMonth, clampedSelectedMonth);

  const history: MonthlyTimeBankRow[] = [];
  let runningAccumulated = 0;

  for (const ym of months) {
    const monthStart = yearMonthToFirstDay(ym);
    const monthEnd = yearMonthToLastDay(ym);
    const isCurrentMonth = ym === todayMonth;
    const isFutureMonth = ym > todayMonth;
    const effectiveEnd = isFutureMonth ? "" : isCurrentMonth && today < monthEnd ? today : monthEnd;

    let fullMonthWorkingBusinessDays = 0;
    let workingBusinessDays = 0;
    let excusedLeaveDays = 0;
    let unexcusedAbsenceDays = 0;

    for (let day = monthStart; day <= monthEnd; day = addDays(day, 1)) {
      if (!isScheduledWorkDay(day)) continue;
      const isExcused = excusedDates.has(day);
      const isUnexcused = !isExcused && unexcusedDates.has(day);
      if (isExcused) {
        excusedLeaveDays++;
      } else {
        fullMonthWorkingBusinessDays++;
        if (effectiveEnd && day <= effectiveEnd) {
          workingBusinessDays++;
          if (isUnexcused) unexcusedAbsenceDays++;
        }
      }
    }

    const fullMonthExpectedMinutes = Math.round(fullMonthWorkingBusinessDays * dailyTargetHours * 60);
    const expectedMinutes = isFutureMonth ? 0 : Math.round(workingBusinessDays * dailyTargetHours * 60);

    const entryStats = entriesByMonth.get(ym) ?? { total: 0, approved: 0, pending: 0 };
    const monthAdjustments = adjustmentsByMonth.get(ym) ?? [];
    const adjustmentsMinutes = monthAdjustments.reduce((sum, a) => sum + Number(a.minutes), 0);

    const rawBalanceMinutes = entryStats.total - expectedMinutes;
    const monthBalanceMinutes = rawBalanceMinutes + adjustmentsMinutes;
    const previousAccumulatedMinutes = runningAccumulated;
    const accumulatedBalanceMinutes = previousAccumulatedMinutes + monthBalanceMinutes;
    runningAccumulated = accumulatedBalanceMinutes;

    history.push({
      month: ym,
      workedMinutes: entryStats.total,
      approvedMinutes: entryStats.approved,
      pendingMinutes: entryStats.pending,
      expectedMinutes,
      fullMonthExpectedMinutes,
      workingBusinessDays,
      fullMonthWorkingBusinessDays,
      excusedLeaveDays,
      unexcusedAbsenceDays,
      rawBalanceMinutes,
      adjustmentsMinutes,
      monthBalanceMinutes,
      previousAccumulatedMinutes,
      accumulatedBalanceMinutes,
      isCurrentMonth,
      isFutureMonth,
      adjustments: monthAdjustments,
    });
  }

  const currentMonth = history[history.length - 1];

  return {
    employeeId: employee.id,
    fullName: employee.full_name,
    jobTitle: employee.job_title,
    active: employee.active,
    effectiveMonthlyHours,
    dailyTargetHours,
    workDays: activeWorkDays,
    hasCustomSchedule,
    selectedMonth: clampedSelectedMonth,
    currentMonth,
    history,
    allAdjustments: [...empAdjustments].reverse(),
  };
}

export function buildTeamTimeBank({
  employees,
  tenantDefaultMonthlyHours,
  entries,
  leaves,
  adjustments,
  selectedMonth,
  today,
  adjustmentsTableReady = true,
  minStartMonth = TIME_BANK_MIN_START_MONTH,
}: {
  employees: TimeBankEmployeeInput[];
  tenantDefaultMonthlyHours: number;
  entries: TimeBankEntryInput[];
  leaves: TimeBankLeaveInput[];
  adjustments: TimeBankAdjustmentRecord[];
  selectedMonth: string;
  today: string;
  adjustmentsTableReady?: boolean;
  minStartMonth?: string;
}): TeamTimeBankReport {
  const clampedSelectedMonth = selectedMonth < minStartMonth ? minStartMonth : selectedMonth;
  const summaries = employees
    .map((employee) =>
      buildEmployeeTimeBank({
        employee,
        tenantDefaultMonthlyHours,
        entries,
        leaves,
        adjustments,
        selectedMonth: clampedSelectedMonth,
        today,
        minStartMonth,
      }),
    )
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return a.fullName.localeCompare(b.fullName, "pt-BR");
    });

  const activeOnly = summaries.filter((s) => s.active);
  let positiveCount = 0;
  let negativeCount = 0;
  let zeroCount = 0;
  let totalPositiveMinutes = 0;
  let totalNegativeMinutes = 0;
  let totalAccumulatedMinutes = 0;
  let totalSelectedMonthMinutes = 0;
  let totalWorkedMinutes = 0;
  let totalExpectedMinutes = 0;

  for (const s of activeOnly) {
    const acc = s.currentMonth.accumulatedBalanceMinutes;
    totalAccumulatedMinutes += acc;
    totalSelectedMonthMinutes += s.currentMonth.monthBalanceMinutes;
    totalWorkedMinutes += s.currentMonth.workedMinutes;
    totalExpectedMinutes += s.currentMonth.expectedMinutes;

    if (acc > 0) {
      positiveCount++;
      totalPositiveMinutes += acc;
    } else if (acc < 0) {
      negativeCount++;
      totalNegativeMinutes += acc;
    } else {
      zeroCount++;
    }
  }

  return {
    selectedMonth: clampedSelectedMonth,
    today,
    employees: summaries,
    totals: {
      activeEmployeesCount: activeOnly.length,
      positiveCount,
      negativeCount,
      zeroCount,
      totalPositiveMinutes,
      totalNegativeMinutes,
      totalAccumulatedMinutes,
      totalSelectedMonthMinutes,
      totalWorkedMinutes,
      totalExpectedMinutes,
    },
    adjustmentsTableReady,
  };
}
