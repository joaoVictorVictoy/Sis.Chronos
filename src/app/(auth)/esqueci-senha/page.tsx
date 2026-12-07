"use client";

import Link from "next/link";
import { Suspense, useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { useI18n } from "@/components/i18n-provider";
import { initialActionState } from "@/lib/actions";
import { forgotPasswordAction } from "../actions";

function ForgotPasswordForm() {
  const { dict } = useI18n();
  const [state, formAction] = useActionState(forgotPasswordAction, initialActionState);
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");

  return (
    <Card>
      <CardHeader>
        <CardTitle>{dict.auth.forgotPassword.title}</CardTitle>
        <CardDescription>{dict.auth.forgotPassword.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4">
          <FormAlert state={state} />
          <Field label={dict.auth.forgotPassword.emailLabel} htmlFor="email" errors={state.fieldErrors?.email}>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <SubmitButton className="w-full">{dict.auth.forgotPassword.submit}</SubmitButton>
          <p className="text-center text-sm text-muted-foreground">
            <Link
              href={email ? `/login?email=${encodeURIComponent(email)}` : "/login"}
              className="font-medium text-foreground hover:underline"
            >
              {dict.auth.forgotPassword.backToLogin}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPasswordForm />
    </Suspense>
  );
}
