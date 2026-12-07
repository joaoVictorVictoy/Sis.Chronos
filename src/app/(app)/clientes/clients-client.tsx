"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeCheckbox, NativeSelect } from "@/components/native-select";
import { EmptyState } from "@/components/page-header";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DeleteButton } from "@/components/delete-button";
import { initialActionState } from "@/lib/actions";
import { formatCnpj } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Tables } from "@/lib/database.types";
import {
  createClientAction,
  deleteClientAction,
  setClientAreasAction,
  toggleClientActiveAction,
  updateClientAction,
} from "./actions";
import { createActivityAction, deleteActivityAction } from "@/app/(app)/cadastros/atividades/actions";
import { TerminateContractDialog } from "@/app/(app)/contratos/[id]/contract-termination";

export function NewClientForm() {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(createClientAction, initialActionState);

  return (
    <form action={formAction} className="grid gap-4">
      <FormAlert state={state} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={isEn ? "Legal name" : "Razão social"} htmlFor="legalName" errors={state.fieldErrors?.legalName}>
          <Input id="legalName" name="legalName" required />
        </Field>
        <Field label={isEn ? "Trade name" : "Nome fantasia"} htmlFor="tradeName" errors={state.fieldErrors?.tradeName}>
          <Input id="tradeName" name="tradeName" />
        </Field>
        <Field label={isEn ? "Tax ID (CNPJ)" : "CNPJ"} htmlFor="cnpj" errors={state.fieldErrors?.cnpj}>
          <Input id="cnpj" name="cnpj" placeholder="00.000.000/0000-00" />
        </Field>
      </div>
      <div>
        <SubmitButton>{isEn ? "Add client" : "Cadastrar cliente"}</SubmitButton>
      </div>
    </form>
  );
}

