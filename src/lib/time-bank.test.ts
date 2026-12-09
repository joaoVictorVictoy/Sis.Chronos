import { describe, expect, it } from "vitest";
import {
  buildEmployeeTimeBank,
  buildTeamTimeBank,
  formatSignedMinutes,
  formatWorkDaysShort,
  parseDurationToMinutes,
  resolveDailyTargetHours,
  shiftYearMonth,
  type TimeBankAdjustmentRecord,
  type TimeBankEmployeeInput,
  type TimeBankEntryInput,
  type TimeBankLeaveInput,
} from "./time-bank";

const baseEmployee: TimeBankEmployeeInput = {
  id: "emp-1",
  full_name: "Ana Silva",
  job_title: "Consultora",
  active: true,
  monthly_hours: 168, // 8h/dia (168 / 21)
};

describe("time-bank helpers", () => {
  it("parses HH:MM, HhMM, decimal comma and dot durations", () => {
    expect(parseDurationToMinutes("08:00")).toBe(480);
    expect(parseDurationToMinutes("2:30")).toBe(150);
    expect(parseDurationToMinutes("1h45")).toBe(105);
    expect(parseDurationToMinutes("2,5")).toBe(150);
    expect(parseDurationToMinutes("2.5")).toBe(150);
    expect(parseDurationToMinutes("8")).toBe(480);
    expect(parseDurationToMinutes("0")).toBeNull();
    expect(parseDurationToMinutes("-2:00")).toBeNull();
    expect(parseDurationToMinutes("2:75")).toBeNull();
    expect(parseDurationToMinutes("")).toBeNull();
  });

  it("formats signed minutes cleanly", () => {
    expect(formatSignedMinutes(150)).toBe("+2h30");
    expect(formatSignedMinutes(-75)).toBe("-1h15");
    expect(formatSignedMinutes(0)).toBe("0h00");
  });

  it("shifts year-month across year boundaries", () => {
    expect(shiftYearMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftYearMonth("2026-12", 1)).toBe("2027-01");
  });

  it("formats weekday ranges and resolves proportional daily target", () => {
    expect(formatWorkDaysShort([1, 2, 3, 4, 5], "pt-BR")).toBe("Seg–Sex");
    expect(formatWorkDaysShort([1, 2, 3, 4], "pt-BR")).toBe("Seg–Qui");
    expect(formatWorkDaysShort([1, 2, 3, 4], "en-US")).toBe("Mon–Thu");
    expect(formatWorkDaysShort([1, 3, 5], "pt-BR")).toBe("Seg, Qua, Sex");
    // 126h/month (6h × 5 days) redistributed to 4 days/week = exactly 7.5h/day
    expect(resolveDailyTargetHours(126, [1, 2, 3, 4], null)).toBeCloseTo(7.5, 5);
    // Explicit daily_hours overrides monthly_hours proportion
    expect(resolveDailyTargetHours(120, [1, 2, 3, 4], 7.5)).toBe(7.5);
  });
});

