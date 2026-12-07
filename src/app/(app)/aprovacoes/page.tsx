import { EmptyState, PageHeader } from "@/components/page-header";
import { ExportMenu } from "@/components/export-menu";
import { InfoTooltip } from "@/components/info-tooltip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/server/metrics";
import { formatHours } from "@/lib/format";
import type { Tables } from "@/lib/database.types";
import { ApprovalList } from "./approval-list";

import { DeletionApprovalList } from "./deletion-approval-list";

export const metadata = { title: "Aprovações | Apontamento" };

export type PendingEntry = Tables<"time_entries"> & {
  employees: Pick<Tables<"employees">, "id" | "full_name"> | null;
  activities: Pick<Tables<"activities">, "id" | "name"> | null;
  clients: Pick<Tables<"clients">, "legal_name" | "trade_name"> | null;
  contracts: (Pick<Tables<"contracts">, "id" | "name"> & {
    clients: Pick<Tables<"clients">, "legal_name" | "trade_name"> | null;
  }) | null;
};

export default async function ApprovalsPage() {
  const [, { locale, dict }] = await Promise.all([requireRole(["admin", "gestor"]), getServerI18n()]);
  const isEn = locale === "en-US";
  const supabase = await createClient();

  const [pendingData, deletionData] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase
        .from("time_entries")
        .select(
          "*, employees(id, full_name), activities(id, name), clients(legal_name, trade_name), contracts(id, name, clients(legal_name, trade_name))",
        )
        .eq("status", "pendente")
        .order("entry_date", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages((from, to) =>
      supabase
        .from("time_entries")
        .select(
          "*, employees(id, full_name), activities(id, name), clients(legal_name, trade_name), contracts(id, name, clients(legal_name, trade_name))",
        )
        .not("deletion_requested_at", "is", null)
        .order("deletion_requested_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  const entries = (pendingData ?? []) as unknown as PendingEntry[];
  const deletionRequests = (deletionData ?? []) as unknown as PendingEntry[];

  const totalMinutes = entries.reduce((sum, e) => sum + e.minutes, 0);
  const totalDeletionMinutes = deletionRequests.reduce((sum, e) => sum + e.minutes, 0);

  return (
    <div className="grid gap-6">
      <PageHeader
        title={isEn ? "Approvals & Requests" : "Aprovações e Solicitações"}
        description={
          isEn
            ? "Time entry management. Review new logs, requested corrections, and deletion requests."
            : "Gestão de apontamentos de horas. Revise novos lançamentos, correções solicitadas e pedidos de exclusão."
        }
        descriptionAsTooltip
      >
        <ExportMenu
          dataset="apontamentos"
          label={isEn ? "Export entries" : "Exportar apontamentos"}
          scope="todos"
        />
      </PageHeader>

      {/* Seção 1: Solicitações de Exclusão */}
      <Card className={deletionRequests.length > 0 ? "border-amber-500/50 shadow-sm" : ""}>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <span>{dict.approvals.deletionRequestsTab}</span>
              {deletionRequests.length > 0 ? (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {deletionRequests.length} {isEn ? "pending" : "pendente(s)"} ·{" "}
                  {formatHours(totalDeletionMinutes / 60)}
                </span>
              ) : null}
              <InfoTooltip
                side="right"
                text={
                  isEn
                    ? "Previously approved entries whose deletion was requested by team members with justification."
                    : "Apontamentos já aprovados cuja exclusão foi solicitada por colaboradores com justificativa."
                }
              />
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {deletionRequests.length === 0 ? (
            <EmptyState>{dict.approvals.noDeletionRequests}</EmptyState>
          ) : (
            <DeletionApprovalList requests={deletionRequests} />
          )}
        </CardContent>
      </Card>

      {/* Seção 2: Apontamentos Pendentes (novos ou corrigidos) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span>
              {dict.approvals.pendingEntriesTab} · {entries.length}{" "}
              {isEn ? "record(s)" : "registro(s)"} ({formatHours(totalMinutes / 60)})
            </span>
            <InfoTooltip
              side="right"
              text={
                isEn
                  ? "Entries awaiting approval or updated by team members. Select items to approve or reject."
                  : "Apontamentos aguardando aprovação ou corrigidos por colaboradores. Selecione os itens para aprovar ou rejeitar."
              }
            />
          </CardTitle>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? (
            <EmptyState>{dict.approvals.noPendingEntries}</EmptyState>
          ) : (
            <ApprovalList entries={entries} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
