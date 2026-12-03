"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeCheckbox, NativeSelect } from "@/components/native-select";
import { DeleteButton } from "@/components/delete-button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/page-header";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { initialActionState, type ActionState } from "@/lib/actions";
import { cn } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";
import { createActivityAction, deleteActivityAction, updateActivityAction } from "./actions";

export type AreaOption = Pick<Tables<"areas">, "id" | "name" | "active">;
export type ClientOption = {
  id: string;
  name: string;
  active: boolean;
};
export type ClientAreaOption = {
  clientId: string;
  areaId: string;
};

type ActivityWithUsage = Tables<"activities"> & { time_entries: { count: number }[] };

function AreaOptions({ areas, selected }: { areas: AreaOption[]; selected?: string }) {
  return (
    <>
      {areas
        .filter((area) => area.active || area.id === selected)
        .map((area) => (
          <option key={area.id} value={area.id}>
            {area.name}
            {area.active ? "" : " (inativa)"}
          </option>
        ))}
    </>
  );
}

function ClientOptions({ clients, selected }: { clients: ClientOption[]; selected?: string | null }) {
  return (
    <>
      <option value="">Geral (sem cliente)</option>
      {clients
        .filter((c) => c.active || c.id === selected)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.active ? "" : " (inativo)"}
          </option>
        ))}
    </>
  );
}

export function ActivityForm({
  areas,
  clients,
  clientAreas,
  canManage = true,
}: {
  areas: AreaOption[];
  clients: ClientOption[];
  clientAreas: ClientAreaOption[];
  canManage?: boolean;
}) {
  const [state, setState] = useState<ActionState>(initialActionState);
  const [isPending, startTransition] = useTransition();
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [activityName, setActivityName] = useState<string>("");

  // Áreas disponíveis para o cliente selecionado
  const availableAreas = useMemo(() => {
    if (!selectedClientId) return areas;
    const directAreaIds = clientAreas.filter((ca) => ca.clientId === selectedClientId).map((ca) => ca.areaId);
    if (directAreaIds.length > 0) {
      const filtered = areas.filter((a) => directAreaIds.includes(a.id));
      if (filtered.length > 0) return filtered;
    }
    return areas;
  }, [selectedClientId, clientAreas, areas]);

  const defaultArea = availableAreas.find((a) => a.active)?.id ?? availableAreas[0]?.id;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await createActivityAction(state, formData);
      setState(result);
      if (result.success) {
        setActivityName("");
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <FormAlert state={state} />
      <div
        className={
          canManage
            ? "grid gap-4 sm:grid-cols-[1.5fr_1.5fr_2fr_auto_auto] sm:items-end"
            : "grid gap-4 sm:grid-cols-[1.5fr_1.5fr_2fr_auto] sm:items-end"
        }
      >
        <Field label="Cliente" htmlFor="clientId" errors={state.fieldErrors?.clientId}>
          <NativeSelect
            id="clientId"
            name="clientId"
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
          >
            <ClientOptions clients={clients} />
          </NativeSelect>
        </Field>

        <Field label="Área de consultoria" htmlFor="areaId" errors={state.fieldErrors?.areaId}>
          <NativeSelect id="areaId" name="areaId" defaultValue={defaultArea} required key={selectedClientId}>
            <AreaOptions areas={availableAreas} />
          </NativeSelect>
        </Field>

        <Field label="Nome da atividade" htmlFor="name" errors={state.fieldErrors?.name}>
          <Input
            id="name"
            name="name"
            value={activityName}
            onChange={(e) => setActivityName(e.target.value)}
            required
            placeholder="Ex.: BPO Financeiro"
          />
        </Field>

        {canManage ? (
          <label className="flex items-center gap-2 pb-2 text-sm whitespace-nowrap">
            <NativeCheckbox name="billable" defaultChecked />
            Faturável
          </label>
        ) : (
          <input type="hidden" name="billable" value="on" />
        )}
        <SubmitButton pending={isPending}>Adicionar</SubmitButton>
      </div>
    </form>
  );
}

function ActivityRow({
  activity,
  areas,
  clients,
}: {
  activity: ActivityWithUsage;
  areas: AreaOption[];
  clients: ClientOption[];
}) {
  const [state, formAction] = useActionState(updateActivityAction, initialActionState);

  return (
    <TableRow>
      <TableCell colSpan={7} className="p-0">
        <form
          action={formAction}
          className="grid items-center gap-3 px-3 py-2 sm:grid-cols-[2fr_1.5fr_1.5fr_auto_auto_auto_auto]"
        >
          <input type="hidden" name="id" value={activity.id} />
          <Input name="name" defaultValue={activity.name} aria-label="Nome da atividade" required />

          <NativeSelect name="clientId" defaultValue={activity.client_id ?? ""} aria-label="Cliente">
            <ClientOptions clients={clients} selected={activity.client_id} />
          </NativeSelect>

          <NativeSelect name="areaId" defaultValue={activity.area_id} aria-label="Área" required>
            <AreaOptions areas={areas} selected={activity.area_id} />
          </NativeSelect>

          <label className="flex items-center gap-2 text-sm whitespace-nowrap">
            <NativeCheckbox name="billable" defaultChecked={activity.billable} />
            Faturável
          </label>
          <label className="flex items-center gap-2 text-sm whitespace-nowrap">
            <NativeCheckbox name="active" defaultChecked={activity.active} />
            Ativa
          </label>
          <SubmitButton size="sm" variant="outline">
            Salvar
          </SubmitButton>
          <DeleteButton
            action={deleteActivityAction}
            hiddenFields={{ id: activity.id }}
            title="Excluir atividade"
            description={`Tem certeza que deseja excluir a atividade "${activity.name}"? Se houver histórico de apontamentos, ela será desativada para preservar os relatórios.`}
          />
          {state.error || state.success ? (
            <div className="sm:col-span-7">
              <FormAlert state={state} />
            </div>
          ) : null}
        </form>
      </TableCell>
    </TableRow>
  );
}

