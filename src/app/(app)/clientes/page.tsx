import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/database.types";
import { ClientsTable, NewClientForm } from "./clients-client";

export const metadata = { title: "Clientes | Apontamento" };

export default async function ClientsPage() {
  const [{ profile }, { locale, dict }] = await Promise.all([requireRole(["admin", "gestor"]), getServerI18n()]);
  const isEn = locale === "en-US";
  const isAdmin = profile.role === "admin";
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("*, contracts(count)").order("legal_name");
  const clients = ((data ?? []) as (Tables<"clients"> & { contracts: { count: number }[] })[]).sort((a, b) =>
    (a.trade_name || a.legal_name).localeCompare(b.trade_name || b.legal_name, locale, { numeric: true }),
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title={dict.pages.clients.titleOperational}
        description={
          isAdmin
            ? isEn
              ? "Each client can have one or more contracts — where profitability is measured."
              : "Cada cliente pode ter um ou mais contratos — é onde a rentabilidade é medida."
            : isEn
              ? "Register and track clients and their activities."
              : "Cadastro e acompanhamento de clientes e suas atividades."
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{dict.pages.clients.newClient}</CardTitle>
          <CardDescription>
            {isAdmin
              ? isEn
                ? "Contracts are registered inside each client record."
                : "Os contratos são cadastrados dentro do cliente."
              : isEn
                ? "Register a new client company."
                : "Cadastre uma nova empresa cliente."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NewClientForm />
        </CardContent>
      </Card>

      <Card>
        <ClientsTable clients={clients} isAdmin={isAdmin} />
      </Card>
    </div>
  );
}
