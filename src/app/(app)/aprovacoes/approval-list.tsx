"use client";

import { useActionState, useMemo, useState } from "react";
import { CheckIcon, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeCheckbox } from "@/components/native-select";
import { FormAlert, SubmitButton } from "@/components/form";
import { useI18n } from "@/components/i18n-provider";
import { initialActionState, type ActionState } from "@/lib/actions";
import { formatDate, formatHours } from "@/lib/format";
import type { PendingEntry } from "./page";
import { reviewTimeEntriesAction } from "../apontamentos/actions";

export function ApprovalList({ entries }: { entries: PendingEntry[] }) {
  const { locale, dict } = useI18n();
  const isEn = locale === "en-US";
  const [selected, setSelected] = useState<string[]>([]);
  const [state, formAction] = useActionState(async (prev: ActionState, formData: FormData) => {
    const res = await reviewTimeEntriesAction(prev, formData);
    if (res.success) {
      setSelected([]);
    }
    return res;
  }, initialActionState);

  const validIds = useMemo(() => new Set(entries.map((e) => e.id)), [entries]);
  const activeSelected = useMemo(
    () => selected.filter((id) => validIds.has(id)),
    [selected, validIds],
  );

  const allSelected = activeSelected.length === entries.length && entries.length > 0;
  const toggleAll = () => setSelected(allSelected ? [] : entries.map((e) => e.id));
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
          <label htmlFor="comment" className="text-sm font-medium">
            {isEn ? "Comment (optional, useful when rejecting)" : "Comentário (opcional, útil ao rejeitar)"}
          </label>
          <Input
            id="comment"
            name="comment"
            placeholder={isEn ? "e.g., log under the right contract" : "Ex.: lançar no contrato correto"}
          />
        </div>
        <SubmitButton name="status" value="aprovado">
          <CheckIcon />
          {dict.approvals.approveSelected}
        </SubmitButton>
        <SubmitButton name="status" value="rejeitado" variant="outline">
          <XIcon />
          {dict.approvals.reject}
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
            <TableHead className="text-right">{dict.common.hours}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell>
                <NativeCheckbox
                  checked={activeSelected.includes(entry.id)}
                  onChange={() => toggle(entry.id)}
                  aria-label={`${isEn ? "Select entry by" : "Selecionar apontamento de"} ${entry.employees?.full_name ?? ""}`}
                />
              </TableCell>
              <TableCell className="font-medium">{entry.employees?.full_name ?? "—"}</TableCell>
              <TableCell>{formatDate(entry.entry_date, locale)}</TableCell>
              <TableCell>
                {entry.contracts ? (
                  <>
                    <span className="block">
                      {entry.contracts.clients?.trade_name || entry.contracts.clients?.legal_name}
                    </span>
                    <span className="text-xs text-muted-foreground">{entry.contracts.name}</span>
                  </>
                ) : entry.clients ? (
                  <span className="block">{entry.clients.trade_name || entry.clients.legal_name}</span>
                ) : (
                  <span className="text-muted-foreground">{dict.common.internal}</span>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {entry.activities?.name}
                {entry.billable ? "" : ` (${dict.common.nonBillable.toLowerCase()})`}
                {entry.description ? <span className="block text-xs">{entry.description}</span> : null}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatHours(entry.minutes / 60)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </form>
  );
}
