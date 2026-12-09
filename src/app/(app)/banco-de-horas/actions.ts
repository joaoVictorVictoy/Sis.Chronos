"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  isValidYearMonth,
  parseDurationToMinutes,
  TIME_BANK_MIN_START_MONTH,
  type TimeBankAdjustmentKind,
} from "@/lib/time-bank";

const ALLOWED_KINDS = new Set<TimeBankAdjustmentKind>(["ajuste", "compensacao", "quitacao", "saldo_inicial"]);

export type TimeBankActionResult = {
  error?: string;
  success?: string;
};

export async function createTimeBankAdjustmentAction(input: {
  employeeId: string;
  referenceMonth: string; // YYYY-MM
  direction: "credit" | "debit";
  duration: string;
  kind: TimeBankAdjustmentKind;
  notes?: string;
}): Promise<TimeBankActionResult> {
  const { tenant, profile } = await requireRole(["admin", "gestor"]);

  if (!input.employeeId) {
    return { error: "Selecione um colaborador." };
  }
  if (!isValidYearMonth(input.referenceMonth)) {
    return { error: "Mês de referência inválido." };
  }
  if (input.referenceMonth < TIME_BANK_MIN_START_MONTH) {
    return { error: "O banco de horas contabiliza a partir de Outubro/2026." };
  }
  if (!ALLOWED_KINDS.has(input.kind)) {
    return { error: "Tipo de ajuste inválido." };
  }

  const absMinutes = parseDurationToMinutes(input.duration);
  if (!absMinutes) {
    return { error: "Informe uma duração válida maior que zero (ex.: 02:30 ou 2,5)." };
  }
  if (absMinutes > 60 * 500) {
    return { error: "Valor de ajuste excede o limite permitido (500h)." };
  }

  const signedMinutes = input.direction === "debit" ? -absMinutes : absMinutes;
  const supabase = await createClient();

  // Confirma que o colaborador pertence ao tenant
  const { data: emp } = await supabase
    .from("employees")
    .select("id")
    .eq("id", input.employeeId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (!emp) {
    return { error: "Colaborador não encontrado na empresa." };
  }

  const { error } = await supabase.from("time_bank_adjustments").insert({
    tenant_id: tenant.id,
    employee_id: input.employeeId,
    reference_month: `${input.referenceMonth}-01`,
    minutes: signedMinutes,
    kind: input.kind,
    notes: input.notes?.trim() || null,
    created_by: profile.id,
  });

  if (error) {
    if (
      error.code === "42P01" ||
      error.code === "PGRST205" ||
      error.message?.toLowerCase().includes("time_bank_adjustments")
    ) {
      return {
        error:
          "A tabela de ajustes do banco de horas ainda não foi criada no banco de dados. Execute a migração 20260917000027_time_bank_adjustments.sql.",
      };
    }
    return { error: error.message || "Não foi possível salvar o ajuste." };
  }

  revalidatePath("/banco-de-horas");
  revalidatePath("/minhas-analises");
  return { success: "Ajuste registrado no banco de horas." };
}

export async function deleteTimeBankAdjustmentAction(adjustmentId: string): Promise<TimeBankActionResult> {
  const { tenant } = await requireRole(["admin", "gestor"]);
  if (!adjustmentId) return { error: "Ajuste inválido." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("time_bank_adjustments")
    .delete()
    .eq("id", adjustmentId)
    .eq("tenant_id", tenant.id);

  if (error) {
    return { error: error.message || "Não foi possível excluir o ajuste." };
  }

  revalidatePath("/banco-de-horas");
  revalidatePath("/minhas-analises");
  return { success: "Ajuste removido do banco de horas." };
}