export function ClientDetailsForm({
  client,
  activeContracts = [],
  today = new Date().toISOString().slice(0, 10),
}: {
  client: Tables<"clients">;
  activeContracts?: Tables<"contracts">[];
  today?: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(updateClientAction, initialActionState);
  const [isActiveChecked, setIsActiveChecked] = useState(client.active);
  const [terminateDialogOpen, setTerminateDialogOpen] = useState(false);

  const primaryActiveContract = activeContracts[0];

  return (
    <>
      <form action={formAction} className="grid gap-4">
        <input type="hidden" name="id" value={client.id} />
        <FormAlert state={state} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={isEn ? "Legal name" : "Razão social"} htmlFor="legalName" errors={state.fieldErrors?.legalName}>
            <Input id="legalName" name="legalName" defaultValue={client.legal_name} required />
          </Field>
          <Field label={isEn ? "Trade name" : "Nome fantasia"} htmlFor="tradeName" errors={state.fieldErrors?.tradeName}>
            <Input id="tradeName" name="tradeName" defaultValue={client.trade_name ?? ""} />
          </Field>
          <Field label={isEn ? "Tax ID (CNPJ)" : "CNPJ"} htmlFor="cnpj" errors={state.fieldErrors?.cnpj}>
            <Input id="cnpj" name="cnpj" defaultValue={formatCnpj(client.cnpj)} />
          </Field>
          <Field label={isEn ? "Contact" : "Contato"} htmlFor="contactName" errors={state.fieldErrors?.contactName}>
            <Input id="contactName" name="contactName" defaultValue={client.contact_name ?? ""} />
          </Field>
          <Field label={isEn ? "Email" : "E-mail"} htmlFor="email" errors={state.fieldErrors?.email}>
            <Input id="email" name="email" type="email" defaultValue={client.email ?? ""} />
          </Field>
          <Field label={isEn ? "Phone" : "Telefone"} htmlFor="phone" errors={state.fieldErrors?.phone}>
            <Input id="phone" name="phone" defaultValue={client.phone ?? ""} />
          </Field>
        </div>
        <Field label={isEn ? "Notes" : "Observações"} htmlFor="notes" errors={state.fieldErrors?.notes}>
          <Textarea id="notes" name="notes" defaultValue={client.notes ?? ""} rows={3} />
        </Field>
        <label className="flex items-center gap-2 text-sm cursor-pointer w-fit">
          <NativeCheckbox
            name="active"
            checked={client.active && primaryActiveContract ? true : isActiveChecked}
            onChange={(e) => {
              const checked = e.target.checked;
              if (!checked && client.active && primaryActiveContract) {
                setTerminateDialogOpen(true);
                return;
              }
              setIsActiveChecked(checked);
            }}
          />
          {isEn ? "Active client" : "Cliente ativo"}
        </label>
        <div>
          <SubmitButton>{isEn ? "Save client" : "Salvar cliente"}</SubmitButton>
        </div>
      </form>

      {primaryActiveContract ? (
        <TerminateContractDialog
          contract={primaryActiveContract}
          otherActiveContractsCount={Math.max(0, activeContracts.length - 1)}
          today={today}
          open={terminateDialogOpen}
          onOpenChange={setTerminateDialogOpen}
          hideTrigger
          forceDeactivateClient
        />
      ) : null}
    </>
  );
}

export function ClientAreasForm({
  clientId,
  areas,
  selected,
}: {
  clientId: string;
  areas: Pick<Tables<"areas">, "id" | "name" | "active">[];
  selected: string[];
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(setClientAreasAction, initialActionState);

  if (!areas.length) {
    return (
      <EmptyState>
        {isEn ? "Register practice areas to link them." : "Cadastre áreas de atuação para vincular."}
      </EmptyState>
    );
  }

  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="clientId" value={clientId} />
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

export function ClientActivitiesSection({
  clientId,
  clientAreas,
  activities,
}: {
  clientId: string;
  clientAreas: Pick<Tables<"areas">, "id" | "name" | "active">[];
  activities: (Tables<"activities"> & { areas?: { name: string } | null })[];
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [createState, createAction] = useActionState(createActivityAction, initialActionState);
  const [isExpanded, setIsExpanded] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"active" | "inactive">("active");

  const activeActivities = useMemo(
    () => activities.filter((act) => act.active !== false),
    [activities],
  );
  const inactiveActivities = useMemo(
    () => activities.filter((act) => act.active === false),
    [activities],
  );
  const filteredActivities = statusFilter === "active" ? activeActivities : inactiveActivities;

  return (
    <>
      <CardHeader
        className="flex flex-row items-center justify-between gap-3 cursor-pointer select-none"
        onClick={() => setIsExpanded((prev) => !prev)}
      >
        <div className="grid gap-1">
          <div className="flex items-center gap-2">
            <CardTitle>{isEn ? "Client Activities" : "Atividades do Cliente"}</CardTitle>
            <Badge variant="secondary" className="tabular-nums text-xs">
              {activeActivities.length}{" "}
              {isEn
                ? activeActivities.length === 1
                  ? "activity"
                  : "activities"
                : activeActivities.length === 1
                  ? "atividade"
                  : "atividades"}
            </Badge>
          </div>
          <CardDescription>
            {isEn
              ? "Client-specific activities organized by practice area."
              : "Atividades específicas deste cliente organizadas por área de consultoria."}
          </CardDescription>
        </div>

        <span
          aria-label={
            isExpanded
              ? isEn
                ? "Hide activities"
                : "Ocultar atividades"
              : isEn
                ? "Expand activities"
                : "Expandir atividades"
          }
          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors shrink-0"
        >
          {isExpanded ? <ChevronUpIcon className="size-4" /> : <ChevronDownIcon className="size-4" />}
        </span>
      </CardHeader>

      {isExpanded ? (
        <CardContent className="grid gap-6">
          {/* Formulário rápido de nova atividade para este cliente */}
      <form action={createAction} className="grid gap-4 rounded-lg border p-4 bg-muted/20">
        <input type="hidden" name="clientId" value={clientId} />
        <FormAlert state={createState} />
        <div className="text-sm font-semibold">
          {isEn ? "New Activity for this Client" : "Nova Atividade para este Cliente"}
        </div>
        <div className="grid gap-4 sm:grid-cols-[1.5fr_2fr_auto_auto] sm:items-end">
          <Field label={isEn ? "Practice Area" : "Área de Consultoria"} htmlFor="clientAreaId" errors={createState.fieldErrors?.areaId}>
            <NativeSelect id="clientAreaId" name="areaId" required>
              <option value="" disabled>
                {clientAreas.length === 0
                  ? isEn
                    ? "No area assigned"
                    : "Nenhuma área associada"
                  : isEn
                    ? "Select an area"
                    : "Selecione a área"}
              </option>
              {clientAreas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label={isEn ? "Activity Name" : "Nome da Atividade"} htmlFor="clientActName" errors={createState.fieldErrors?.name}>
            <Input
              id="clientActName"
              name="name"
              required
              placeholder={isEn ? "E.g.: Financial BPO" : "Ex.: BPO Financeiro"}
            />
          </Field>
          <label className="flex items-center gap-2 pb-2 text-sm whitespace-nowrap">
            <NativeCheckbox name="billable" defaultChecked />
            {isEn ? "Billable" : "Faturável"}
          </label>
          <SubmitButton size="sm">{isEn ? "Add" : "Adicionar"}</SubmitButton>
        </div>
      </form>

      {/* Listagem das atividades deste cliente */}
      {activities.length === 0 ? (
        <EmptyState>
          {isEn
            ? "No activities specifically registered for this client."
            : "Nenhuma atividade cadastrada especificamente para este cliente."}
        </EmptyState>
      ) : (
        <div className="space-y-3">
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
              <span>{isEn ? "Active" : "Ativas"}</span>
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                  statusFilter === "active"
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {activeActivities.length}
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
              <span>{isEn ? "Inactive" : "Inativas"}</span>
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                  statusFilter === "inactive"
                    ? "bg-muted-foreground/20 text-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {inactiveActivities.length}
              </span>
            </button>
          </div>

          {filteredActivities.length === 0 ? (
            <EmptyState>
              {statusFilter === "active"
                ? isEn
                  ? "No active activities for this client."
                  : "Nenhuma atividade ativa para este cliente."
                : isEn
                  ? "No inactive activities for this client."
                  : "Nenhuma atividade inativa para este cliente."}
            </EmptyState>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{isEn ? "Activity" : "Atividade"}</TableHead>
                  <TableHead>{isEn ? "Practice Area" : "Área de Consultoria"}</TableHead>
                  <TableHead>{isEn ? "Type" : "Tipo"}</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 text-right">{isEn ? "Action" : "Ação"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredActivities.map((act) => (
                  <TableRow key={act.id}>
                    <TableCell className="font-medium">{act.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{act.areas?.name ?? (isEn ? "Area" : "Área")}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Non-billable" : "Não faturável"}
                    </TableCell>
                    <TableCell>
                      {act.active ? (
                        <Badge variant="outline" className="text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                          {isEn ? "Active" : "Ativa"}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">{isEn ? "Inactive" : "Inativa"}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <DeleteButton
                        action={deleteActivityAction}
                        hiddenFields={{ id: act.id }}
                        title={isEn ? "Delete activity" : "Excluir atividade"}
                        description={
                          isEn
                            ? `Do you want to delete the activity "${act.name}" from this client?`
                            : `Deseja excluir a atividade "${act.name}" deste cliente?`
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}
        </CardContent>
      ) : null}
    </>
  );
}

export type ClientListRow = Tables<"clients"> & {
  contracts: { count: number }[];
};

export function ClientStatusToggle({
  clientId,
  active,
  clientName,
}: {
  clientId: string;
  active: boolean;
  clientName?: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(toggleClientActiveAction, initialActionState);

  return (
    <form action={formAction} className="inline-flex items-center gap-1.5">
      <input type="hidden" name="id" value={clientId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      {active ? (
        <SubmitButton
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
          title={isEn ? `Deactivate ${clientName ?? "client"}` : `Desativar ${clientName ?? "cliente"}`}
        >
          {isEn ? "Deactivate" : "Desativar"}
        </SubmitButton>
      ) : (
        <SubmitButton
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 border-emerald-500/30 dark:text-emerald-400"
          title={isEn ? `Activate ${clientName ?? "client"}` : `Ativar ${clientName ?? "cliente"}`}
        >
          {isEn ? "Activate" : "Ativar"}
        </SubmitButton>
      )}
      {state.error ? <span className="text-[11px] text-destructive">{state.error}</span> : null}
    </form>
  );
}

export function ClientsTable({
  clients,
  isAdmin,
}: {
  clients: ClientListRow[];
  isAdmin: boolean;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [filter, setFilter] = useState<"active" | "inactive">("active");

  const activeClients = useMemo(
    () => clients.filter((c) => c.active !== false),
    [clients]
  );
  const inactiveClients = useMemo(
    () => clients.filter((c) => c.active === false),
    [clients]
  );

  const filteredClients = useMemo(
    () => (filter === "active" ? activeClients : inactiveClients),
    [filter, activeClients, inactiveClients]
  );

  return (
    <>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <CardTitle>{isEn ? "Portfolio" : "Carteira"}</CardTitle>

        {/* Filtro Ativos | Inativos */}
        <div className="inline-flex items-center gap-1 p-1 bg-muted/60 rounded-lg border border-border/50 text-xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setFilter("active")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
              filter === "active"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span>{isEn ? "Active" : "Ativos"}</span>
            <span
              className={cn(
                "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                filter === "active"
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {activeClients.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter("inactive")}
            className={cn(
              "px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
              filter === "inactive"
                ? "bg-background text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <span>{isEn ? "Inactive" : "Inativos"}</span>
            <span
              className={cn(
                "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                filter === "inactive"
                  ? "bg-muted-foreground/20 text-foreground"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {inactiveClients.length}
            </span>
          </button>
        </div>
      </CardHeader>

      <CardContent>
        {clients.length === 0 ? (
          <EmptyState>{isEn ? "No clients registered yet." : "Nenhum cliente cadastrado ainda."}</EmptyState>
        ) : filteredClients.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/70 p-8 text-center text-sm text-muted-foreground">
            {filter === "active"
              ? isEn
                ? "No active clients at the moment."
                : "Nenhum cliente ativo no momento."
              : isEn
                ? "No inactive clients at the moment."
                : "Nenhum cliente inativo no momento."}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isEn ? "Client" : "Cliente"}</TableHead>
                <TableHead>{isEn ? "Tax ID" : "CNPJ"}</TableHead>
                <TableHead>{isEn ? "Contact" : "Contato"}</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredClients.map((client) => {
                const contractCount = client.contracts?.[0]?.count ?? 0;
                const displayName = client.trade_name || client.legal_name;
                return (
                  <TableRow key={client.id} className={cn(!client.active && "opacity-75")}>
                    <TableCell>
                      <Link href={`/clientes/${client.id}`} className="font-medium hover:underline">
                        {displayName}
                      </Link>
                      {client.trade_name ? (
                        <p className="text-xs text-muted-foreground">{client.legal_name}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{formatCnpj(client.cnpj) || "—"}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {client.contact_name ?? "—"}
                      {client.email ? <p className="text-xs">{client.email}</p> : null}
                    </TableCell>
                    <TableCell>
                      {!client.active ? (
                        <Badge variant="secondary">{isEn ? "inactive" : "inativo"}</Badge>
                      ) : (
                        <Badge variant="outline" className="text-emerald-700 dark:text-emerald-400 border-emerald-500/30">
                          {isEn ? "active" : "ativo"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {isAdmin && contractCount > 0 ? (
                          <span
                            className="text-xs text-muted-foreground"
                            title={
                              isEn
                                ? "Has registered contract(s). Deactivate instead of deleting."
                                : "Tem contrato cadastrado. Desative em vez de excluir."
                            }
                          >
                            {isEn
                              ? `${contractCount} ${contractCount === 1 ? "contract" : "contracts"}`
                              : `${contractCount} contrato(s)`}
                          </span>
                        ) : !contractCount ? (
                          <DeleteButton
                            action={deleteClientAction}
                            hiddenFields={{ id: client.id }}
                            title={isEn ? "Delete client" : "Excluir cliente"}
                            description={
                              isEn
                                ? `Are you sure you want to delete "${displayName}"? This action cannot be undone.`
                                : `Tem certeza que deseja excluir "${displayName}"? Essa ação não pode ser desfeita.`
                            }
                          />
                        ) : null}
                        <Link href={`/clientes/${client.id}`} aria-label={isEn ? `Open ${client.legal_name}` : `Abrir ${client.legal_name}`}>
                          <ChevronRightIcon className="size-4 text-muted-foreground" />
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </>
  );
}
