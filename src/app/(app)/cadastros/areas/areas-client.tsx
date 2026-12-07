"use client";

import { useActionState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeCheckbox } from "@/components/native-select";
import { DeleteButton } from "@/components/delete-button";
import { EmptyState } from "@/components/page-header";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { initialActionState } from "@/lib/actions";
import type { Tables } from "@/lib/database.types";
import { createAreaAction, deleteAreaAction, updateAreaAction } from "./actions";

export function AreaForm() {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(createAreaAction, initialActionState);

  return (
    <form action={formAction} className="grid gap-4">
      <FormAlert state={state} />
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
        <Field label={isEn ? "Name" : "Nome"} htmlFor="name" errors={state.fieldErrors?.name}>
          <Input id="name" name="name" required placeholder={isEn ? "Accounting" : "Contábil"} />
        </Field>
        <Field label={isEn ? "Description" : "Descrição"} htmlFor="description" errors={state.fieldErrors?.description}>
          <Input
            id="description"
            name="description"
            placeholder={isEn ? "Accounting routines and closings" : "Rotinas contábeis e fechamentos"}
          />
        </Field>
        <SubmitButton>{isEn ? "Add" : "Adicionar"}</SubmitButton>
      </div>
    </form>
  );
}

function AreaRow({ area }: { area: Tables<"areas"> & { activities: { count: number }[] } }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(updateAreaAction, initialActionState);
  const activityCount = area.activities?.[0]?.count ?? 0;

  return (
    <TableRow>
      <TableCell colSpan={4} className="p-0">
        <form action={formAction} className="grid items-center gap-3 px-3 py-2 sm:grid-cols-[1fr_2fr_auto_auto_auto]">
          <input type="hidden" name="id" value={area.id} />
          <Input name="name" defaultValue={area.name} aria-label={isEn ? "Area name" : "Nome da área"} required />
          <Input
            name="description"
            defaultValue={area.description ?? ""}
            aria-label={isEn ? "Description" : "Descrição"}
            placeholder={isEn ? "No description" : "Sem descrição"}
          />
          <label className="flex items-center gap-2 text-sm whitespace-nowrap">
            <NativeCheckbox name="active" defaultChecked={area.active} />
            {isEn ? "Active" : "Ativa"}
          </label>
          <div className="flex items-center gap-3">
            <SubmitButton size="sm" variant="outline">
              {isEn ? "Save" : "Salvar"}
            </SubmitButton>
            <span className="text-xs whitespace-nowrap text-muted-foreground">
              {isEn
                ? `${activityCount} ${activityCount === 1 ? "activity" : "activities"}`
                : `${activityCount} atividade(s)`}
            </span>
          </div>
          <DeleteButton
            action={deleteAreaAction}
            hiddenFields={{ id: area.id }}
            title={isEn ? "Delete area" : "Excluir área"}
            description={
              isEn
                ? `Are you sure you want to delete the area "${area.name}"? If there is time entry history, it will be deactivated to preserve reports.`
                : `Tem certeza que deseja excluir a área "${area.name}"? Se houver histórico de apontamentos, ela será desativada para preservar os relatórios.`
            }
          />
          {state.error || state.success ? (
            <div className="sm:col-span-5">
              <FormAlert state={state} />
            </div>
          ) : null}
        </form>
      </TableCell>
    </TableRow>
  );
}

export function AreasTable({ areas }: { areas: (Tables<"areas"> & { activities: { count: number }[] })[] }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  if (!areas.length) {
    return <EmptyState>{isEn ? "No practice areas registered yet." : "Nenhuma área cadastrada ainda."}</EmptyState>;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead colSpan={4}>{isEn ? "Area" : "Área"}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {areas.map((area) => (
          <AreaRow key={area.id} area={area} />
        ))}
      </TableBody>
    </Table>
  );
}
