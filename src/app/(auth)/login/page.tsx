"use client";

import Link from "next/link";
import { Suspense, useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { useI18n } from "@/components/i18n-provider";
import { initialActionState } from "@/lib/actions";
import { loginAction } from "../actions";

function LoginForm() {
  const { dict } = useI18n();
  const [state, formAction] = useActionState(loginAction, initialActionState);
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [lastReturnedEmail, setLastReturnedEmail] = useState<string | undefined>(undefined);

  if (state.email && state.email !== lastReturnedEmail) {
    setLastReturnedEmail(state.email);
    setEmail(state.email);
  }

  // Mensagem vinda de um link de e-mail que não pôde ser usado
  const erro = params.get("erro");
  const aviso = erro === "link-invalido" ? dict.auth.login.invalidLink : erro;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{dict.auth.login.title}</CardTitle>
        <CardDescription>{dict.auth.login.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4">
          <input type="hidden" name="next" value={next} />
          <FormAlert state={aviso && !state.error ? { ...state, error: aviso } : state} />
          <Field label={dict.auth.login.emailLabel} htmlFor="email" errors={state.fieldErrors?.email}>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder={dict.auth.login.emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label={dict.auth.login.passwordLabel} htmlFor="password" errors={state.fieldErrors?.password}>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <SubmitButton className="w-full">{dict.auth.login.submit}</SubmitButton>
          <div className="flex items-center justify-between text-sm">
            <Link
              href={email ? `/esqueci-senha?email=${encodeURIComponent(email)}` : "/esqueci-senha"}
              className="text-muted-foreground hover:underline"
            >
              {dict.auth.login.forgotPassword}
            </Link>
            <Link href="/cadastro" className="font-medium hover:underline">
              {dict.auth.login.createAccount}
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