export function ActivitiesTable({
  activities,
  areas,
  clients,
  canManage = true,
}: {
  activities: ActivityWithUsage[];
  areas: AreaOption[];
  clients: ClientOption[];
  canManage?: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"active" | "inactive">("active");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [areaFilter, setAreaFilter] = useState<string>("all");

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const areaMap = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);

  const { activeCount, inactiveCount } = useMemo(() => {
    let active = 0;
    let inactive = 0;
    for (const act of activities) {
      if (act.active === false) inactive++;
      else active++;
    }
    return { activeCount: active, inactiveCount: inactive };
  }, [activities]);

  const filteredActivities = useMemo(() => {
    return activities.filter((act) => {
      if (statusFilter === "active" && act.active === false) return false;
      if (statusFilter === "inactive" && act.active !== false) return false;
      if (clientFilter === "general" && act.client_id !== null) return false;
      if (clientFilter !== "all" && clientFilter !== "general" && act.client_id !== clientFilter) return false;
      if (areaFilter !== "all" && act.area_id !== areaFilter) return false;
      return true;
    });
  }, [activities, statusFilter, clientFilter, areaFilter]);

  return (
    <>
      <CardHeader
        className="flex flex-row items-center justify-between gap-3 cursor-pointer select-none"
        onClick={() => setIsExpanded((prev) => !prev)}
      >
        <div className="flex items-center gap-2">
          <CardTitle>Atividades cadastradas</CardTitle>
          <Badge variant="secondary" className="tabular-nums text-xs">
            {activities.length} {activities.length === 1 ? "atividade" : "atividades"}
          </Badge>
        </div>

        <span
          aria-label={isExpanded ? "Ocultar atividades" : "Expandir atividades"}
          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors shrink-0"
        >
          {isExpanded ? <ChevronUpIcon className="size-4" /> : <ChevronDownIcon className="size-4" />}
        </span>
      </CardHeader>

      {isExpanded ? (
        <CardContent>
          {!activities.length ? (
            <EmptyState>Nenhuma atividade cadastrada ainda.</EmptyState>
          ) : (
            <div className="space-y-4">
              {/* Filtros rápidos */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-muted/60 rounded-lg border border-border/50 text-xs">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("active")}
                    className={cn(
                      "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
                      statusFilter === "active"
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>Ativas</span>
                    <span
                      className={cn(
                        "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                        statusFilter === "active"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {activeCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("inactive")}
                    className={cn(
                      "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
                      statusFilter === "inactive"
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>Inativas</span>
                    <span
                      className={cn(
                        "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                        statusFilter === "inactive"
                          ? "bg-muted-foreground/20 text-foreground"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {inactiveCount}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Filtrar por Cliente:</span>
                  <NativeSelect value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="w-auto h-8 text-xs">
                    <option value="all">Todos os clientes</option>
                    <option value="general">Gerais (sem cliente)</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Filtrar por Área:</span>
                  <NativeSelect value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} className="w-auto h-8 text-xs">
                    <option value="all">Todas as áreas</option>
                    {areas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>

                <span className="text-xs text-muted-foreground ml-auto">
                  {filteredActivities.length} de {activities.length} atividade(s)
                </span>
              </div>

              <Table>
                <TableHeader>
                  {canManage ? (
                    <TableRow>
                      <TableHead colSpan={7}>Atividades</TableHead>
                    </TableRow>
                  ) : (
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Área</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  )}
                </TableHeader>
                <TableBody>
                  {filteredActivities.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={canManage ? 7 : 4} className="text-center py-6 text-sm text-muted-foreground">
                        Nenhuma atividade encontrada com os filtros selecionados.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredActivities.map((activity) =>
                      canManage ? (
                        <ActivityRow key={activity.id} activity={activity} areas={areas} clients={clients} />
                      ) : (
                        <TableRow key={activity.id}>
                          <TableCell className="font-medium">{activity.name}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {activity.client_id ? clientMap.get(activity.client_id) ?? "Cliente" : "Geral"}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {areaMap.get(activity.area_id) ?? "Área"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={activity.active ? "outline" : "secondary"}>
                              {activity.active ? "Ativa" : "Inativa"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    )
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      ) : null}
    </>
  );
}
