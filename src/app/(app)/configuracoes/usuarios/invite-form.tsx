"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useI18n } from "@/components/i18n-provider";
import { Input } from "@/components/ui/input";
import { NativeCheckbox, NativeSelect } from "@/components/native-select";
import { CopyLink } from "@/components/copy-link";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { initialActionState } from "@/lib/actions";
import type { AppRole } from "@/lib/database.types";
import { inviteMemberAction } from "./actions";

export function InviteForm({ isLimitReached = false }: { isLimitReached?: boolean }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(inviteMemberAction, initialActionState);
  const [role, setRole] = useState<AppRole>("colaborador");

  const roleHints: Record<AppRole, string> = isEn
    ? {
        admin: "Full access, including costs.",
        gestor: "Dashboards and approvals.",
        colaborador: "Own time entries only.",
      }
    : {
        admin: "Acesso total, inclusive custos.",
        gestor: "Dashboards e aprovações.",
        colaborador: "Apenas próprios apontamentos.",
      };

  if (isLimitReached) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-foreground space-y-3">
        <div>
          <p className="font-semibold text-destructive">
            {isEn ? "Contracted user seat limit reached" : "Limite de usuários contratados atingido"}
          </p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            {isEn ? (
              <>
                Your company has reached its maximum user quota. To add new administrators, managers, or employees,{" "}
                <strong>upgrade your plan</strong> or deactivate inactive users.
              </>
            ) : (
              <>
                Sua empresa atingiu a cota máxima de usuários liberados. Para cadastrar novos administradores, gestores ou colaboradores,{" "}
                <strong>contrate um plano superior</strong> ou remova acessos inativos.
              </>
            )}
          </p>
        </div>
        <div>
          <Link
            href="/configuracoes/assinatura"
            className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            {isEn ? "Upgrade Plan" : "Contratar Plano Superior"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="grid gap-4">
      <FormAlert state={state} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start w-full">
        <Field label={isEn ? "Name" : "Nome"} htmlFor="fullName" errors={state.fieldErrors?.fullName} className="flex-1 min-w-0">
          <Input id="fullName" name="fullName" required placeholder={isEn ? "Full name" : "Nome completo"} />
        </Field>

        <Field label={isEn ? "Email" : "E-mail"} htmlFor="email" errors={state.fieldErrors?.email} className="flex-1 min-w-0">
          <Input id="email" name="email" type="email" required placeholder={isEn ? "email@company.com" : "email@empresa.com.br"} />
        </Field>

        <Field
          label={isEn ? "Access role" : "Perfil de acesso"}
          htmlFor="role"
          hint={roleHints[role]}
          errors={state.fieldErrors?.role}
          className="w-full sm:w-44 shrink-0"
        >
          <NativeSelect
            id="role"
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value as AppRole)}
            className="w-full h-8"
          >
            <option value="colaborador">{isEn ? "Employee" : "Colaborador"}</option>
            <option value="gestor">{isEn ? "Manager" : "Gestor"}</option>
            <option value="admin">{isEn ? "Administrator" : "Administrador"}</option>
          </NativeSelect>
        </Field>

        <div className="grid gap-1.5 shrink-0">
          <span className="hidden sm:block text-sm font-medium invisible select-none" aria-hidden="true">
            {isEn ? "Action" : "Botão"}
          </span>
          <SubmitButton className="w-full sm:w-auto whitespace-nowrap">
            {isEn ? "Send invitation" : "Enviar convite"}
          </SubmitButton>
        </div>
      </div>

      {role === "gestor" ? (
        <label className="flex items-center gap-2 text-sm">
          <NativeCheckbox name="canViewCosts" />
          {isEn ? "Can view individual employee costs" : "Pode ver o custo individual dos colaboradores"}
        </label>
      ) : null}

      {state.link ? <CopyLink link={state.link} /> : null}
    </form>
  );
}
