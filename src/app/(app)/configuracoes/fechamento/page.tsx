import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayISO } from "@/lib/format";
import { endOfMonth, startOfMonth, addDays } from "@/lib/time";
import { PeriodLockForm } from "./period-lock-form";

export const metadata = { title: "Fechamento de período | Apontamento" };

export default async function PeriodLockPage() {
  const [, { locale, dict }] = await Promise.all([requireRole(["admin"]), getServerI18n()]);
  const isEn = locale === "en-US";
  const supabase = await createClient();
  const { data: lock } = await supabase.from("period_locks").select("locked_through, updated_at").maybeSingle();

  const today = todayISO();
  const lastMonthEnd = addDays(startOfMonth(today), -1);

  return (
    <div className="grid gap-6">
      <PageHeader
        title={dict.pages.periodLock.title}
        description={
          isEn
            ? "Blocks new entries and edits up to the chosen date, preserving finalized numbers."
            : "Bloqueia lançamentos e alterações de horas até a data escolhida, preservando os números já apurados."
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>
            {lock?.locked_through
              ? isEn
                ? `Locked through ${formatDate(lock.locked_through, locale)}`
                : `Fechado até ${formatDate(lock.locked_through, locale)}`
              : isEn
                ? "No locked period"
                : "Nenhum período fechado"}
          </CardTitle>
          <CardDescription>
            {isEn
              ? "Managers can still approve or reject time entries in locked periods — only logging and editing hours are locked."
              : "Gestores continuam podendo aprovar ou rejeitar apontamentos de períodos fechados — o que fica travado são as horas."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PeriodLockForm
            lockedThrough={lock?.locked_through ?? null}
            suggestions={[
              {
                label: isEn
                  ? `Lock previous month (through ${formatDate(lastMonthEnd, locale)})`
                  : `Fechar mês anterior (até ${formatDate(lastMonthEnd, locale)})`,
                value: lastMonthEnd,
              },
              {
                label: isEn
                  ? `Lock current month (through ${formatDate(endOfMonth(today), locale)})`
                  : `Fechar mês atual (até ${formatDate(endOfMonth(today), locale)})`,
                value: endOfMonth(today),
              },
            ]}
          />
        </CardContent>
      </Card>
    </div>
  );
}
