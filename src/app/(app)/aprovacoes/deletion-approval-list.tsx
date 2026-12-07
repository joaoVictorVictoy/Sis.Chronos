"use client";

import { useActionState, useMemo, useState } from "react";
import { AlertTriangleIcon, Trash2Icon, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeCheckbox } from "@/components/native-select";
import { FormAlert, SubmitButton } from "@/components/form";
import { useI18n } from "@/components/i18n-provider";
import { initialActionState, type ActionState } from "@/lib/actions";
import { formatDate, formatHours } from "@/lib/format";
import type { PendingEntry } from "./page";
import { reviewDeletionAction } from "../apontamentos/actions";

export function DeletionApprovalList({ requests }: { requests: PendingEntry[] }) {
  const { locale, dict } = useI18n();
  const isEn = locale === "en-US";
  const [selected, setSelected] = useState<string[]>([]);
  const [state, formAction] = useActionState(async (prev: ActionState, formData: FormData) => {
    const res = await reviewDeletionAction(prev, formData);
    if (res.success) {
      setSelected([]);
    }
    return res;
  }, initialActionState);

  const validIds = useMemo(() => new Set(requests.map((e) => e.id)), [requests]);
  const activeSelected = useMemo(
    () => selected.filter((id) => validIds.has(id)),
    [selected, validIds],
  );

  const allSelected = activeSelected.length === requests.length && requests.length > 0;
  const toggleAll = () => setSelected(allSelected ? [] : requests.map((e) => e.id));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const cleaned = prev.filter((x) => validIds.has(x));
      return cleaned.includes(id) ? cleaned.filter((x) => x !== id) : [...cleaned, id];
    });

  return (
    <form action={formAction} className="grid gap-4">
      <FormAlert state={state} />
      {activeSelected.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid flex-1 gap-1.5">
          <label htmlFor="deletion-comment" className="text-sm font-medium">
            {isEn
              ? "Manager comment (optional, saved when rejecting deletion)"
              : "Comentário da gestão (opcional, registrado ao rejeitar a exclusão)"}
          </label>
          <Input
            id="deletion-comment"
            name="comment"
            placeholder={
              isEn
                ? "e.g., Hours already billed in this period / Keep entry"
                : "Ex.: Horas já faturadas no período / Manter lançamento"
            }
          />
        </div>
        <SubmitButton name="action" value="aprovar" variant="destructive">
          <Trash2Icon />
          {isEn ? "Approve deletion (remove entry)" : "Aprovar exclusão (remover apontamento)"}
        </SubmitButton>
        <SubmitButton name="action" value="rejeitar" variant="outline">
          <XIcon />
          {isEn ? "Reject deletion (keep entry)" : "Rejeitar exclusão (manter apontamento)"}
        </SubmitButton>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <NativeCheckbox checked={allSelected} onChange={toggleAll} aria-label={dict.approvals.selectAll} />
            </TableHead>
            <TableHead>{dict.common.employee}</TableHead>
            <TableHead>{dict.common.date}</TableHead>
            <TableHead>{dict.dashboard.clientsPanel.colClientContract}</TableHead>
            <TableHead>{dict.common.activity}</TableHead>
            <TableHead>{isEn ? "Deletion reason" : "Motivo da exclusão"}</TableHead>
            <TableHead className="text-right">{dict.common.hours}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.map((entry) => (
            <TableRow key={entry.id} className="bg-destructive/[0.02]">
              <TableCell>
                <NativeCheckbox
                  checked={activeSelected.includes(entry.id)}
                  onChange={() => toggle(entry.id)}
                  aria-label={`${isEn ? "Select request by" : "Selecionar solicitação de"} ${entry.employees?.full_name ?? ""}`}
                />
              </TableCell>
              <TableCell className="font-medium">{entry.employees?.full_name ?? "—"}</TableCell>
              <TableCell>{formatDate(entry.entry_date, locale)}</TableCell>
              <TableCell>
                {entry.contracts ? (
                  <>
                    <span className="block font-medium">
                      {entry.contracts.clients?.trade_name || entry.contracts.clients?.legal_name}
                    </span>
                    <span className="text-xs text-muted-foreground">{entry.contracts.name}</span>
                  </>
                ) : entry.clients ? (
                  <span className="block font-medium">
                    {entry.clients.trade_name || entry.clients.legal_name}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{dict.common.internal}</span>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">
                <span className="block text-foreground font-medium">{entry.activities?.name}</span>
                {entry.description ? <span className="block text-xs">{entry.description}</span> : null}
              </TableCell>
              <TableCell>
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-300">
                  <div className="flex items-center gap-1 font-semibold mb-0.5">
                    <AlertTriangleIcon className="size-3 text-amber-600 dark:text-amber-400" />
                    {isEn ? "Reason:" : "Justificativa:"}
                  </div>
                  <p>{entry.deletion_reason || (isEn ? "No reason provided." : "Sem justificativa informada.")}</p>
                </div>
              </TableCell>
              <TableCell className="text-right tabular-nums font-semibold">{formatHours(entry.minutes / 60)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </form>
  );
}
