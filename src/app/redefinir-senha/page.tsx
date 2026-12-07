"use client";

import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/components/i18n-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { initialActionState } from "@/lib/actions";
import { resetPasswordAction } from "./actions";

function ResetPasswordForm() {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const [state, formAction] = useActionState(resetPasswordAction, initialActionState);
  // Quem chega por convite ainda não tem senha: o texto muda para não confundir
  const convite = useSearchParams().get("convite") === "1";

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>
          {convite
            ? isEn
              ? "Welcome! Create your password"
              : "Bem-vindo! Crie sua senha"
            : isEn
              ? "New password"
              : "Nova senha"}
        </CardTitle>
        <CardDescription>
          {convite
            ? isEn
              ? "Your access is ready. Set a password to sign in from now on."
              : "Seu acesso já está liberado. Defina uma senha para entrar a partir de agora."
            : isEn
              ? "Set the password you will use to sign in."
              : "Defina a senha que você usará para entrar."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4">
          <FormAlert state={state} />
          <Field
            label={isEn ? "Password" : "Senha"}
            htmlFor="password"
            hint={isEn ? "Minimum 8 characters." : "Mínimo de 8 caracteres."}
            errors={state.fieldErrors?.password}
          >
            <Input id="password" name="password" type="password" autoComplete="new-password" required />
          </Field>
          <Field
            label={isEn ? "Confirm password" : "Confirmar senha"}
            htmlFor="confirmPassword"
            errors={state.fieldErrors?.confirmPassword}
          >
            <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
          </Field>
          <SubmitButton className="w-full">
            {convite
              ? isEn
                ? "Create password and sign in"
                : "Criar senha e entrar"
              : isEn
                ? "Save password"
                : "Salvar senha"}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-6">
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
