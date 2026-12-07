import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/database.types";
import { AreaForm, AreasTable } from "./areas-client";

export const metadata = { title: "Áreas de atuação | Apontamento" };

export default async function AreasPage() {
  const [, { locale, dict }] = await Promise.all([requireRole(["admin", "gestor"]), getServerI18n()]);
  const isEn = locale === "en-US";
  const supabase = await createClient();
  const { data: areas } = await supabase
    .from("areas")
    .select("*, activities(count)")
    .order("name");

  return (
    <div className="grid gap-6">
      <PageHeader
        title={dict.pages.areas.title}
        description={
          isEn
            ? "Group activities, team members, and clients — and analyze profitability by area."
            : "Agrupam atividades, colaboradores e clientes — e permitem analisar a rentabilidade por área."
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{isEn ? "New area" : "Nova área"}</CardTitle>
          <CardDescription>
            {isEn ? "e.g., Accounting, Tax, Consulting, Engineering." : "Ex.: Contábil, Fiscal, Consultoria, Desenvolvimento."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AreaForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{isEn ? "Registered areas" : "Áreas cadastradas"}</CardTitle>
          <CardDescription>
            {isEn
              ? "Inactive areas do not appear in new records or time entries."
              : "Áreas inativas não aparecem nos novos cadastros e apontamentos."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AreasTable areas={(areas ?? []) as (Tables<"areas"> & { activities: { count: number }[] })[]} />
        </CardContent>
      </Card>
    </div>
  );
}