describe("buildEmployeeTimeBank", () => {
  it("calculates current in-progress month up to today only, ignoring rejected entries", () => {
    // 2026-12-01 (Ter) .. 2026-12-04 (Sex) = 4 business days = 32h (1920 min)
    const entries: TimeBankEntryInput[] = [
      { employee_id: "emp-1", entry_date: "2026-12-01", minutes: 540, status: "aprovado" }, // 9h
      { employee_id: "emp-1", entry_date: "2026-12-02", minutes: 540, status: "aprovado" }, // 9h
      { employee_id: "emp-1", entry_date: "2026-12-03", minutes: 480, status: "pendente" }, // 8h
      { employee_id: "emp-1", entry_date: "2026-12-04", minutes: 480, status: "aprovado" }, // 8h
      { employee_id: "emp-1", entry_date: "2026-12-04", minutes: 600, status: "rejeitado" }, // ignored
    ];

    const res = buildEmployeeTimeBank({
      employee: baseEmployee,
      tenantDefaultMonthlyHours: 168,
      entries,
      leaves: [],
      adjustments: [],
      selectedMonth: "2026-12",
      today: "2026-12-04",
    });

    expect(res.currentMonth.workingBusinessDays).toBe(4);
    expect(res.currentMonth.expectedMinutes).toBe(1920);
    expect(res.currentMonth.workedMinutes).toBe(2040); // 34h
    expect(res.currentMonth.approvedMinutes).toBe(1560);
    expect(res.currentMonth.pendingMinutes).toBe(480);
    expect(res.currentMonth.rawBalanceMinutes).toBe(120); // +2h
    expect(res.currentMonth.accumulatedBalanceMinutes).toBe(120);
    expect(res.currentMonth.isCurrentMonth).toBe(true);
  });

  it("excuses ferias/atestado/recesso but deducts falta from time bank", () => {
    // 2026-12-01..2026-12-04 = 4 business days
    // 12-02 = atestado (excused -> expected -8h)
    // 12-03 = falta (NOT excused -> expected still includes 8h)
    const entries: TimeBankEntryInput[] = [
      { employee_id: "emp-1", entry_date: "2026-12-01", minutes: 480, status: "aprovado" },
      { employee_id: "emp-1", entry_date: "2026-12-04", minutes: 480, status: "aprovado" },
    ];
    const leaves: TimeBankLeaveInput[] = [
      { employee_id: "emp-1", start_date: "2026-12-02", end_date: "2026-12-02", type: "atestado" },
      { employee_id: "emp-1", start_date: "2026-12-03", end_date: "2026-12-03", type: "falta" },
    ];

    const res = buildEmployeeTimeBank({
      employee: baseEmployee,
      tenantDefaultMonthlyHours: 168,
      entries,
      leaves,
      adjustments: [],
      selectedMonth: "2026-12",
      today: "2026-12-04",
    });

    expect(res.currentMonth.excusedLeaveDays).toBe(1);
    expect(res.currentMonth.unexcusedAbsenceDays).toBe(1);
    expect(res.currentMonth.workingBusinessDays).toBe(3); // 12-01, 12-03 (falta), 12-04
    expect(res.currentMonth.expectedMinutes).toBe(1440); // 24h
    expect(res.currentMonth.workedMinutes).toBe(960); // 16h
    expect(res.currentMonth.rawBalanceMinutes).toBe(-480); // -8h due to falta
  });

  it("carries over accumulated balance across months and applies manual adjustments", () => {
    // Nov 2026 has 21 business days (168h = 10080 min)
    // Suppose employee logged 174h (+6h = +360 min) in Nov 2026
    // In Dec 2026 (up to Dec 4 = 4 business days = 32h = 1920 min), logs 30h (-2h = -120 min)
    // And manager registers -4h (-240 min) compensacao in Dec 2026 -> net accumulated = 0h
    const entries: TimeBankEntryInput[] = [
      { employee_id: "emp-1", entry_date: "2026-11-10", minutes: 10440, status: "aprovado" }, // 174h
      { employee_id: "emp-1", entry_date: "2026-12-01", minutes: 1800, status: "aprovado" }, // 30h
    ];
    const adjustments: TimeBankAdjustmentRecord[] = [
      {
        id: "adj-1",
        employee_id: "emp-1",
        reference_month: "2026-12-01",
        minutes: -240,
        kind: "compensacao",
        notes: "Meia folga compensada",
        created_at: "2026-12-04T10:00:00Z",
      },
    ];

    const res = buildEmployeeTimeBank({
      employee: baseEmployee,
      tenantDefaultMonthlyHours: 168,
      entries,
      leaves: [],
      adjustments,
      selectedMonth: "2026-12",
      today: "2026-12-04",
    });

    expect(res.history).toHaveLength(2);
    expect(res.history[0].month).toBe("2026-11");
    expect(res.history[0].accumulatedBalanceMinutes).toBe(360); // +6h

    expect(res.currentMonth.month).toBe("2026-12");
    expect(res.currentMonth.previousAccumulatedMinutes).toBe(360);
    expect(res.currentMonth.rawBalanceMinutes).toBe(-120); // -2h
    expect(res.currentMonth.adjustmentsMinutes).toBe(-240); // -4h
    expect(res.currentMonth.monthBalanceMinutes).toBe(-360); // -6h
    expect(res.currentMonth.accumulatedBalanceMinutes).toBe(0);
  });

  it("resets history start when a saldo_inicial adjustment is recorded", () => {
    const entries: TimeBankEntryInput[] = [
      // October month (would otherwise create huge debt)
      { employee_id: "emp-1", entry_date: "2026-10-15", minutes: 480, status: "aprovado" },
      // Dec 2026 (up to Dec 2 = 2 business days = 16h = 960 min)
      { employee_id: "emp-1", entry_date: "2026-12-01", minutes: 960, status: "aprovado" },
    ];
    const adjustments: TimeBankAdjustmentRecord[] = [
      {
        id: "adj-open",
        employee_id: "emp-1",
        reference_month: "2026-12-01",
        minutes: 300, // +5h opening balance
        kind: "saldo_inicial",
        notes: "Saldo migrado da planilha",
        created_at: "2026-12-01T08:00:00Z",
      },
    ];

    const res = buildEmployeeTimeBank({
      employee: baseEmployee,
      tenantDefaultMonthlyHours: 168,
      entries,
      leaves: [],
      adjustments,
      selectedMonth: "2026-12",
      today: "2026-12-02",
    });

    expect(res.history).toHaveLength(1);
    expect(res.history[0].month).toBe("2026-12");
    expect(res.currentMonth.previousAccumulatedMinutes).toBe(0);
    expect(res.currentMonth.rawBalanceMinutes).toBe(0);
    expect(res.currentMonth.accumulatedBalanceMinutes).toBe(300); // +5h
  });

  it("ignores entries and adjustments prior to October 2026 by default", () => {
    // 2026-10 has 22 business days (22 * 8h = 176h = 10560 min)
    const entries: TimeBankEntryInput[] = [
      { employee_id: "emp-1", entry_date: "2026-08-10", minutes: 480, status: "aprovado" }, // ignored
      { employee_id: "emp-1", entry_date: "2026-09-10", minutes: 480, status: "aprovado" }, // ignored
      { employee_id: "emp-1", entry_date: "2026-10-05", minutes: 10680, status: "aprovado" }, // +2h in Oct
    ];
    const adjustments: TimeBankAdjustmentRecord[] = [
      {
        id: "adj-old",
        employee_id: "emp-1",
        reference_month: "2026-09-01",
        minutes: -600, // ignored
        kind: "ajuste",
        notes: "Ajuste antigo",
        created_at: "2026-09-10T08:00:00Z",
      },
    ];

    const res = buildEmployeeTimeBank({
      employee: baseEmployee,
      tenantDefaultMonthlyHours: 168,
      entries,
      leaves: [],
      adjustments,
      selectedMonth: "2026-10",
      today: "2026-12-09",
    });

    expect(res.history).toHaveLength(1);
    expect(res.history[0].month).toBe("2026-10");
    expect(res.currentMonth.previousAccumulatedMinutes).toBe(0);
    expect(res.currentMonth.rawBalanceMinutes).toBe(120); // +2h
    expect(res.currentMonth.accumulatedBalanceMinutes).toBe(120);
  });

  it("supports custom 4-day schedule (Mon–Thu 7h30/day, Friday off & Friday overtime)", () => {
    const savio: TimeBankEmployeeInput = {
      id: "emp-savio",
      full_name: "Sávio",
      job_title: "Gestor",
      active: true,
      monthly_hours: 126,
      work_days: [1, 2, 3, 4], // Seg–Qui
      daily_hours: 7.5, // 7h30/dia
    };

    // 2026-12-01 (Ter), 12-02 (Qua), 12-03 (Qui) = 3 scheduled workdays; 12-04 (Sex) = day off
    // 12-07 (Seg) = atestado (excused -> 7h30), 12-08 (Ter), 12-09 (Qua) = 2 scheduled workdays
    // Total scheduled working days up to 2026-12-09 excluding atestado on 12-07 = 5 days × 450min = 2250min (37h30)
    // Plus Sávio worked 2h (120min) on Friday 12-04 -> 100% overtime credit!
    const entries: TimeBankEntryInput[] = [
      { employee_id: "emp-savio", entry_date: "2026-12-01", minutes: 450, status: "aprovado" }, // Ter 7h30
      { employee_id: "emp-savio", entry_date: "2026-12-02", minutes: 450, status: "aprovado" }, // Qua 7h30
      { employee_id: "emp-savio", entry_date: "2026-12-03", minutes: 450, status: "aprovado" }, // Qui 7h30
      { employee_id: "emp-savio", entry_date: "2026-12-04", minutes: 120, status: "aprovado" }, // Sex 2h extra!
      { employee_id: "emp-savio", entry_date: "2026-12-08", minutes: 450, status: "aprovado" }, // Ter 7h30
      { employee_id: "emp-savio", entry_date: "2026-12-09", minutes: 450, status: "aprovado" }, // Qua 7h30
    ];
    const leaves: TimeBankLeaveInput[] = [
      { employee_id: "emp-savio", start_date: "2026-12-07", end_date: "2026-12-07", type: "atestado" }, // Seg (excused)
      { employee_id: "emp-savio", start_date: "2026-12-04", end_date: "2026-12-04", type: "folga" }, // Sex (already off, ignored)
    ];

    const res = buildEmployeeTimeBank({
      employee: savio,
      tenantDefaultMonthlyHours: 168,
      entries,
      leaves,
      adjustments: [],
      selectedMonth: "2026-12",
      today: "2026-12-09",
    });

    expect(res.hasCustomSchedule).toBe(true);
    expect(res.workDays).toEqual([1, 2, 3, 4]);
    expect(res.dailyTargetHours).toBe(7.5);
    expect(res.currentMonth.excusedLeaveDays).toBe(1); // only Monday 12-07 counted
    expect(res.currentMonth.workingBusinessDays).toBe(5); // 12-01, 02, 03, 08, 09
    expect(res.currentMonth.expectedMinutes).toBe(2250); // 5 × 7h30 = 37h30
    expect(res.currentMonth.workedMinutes).toBe(2370); // 37h30 + 2h Friday
    expect(res.currentMonth.rawBalanceMinutes).toBe(120); // exact +2h00 overtime!
  });
});

