"use client";

import { useActionState, useState } from "react";
import { LockIcon, PencilIcon, RotateCcwIcon, XCircleIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { NativeCheckbox, NativeSelect } from "@/components/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { initialActionState, type ActionState } from "@/lib/actions";
import {
  getSubReasonsByMainReason,
  getTerminationReasonLabels,
  getTerminationSubReasonLabels,
  type TerminationReason,
  type TerminationSubReason,
} from "@/lib/contracts";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Tables } from "@/lib/database.types";
import { reopenContractAction, terminateContractAction } from "../actions";

export function TerminateContractDialog({
  contract,
  otherActiveContractsCount,
  today,
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  hideTrigger = false,
  forceDeactivateClient = false,
}: {
  contract: Tables<"contracts">;
  otherActiveContractsCount: number;
  today: string;
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  forceDeactivateClient?: boolean;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const reasonLabels = getTerminationReasonLabels(locale);
  const subReasonsByMain = getSubReasonsByMainReason(locale);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    setControlledOpen?.(next);
  };
  const [reason, setReason] = useState<TerminationReason>(
    (contract.termination_reason as TerminationReason) ?? "termino_prazo"
  );
  const [state, formAction] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await terminateContractAction(prev, formData);
    if (result.success) setOpen(false);
    return result;
  }, initialActionState);

  const defaultDate = contract.terminated_at || contract.end_date || today;
  const isEditing = contract.status === "encerrado";
  const subReasons = subReasonsByMain[reason] ?? [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger ? (
        <DialogTrigger
          render={
            trigger ?? (
              <Button
                type="button"
                variant="outline"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
              >
                <LockIcon className="size-4" />
                {isEn ? "End contract" : "Encerrar contrato"}
              </Button>
            )
          }
        />
      ) : null}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? isEn
                ? "Edit Termination Details"
                : "Ajustar Dados da Rescisão"
              : isEn
                ? "End or Terminate Contract"
                : "Encerrar ou Rescindir Contrato"}
          </DialogTitle>
          <DialogDescription>
            {isEn
              ? "Set the strategic reason, cutoff date, and any penalty or indemnified notice fees."
              : "Defina o motivo estratégico, a data de corte e eventuais valores de multa ou aviso prévio indenizado."}
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="grid gap-4">
          <input type="hidden" name="contractId" value={contract.id} />
          {forceDeactivateClient ? (
            <input type="hidden" name="terminateAllClientContracts" value="true" />
          ) : null}
          <FormAlert state={state} />

          <Field
            label={isEn ? "Termination type / reason" : "Tipo / Motivo do encerramento"}
            htmlFor="terminationReason"
            errors={state.fieldErrors?.terminationReason}
          >
            <NativeSelect
              id="terminationReason"
              name="terminationReason"
              value={reason}
              onChange={(e) => setReason(e.target.value as TerminationReason)}
              required
            >
              {Object.entries(reasonLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Field>

          <Field
            label={isEn ? "Specific cause (Churn Analysis)" : "Causa específica (Churn Analysis)"}
            htmlFor="terminationSubReason"
            hint={
              isEn
                ? "Classification used to diagnose operational and service bottlenecks on the dashboard."
                : "Classificação para análise de gargalos operacionais e atendimento no dashboard."
            }
            errors={state.fieldErrors?.terminationSubReason}
          >
            <NativeSelect
              id="terminationSubReason"
              name="terminationSubReason"
              defaultValue={contract.termination_sub_reason ?? subReasons[0]?.value ?? ""}
            >
              {subReasons.map((sub) => (
                <option key={sub.value} value={sub.value}>
                  {sub.label}
                </option>
              ))}
            </NativeSelect>
          </Field>

          <Field
            label={isEn ? "End / cutoff date" : "Data de término / corte"}
            htmlFor="terminatedAt"
            hint={
              isEn
                ? "Time entries after this date are blocked for this contract."
                : "Apontamentos de horas após esta data são bloqueados para este contrato."
            }
            errors={state.fieldErrors?.terminatedAt}
          >
            <Input id="terminatedAt" name="terminatedAt" type="date" defaultValue={defaultDate} required />
          </Field>

          <Field
            label={isEn ? "Termination penalty / Extraordinary revenue (R$)" : "Multa rescisória / Receita extraordinária (R$)"}
            htmlFor="terminationPenalty"
            hint={
              isEn
                ? "Optional. Extraordinary termination amount (e.g., 50% of remaining installments or notice period). Added to final revenue for profit calculation."
                : "Opcional. Valor extraordinário da rescisão (ex: 50% das parcelas restantes ou aviso prévio). Será somado à receita final para apurar o lucro."
            }
            errors={state.fieldErrors?.terminationPenalty}
          >
            <Input
              id="terminationPenalty"
              name="terminationPenalty"
              inputMode="decimal"
              placeholder="0,00"
              defaultValue={
                contract.termination_penalty
                  ? String(Number(contract.termination_penalty)).replace(".", ",")
                  : ""
              }
            />
          </Field>

          <Field
            label={isEn ? "Notes / Justification" : "Observações / Justificativa"}
            htmlFor="terminationNotes"
            hint={
              isEn
                ? "Optional. Record details, lessons learned, and termination agreements."
                : "Opcional. Registre detalhes, aprendizados e acordos da rescisão."
            }
            errors={state.fieldErrors?.terminationNotes}
          >
            <Textarea
              id="terminationNotes"
              name="terminationNotes"
              defaultValue={contract.termination_notes ?? ""}
              placeholder={
                isEn
                  ? "E.g.: Project delivered on time / Client opted for general cost cuts..."
                  : "Ex.: Projeto concluído no prazo / Cliente optou por corte de custos geral..."
              }
              rows={3}
            />
          </Field>

          {otherActiveContractsCount === 0 || forceDeactivateClient ? (
            <label className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm">
              <NativeCheckbox name="deactivateClient" defaultChecked className="mt-0.5" />
              <span>
                <strong className="block font-medium">
                  {isEn ? "Deactivate client record" : "Inativar o cadastro do cliente"}
                </strong>
                <span className="text-xs text-muted-foreground">
                  {forceDeactivateClient && otherActiveContractsCount > 0
                    ? isEn
                      ? `Deactivating this client will end all ${otherActiveContractsCount + 1} active contracts and remove them from the team's time-tracking list.`
                      : `Ao inativar o cliente, todos os ${otherActiveContractsCount + 1} contratos ativos serão encerrados e ele não aparecerá mais na lista de apontamentos da equipe.`
                    : isEn
                      ? "This is the client's only active contract. When deactivated, they will no longer appear in the team's time-tracking list."
                      : "Este é o único contrato ativo deste cliente. Ao inativar, ele não aparecerá mais na lista de apontamentos da equipe."}
                </span>
              </span>
            </label>
          ) : (
            <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              {isEn ? (
                <>
                  The client will remain active because they still have <strong>{otherActiveContractsCount}</strong>{" "}
                  other active {otherActiveContractsCount === 1 ? "contract" : "contracts"}.
                </>
              ) : (
                <>
                  O cliente continuará ativo pois ainda possui <strong>{otherActiveContractsCount}</strong> outro(s)
                  contrato(s) vigente(s).
                </>
              )}
            </div>
          )}

          <DialogFooter className="mt-2">
            <DialogClose render={<Button type="button" variant="outline" />}>
              {isEn ? "Cancel" : "Cancelar"}
            </DialogClose>
            <SubmitButton variant="destructive">
              {isEditing
                ? isEn
                  ? "Save changes"
                  : "Salvar alterações"
                : isEn
                  ? "Confirm termination"
                  : "Confirmar encerramento"}
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TerminationBanner({
  contract,
  otherActiveContractsCount = 0,
  today,
}: {
  contract: Tables<"contracts">;
  otherActiveContractsCount?: number;
  today?: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const reasonLabels = getTerminationReasonLabels(locale);
  const subReasonLabels = getTerminationSubReasonLabels(locale);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenState, reopenFormAction] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await reopenContractAction(prev, formData);
    if (result.success) setReopenOpen(false);
    return result;
  }, initialActionState);

  const reasonKey = contract.termination_reason as TerminationReason | null;
  const reasonLabel = reasonKey ? reasonLabels[reasonKey] ?? reasonKey : isEn ? "Not informed" : "Não informado";

  const subReasonKey = contract.termination_sub_reason as TerminationSubReason | null;
  const subReasonLabel = subReasonKey ? subReasonLabels[subReasonKey] ?? subReasonKey : null;

  const cutOffDate = contract.terminated_at || contract.end_date;
  const penalty = Number(contract.termination_penalty) || 0;

  const isDeliveryIssue = subReasonKey === "insatisfacao" || subReasonKey === "escopo_inviavel";

  return (
    <Card className="border-destructive/40 bg-destructive/5">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-1.5">
          <div className="flex items-center gap-2">
            <XCircleIcon className="size-5 text-destructive shrink-0" />
            <CardTitle className="text-base font-semibold text-destructive">
              {isEn ? "Contract Ended" : "Contrato Encerrado"}
            </CardTitle>
          </div>
          <CardDescription className="text-foreground/80">
            {cutOffDate
              ? isEn
                ? `Ended on ${formatDate(cutOffDate, locale)}.`
                : `Encerrado em ${formatDate(cutOffDate, locale)}.`
              : isEn
                ? "Contract term has ended."
                : "Contrato com vigência finalizada."}{" "}
            {isEn ? "Reason:" : "Motivo:"} <strong>{reasonLabel}</strong>
          </CardDescription>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            {subReasonLabel ? (
              <Badge variant={isDeliveryIssue ? "destructive" : "secondary"} className="text-xs">
                {subReasonLabel}
              </Badge>
            ) : null}

            {penalty > 0 ? (
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                {isEn ? "Termination penalty:" : "Multa rescisória:"}{" "}
                <strong>{formatCurrency(penalty, locale)}</strong>
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <TerminateContractDialog
            contract={contract}
            otherActiveContractsCount={otherActiveContractsCount}
            today={today ?? cutOffDate ?? ""}
            trigger={
              <Button type="button" variant="outline" size="sm" className="gap-1.5">
                <PencilIcon className="size-3.5" />
                {isEn ? "Edit termination" : "Ajustar rescisão"}
              </Button>
            }
          />

          <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
            <DialogTrigger
              render={
                <Button type="button" variant="outline" size="sm" className="gap-1.5">
                  <RotateCcwIcon className="size-3.5" />
                  {isEn ? "Reopen contract" : "Reabrir contrato"}
                </Button>
              }
            />
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{isEn ? "Reopen Contract" : "Reabrir Contrato"}</DialogTitle>
                <DialogDescription>
                  {isEn
                    ? "Are you sure you want to reactivate this contract? It will become active again, accept new team time entries, and termination details will be cleared."
                    : "Tem certeza que deseja reativar este contrato? Ele voltará a ficar ativo, aceitará novos apontamentos da equipe e os dados de encerramento serão redefinidos."}
                </DialogDescription>
              </DialogHeader>
              <form action={reopenFormAction} className="grid gap-4">
                <input type="hidden" name="contractId" value={contract.id} />
                <FormAlert state={reopenState} />
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="outline" />}>
                    {isEn ? "Cancel" : "Cancelar"}
                  </DialogClose>
                  <SubmitButton>{isEn ? "Reactivate contract" : "Reativar contrato"}</SubmitButton>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>

      <CardContent className="grid gap-3 pt-0">
        {contract.termination_notes ? (
          <div className="rounded-md border bg-background/50 p-3 text-sm">
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              {isEn ? "Termination notes" : "Observações do encerramento"}
            </span>
            <p className="whitespace-pre-wrap text-foreground/90">{contract.termination_notes}</p>
          </div>
        ) : null}

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <LockIcon className="size-3.5 shrink-0" />
          <span>
            {isEn
              ? "New time entries linked to this contract are blocked."
              : "Novos apontamentos de horas vinculados a este contrato estão bloqueados."}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
