"use client";

import { useActionState, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/native-select";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { initialActionState } from "@/lib/actions";
import { getContractStatusLabels, getPeriodicityLabels, PERIODICITY_MONTHS } from "@/lib/contracts";
import { formatCurrency } from "@/lib/format";
import type { ContractPeriodicity, Tables } from "@/lib/database.types";
import { createContractAction, updateContractAction } from "./actions";

export function ContractForm({
  clientId,
  contract,
  today,
}: {
  clientId: string;
  contract?: Tables<"contracts">;
  today: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const statusLabels = getContractStatusLabels(locale);
  const periodicityLabels = getPeriodicityLabels(locale);
  const [state, formAction] = useActionState(
    contract ? updateContractAction : createContractAction,
    initialActionState,
  );
  const [periodicity, setPeriodicity] = useState<ContractPeriodicity>(contract?.periodicity ?? "mensal");
  const [amount, setAmount] = useState(contract ? String(Number(contract.amount)).replace(".", ",") : "");

  const months = PERIODICITY_MONTHS[periodicity];
  const parsedAmount = Number(amount.replace(/\./g, "").replace(",", "."));
  const monthly = months && Number.isFinite(parsedAmount) ? parsedAmount / months : null;

  return (
    <form action={formAction} className="grid gap-5">
      {contract ? <input type="hidden" name="id" value={contract.id} /> : null}
      <input type="hidden" name="clientId" value={clientId} />
      <FormAlert state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isEn ? "Contract name" : "Nome do contrato"} htmlFor="name" errors={state.fieldErrors?.name}>
          <Input
            id="name"
            name="name"
            defaultValue={contract?.name}
            required
            placeholder={isEn ? "Monthly accounting" : "Contabilidade mensal"}
          />
        </Field>
        <Field label="Status" htmlFor="status" errors={state.fieldErrors?.status}>
          <NativeSelect id="status" name="status" defaultValue={contract?.status ?? "ativo"}>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <Field label={isEn ? "Description" : "Descrição"} htmlFor="description" errors={state.fieldErrors?.description}>
        <Textarea id="description" name="description" defaultValue={contract?.description ?? ""} rows={2} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-3 sm:items-start">
        <Field
          label={isEn ? "Billing cycle" : "Periodicidade"}
          htmlFor="periodicity"
          errors={state.fieldErrors?.periodicity}
        >
          <NativeSelect
            id="periodicity"
            name="periodicity"
            value={periodicity}
            onChange={(e) => setPeriodicity(e.target.value as ContractPeriodicity)}
          >
            {Object.entries(periodicityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label={
            periodicity === "projeto"
              ? isEn
                ? "Total project value"
                : "Valor total do projeto"
              : isEn
                ? "Amount per period"
                : "Valor por período"
          }
          htmlFor="amount"
          hint={
            monthly !== null && monthly > 0
              ? isEn
                ? `Equivalent to ${formatCurrency(monthly, locale)}/mo`
                : `Equivale a ${formatCurrency(monthly, locale)}/mês`
              : undefined
          }
          errors={state.fieldErrors?.amount}
        >
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="3.000,00"
            required
          />
        </Field>
        <Field
          label={isEn ? "Expected hours per period" : "Horas previstas por período"}
          htmlFor="expectedHours"
          hint={isEn ? "Optional." : "Opcional."}
          errors={state.fieldErrors?.expectedHours}
        >
          <Input
            id="expectedHours"
            name="expectedHours"
            inputMode="decimal"
            defaultValue={contract?.expected_hours ? String(Number(contract.expected_hours)) : ""}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Field label={isEn ? "Start" : "Início"} htmlFor="startDate" errors={state.fieldErrors?.startDate}>
          <Input id="startDate" name="startDate" type="date" defaultValue={contract?.start_date ?? today} required />
        </Field>
        <Field
          label={isEn ? "End" : "Término"}
          htmlFor="endDate"
          hint={
            periodicity === "projeto"
              ? isEn
                ? "Required for fixed projects."
                : "Obrigatório em projeto fechado."
              : isEn
                ? "Optional for recurring contracts."
                : "Opcional em recorrentes."
          }
          errors={state.fieldErrors?.endDate}
        >
          <Input
            id="endDate"
            name="endDate"
            type="date"
            defaultValue={contract?.end_date ?? ""}
            required={periodicity === "projeto"}
          />
        </Field>
        <Field
          label={isEn ? "Target margin (%)" : "Margem desejada (%)"}
          htmlFor="desiredMargin"
          errors={state.fieldErrors?.desiredMargin}
        >
          <Input
            id="desiredMargin"
            name="desiredMargin"
            inputMode="decimal"
            defaultValue={contract ? String(Number(contract.desired_margin)).replace(".", ",") : "30"}
            required
          />
        </Field>
        <Field
          label={isEn ? "Revenue taxes (%)" : "Impostos sobre a receita (%)"}
          htmlFor="taxRate"
          hint={isEn ? "Deducted before margin calculation." : "Descontado antes do cálculo da margem."}
          errors={state.fieldErrors?.taxRate}
        >
          <Input
            id="taxRate"
            name="taxRate"
            inputMode="decimal"
            defaultValue={contract ? String(Number(contract.tax_rate)).replace(".", ",") : ""}
            placeholder="0"
          />
        </Field>
      </div>

      <div>
        <SubmitButton>
          {contract ? (isEn ? "Save contract" : "Salvar contrato") : isEn ? "Create contract" : "Criar contrato"}
        </SubmitButton>
      </div>
    </form>
  );
}
