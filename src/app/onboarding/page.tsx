import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SignOutButton } from "@/components/sign-out-button";
import { getAppContext, getUser, checkIsSuperAdminEmail } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { emailDomain, isPublicEmailDomain } from "@/lib/email-domain";
import { OnboardingForm } from "./onboarding-form";

export const metadata = { title: "Criar empresa | Apontamento" };

export default async function OnboardingPage() {
  const [user, { locale }] = await Promise.all([getUser(), getServerI18n()]);
  const isEn = locale === "en-US";
  if (!user) redirect("/login");

  const ctx = await getAppContext();
  if (ctx) redirect("/inicio");

  // Convite criado depois do cadastro: vincula agora.
  const supabase = await createClient();
  const { data: tenantId } = await supabase.rpc("accept_pending_invitation");
  if (tenantId) redirect("/inicio");

  const domain = emailDomain(user.email);
  const isSuper = await checkIsSuperAdminEmail(user.email);

  // Empresa é identificada pelo domínio corporativo: e-mail pessoal não serve (exceto para o Super Admin do sistema)
  if (!isSuper && (!domain || isPublicEmailDomain(domain))) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-muted/40 p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>{isEn ? "Use your corporate email" : "Use seu e-mail corporativo"}</CardTitle>
            <CardDescription>
              {isEn ? (
                <>
                  You signed in with <span className="font-medium text-foreground">{user.email}</span>. Companies are
                  identified by their email domain (e.g. @yourcompany.com) — that&apos;s how your team automatically
                  joins the right workspace upon signup.
                </>
              ) : (
                <>
                  Você entrou com <span className="font-medium text-foreground">{user.email}</span>. A empresa é
                  identificada pelo domínio do e-mail (ex.: @suaempresa.com.br) — é assim que sua equipe entra
                  automaticamente na empresa certa ao se cadastrar.
                </>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              {isEn
                ? "Sign out and create an account with your company email. If someone on your team already created the company, ask for an invite — then any email works."
                : "Saia e crie a conta com seu e-mail da empresa. Se alguém da sua equipe já criou a empresa, peça um convite: aí qualquer e-mail funciona."}
            </p>
            <SignOutButton variant="outline" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-6">
      <OnboardingForm email={user.email ?? ""} domain={domain ?? ""} />
    </div>
  );
}
