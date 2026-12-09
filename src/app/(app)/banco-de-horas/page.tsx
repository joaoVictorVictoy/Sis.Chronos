import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { getTeamTimeBankReport } from "@/lib/server/time-bank";
import { TimeBankClient } from "./time-bank-client";

export const metadata = { title: "Banco de Horas | Apontamento" };

export default async function TimeBankPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const [params, , { locale }] = await Promise.all([
    searchParams,
    requireRole(["admin", "gestor"]),
    getServerI18n(),
  ]);

  const requestedMonth = typeof params.mes === "string" ? params.mes : undefined;
  const report = await getTeamTimeBankReport(requestedMonth);

  return <TimeBankClient report={report} initialLocale={locale} />;
}
