"use client";

import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";
import { PencilIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeCheckbox, NativeSelect } from "@/components/native-select";
import { EmptyState } from "@/components/page-header";
import { CopyLink } from "@/components/copy-link";
import { DeleteButton } from "@/components/delete-button";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { initialActionState, type ActionState } from "@/lib/actions";
import { formatCurrency, formatDate, formatHours } from "@/lib/format";
import {
  WEEKDAY_ORDER,
  formatUnsignedMinutes,
  formatWorkDaysShort,
  normalizeWorkDays,
  parseDurationToMinutes,
  resolveDailyTargetHours,
} from "@/lib/time-bank";
import { cn } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";
import {
  deleteEmployeeCostAction,
  grantAccessAction,
  setEmployeeAreasAction,
  setEmployeeCostAction,
  updateEmployeeAction,
  updateEmployeeCostAction,
} from "../actions";
import { DeleteEmployeeButton } from "../delete-employee-button";

const DAY_PILLS_PT: Record<number, string> = {
  1: "Seg",
  2: "Ter",
  3: "Qua",
  4: "Qui",
  5: "Sex",
  6: "Sáb",
  0: "Dom",
};

const DAY_PILLS_EN: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  0: "Sun",
};

function formatDailyHoursInput(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(Number(hours)) || Number(hours) <= 0) return "";
  const totalMinutes = Math.round(Number(hours) * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

export function EmployeeDetailsForm({
  employee,
  defaultMonthlyHours,
}: {
  employee: Tables<"employees">;
  defaultMonthlyHours: number;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(updateEmployeeAction, initialActionState);

  const [monthlyHoursStr, setMonthlyHoursStr] = useState<string>(
    employee.monthly_hours === null ? "" : Number(employee.monthly_hours).toLocaleString("pt-BR"),
  );
  const [selectedWorkDays, setSelectedWorkDays] = useState<number[]>(() =>
    normalizeWorkDays(employee.work_days),
  );
  const [dailyHoursStr, setDailyHoursStr] = useState<string>(() =>
    formatDailyHoursInput(employee.daily_hours),
  );

  const toggleWorkDay = (day: number) => {
    setSelectedWorkDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length <= 1) return prev; // Mantém ao menos 1 dia selecionado
        return prev.filter((d) => d !== day);
      }
      return normalizeWorkDays([...prev, day]);
    });
  };

  const parsedMonthly = parsePtBrNumber(monthlyHoursStr);
  const effectiveMonthly = parsedMonthly > 0 ? parsedMonthly : defaultMonthlyHours;
  const parsedDailyMinutes = parseDurationToMinutes(dailyHoursStr);
  const explicitDailyHours = parsedDailyMinutes ? parsedDailyMinutes / 60 : null;
  const previewDailyHours = resolveDailyTargetHours(effectiveMonthly, selectedWorkDays, explicitDailyHours);
  const previewDailyMinutes = Math.round(previewDailyHours * 60);
  const previewWeeklyMinutes = previewDailyMinutes * selectedWorkDays.length;
  const autoDailyMinutes = Math.round(resolveDailyTargetHours(effectiveMonthly, selectedWorkDays, null) * 60);
  const dayLabels = isEn ? DAY_PILLS_EN : DAY_PILLS_PT;

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="id" value={employee.id} />
      <input type="hidden" name="workDays" value={selectedWorkDays.join(",")} />
      <FormAlert state={state} />
      <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
        <Field label={isEn ? "Name" : "Nome"} htmlFor="fullName" errors={state.fieldErrors?.fullName}>
          <Input id="fullName" name="fullName" defaultValue={employee.full_name} required />
        </Field>
        <Field label={isEn ? "Email" : "E-mail"} htmlFor="email" errors={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" defaultValue={employee.email ?? ""} />
        </Field>
        <Field label={isEn ? "Job title" : "Cargo"} htmlFor="jobTitle" errors={state.fieldErrors?.jobTitle}>
          <Input id="jobTitle" name="jobTitle" defaultValue={employee.job_title ?? ""} />
        </Field>
        <Field
          label={isEn ? "Available hours per month" : "Horas disponíveis no mês"}
          htmlFor="monthlyHours"
          hint={
            isEn
              ? `Blank uses company default (${defaultMonthlyHours.toLocaleString(locale)}h/mo ≈ ${(defaultMonthlyHours / 21).toFixed(1)}h/day).`
              : `Vazio usa o padrão da empresa (${defaultMonthlyHours.toLocaleString(locale)}h/mês ≈ ${(defaultMonthlyHours / 21).toFixed(1).replace(".", ",")}h/dia).`
          }
          errors={state.fieldErrors?.monthlyHours}
        >
          <Input
            id="monthlyHours"
            name="monthlyHours"
            inputMode="decimal"
            value={monthlyHoursStr}
            onChange={(e) => setMonthlyHoursStr(e.target.value)}
          />
        </Field>
      </div>

      {/* Escala semanal do Banco de Horas */}
      <div className="grid gap-3 rounded-lg border bg-muted/20 p-3.5">
        <div className="grid gap-0.5">
          <p className="text-sm font-medium text-foreground">
            {isEn ? "Weekly schedule (Time Bank)" : "Escala semanal (Banco de Horas)"}
          </p>
          <p className="text-xs text-muted-foreground">
            {isEn
              ? "Select the days worked per week. Unchecked days count as 0h expected (hours logged on them count as overtime)."
              : "Marque os dias trabalhados na semana. Dias desmarcados têm 0h esperadas (horas apontadas neles contam como extra)."}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label={isEn ? "Work days" : "Dias de trabalho"}>
          {WEEKDAY_ORDER.map((day) => {
            const active = selectedWorkDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleWorkDay(day)}
                aria-pressed={active}
                className={cn(
                  "h-8 min-w-11 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                    : "border-input bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {dayLabels[day]}
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <Field
            label={isEn ? "Daily target (optional)" : "Meta diária (opcional)"}
            htmlFor="dailyHours"
            hint={
              isEn
                ? `Blank = automatic (${formatUnsignedMinutes(autoDailyMinutes)}/day). Accepts 7:30 or 7.5.`
                : `Vazio = automático (${formatUnsignedMinutes(autoDailyMinutes)}/dia). Aceita 7:30 ou 7,5.`
            }
            errors={state.fieldErrors?.dailyHours}
          >
            <Input
              id="dailyHours"
              name="dailyHours"
              value={dailyHoursStr}
              onChange={(e) => setDailyHoursStr(e.target.value)}
              placeholder={formatDailyHoursInput(autoDailyMinutes / 60)}
            />
          </Field>

          <div className="rounded-md border bg-background/80 px-3 py-2 text-xs text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">
              {formatWorkDaysShort(selectedWorkDays, locale)}
            </span>{" "}
            ({selectedWorkDays.length} {isEn ? "d/wk" : "d/sem"}) ·{" "}
            <span className="font-medium text-foreground">
              {formatUnsignedMinutes(previewDailyMinutes)}
              {isEn ? "/day" : "/dia"}
            </span>{" "}
            · {formatUnsignedMinutes(previewWeeklyMinutes)}
            {isEn ? "/wk" : "/sem"}
          </div>
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <NativeCheckbox name="active" defaultChecked={employee.active} />
        {isEn ? "Active employee" : "Colaborador ativo"}
      </label>
      <div className="flex items-center justify-between gap-2 pt-2 border-t mt-1">
        <SubmitButton>{isEn ? "Save details" : "Salvar dados"}</SubmitButton>
        <DeleteEmployeeButton
          employeeId={employee.id}
          employeeName={employee.full_name}
          variant="outline"
          label={isEn ? "Delete" : "Excluir"}
          className="text-destructive hover:bg-destructive/10 border-destructive/30 hover:border-destructive/60 text-xs h-8 cursor-pointer"
        />
      </div>
    </form>
  );
}

export function EmployeeAreasForm({
  employeeId,
  areas,
  selected,
}: {
  employeeId: string;
  areas: Pick<Tables<"areas">, "id" | "name" | "active">[];
  selected: string[];
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(setEmployeeAreasAction, initialActionState);

  if (!areas.length) {
    return (
      <EmptyState>
        {isEn ? "Register practice areas to link them." : "Cadastre áreas de atuação para vincular."}
      </EmptyState>
    );
  }

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="employeeId" value={employeeId} />
      <FormAlert state={state} />
      <div className="grid gap-2 sm:grid-cols-2">
        {areas
          .filter((area) => area.active || selected.includes(area.id))
          .map((area) => (
            <label key={area.id} className="flex items-center gap-2 text-sm">
              <NativeCheckbox name="areaIds" value={area.id} defaultChecked={selected.includes(area.id)} />
              {area.name}
              {area.active ? "" : isEn ? " (inactive)" : " (inativa)"}
            </label>
          ))}
      </div>
      <div>
        <SubmitButton variant="outline">{isEn ? "Save areas" : "Salvar áreas"}</SubmitButton>
      </div>
    </form>
  );
}

function parsePtBrNumber(val: string): number {
  if (!val) return 0;
  const normalized = val.includes(",") ? val.replace(/\./g, "").replace(",", ".") : val;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

export function NewCostForm({
  employeeId,
  defaultMonthlyHours,
  today,
}: {
  employeeId: string;
  defaultMonthlyHours: number;
  today: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, setState] = useState<ActionState>(initialActionState);
  const [pending, startTransition] = useTransition();

  const isExactDailyDefault = defaultMonthlyHours > 0 && defaultMonthlyHours % 21 === 0;
  // Calcula jornada diária padrão (base: 21 dias úteis)
  const initialDailyHours = defaultMonthlyHours > 0 ? Number((defaultMonthlyHours / 21).toFixed(2)) : 8;

  const [salary, setSalary] = useState<string>("");
  const [chargesPercent, setChargesPercent] = useState<string>("");
  const [chargesAmount, setChargesAmount] = useState<string>("");
  const [benefits, setBenefits] = useState<string>("");
  const [dailyHours, setDailyHours] = useState<string>(
    initialDailyHours.toLocaleString("pt-BR", { maximumFractionDigits: 2 })
  );
  const [workingDays, setWorkingDays] = useState<string>("21");
  const [customMonthlyHours, setCustomMonthlyHours] = useState<string>(
    defaultMonthlyHours.toLocaleString("pt-BR")
  );
  const [mode, setMode] = useState<"diaria" | "mensal">(isExactDailyDefault ? "diaria" : "mensal");

  // Cálculos financeiros e de jornada
  const dailyNum = parsePtBrNumber(dailyHours);
  const daysNum = parsePtBrNumber(workingDays) || 21;
  const calculatedMonthly = mode === "diaria" ? dailyNum * daysNum : parsePtBrNumber(customMonthlyHours);

  const salaryNum = parsePtBrNumber(salary);
  const chargesPctNum = parsePtBrNumber(chargesPercent);
  const chargesValNum = parsePtBrNumber(chargesAmount);
  const benefitsNum = parsePtBrNumber(benefits);

  const chargesFromPct = (salaryNum * chargesPctNum) / 100;
  const totalMonthlyCost = salaryNum + chargesFromPct + chargesValNum + benefitsNum;
  const hourlyCost = calculatedMonthly > 0 ? totalMonthlyCost / calculatedMonthly : 0;
  const dailyCost = daysNum > 0 ? totalMonthlyCost / daysNum : 0;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await setEmployeeCostAction(state, formData);
      setState(result);
      if (result.success) {
        setSalary("");
        setChargesPercent("");
        setChargesAmount("");
        setBenefits("");
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border p-4">
      <input type="hidden" name="employeeId" value={employeeId} />
      <input
        type="hidden"
        name="monthlyHours"
        value={calculatedMonthly > 0 ? calculatedMonthly.toFixed(2).replace(".", ",") : "168"}
      />
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <Field label={isEn ? "Monthly salary" : "Salário mensal"} htmlFor="monthlySalary" errors={state.fieldErrors?.monthlySalary}>
          <Input
            id="monthlySalary"
            name="monthlySalary"
            inputMode="decimal"
            value={salary}
            onChange={(e) => setSalary(e.target.value)}
            placeholder="0,00"
            required
          />
        </Field>
        <Field label={isEn ? "Payroll taxes (%)" : "Encargos (%)"} htmlFor="chargesPercent" errors={state.fieldErrors?.chargesPercent}>
          <Input
            id="chargesPercent"
            name="chargesPercent"
            inputMode="decimal"
            value={chargesPercent}
            onChange={(e) => setChargesPercent(e.target.value)}
            placeholder="0"
          />
        </Field>
        <Field label={isEn ? "Payroll taxes (R$)" : "Encargos (R$)"} htmlFor="chargesAmount" errors={state.fieldErrors?.chargesAmount}>
          <Input
            id="chargesAmount"
            name="chargesAmount"
            inputMode="decimal"
            value={chargesAmount}
            onChange={(e) => setChargesAmount(e.target.value)}
            placeholder="0,00"
          />
        </Field>
        <Field label={isEn ? "Benefits (R$)" : "Benefícios (R$)"} htmlFor="benefits" errors={state.fieldErrors?.benefits}>
          <Input
            id="benefits"
            name="benefits"
            inputMode="decimal"
            value={benefits}
            onChange={(e) => setBenefits(e.target.value)}
            placeholder="0,00"
          />
        </Field>

        {mode === "diaria" ? (
          <>
            <Field
              label={isEn ? "Hours per day" : "Horas por dia"}
              htmlFor="costDailyHours"
              hint={
                isEn
                  ? `= ${calculatedMonthly.toLocaleString(locale, { maximumFractionDigits: 1 })}h / month`
                  : `= ${calculatedMonthly.toLocaleString(locale, { maximumFractionDigits: 1 })}h no mês`
              }
              errors={state.fieldErrors?.monthlyHours}
            >
              <Input
                id="costDailyHours"
                inputMode="decimal"
                value={dailyHours}
                onChange={(e) => setDailyHours(e.target.value)}
                placeholder="8"
                required
              />
            </Field>
            <Field
              label={isEn ? "Working days/mo" : "Dias úteis/mês"}
              htmlFor="costWorkingDays"
              hint={isEn ? "Default: 21 days" : "Padrão: 21 dias"}
            >
              <Input
                id="costWorkingDays"
                inputMode="decimal"
                value={workingDays}
                onChange={(e) => setWorkingDays(e.target.value)}
                placeholder="21"
                required
              />
            </Field>
          </>
        ) : (
          <Field
            label={isEn ? "Monthly hours" : "Horas no mês"}
            htmlFor="costMonthlyHours"
            hint={
              isEn
                ? `≈ ${(parsePtBrNumber(customMonthlyHours) / 21).toFixed(1)}h/day`
                : `≈ ${(parsePtBrNumber(customMonthlyHours) / 21).toFixed(1).replace(".", ",")}h/dia`
            }
            errors={state.fieldErrors?.monthlyHours}
          >
            <Input
              id="costMonthlyHours"
              inputMode="decimal"
              value={customMonthlyHours}
              onChange={(e) => setCustomMonthlyHours(e.target.value)}
              placeholder="168"
              required
            />
          </Field>
        )}

        <Field label={isEn ? "Effective from" : "Vigência a partir de"} htmlFor="validFrom" errors={state.fieldErrors?.validFrom}>
          <Input id="validFrom" name="validFrom" type="date" defaultValue={today} required />
        </Field>
      </div>

      {/* Prévia do cálculo em tempo real */}
      <div className="grid gap-3 rounded-md bg-muted/40 p-3 sm:grid-cols-4 sm:items-center text-sm border">
        <div>
          <span className="text-xs text-muted-foreground block">
            {isEn ? "Total monthly cost" : "Custo total mensal"}
          </span>
          <strong className="text-base text-foreground font-semibold">{formatCurrency(totalMonthlyCost, locale)}</strong>
        </div>
        <div>
          <span className="text-xs text-muted-foreground block">{isEn ? "Daily cost" : "Custo por dia"}</span>
          <strong className="text-base text-foreground font-semibold">{formatCurrency(dailyCost, locale)}</strong>
        </div>
        <div>
          <span className="text-xs text-muted-foreground block">{isEn ? "Hourly cost" : "Custo por hora"}</span>
          <strong className="text-base text-primary font-semibold">{formatCurrency(hourlyCost, locale)}</strong>
        </div>
        <div className="text-xs text-muted-foreground">
          {mode === "diaria" ? (
            isEn ? (
              <span>
                Formula: <strong>{dailyNum.toLocaleString(locale)}h/day</strong> ×{" "}
                <strong>{daysNum} days</strong> ={" "}
                <strong>{calculatedMonthly.toLocaleString(locale, { maximumFractionDigits: 1 })}h/mo</strong>
              </span>
            ) : (
              <span>
                Cálculo: <strong>{dailyNum.toLocaleString(locale)}h/dia</strong> ×{" "}
                <strong>{daysNum} dias</strong> ={" "}
                <strong>{calculatedMonthly.toLocaleString(locale, { maximumFractionDigits: 1 })}h/mês</strong>
              </span>
            )
          ) : isEn ? (
            <span>
              Schedule: <strong>{calculatedMonthly.toLocaleString(locale)}h / month</strong> (≈{" "}
              <strong>{(calculatedMonthly / 21).toFixed(1)}h/day</strong>)
            </span>
          ) : (
            <span>
              Jornada: <strong>{calculatedMonthly.toLocaleString(locale)}h no mês</strong> (≈{" "}
              <strong>{(calculatedMonthly / 21).toFixed(1).replace(".", ",")}h/dia</strong>)
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={pending}>{isEn ? "Record cost" : "Registrar custo"}</SubmitButton>
        <button
          type="button"
          onClick={() => setMode(mode === "diaria" ? "mensal" : "diaria")}
          className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {mode === "diaria"
            ? isEn
              ? "Prefer entering total monthly hours directly?"
              : "Prefere informar total de horas no mês diretamente?"
            : isEn
              ? "Calculate from daily hours (schedule)?"
              : "Calcular a partir de horas diárias (jornada)?"}
        </button>
      </div>
    </form>
  );
}

function formatCostFields(cost: Tables<"employee_costs">) {
  const monthlyHoursNum = Number(cost.monthly_hours);
  const isExactDaily = monthlyHoursNum > 0 && monthlyHoursNum % 21 === 0;
  return {
    validFrom: cost.valid_from,
    validTo: cost.valid_to ?? "",
    salary: Number(cost.monthly_salary).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    chargesPercent:
      Number(cost.charges_percent) > 0 ? Number(cost.charges_percent).toString().replace(".", ",") : "",
    chargesAmount:
      Number(cost.charges_amount) > 0
        ? Number(cost.charges_amount).toLocaleString("pt-BR", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        : "",
    benefits:
      Number(cost.benefits) > 0
        ? Number(cost.benefits).toLocaleString("pt-BR", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        : "",
    dailyHours: (monthlyHoursNum / 21).toLocaleString("pt-BR", { maximumFractionDigits: 2 }),
    workingDays: "21",
    customMonthlyHours: monthlyHoursNum.toLocaleString("pt-BR", { maximumFractionDigits: 2 }),
    mode: (isExactDaily ? "diaria" : "mensal") as "diaria" | "mensal",
  };
}

export function EditCostDialog({ cost }: { cost: Tables<"employee_costs"> }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const initial = formatCostFields(cost);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>(initialActionState);
  const [pending, startTransition] = useTransition();

  const [validFrom, setValidFrom] = useState(initial.validFrom);
  const [validTo, setValidTo] = useState(initial.validTo);
  const [salary, setSalary] = useState(initial.salary);
  const [chargesPercent, setChargesPercent] = useState(initial.chargesPercent);
  const [chargesAmount, setChargesAmount] = useState(initial.chargesAmount);
  const [benefits, setBenefits] = useState(initial.benefits);
  const [dailyHours, setDailyHours] = useState<string>(initial.dailyHours);
  const [workingDays, setWorkingDays] = useState<string>(initial.workingDays);
  const [customMonthlyHours, setCustomMonthlyHours] = useState<string>(initial.customMonthlyHours);
  const [mode, setMode] = useState<"diaria" | "mensal">(initial.mode);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      const reset = formatCostFields(cost);
      setState(initialActionState);
      setValidFrom(reset.validFrom);
      setValidTo(reset.validTo);
      setSalary(reset.salary);
      setChargesPercent(reset.chargesPercent);
      setChargesAmount(reset.chargesAmount);
      setBenefits(reset.benefits);
      setDailyHours(reset.dailyHours);
      setWorkingDays(reset.workingDays);
      setCustomMonthlyHours(reset.customMonthlyHours);
      setMode(reset.mode);
    }
  };

  const dailyNum = parsePtBrNumber(dailyHours);
  const daysNum = parsePtBrNumber(workingDays) || 21;
  const calculatedMonthly = mode === "diaria" ? dailyNum * daysNum : parsePtBrNumber(customMonthlyHours);

  const salaryNum = parsePtBrNumber(salary);
  const chargesPctNum = parsePtBrNumber(chargesPercent);
  const chargesValNum = parsePtBrNumber(chargesAmount);
  const benefitsNum = parsePtBrNumber(benefits);

  const chargesFromPct = (salaryNum * chargesPctNum) / 100;
  const totalMonthlyCost = salaryNum + chargesFromPct + chargesValNum + benefitsNum;
  const hourlyCost = calculatedMonthly > 0 ? totalMonthlyCost / calculatedMonthly : 0;
  const dailyCost = daysNum > 0 ? totalMonthlyCost / daysNum : 0;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateEmployeeCostAction(state, formData);
      setState(result);
      if (result.success) {
        setOpen(false);
        toast.success(result.success);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={isEn ? "Edit cost period" : "Editar vigência"}
            title={isEn ? "Edit cost period" : "Editar vigência"}
          >
            <PencilIcon className="size-4" />
          </Button>
        }
      />
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PencilIcon className="size-4 text-primary" />
            {isEn ? "Edit cost period" : "Editar vigência de custo"}
          </DialogTitle>
          <DialogDescription>
            {isEn
              ? "Adjust compensation amounts, schedule, or effective date range."
              : "Ajuste os valores, a jornada ou o período de vigência desta remuneração."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="grid gap-4 py-2">
          <input type="hidden" name="id" value={cost.id} />
          <input type="hidden" name="employeeId" value={cost.employee_id} />
          <input
            type="hidden"
            name="monthlyHours"
            value={calculatedMonthly > 0 ? calculatedMonthly.toFixed(2).replace(".", ",") : "168"}
          />
          <FormAlert state={state} />

          {/* Vigência */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={isEn ? "Effective from" : "Vigência a partir de"} htmlFor={`edit-validFrom-${cost.id}`} errors={state.fieldErrors?.validFrom}>
              <Input
                id={`edit-validFrom-${cost.id}`}
                name="validFrom"
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                required
              />
            </Field>
            <Field
              label={isEn ? "Effective until" : "Vigência até"}
              htmlFor={`edit-validTo-${cost.id}`}
              hint={cost.valid_to ? undefined : isEn ? "Blank = currently active" : "Em branco = atualmente vigente"}
              errors={state.fieldErrors?.validTo}
            >
              <Input
                id={`edit-validTo-${cost.id}`}
                name="validTo"
                type="date"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                placeholder={isEn ? "Active" : "Vigente"}
              />
            </Field>
          </div>

          {/* Valores Financeiros */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={isEn ? "Monthly salary (R$)" : "Salário mensal (R$)"} htmlFor={`edit-salary-${cost.id}`} errors={state.fieldErrors?.monthlySalary}>
              <Input
                id={`edit-salary-${cost.id}`}
                name="monthlySalary"
                inputMode="decimal"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
                placeholder="0,00"
                required
              />
            </Field>
            <Field label={isEn ? "Benefits (R$)" : "Benefícios (R$)"} htmlFor={`edit-benefits-${cost.id}`} errors={state.fieldErrors?.benefits}>
              <Input
                id={`edit-benefits-${cost.id}`}
                name="benefits"
                inputMode="decimal"
                value={benefits}
                onChange={(e) => setBenefits(e.target.value)}
                placeholder="0,00"
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={isEn ? "Payroll taxes (%)" : "Encargos (%)"} htmlFor={`edit-chargesPercent-${cost.id}`} errors={state.fieldErrors?.chargesPercent}>
              <Input
                id={`edit-chargesPercent-${cost.id}`}
                name="chargesPercent"
                inputMode="decimal"
                value={chargesPercent}
                onChange={(e) => setChargesPercent(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label={isEn ? "Payroll taxes (R$)" : "Encargos (R$)"} htmlFor={`edit-chargesAmount-${cost.id}`} errors={state.fieldErrors?.chargesAmount}>
              <Input
                id={`edit-chargesAmount-${cost.id}`}
                name="chargesAmount"
                inputMode="decimal"
                value={chargesAmount}
                onChange={(e) => setChargesAmount(e.target.value)}
                placeholder="0,00"
              />
            </Field>
          </div>

          {/* Jornada */}
          {mode === "diaria" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={isEn ? "Hours per day" : "Horas por dia"}
                htmlFor={`edit-costDailyHours-${cost.id}`}
                hint={
                  isEn
                    ? `= ${calculatedMonthly.toLocaleString(locale, { maximumFractionDigits: 1 })}h / month`
                    : `= ${calculatedMonthly.toLocaleString(locale, { maximumFractionDigits: 1 })}h no mês`
                }
                errors={state.fieldErrors?.monthlyHours}
              >
                <Input
                  id={`edit-costDailyHours-${cost.id}`}
                  inputMode="decimal"
                  value={dailyHours}
                  onChange={(e) => setDailyHours(e.target.value)}
                  placeholder="8"
                  required
                />
              </Field>
              <Field
                label={isEn ? "Working days/mo" : "Dias úteis/mês"}
                htmlFor={`edit-costWorkingDays-${cost.id}`}
                hint={isEn ? "Default: 21 days" : "Padrão: 21 dias"}
              >
                <Input
                  id={`edit-costWorkingDays-${cost.id}`}
                  inputMode="decimal"
                  value={workingDays}
                  onChange={(e) => setWorkingDays(e.target.value)}
                  placeholder="21"
                  required
                />
              </Field>
            </div>
          ) : (
            <Field
              label={isEn ? "Monthly hours" : "Horas no mês"}
              htmlFor={`edit-costMonthlyHours-${cost.id}`}
              hint={
                isEn
                  ? `≈ ${(parsePtBrNumber(customMonthlyHours) / 21).toFixed(1)}h/day`
                  : `≈ ${(parsePtBrNumber(customMonthlyHours) / 21).toFixed(1).replace(".", ",")}h/dia`
              }
              errors={state.fieldErrors?.monthlyHours}
            >
              <Input
                id={`edit-costMonthlyHours-${cost.id}`}
                inputMode="decimal"
                value={customMonthlyHours}
                onChange={(e) => setCustomMonthlyHours(e.target.value)}
                placeholder="168"
                required
              />
            </Field>
          )}

          <div>
            <button
              type="button"
              onClick={() => setMode(mode === "diaria" ? "mensal" : "diaria")}
              className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline cursor-pointer"
            >
              {mode === "diaria"
                ? isEn
                  ? "Prefer entering total monthly hours directly?"
                  : "Prefere informar total de horas no mês diretamente?"
                : isEn
                  ? "Calculate from daily hours (schedule)?"
                  : "Calcular a partir de horas diárias (jornada)?"}
            </button>
          </div>

          {/* Painel de Cálculo em Tempo Real */}
          <div className="grid gap-3 rounded-md bg-muted/40 p-3 sm:grid-cols-3 sm:items-center text-sm border">
            <div>
              <span className="text-xs text-muted-foreground block">
                {isEn ? "Total monthly cost" : "Custo total mensal"}
              </span>
              <strong className="text-base text-foreground font-semibold">{formatCurrency(totalMonthlyCost, locale)}</strong>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block">{isEn ? "Daily cost" : "Custo por dia"}</span>
              <strong className="text-base text-foreground font-semibold">{formatCurrency(dailyCost, locale)}</strong>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block">{isEn ? "Hourly cost" : "Custo por hora"}</span>
              <strong className="text-base text-primary font-semibold">{formatCurrency(hourlyCost, locale)}</strong>
            </div>
          </div>

          <DialogFooter className="mt-2">
            <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>
              {isEn ? "Cancel" : "Cancelar"}
            </DialogClose>
            <SubmitButton pending={pending}>{isEn ? "Save changes" : "Salvar alterações"}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CostHistory({
  costs,
  canDelete = false,
  canEdit = canDelete,
}: {
  costs: Tables<"employee_costs">[];
  canDelete?: boolean;
  canEdit?: boolean;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  if (!costs.length) {
    return (
      <EmptyState>
        {isEn
          ? "No cost recorded — profitability will not include these hours."
          : "Nenhum custo registrado — a rentabilidade não considerará estas horas."}
      </EmptyState>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{isEn ? "Effective period" : "Vigência"}</TableHead>
          <TableHead>{isEn ? "Salary" : "Salário"}</TableHead>
          <TableHead>{isEn ? "Payroll taxes" : "Encargos"}</TableHead>
          <TableHead>{isEn ? "Benefits" : "Benefícios"}</TableHead>
          <TableHead>{isEn ? "Schedule / Hours" : "Jornada / Horas"}</TableHead>
          <TableHead>{isEn ? "Hourly cost" : "Custo hora"}</TableHead>
          {canDelete || canEdit ? <TableHead className="w-20 text-right">{isEn ? "Actions" : "Ações"}</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {costs.map((cost) => (
          <TableRow key={cost.id}>
            <TableCell>
              {formatDate(cost.valid_from, locale)} —{" "}
              {cost.valid_to ? formatDate(cost.valid_to, locale) : isEn ? "active" : "vigente"}
            </TableCell>
            <TableCell>{formatCurrency(Number(cost.monthly_salary), locale)}</TableCell>
            <TableCell>
              {Number(cost.charges_percent) > 0 ? `${Number(cost.charges_percent).toLocaleString(locale)}%` : null}
              {Number(cost.charges_percent) > 0 && Number(cost.charges_amount) > 0 ? " + " : null}
              {Number(cost.charges_amount) > 0 ? formatCurrency(Number(cost.charges_amount), locale) : null}
              {Number(cost.charges_percent) === 0 && Number(cost.charges_amount) === 0 ? "—" : null}
            </TableCell>
            <TableCell>{formatCurrency(Number(cost.benefits), locale)}</TableCell>
            <TableCell>
              <span className="font-medium">
                {(Number(cost.monthly_hours) / 21).toLocaleString(locale, { maximumFractionDigits: 1 })}
                {isEn ? "h/day" : "h/dia"}
              </span>
              <span className="block text-xs text-muted-foreground">
                {formatHours(Number(cost.monthly_hours))} {isEn ? "/ month" : "no mês"}
              </span>
            </TableCell>
            <TableCell className="font-medium">{formatCurrency(Number(cost.hourly_cost), locale)}</TableCell>
            {canDelete || canEdit ? (
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1">
                  {canEdit ? <EditCostDialog cost={cost} /> : null}
                  {canDelete ? (
                    <DeleteButton
                      action={deleteEmployeeCostAction}
                      hiddenFields={{ id: cost.id, employeeId: cost.employee_id }}
                      title={isEn ? "Delete cost period" : "Excluir vigência de custo"}
                      description={
                        isEn
                          ? `Are you sure you want to delete this cost period (started on ${formatDate(cost.valid_from, locale)})?`
                          : `Tem certeza que deseja excluir esta vigência de custo (iniciada em ${formatDate(cost.valid_from, locale)})?`
                      }
                      label={isEn ? "Delete" : "Excluir"}
                    />
                  ) : null}
                </div>
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function GrantAccessForm({ employee }: { employee: Tables<"employees"> }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(grantAccessAction, initialActionState);

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="employeeId" value={employee.id} />
      <input type="hidden" name="fullName" value={employee.full_name} />
      <FormAlert state={state} />
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
        <Field label={isEn ? "Access email" : "E-mail de acesso"} htmlFor="accessEmail" errors={state.fieldErrors?.email}>
          <Input id="accessEmail" name="email" type="email" defaultValue={employee.email ?? ""} required />
        </Field>
        <Field label={isEn ? "Role" : "Perfil"} htmlFor="accessRole" errors={state.fieldErrors?.role}>
          <NativeSelect id="accessRole" name="role" defaultValue="colaborador">
            <option value="colaborador">{isEn ? "Employee" : "Colaborador"}</option>
            <option value="gestor">{isEn ? "Manager" : "Gestor"}</option>
            <option value="admin">{isEn ? "Administrator" : "Administrador"}</option>
          </NativeSelect>
        </Field>
        <SubmitButton>{isEn ? "Send invitation" : "Enviar convite"}</SubmitButton>
      </div>

      {state.link ? <CopyLink link={state.link} /> : null}
    </form>
  );
}
