import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { CompanyForm, DomainForm } from "./company-form";

export const metadata = { title: "Empresa | Apontamento" };

export default async function CompanyPage() {
  const [{ tenant }, { locale, dict }] = await Promise.all([requireRole(["admin"]), getServerI18n()]);
  const isEn = locale === "en-US";

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{dict.pages.companySettings.title}</h1>
        <p className="text-muted-foreground">
          {isEn
            ? "Company profile and parameters used in profitability calculations."
            : "Dados da empresa e parâmetros usados nos cálculos de rentabilidade."}
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>{isEn ? "Corporate domain" : "Domínio corporativo"}</CardTitle>
          <CardDescription>
            {isEn
              ? "Connects each person to the right company: anyone signing up with an email from this domain joins automatically."
              : "É o que liga cada pessoa à empresa certa: quem se cadastra com um e-mail do domínio entra automaticamente."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DomainForm tenant={tenant} />
        </CardContent>
      </Card>

      <CompanyForm tenant={tenant} />
    </div>
  );
}
