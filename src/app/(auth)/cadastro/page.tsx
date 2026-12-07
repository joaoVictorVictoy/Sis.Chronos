"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FormAlert, SubmitButton } from "@/components/form";
import { useI18n } from "@/components/i18n-provider";
import { initialActionState } from "@/lib/actions";
import { signupAction } from "../actions";

export default function SignupPage() {
  const { dict } = useI18n();
  const [state, formAction] = useActionState(signupAction, initialActionState);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{dict.auth.signup.title}</CardTitle>
        <CardDescription>
          {dict.auth.signup.descriptionBefore}
          <span className="font-medium text-foreground">{dict.auth.signup.corporateEmail}</span>
          {dict.auth.signup.descriptionAfter}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4">
          <FormAlert state={state} />
          <Field label={dict.auth.signup.emailLabel} htmlFor="email" errors={state.fieldErrors?.email}>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field
            label={dict.auth.signup.passwordLabel}
            htmlFor="password"
            hint={dict.auth.signup.passwordHint}
            errors={state.fieldErrors?.password}
          >
            <Input id="password" name="password" type="password" autoComplete="new-password" required />
          </Field>
          <Field
            label={dict.auth.signup.confirmPasswordLabel}
            htmlFor="confirmPassword"
            errors={state.fieldErrors?.confirmPassword}
          >
            <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
          </Field>
          <SubmitButton className="w-full">{dict.auth.signup.submit}</SubmitButton>
          <p className="text-center text-sm text-muted-foreground">
            {dict.auth.signup.alreadyHaveAccount}{" "}
            <Link href="/login" className="font-medium text-foreground hover:underline">
              {dict.auth.signup.signIn}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
