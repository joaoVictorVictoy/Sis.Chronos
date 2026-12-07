import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/database.types";
import { ActivitiesTable, ActivityForm } from "./activities-client";

export const metadata = { title: "Atividades | Apontamento" };

export default async function ActivitiesPage() {
  const [{ profile }, { locale, dict }] = await Promise.all([
    requireRole(["admin", "gestor", "colaborador"]),
    getServerI18n(),
  ]);
  const isEn = locale === "en-US";
  const canManage = profile.role === "admin" || profile.role === "gestor";
  const supabase = await createClient();

  const [{ data: activities }, { data: areas }, { data: clients }, { data: clientAreas }] = await Promise.all([
    supabase.from("activities").select("*, time_entries(count)").order("name"),
    supabase.from("areas").select("id, name, active").order("name"),
    supabase.from("clients").select("id, legal_name, trade_name, active").order("legal_name"),
    supabase.from("client_areas").select("client_id, area_id"),
  ]);

  const areaOptions = (areas ?? []) as Pick<Tables<"areas">, "id" | "name" | "active">[];
  const clientOptions = (clients ?? [])
    .map((c) => ({
      id: c.id,
      name: c.trade_name || c.legal_name,
      active: c.active,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
  const clientAreaOptions = (clientAreas ?? []).map((ca) => ({
    clientId: ca.client_id,
    areaId: ca.area_id,
  }));

  return (
    <div className="grid gap-6">
      <PageHeader
        title={dict.pages.activities.title}
        description={
          isEn
            ? "Activities linked to Clients and Practice Areas. Billable flags feed productivity reports."
            : "Atividades vinculadas aos Clientes e às Áreas de consultoria. A marcação faturável alimenta os relatórios de produtividade."
        }
      />

      {areaOptions.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "Register an area first" : "Cadastre uma área primeiro"}</CardTitle>
            <CardDescription>
              {isEn ? "Activities belong to a practice area. " : "Atividades pertencem a uma área de atuação. "}
              <Link href="/cadastros/areas" className="font-medium text-foreground underline">
                {isEn ? "Register areas" : "Cadastrar áreas"}
              </Link>
              .
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "New activity" : "Nova atividade"}</CardTitle>
            <CardDescription>
              {isEn
                ? "e.g., Financial BPO, Strategic Planning, Discovery Workshop."
                : "Ex.: BPO Financeiro, Planejamento Estratégico, Levantamento de informações."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityForm
              areas={areaOptions}
              clients={clientOptions}
              clientAreas={clientAreaOptions}
              canManage={canManage}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <ActivitiesTable
          activities={(activities ?? []) as (Tables<"activities"> & { time_entries: { count: number }[] })[]}
          areas={areaOptions}
          clients={clientOptions}
          canManage={canManage}
        />
      </Card>
    </div>
  );
}
