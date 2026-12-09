import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireContext, requireRole } from "@/lib/auth/session";
import { todayISO } from "@/lib/format";
import {
  TIME_BANK_MIN_START_MONTH,
  buildEmployeeTimeBank,
  buildTeamTimeBank,
  isValidYearMonth,
  yearMonthToFirstDay,
  yearMonthToLastDay,
  type EmployeeTimeBankSummary,
  type TeamTimeBankReport,
  type TimeBankAdjustmentKind,
  type TimeBankAdjustmentRecord,
  type TimeBankEmployeeInput,
  type TimeBankEntryInput,
  type TimeBankLeaveInput,
} from "@/lib/time-bank";

const PAGE_SIZE = 1000;
const MIN_START_DATE = yearMonthToFirstDay(TIME_BANK_MIN_START_MONTH);

/** Busca todos os apontamentos (não rejeitados) a partir do mês inicial até `toDate`, paginando além do limite padrão de 1000 linhas. */
async function fetchAllEntriesUpTo(
  supabase: Awaited<ReturnType<typeof createClient>>,
  toDate: string,
  employeeId?: string,
): Promise<TimeBankEntryInput[]> {
  const results: TimeBankEntryInput[] = [];
  let offset = 0;

  while (true) {
    let query = supabase
      .from("time_entries")
      .select("employee_id, entry_date, minutes, status")
      .neq("status", "rejeitado")
      .gte("entry_date", MIN_START_DATE)
      .lte("entry_date", toDate)
      .order("entry_date", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (employeeId) {
      query = query.eq("employee_id", employeeId);
    }

    const { data, error } = await query;
    if (error || !data || data.length === 0) break;

    for (const row of data) {
      results.push({
        employee_id: row.employee_id,
        entry_date: row.entry_date,
        minutes: Number(row.minutes) || 0,
        status: row.status,
      });
    }

    if (data.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return results;
}

/** Busca ajustes do banco de horas com fallback seguro caso a tabela ainda não tenha sido migrada. */
async function fetchAdjustmentsSafely(
  supabase: Awaited<ReturnType<typeof createClient>>,
  toFirstDay: string,
  employeeId?: string,
): Promise<{ adjustments: TimeBankAdjustmentRecord[]; tableReady: boolean }> {
  try {
    let query = supabase
      .from("time_bank_adjustments")
      .select("id, employee_id, reference_month, minutes, kind, notes, created_at, created_by")
      .gte("reference_month", MIN_START_DATE)
      .lte("reference_month", toFirstDay)
      .order("reference_month", { ascending: true })
      .order("created_at", { ascending: true });

    if (employeeId) {
      query = query.eq("employee_id", employeeId);
    }

    const { data, error } = await query;
    if (error) {
      // Tabela ainda não existe no banco (42P01 / PGRST205)
      if (
        error.code === "42P01" ||
        error.code === "PGRST205" ||
        error.message?.toLowerCase().includes("time_bank_adjustments")
      ) {
        return { adjustments: [], tableReady: false };
      }
      return { adjustments: [], tableReady: true };
    }

    const rows = data ?? [];
    const creatorIds = [...new Set(rows.map((r) => r.created_by).filter((id): id is string => Boolean(id)))];
    const creatorNameMap = new Map<string, string>();
    if (creatorIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", creatorIds);
      for (const p of profiles ?? []) {
        creatorNameMap.set(p.id, p.full_name);
      }
    }

    const adjustments: TimeBankAdjustmentRecord[] = rows.map((r) => ({
      id: r.id,
      employee_id: r.employee_id,
      reference_month: r.reference_month,
      minutes: Number(r.minutes) || 0,
      kind: r.kind as TimeBankAdjustmentKind,
      notes: r.notes,
      created_at: r.created_at,
      created_by_name: r.created_by ? creatorNameMap.get(r.created_by) ?? null : null,
    }));

    return { adjustments, tableReady: true };
  } catch {
    return { adjustments: [], tableReady: false };
  }
}

function isMissingScheduleColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = error.message?.toLowerCase() ?? "";
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    msg.includes("work_days") ||
    msg.includes("daily_hours")
  );
}

/** Busca colaboradores com escala semanal (com fallback seguro caso a migração ainda não tenha sido aplicada). */
async function fetchEmployeesForTimeBank(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<TimeBankEmployeeInput[]> {
  const { data, error } = await supabase
    .from("employees")
    .select("id, full_name, job_title, active, monthly_hours, work_days, daily_hours")
    .order("full_name");

  if (!error && data) {
    return data.map((e) => ({
      id: e.id,
      full_name: e.full_name,
      job_title: e.job_title,
      active: e.active,
      monthly_hours: e.monthly_hours === null ? null : Number(e.monthly_hours),
      work_days: Array.isArray(e.work_days) ? e.work_days.map(Number) : null,
      daily_hours: e.daily_hours === null || e.daily_hours === undefined ? null : Number(e.daily_hours),
    }));
  }

  if (isMissingScheduleColumnError(error)) {
    const { data: fallback } = await supabase
      .from("employees")
      .select("id, full_name, job_title, active, monthly_hours")
      .order("full_name");

    return (fallback ?? []).map((e) => ({
      id: e.id,
      full_name: e.full_name,
      job_title: e.job_title,
      active: e.active,
      monthly_hours: e.monthly_hours === null ? null : Number(e.monthly_hours),
      work_days: null,
      daily_hours: null,
    }));
  }

  return [];
}

/** Busca escala semanal de um único colaborador (com fallback seguro). */
async function fetchSingleEmployeeSchedule(
  supabase: Awaited<ReturnType<typeof createClient>>,
  employeeId: string,
): Promise<{ work_days: number[] | null; daily_hours: number | null }> {
  const { data, error } = await supabase
    .from("employees")
    .select("work_days, daily_hours")
    .eq("id", employeeId)
    .maybeSingle();

  if (error || !data) {
    return { work_days: null, daily_hours: null };
  }

  return {
    work_days: Array.isArray(data.work_days) ? data.work_days.map(Number) : null,
    daily_hours: data.daily_hours === null || data.daily_hours === undefined ? null : Number(data.daily_hours),
  };
}

export async function getTeamTimeBankReport(requestedMonth?: string): Promise<TeamTimeBankReport> {
  const { tenant } = await requireRole(["admin", "gestor"]);
  const today = todayISO();
  const rawMonth = isValidYearMonth(requestedMonth) ? requestedMonth : today.slice(0, 7);
  const selectedMonth = rawMonth < TIME_BANK_MIN_START_MONTH ? TIME_BANK_MIN_START_MONTH : rawMonth;
  const cutoffDate = yearMonthToLastDay(selectedMonth);
  const cutoffMonthFirstDay = `${selectedMonth}-01`;

  const supabase = await createClient();

  const [employees, entries, { data: leavesData }, { adjustments, tableReady }] = await Promise.all([
    fetchEmployeesForTimeBank(supabase),
    fetchAllEntriesUpTo(supabase, cutoffDate),
    supabase
      .from("employee_leaves")
      .select("employee_id, start_date, end_date, type")
      .lte("start_date", cutoffDate)
      .gte("end_date", MIN_START_DATE),
    fetchAdjustmentsSafely(supabase, cutoffMonthFirstDay),
  ]);

  const leaves: TimeBankLeaveInput[] = (leavesData ?? []).map((l) => ({
    employee_id: l.employee_id,
    start_date: l.start_date,
    end_date: l.end_date,
    type: l.type,
  }));

  return buildTeamTimeBank({
    employees,
    tenantDefaultMonthlyHours: Number(tenant.monthly_hours) || 168,
    entries,
    leaves,
    adjustments,
    selectedMonth,
    today,
    adjustmentsTableReady: tableReady,
  });
}

export async function getMyTimeBankSummary(
  requestedMonth?: string,
): Promise<{ summary: EmployeeTimeBankSummary; adjustmentsTableReady: boolean } | null> {
  const { tenant, employeeId, employeeMonthlyHours, profile } = await requireContext();
  if (!employeeId) return null;

  const today = todayISO();
  const rawMonth = isValidYearMonth(requestedMonth) ? requestedMonth : today.slice(0, 7);
  const selectedMonth = rawMonth < TIME_BANK_MIN_START_MONTH ? TIME_BANK_MIN_START_MONTH : rawMonth;
  const cutoffDate = yearMonthToLastDay(selectedMonth);
  const cutoffMonthFirstDay = `${selectedMonth}-01`;

  const supabase = await createClient();

  const [entries, { data: leavesData }, { adjustments, tableReady }, schedule] = await Promise.all([
    fetchAllEntriesUpTo(supabase, cutoffDate, employeeId),
    supabase
      .from("employee_leaves")
      .select("employee_id, start_date, end_date, type")
      .eq("employee_id", employeeId)
      .lte("start_date", cutoffDate)
      .gte("end_date", MIN_START_DATE),
    fetchAdjustmentsSafely(supabase, cutoffMonthFirstDay, employeeId),
    fetchSingleEmployeeSchedule(supabase, employeeId),
  ]);

  const leaves: TimeBankLeaveInput[] = (leavesData ?? []).map((l) => ({
    employee_id: l.employee_id,
    start_date: l.start_date,
    end_date: l.end_date,
    type: l.type,
  }));

  const summary = buildEmployeeTimeBank({
    employee: {
      id: employeeId,
      full_name: profile.full_name,
      job_title: null,
      active: true,
      monthly_hours: employeeMonthlyHours,
      work_days: schedule.work_days,
      daily_hours: schedule.daily_hours,
    },
    tenantDefaultMonthlyHours: Number(tenant.monthly_hours) || 168,
    entries,
    leaves,
    adjustments,
    selectedMonth,
    today,
  });

  return { summary, adjustmentsTableReady: tableReady };
}
