"use client";

import { useActionState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeCheckbox } from "@/components/native-select";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { initialActionState } from "@/lib/actions";
import { formatCnpj } from "@/lib/format";
import type { Tables } from "@/lib/database.types";
import { updateTenantAction, updateTenantDomainAction } from "./actions";

export function DomainForm({ tenant }: { tenant: Tables<"tenants"> }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(updateTenantDomainAction, initialActionState);

  return (
    <form action={formAction} className="grid gap-4">
      <FormAlert state={state} />
      {!tenant.email_domain ? (
        <p className="rounded-lg border border-[--viz-warning] bg-[color-mix(in_oklch,var(--viz-warning),transparent_88%)] px-3 py-2 text-sm">
          {isEn
            ? "Your company does not have a domain set yet. Without it, nobody joins automatically — invite only."
            : "Sua empresa ainda não tem domínio definido. Sem ele, ninguém entra automaticamente — só por convite."}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field
          label={isEn ? "Corporate domain" : "Domínio corporativo"}
          htmlFor="emailDomain"
          hint={
            isEn
              ? "You can paste a company email: we save only the domain."
              : "Pode colar um e-mail da empresa: guardamos só o domínio."
          }
          errors={state.fieldErrors?.emailDomain}
        >
          <Input
            id="emailDomain"
            name="emailDomain"
            defaultValue={tenant.email_domain ?? ""}
            placeholder={isEn ? "yourcompany.com" : "suaempresa.com.br"}
            required
          />
        </Field>
        <SubmitButton>{isEn ? "Save domain" : "Salvar domínio"}</SubmitButton>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <NativeCheckbox name="autoJoinDomain" defaultChecked={tenant.auto_join_domain} className="mt-0.5" />
        <span>
          {isEn ? "Auto-join by domain" : "Entrada automática"}
          <span className="block text-xs text-muted-foreground">
            {isEn
              ? `Anyone signing up with an @${tenant.email_domain || "yourcompany.com"} email joins as an employee. When disabled, only invited users can join.`
              : `Quem se cadastrar com um e-mail @${tenant.email_domain || "suaempresa.com.br"} entra como colaborador. Com a opção desligada, só entra quem receber convite.`}
          </span>
        </span>
      </label>
    </form>
  );
}

export function CompanyForm({ tenant }: { tenant: Tables<"tenants"> }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(updateTenantAction, initialActionState);

  return (
    <form action={formAction} className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{isEn ? "Identification" : "Identificação"}</CardTitle>
          <CardDescription>
            {isEn
              ? "Company name and Tax ID appear on exported reports."
              : "Nome e CNPJ aparecem nos relatórios exportados."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label={isEn ? "Company name" : "Nome da empresa"} htmlFor="name" errors={state.fieldErrors?.name}>
            <Input id="name" name="name" defaultValue={tenant.name} required />
          </Field>
          <Field label={isEn ? "Tax ID (CNPJ)" : "CNPJ"} htmlFor="cnpj" errors={state.fieldErrors?.cnpj}>
            <Input id="cnpj" name="cnpj" defaultValue={formatCnpj(tenant.cnpj)} placeholder="00.000.000/0000-00" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{isEn ? "Calculation parameters" : "Parâmetros de cálculo"}</CardTitle>
          <CardDescription>
            {isEn
              ? "The default schedule is used to calculate employee hourly costs and team utilization."
              : "A jornada padrão é usada para calcular o custo hora dos colaboradores e a utilização da equipe."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field
            label={isEn ? "Default monthly workload (hours)" : "Jornada padrão mensal (horas)"}
            htmlFor="monthlyHours"
            hint={isEn ? "E.g.: 168 hours per month." : "Ex.: 168 horas por mês."}
            errors={state.fieldErrors?.monthlyHours}
          >
            <Input
              id="monthlyHours"
              name="monthlyHours"
              inputMode="decimal"
              defaultValue={Number(tenant.monthly_hours).toLocaleString("pt-BR")}
              required
            />
          </Field>
          <Field
            label={
              isEn
                ? "Attention threshold tolerance (percentage points)"
                : "Tolerância da faixa de atenção (pontos percentuais)"
            }
            htmlFor="marginAttentionTolerance"
            hint={
              isEn
                ? "How many points below target actual margin can drop before becoming critical. E.g.: 30% target with 10 tolerance is 🟡 Attention down to 20% and 🔴 Critical below that. 🟢 Healthy is at or above target."
                : "Quantos pontos a margem real pode ficar abaixo da meta antes de virar crítico. Ex.: meta de 30% com tolerância de 10 vira 🟡 Atenção até 20% e 🔴 Crítico abaixo disso. 🟢 Saudável é margem igual ou acima da meta."
            }
            errors={state.fieldErrors?.marginAttentionTolerance}
          >
            <Input
              id="marginAttentionTolerance"
              name="marginAttentionTolerance"
              inputMode="decimal"
              defaultValue={Number(tenant.margin_attention_tolerance).toLocaleString("pt-BR")}
              required
            />
          </Field>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <SubmitButton>{isEn ? "Save changes" : "Salvar alterações"}</SubmitButton>
        <FormAlert state={state} />
      </div>
    </form>
  );
}
