"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useMemo, useState, useTransition } from "react";
import {
  AlertTriangleIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  ListIcon,
  LockIcon,
  PencilIcon,
  Trash2Icon,
  UserIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/page-header";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { useI18n } from "@/components/i18n-provider";
import { interpolate } from "@/lib/i18n";
import { NativeSelect } from "@/components/native-select";
import { cn } from "@/lib/utils";
import { initialActionState, type ActionState } from "@/lib/actions";
import { formatDate, formatHours } from "@/lib/format";
import { addDays, minutesToInput, WEEKDAY_LABELS } from "@/lib/time";
import type { AppRole, TimeEntryStatus } from "@/lib/database.types";
import { isManager } from "@/lib/auth/session.shared";
import type { LeaveRecord } from "../minhas-analises/leaves-dialog";
import type { ActivityOption, AreaOption, ClientAreaOption, ClientOption, ContractOption, EmployeeOption, TimeEntryWithEmployee } from "./page";
import {
  cancelTimeEntryDeletionAction,
  deleteTimeEntryAction,
  requestTimeEntryDeletionAction,
  reviewDeletionAction,
  updateTimeEntryAction,
} from "./actions";
import { CascadeSelectors } from "./entry-form";

const LEAVE_ICONS: Record<string, string> = {
  ferias: "🏖️",
  recesso: "🎉",
  folga: "☕",
  atestado: "🏥",
  falta: "❌",
  outro: "📋",
};

const LEAVE_LABELS: Record<string, string> = {
  ferias: "Férias",
  recesso: "Recesso",
  folga: "Folga",
  atestado: "Atestado",
  falta: "Falta",
  outro: "Ausência",
};

const STATUS_VARIANT: Record<TimeEntryStatus, "default" | "secondary" | "destructive"> = {
  pendente: "secondary",
  aprovado: "default",
  rejeitado: "destructive",
};

const STATUS_LABEL: Record<TimeEntryStatus, string> = {
  pendente: "Pendente",
  aprovado: "Aprovado",
  rejeitado: "Rejeitado",
};

function isEntryWithin24Hours(entryDate: string, endTime: string | null): boolean {
  try {
    const timeStr = endTime ? (endTime.length === 5 ? `${endTime}:00` : endTime) : "23:59:59";
    const hasOffset = /[zZ]|[+-]\d{2}:\d{2}$/.test(timeStr);
    const endDateTime = new Date(`${entryDate}T${timeStr}${hasOffset ? "" : "-03:00"}`);
    const timeMs = isNaN(endDateTime.getTime())
      ? new Date(`${entryDate}T23:59:59-03:00`).getTime()
      : endDateTime.getTime();
    return Date.now() <= timeMs + 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function EntryRow({
  entry,
  clients,
  areas,
  activities,
  contracts,
  clientAreas,
  locked,
  role,
  showEmployee,
}: {
  entry: TimeEntryWithEmployee;
  clients: ClientOption[];
  areas: AreaOption[];
  activities: ActivityOption[];
  contracts: ContractOption[];
  clientAreas: ClientAreaOption[];
  locked: boolean;
  role?: AppRole;
  showEmployee?: boolean;
}) {
  const { locale, dict } = useI18n();
  const isEn = locale === "en-US";
  const [editing, setEditing] = useState(false);
  const [requestingDeletion, setRequestingDeletion] = useState(false);

  const [state, setState] = useState<ActionState>(initialActionState);
  const [isEditPending, startEditTransition] = useTransition();
  const [deleteState, deleteAction] = useActionState(deleteTimeEntryAction, initialActionState);
  const [reqDelState, setReqDelState] = useState<ActionState>(initialActionState);
  const [isReqDelPending, startReqDelTransition] = useTransition();
  const [cancelDelState, cancelDelAction] = useActionState(cancelTimeEntryDeletionAction, initialActionState);
  const [reviewDelState, reviewDelAction] = useActionState(reviewDeletionAction, initialActionState);

  const contract = contracts.find((c) => c.id === entry.contract_id);
  const client = entry.client_id ? clients.find((c) => c.id === entry.client_id) : undefined;
  const activity = activities.find((a) => a.id === entry.activity_id);
  const isManagerUser = role ? isManager(role) : false;
  const canEdit = !locked;
  const isDeletionRequested = Boolean(entry.deletion_requested_at);

  const isWithin24h = isEntryWithin24Hours(entry.entry_date, entry.end_time);
  const canDeleteDirectly =
    isManagerUser ||
    (entry.reviewed_by === null && (entry.status === "pendente" || (entry.status === "aprovado" && isWithin24h)));

  const handleEditSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startEditTransition(async () => {
      const result = await updateTimeEntryAction(state, formData);
      setState(result);
      if (result.success) {
        setEditing(false);
      }
    });
  };

  const handleRequestDeletionSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startReqDelTransition(async () => {
      const result = await requestTimeEntryDeletionAction(reqDelState, formData);
      setReqDelState(result);
      if (result.success) {
        setRequestingDeletion(false);
      }
    });
  };

  if (editing) {
    return (
      <div className="grid gap-3 rounded-lg border bg-muted/20 p-3.5">
        <form onSubmit={handleEditSubmit} className="grid gap-3">
          <input type="hidden" name="id" value={entry.id} />
          <FormAlert state={state} />

          {!isManagerUser && (entry.status === "aprovado" || entry.status === "rejeitado" || !isWithin24h) && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
              {isEn ? (
                <>
                  <strong>Heads up:</strong> Since this entry is older than 24 hours or already approved, saving changes will set its status back to <strong>Pending</strong> for manager approval.
                </>
              ) : (
                <>
                  <strong>Atenção:</strong> Como este apontamento já passou do prazo de 24 horas ou já foi aprovado, ao salvar a alteração ele voltará para o status <strong>Pendente</strong> para nova aprovação do gestor.
                </>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Field label={dict.common.date} htmlFor={`date-${entry.id}`} errors={state.fieldErrors?.entryDate}>
              <Input id={`date-${entry.id}`} name="entryDate" type="date" defaultValue={entry.entry_date} required />
            </Field>
            <CascadeSelectors
              clients={clients}
              areas={areas}
              activities={activities}
              contracts={contracts}
              clientAreas={clientAreas}
              defaultContractId={entry.contract_id}
              defaultClientId={entry.client_id}
              defaultActivityId={entry.activity_id}
              showBillable={isManagerUser}
            />
            <Field label={dict.timeEntries.durationLabel} htmlFor={`duration-${entry.id}`} errors={state.fieldErrors?.duration}>
              <Input id={`duration-${entry.id}`} name="duration" defaultValue={minutesToInput(entry.minutes)} required />
            </Field>
          </div>
          <Field label={dict.common.description} htmlFor={`desc-${entry.id}`}>
            <Input id={`desc-${entry.id}`} name="description" defaultValue={entry.description ?? ""} />
          </Field>
          <div className="flex items-center gap-2">
            <SubmitButton size="sm" pending={isEditPending}>
              {isEn ? "Save changes" : "Salvar alteração"}
            </SubmitButton>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
              <XIcon />
              {dict.common.cancel}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  if (requestingDeletion) {
    return (
      <div className="grid gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3.5">
        <form onSubmit={handleRequestDeletionSubmit} className="grid gap-3">
          <input type="hidden" name="id" value={entry.id} />
          <FormAlert state={reqDelState} />
          <div>
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
              {isEn ? "Request deletion from manager / admin" : "Solicitar exclusão ao gestor / administrador"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isEn
                ? `This entry is older than 24 hours (${formatHours(entry.minutes / 60)} on ${formatDate(entry.entry_date, locale)}). Provide a reason so a manager or admin can review and approve deletion.`
                : `Este apontamento possui mais de 24 horas (${formatHours(entry.minutes / 60)} em ${formatDate(entry.entry_date, locale)}). Informe o motivo para que o gestor ou administrador possa avaliar e aprovar a exclusão.`}
            </p>
          </div>
          <Field
            label={isEn ? "Deletion reason" : "Motivo da exclusão"}
            htmlFor={`del-reason-${entry.id}`}
            errors={reqDelState.fieldErrors?.reason}
          >
            <Input
              id={`del-reason-${entry.id}`}
              name="reason"
              placeholder={
                isEn
                  ? "e.g., Logged by mistake / Duplicate hours under wrong contract"
                  : "Ex.: Lançado por engano / Horas duplicadas no contrato errado"
              }
              required
              minLength={3}
            />
          </Field>
          <div className="flex items-center gap-2">
            <SubmitButton size="sm" variant="destructive" pending={isReqDelPending}>
              {isEn ? "Send request to manager" : "Enviar solicitação ao gestor"}
            </SubmitButton>
            <Button type="button" variant="ghost" size="sm" onClick={() => setRequestingDeletion(false)}>
              <XIcon />
              {dict.common.cancel}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div
      className={`grid gap-2 rounded-lg border px-3 py-2 transition-colors ${
        isDeletionRequested ? "border-amber-500/40 bg-amber-500/[0.04]" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">
              {formatHours(entry.minutes / 60)}
              <span className="ml-2 font-normal">
                {contract ? `${contract.clientName} · ${contract.name}` : client ? client.name : dict.common.internal}
              </span>
            </p>
            {showEmployee && entry.employees?.full_name ? (
              <Badge variant="outline" className="gap-1 text-xs font-normal text-muted-foreground">
                <UserIcon className="size-3" />
                {entry.employees.full_name}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {activity?.name ?? dict.common.activity}
            {isManagerUser && !entry.billable ? ` · ${dict.common.nonBillable.toLowerCase()}` : ""}
            {entry.description ? ` · ${entry.description}` : ""}
            {entry.start_time && entry.end_time
              ? ` · ${entry.start_time.slice(0, 5)}–${entry.end_time.slice(0, 5)}`
              : ""}
          </p>
          {entry.status === "rejeitado" && entry.review_comment ? (
            <p className="text-xs text-destructive font-medium">
              {dict.timeEntries.rejectionReason} {entry.review_comment}
            </p>
          ) : null}
          {deleteState.error ? <p className="text-xs text-destructive">{deleteState.error}</p> : null}
          {cancelDelState.error ? <p className="text-xs text-destructive">{cancelDelState.error}</p> : null}
          {reviewDelState.error ? <p className="text-xs text-destructive">{reviewDelState.error}</p> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDeletionRequested ? (
            <Badge variant="destructive" className="border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300">
              {dict.timeEntries.deletionRequested}
            </Badge>
          ) : entry.status === "pendente" ? (
            <Badge
              variant="outline"
              className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 gap-1 font-medium"
            >
              <ClockIcon className="size-3 text-amber-500 animate-pulse shrink-0" />
              {dict.common.entryStatus.pendente}
            </Badge>
          ) : (
            <Badge variant={STATUS_VARIANT[entry.status]}>
              {dict.common.entryStatus[entry.status] ?? STATUS_LABEL[entry.status]}
            </Badge>
          )}

          {/* Quando HÁ solicitação de exclusão */}
          {isDeletionRequested ? (
            isManagerUser ? (
              <form action={reviewDelAction} className="flex items-center gap-1.5">
                <input type="hidden" name="ids" value={entry.id} />
                <Button
                  type="submit"
                  name="action"
                  value="aprovar"
                  size="xs"
                  variant="destructive"
                  title={isEn ? "Approve deletion (removes entry)" : "Aprovar exclusão (apaga o apontamento)"}
                >
                  {isEn ? "Approve deletion" : "Aprovar exclusão"}
                </Button>
                <Button
                  type="submit"
                  name="action"
                  value="rejeitar"
                  size="xs"
                  variant="outline"
                  title={isEn ? "Reject deletion (keeps entry)" : "Rejeitar exclusão (mantém o apontamento)"}
                >
                  {isEn ? "Reject deletion" : "Rejeitar exclusão"}
                </Button>
              </form>
            ) : (
              <form action={cancelDelAction}>
                <input type="hidden" name="id" value={entry.id} />
                <Button type="submit" variant="outline" size="xs" title={dict.timeEntries.cancelDeletion}>
                  {dict.timeEntries.cancelDeletion}
                </Button>
              </form>
            )
          ) : (
            /* Quando NÃO há solicitação de exclusão */
            <div className="flex items-center gap-0.5">
              {canEdit ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-label={dict.common.edit}
                  title={isEn ? "Edit time entry" : "Alterar dados deste apontamento"}
                  className="text-muted-foreground hover:text-foreground hover:bg-muted/80"
                >
                  <PencilIcon className="size-3.5" />
                </Button>
              ) : null}

              {!locked ? (
                canDeleteDirectly ? (
                  <form
                    action={deleteAction}
                    onSubmit={(e) => {
                      if (!confirm(isEn ? "Delete this time entry?" : "Deseja realmente apagar este apontamento?")) {
                        e.preventDefault();
                      }
                    }}
                  >
                    <input type="hidden" name="id" value={entry.id} />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      type="submit"
                      aria-label={dict.common.delete}
                      title={isEn ? "Delete time entry" : "Apagar apontamento diretamente"}
                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  </form>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    onClick={() => setRequestingDeletion(true)}
                    aria-label={dict.timeEntries.requestDeletion}
                    title={
                      isEn
                        ? "Older than 24 hours: request manager approval to delete"
                        : "Passou de 24 horas: solicitar aprovação do gestor para apagar"
                    }
                    className="text-muted-foreground hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10"
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                )
              ) : null}
            </div>
          )}
        </div>
      </div>

      {isDeletionRequested && entry.deletion_reason ? (
        <div className="flex items-start gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangleIcon className="mt-0.5 size-3 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong>{isEn ? "Deletion reason:" : "Justificativa da exclusão:"}</strong> {entry.deletion_reason}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function WeekEntries({
  weekStart,
  days,
  entries,
  clients,
  areas,
  activities,
  contracts,
  clientAreas,
  monthlyHours,
  lockedThrough,
  today,
  role,
  employees,
  selectedEmployeeId,
  currentEmployeeId,
  leaves,
}: {
  weekStart: string;
  days: string[];
  entries: TimeEntryWithEmployee[];
  clients: ClientOption[];
  areas: AreaOption[];
  activities: ActivityOption[];
  contracts: ContractOption[];
  clientAreas: ClientAreaOption[];
  monthlyHours: number;
  lockedThrough: string | null;
  today: string;
  role?: AppRole;
  employees?: EmployeeOption[];
  selectedEmployeeId?: string;
  currentEmployeeId?: string | null;
  leaves?: LeaveRecord[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, dict } = useI18n();
  const isEn = locale === "en-US";
  const te = dict.timeEntries;
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [weekViewMode, setWeekViewMode] = useState<"dias" | "colaboradores" | "empresas">("dias");
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});

  const isManagerUser = role ? isManager(role) : false;

  // Jornada diária esperada ≈ jornada mensal ÷ 21 dias úteis
  const dailyTarget = monthlyHours / 21;
  const isAllEmployees = isManagerUser && selectedEmployeeId === "todos";
  const activeEmployeesCount = employees && employees.length > 0 ? employees.length : 1;
  const effectiveDailyTarget = isAllEmployees ? dailyTarget * activeEmployeesCount : dailyTarget;

  // Mapeia afastamentos por dia na semana (férias, recesso, folga, atestado, falta, outro)
  const leavesMap = useMemo(() => {
    const map = new Map<string, { type: string; notes?: string | null }>();
    if (!leaves || leaves.length === 0) return map;
    for (const leave of leaves) {
      const type = leave.type || "ferias";
      const start = leave.start_date <= leave.end_date ? leave.start_date : leave.end_date;
      const end = leave.start_date <= leave.end_date ? leave.end_date : leave.start_date;
      for (let d = start; d <= end; d = addDays(d, 1)) {
        map.set(d, { type, notes: leave.notes });
      }
    }
    return map;
  }, [leaves]);

  // Contagem de dias úteis com afastamento na semana corrente (segunda a sexta = dias 0 a 4)
  const weekLeaveDaysCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < 5; i++) {
      if (leavesMap.has(days[i])) {
        count++;
      }
    }
    return count;
  }, [days, leavesMap]);

  // Horas de apontamento esperadas na semana ajustadas pelas horas diárias de qualquer afastamento
  const workingDaysInWeek = isAllEmployees ? 5 : Math.max(0, 5 - weekLeaveDaysCount);
  const expectedWeekHours = workingDaysInWeek * effectiveDailyTarget;
  const leaveWeekHours = weekLeaveDaysCount * effectiveDailyTarget;

  const totalMinutes = entries.reduce((sum, e) => sum + e.minutes, 0);
  const billableMinutes = entries.filter((e) => e.billable).reduce((sum, e) => sum + e.minutes, 0);

  const selectedEmployee =
    selectedEmployeeId && selectedEmployeeId !== "todos"
      ? employees?.find((e) => e.id === selectedEmployeeId)
      : null;

  const buildWeekHref = (targetWeek: string) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.set("semana", targetWeek);
    return `/apontamentos?${params.toString()}`;
  };

  const buildTodayHref = () => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.delete("semana");
    const qs = params.toString();
    return qs ? `/apontamentos?${qs}` : "/apontamentos";
  };

  const handleEmployeeChange = (val: string) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    if (val === "todos") {
      params.delete("colaborador");
    } else {
      params.set("colaborador", val);
    }
    router.push(`/apontamentos?${params.toString()}`);
  };

  const subtitleContext = selectedEmployee
    ? `por ${selectedEmployee.name}`
    : isManagerUser && selectedEmployeeId === "todos"
    ? "pela equipe"
    : "";

  const displayDays = selectedDay ? [selectedDay] : days;
  const dayFilteredEntries = selectedDay ? entries.filter((e) => e.entry_date === selectedDay) : entries;
  const dayFilteredMinutes = dayFilteredEntries.reduce((sum, e) => sum + e.minutes, 0);

  const contractClientMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of contracts) {
      map.set(c.id, c.clientName);
    }
    return map;
  }, [contracts]);

  const clientNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of clients) {
      map.set(c.id, c.name);
    }
    return map;
  }, [clients]);

  const byEmployeeWeek = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        totalMinutes: number;
        billableMinutes: number;
        entriesCount: number;
        daysMinutes: Record<string, number>;
      }
    >();
    for (const e of entries) {
      const empId = e.employee_id;
      const empName =
        e.employees?.full_name ??
        employees?.find((emp) => emp.id === empId)?.name ??
        "Colaborador";
      let item = map.get(empId);
      if (!item) {
        item = {
          id: empId,
          name: empName,
          totalMinutes: 0,
          billableMinutes: 0,
          entriesCount: 0,
          daysMinutes: {},
        };
        map.set(empId, item);
      }
      item.totalMinutes += e.minutes;
      if (e.billable) item.billableMinutes += e.minutes;
      item.entriesCount += 1;
      item.daysMinutes[e.entry_date] = (item.daysMinutes[e.entry_date] ?? 0) + e.minutes;
    }
    return Array.from(map.values()).sort((a, b) => b.totalMinutes - a.totalMinutes);
  }, [entries, employees]);

  const byCompanyWeek = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        totalMinutes: number;
        billableMinutes: number;
        entriesCount: number;
        daysMinutes: Record<string, number>;
      }
    >();
    for (const e of entries) {
      const companyName =
        (e.contract_id && contractClientMap.get(e.contract_id)) ||
        (e.client_id && clientNameMap.get(e.client_id)) ||
        "Interno";
      let item = map.get(companyName);
      if (!item) {
        item = {
          name: companyName,
          totalMinutes: 0,
          billableMinutes: 0,
          entriesCount: 0,
          daysMinutes: {},
        };
        map.set(companyName, item);
      }
      item.totalMinutes += e.minutes;
      if (e.billable) item.billableMinutes += e.minutes;
      item.entriesCount += 1;
      item.daysMinutes[e.entry_date] = (item.daysMinutes[e.entry_date] ?? 0) + e.minutes;
    }
    return Array.from(map.values()).sort((a, b) => b.totalMinutes - a.totalMinutes);
  }, [entries, contractClientMap, clientNameMap]);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-1">
          <CardTitle>{interpolate(te.weekOf, { date: formatDate(weekStart, locale) })}</CardTitle>
          <CardDescription>
            {isEn
              ? `${formatHours(totalMinutes / 60)} logged of ${formatHours(expectedWeekHours)} expected${subtitleContext ? ` ${subtitleContext}` : ""}`
              : `${formatHours(totalMinutes / 60)} apontadas de ${formatHours(expectedWeekHours)} esperadas${subtitleContext ? ` ${subtitleContext}` : ""}`}
            {isManagerUser
              ? ` · ${totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0}% ${dict.common.billable.toLowerCase()}`
              : ""}
            {leaveWeekHours > 0 && !isAllEmployees ? (
              <span className="block sm:inline sm:ml-1 text-emerald-600 dark:text-emerald-400 font-medium">
                · {weekLeaveDaysCount}{" "}
                {isEn
                  ? weekLeaveDaysCount === 1
                    ? "leave day"
                    : "leave days"
                  : weekLeaveDaysCount === 1
                    ? "afastamento"
                    : "afastamentos"}{" "}
                (-{formatHours(leaveWeekHours)})
              </span>
            ) : null}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {entries.length > 0 ? (
            <div className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setWeekViewMode("dias")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                  weekViewMode === "dias"
                    ? "bg-card text-foreground shadow-2xs font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <ListIcon className="size-3.5" />
                {isEn ? "Day" : "Dia"}
              </button>
              {isManagerUser ? (
                <button
                  type="button"
                  onClick={() => setWeekViewMode("colaboradores")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    weekViewMode === "colaboradores"
                      ? "bg-card text-foreground shadow-2xs font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <UsersIcon className="size-3.5" />
                  {dict.common.employee}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setWeekViewMode("empresas")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                  weekViewMode === "empresas"
                    ? "bg-card text-foreground shadow-2xs font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <BriefcaseIcon className="size-3.5" />
                {dict.common.client}
              </button>
            </div>
          ) : null}

          {isManagerUser && employees && employees.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <UsersIcon className="size-4 shrink-0 text-muted-foreground" />
              <NativeSelect
                value={selectedEmployeeId ?? "todos"}
                onChange={(e) => handleEmployeeChange(e.target.value)}
                className="h-8 text-xs font-medium"
                aria-label={dict.common.employee}
              >
                <option value="todos">{te.allEmployees}</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {emp.id === currentEmployeeId ? (isEn ? " (you)" : " (você)") : ""}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null}

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              nativeButton={false}
              render={<Link href={buildWeekHref(addDays(weekStart, -7))} />}
              aria-label={te.previousWeek}
            >
              <ChevronLeftIcon />
            </Button>
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href={buildTodayHref()} />}>
              {dict.common.today}
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              nativeButton={false}
              render={<Link href={buildWeekHref(addDays(weekStart, 7))} />}
              aria-label={te.nextWeek}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="grid gap-5">
        {/* 7 dias da semana com clique para selecionar dia */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
          {days.map((day, i) => {
            const weekdayLabels = isEn
              ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
              : WEEKDAY_LABELS;
            const dayEntries = entries.filter((e) => e.entry_date === day);
            const dayMinutes = dayEntries.reduce((sum, e) => sum + e.minutes, 0);
            const isWeekend = i >= 5;
            const dayLeave = !isWeekend ? leavesMap.get(day) : undefined;
            const targetForDay = dayLeave ? 0 : effectiveDailyTarget;
            const ratio = targetForDay > 0 ? Math.min(dayMinutes / 60 / targetForDay, 1) : (dayLeave ? 1 : 0);
            const isToday = day === today;
            const isLocked = lockedThrough !== null && day <= lockedThrough;
            const isSelected = selectedDay === day;

            const leaveLabel = dayLeave
              ? dict.common.leaveTypes[dayLeave.type] ?? LEAVE_LABELS[dayLeave.type] ?? (isEn ? "Leave" : "Ausência")
              : null;
            const leaveIcon = dayLeave ? LEAVE_ICONS[dayLeave.type] ?? "📋" : null;

            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(isSelected ? null : day)}
                aria-pressed={isSelected}
                className={cn(
                  "flex flex-col gap-1 rounded-lg border p-2 text-center transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring text-left sm:text-center",
                  isSelected
                    ? "border-primary bg-primary/10 ring-2 ring-primary/40 shadow-xs text-foreground font-semibold"
                    : dayLeave
                    ? "border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10"
                    : isToday
                    ? "border-primary/60 hover:bg-muted/40"
                    : isWeekend
                    ? "bg-muted/40 hover:bg-muted/70"
                    : "hover:bg-muted/40",
                )}
                title={
                  dayLeave
                    ? isEn
                      ? `${leaveIcon} ${leaveLabel} (${formatHours(effectiveDailyTarget)} daily hours excused)`
                      : `${leaveIcon} ${leaveLabel} (${formatHours(effectiveDailyTarget)} de horas diárias dispensadas)`
                    : isSelected
                    ? isEn
                      ? "Click to clear this day filter"
                      : "Clique para remover o filtro deste dia"
                    : `${isEn ? "Filter by" : "Filtrar por"} ${weekdayLabels[i]} ${day.slice(8, 10)}`
                }
              >
                <div className="flex items-center justify-between sm:justify-center gap-1">
                  <p className={cn("text-xs", isSelected ? "font-semibold text-primary" : "text-muted-foreground")}>
                    {weekdayLabels[i]} {day.slice(8, 10)}
                  </p>
                  {isSelected && (
                    <span className="inline-block size-1.5 rounded-full bg-primary" />
                  )}
                </div>
                {dayLeave ? (
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      {leaveIcon} {leaveLabel}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {dayMinutes ? `${formatHours(dayMinutes / 60)} extra` : isEn ? "excused" : "dispensado"}
                    </span>
                  </div>
                ) : (
                  <p className="text-sm font-medium tabular-nums">{dayMinutes ? formatHours(dayMinutes / 60) : "—"}</p>
                )}
                <div className="h-1 rounded-full bg-muted overflow-hidden">
                  <div
                    className={cn("h-1 rounded-full", dayLeave ? "bg-emerald-500" : "bg-primary")}
                    style={{ width: `${ratio * 100}%` }}
                  />
                </div>
                {isLocked ? <LockIcon className="mx-auto size-3 text-muted-foreground" /> : null}
              </button>
            );
          })}
        </div>

        {/* Indicador de filtro ativo por dia */}
        {selectedDay ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
            <div className="flex items-center gap-2">
              <CalendarIcon className="size-4 shrink-0 text-primary" />
              <span>
                {isEn ? "Filtering by" : "Filtrando por"} <strong>{formatDate(selectedDay, locale)}</strong>
                {leavesMap.has(selectedDay) && (
                  <span className="ml-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    · {LEAVE_ICONS[leavesMap.get(selectedDay)!.type]}{" "}
                    {dict.common.leaveTypes[leavesMap.get(selectedDay)!.type] ?? LEAVE_LABELS[leavesMap.get(selectedDay)!.type]}{" "}
                    ({isEn ? `${formatHours(effectiveDailyTarget)} daily target excused` : `jornada diária de ${formatHours(effectiveDailyTarget)} dispensada`})
                  </span>
                )}
                <span className="ml-1.5 text-xs text-muted-foreground">
                  ({dayFilteredEntries.length}{" "}
                  {isEn
                    ? dayFilteredEntries.length === 1
                      ? "entry"
                      : "entries"
                    : dayFilteredEntries.length === 1
                      ? "apontamento"
                      : "apontamentos"}{" "}
                  · {formatHours(dayFilteredMinutes / 60)})
                </span>
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setSelectedDay(null)}
              className="h-7 text-xs hover:bg-primary/10"
            >
              <XIcon className="mr-1 size-3" />
              {isEn ? "Show all days of the week" : "Ver todos os dias da semana"}
            </Button>
          </div>
        ) : null}

        {lockedThrough ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <LockIcon className="size-3" />
            {isEn
              ? `Period locked through ${formatDate(lockedThrough, locale)} — entries on these dates are blocked.`
              : `Período fechado até ${formatDate(lockedThrough, locale)} — lançamentos nessas datas estão bloqueados.`}
          </p>
        ) : null}

        {entries.length > 0 ? (
          <div className="flex items-center justify-end text-xs text-muted-foreground tabular-nums">
            {entries.length}{" "}
            {isEn
              ? entries.length === 1
                ? "entry this week"
                : "entries this week"
              : entries.length === 1
                ? "apontamento na semana"
                : "apontamentos na semana"}
          </div>
        ) : null}

        {weekViewMode === "colaboradores" && isManagerUser ? (
          byEmployeeWeek.length === 0 ? (
            <EmptyState>{te.noEntriesInWeek}</EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 px-3 text-left font-medium">{dict.common.employee}</th>
                    {days.map((d, i) => (
                      <th
                        key={d}
                        className={cn(
                          "py-2 px-2 text-right font-medium tabular-nums",
                          d === today && "text-primary font-semibold",
                        )}
                      >
                        {(isEn ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : WEEKDAY_LABELS)[i]} {d.slice(8, 10)}
                      </th>
                    ))}
                    <th className="py-2 px-3 text-right font-medium">{dict.common.billable}</th>
                    <th className="py-2 px-3 text-right font-semibold text-foreground">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {byEmployeeWeek.map((emp) => {
                    const billablePct =
                      emp.totalMinutes > 0 ? Math.round((emp.billableMinutes / emp.totalMinutes) * 100) : 0;
                    return (
                      <tr
                        key={emp.id}
                        onClick={() => handleEmployeeChange(emp.id)}
                        className="hover:bg-muted/30 cursor-pointer transition-colors"
                        title={`${isEn ? "Filter week by" : "Filtrar semana por"} ${emp.name}`}
                      >
                        <td className="py-2 px-3 font-medium text-foreground whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                              {emp.name.charAt(0).toUpperCase()}
                            </span>
                            <span>{emp.name}</span>
                          </div>
                        </td>
                        {days.map((d) => {
                          const mins = emp.daysMinutes[d] ?? 0;
                          return (
                            <td
                              key={d}
                              className={cn(
                                "py-2 px-2 text-right tabular-nums",
                                mins > 0 ? "text-foreground font-medium" : "text-muted-foreground/50",
                              )}
                            >
                              {mins > 0 ? formatHours(mins / 60) : "—"}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-right tabular-nums text-muted-foreground">
                          {billablePct}%
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold text-foreground">
                          {formatHours(emp.totalMinutes / 60)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : weekViewMode === "empresas" ? (
          byCompanyWeek.length === 0 ? (
            <EmptyState>{te.noEntriesInWeek}</EmptyState>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 px-3 text-left font-medium">{dict.common.client}</th>
                    {days.map((d, i) => (
                      <th
                        key={d}
                        className={cn(
                          "py-2 px-2 text-right font-medium tabular-nums",
                          d === today && "text-primary font-semibold",
                        )}
                      >
                        {(isEn ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : WEEKDAY_LABELS)[i]} {d.slice(8, 10)}
                      </th>
                    ))}
                    <th className="py-2 px-3 text-right font-medium">{isEn ? "Share %" : "Part. %"}</th>
                    <th className="py-2 px-3 text-right font-semibold text-foreground">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {byCompanyWeek.map((comp) => {
                    const sharePct =
                      totalMinutes > 0 ? ((comp.totalMinutes / totalMinutes) * 100).toFixed(1) : "0.0";
                    return (
                      <tr key={comp.name} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2 px-3 font-medium text-foreground whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                            <span>{comp.name === "Interno" ? dict.common.internal : comp.name}</span>
                          </div>
                        </td>
                        {days.map((d) => {
                          const mins = comp.daysMinutes[d] ?? 0;
                          return (
                            <td
                              key={d}
                              className={cn(
                                "py-2 px-2 text-right tabular-nums",
                                mins > 0 ? "text-foreground font-medium" : "text-muted-foreground/50",
                              )}
                            >
                              {mins > 0 ? formatHours(mins / 60) : "—"}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-right tabular-nums text-muted-foreground">
                          {sharePct}%
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold text-foreground">
                          {formatHours(comp.totalMinutes / 60)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
        <div className="grid gap-4">
          {displayDays.map((day) => {
            const dayEntries = entries.filter((e) => e.entry_date === day);
            if (!dayEntries.length) return null;
            const dayMinutes = dayEntries.reduce((sum, e) => sum + e.minutes, 0);
            const dayBillableMinutes = dayEntries.filter((e) => e.billable).reduce((sum, e) => sum + e.minutes, 0);
            const dayBillablePct = dayMinutes > 0 ? Math.round((dayBillableMinutes / dayMinutes) * 100) : 0;
            const isDayCollapsed = !!collapsedDays[day];

            return (
              <div key={day} className="grid gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedDays((prev) => ({ ...prev, [day]: !prev[day] }))
                  }
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 px-3 py-1.5 text-left hover:bg-muted/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    {isDayCollapsed ? (
                      <ChevronRightIcon className="size-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronDownIcon className="size-3.5 text-primary" />
                    )}
                    <span className="text-sm font-semibold">{formatDate(day, locale)}</span>
                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-normal">
                      {dayEntries.length}{" "}
                      {isEn
                        ? dayEntries.length === 1
                          ? "entry"
                          : "entries"
                        : dayEntries.length === 1
                          ? "apontamento"
                          : "apontamentos"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    {isManagerUser ? (
                      <span className="text-muted-foreground">
                        {dayBillablePct}% {dict.common.billable.toLowerCase()}
                      </span>
                    ) : null}
                    <span className="font-bold text-foreground">{formatHours(dayMinutes / 60)}</span>
                  </div>
                </button>
                {!isDayCollapsed &&
                  dayEntries.map((entry) => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      clients={clients}
                      areas={areas}
                      activities={activities}
                      contracts={contracts}
                      clientAreas={clientAreas}
                      locked={lockedThrough !== null && entry.entry_date <= lockedThrough}
                      role={role}
                      showEmployee={isManagerUser && selectedEmployeeId === "todos"}
                    />
                  ))}
              </div>
            );
          })}
          {selectedDay && dayFilteredEntries.length === 0 ? (
            <EmptyState>
              {isEn ? `No entries on ${formatDate(selectedDay, locale)}.` : `Nenhum apontamento em ${formatDate(selectedDay, locale)}.`}
            </EmptyState>
          ) : !selectedDay && entries.length === 0 ? (
            <EmptyState>{te.noEntriesInWeek}</EmptyState>
          ) : null}
        </div>
        )}
      </CardContent>
    </Card>
  );
}