describe("buildTeamTimeBank", () => {
  it("aggregates active team totals and excludes inactive employees from totals", () => {
    const employees: TimeBankEmployeeInput[] = [
      { id: "e1", full_name: "Ana", job_title: null, active: true, monthly_hours: 168 },
      { id: "e2", full_name: "Bruno", job_title: null, active: true, monthly_hours: 168 },
      { id: "e3", full_name: "Carlos (Inativo)", job_title: null, active: false, monthly_hours: 168 },
    ];
    // 2026-12-01 (1 business day = 480 min)
    const entries: TimeBankEntryInput[] = [
      { employee_id: "e1", entry_date: "2026-12-01", minutes: 600, status: "aprovado" }, // +2h
      { employee_id: "e2", entry_date: "2026-12-01", minutes: 420, status: "aprovado" }, // -1h
      { employee_id: "e3", entry_date: "2026-12-01", minutes: 0, status: "aprovado" }, // inactive
    ];

    const report = buildTeamTimeBank({
      employees,
      tenantDefaultMonthlyHours: 168,
      entries,
      leaves: [],
      adjustments: [],
      selectedMonth: "2026-12",
      today: "2026-12-01",
    });

    expect(report.totals.activeEmployeesCount).toBe(2);
    expect(report.totals.positiveCount).toBe(1);
    expect(report.totals.negativeCount).toBe(1);
    expect(report.totals.totalPositiveMinutes).toBe(120);
    expect(report.totals.totalNegativeMinutes).toBe(-60);
    expect(report.totals.totalAccumulatedMinutes).toBe(60);
  });
});
