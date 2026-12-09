"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/session";
import { translateError } from "@/lib/auth/errors";
import { createAccessLink } from "@/lib/server/access-link";
import { getOrigin } from "@/lib/server/origin";
import { parseForm, type ActionState } from "@/lib/actions";
import { isCustomWorkDays, normalizeWorkDays } from "@/lib/time-bank";
import { employeeCostSchema, employeeSchema, roleSchema, updateEmployeeCostSchema } from "@/lib/validation/schemas";

export async function createEmployeeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { tenant } = await requireRole(["admin", "gestor"]);
  const parsed = parseForm(employeeSchema, formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .insert({
      tenant_id: tenant.id,
      full_name: parsed.data.fullName,
      email: parsed.data.email,
      job_title: parsed.data.jobTitle,
      monthly_hours: parsed.data.monthlyHours,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return { error: "Já existe um colaborador com esse e-mail." };
    return { error: translateError(error) };
  }

  revalidatePath("/colaboradores");
  redirect(`/colaboradores/${data.id}`);
}

export async function updateEmployeeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { profile, tenant } = await requireRole(["admin", "gestor"]);
  const parsed = parseForm(employeeSchema.extend({ id: z.uuid() }), formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();

  if (!parsed.data.active) {
    const { data: targetEmp } = await supabase
      .from("employees")
      .select("profile_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (targetEmp?.profile_id) {
      if (targetEmp.profile_id === profile.id) {
        return { error: "Você não pode desativar o seu próprio cadastro." };
      }
      const { data: targetProfile } = await supabase
        .from("profiles")
        .select("role, active")
        .eq("id", targetEmp.profile_id)
        .maybeSingle();
      if (targetProfile) {
        if (profile.role !== "admin" && targetProfile.role === "admin") {
          return { error: "Apenas administradores podem desativar outro administrador." };
        }
        if (targetProfile.role === "admin" && targetProfile.active) {
          const { count: adminCount } = await supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenant.id)
            .eq("role", "admin")
            .eq("active", true);
          if ((adminCount ?? 0) <= 1) {
            return { error: "Não é possível desativar o único administrador ativo da empresa." };
          }
        }
      }
    }
  }

  const normalizedWorkDays = parsed.data.workDays ? normalizeWorkDays(parsed.data.workDays) : null;
  const workDaysToSave =
    normalizedWorkDays && isCustomWorkDays(normalizedWorkDays) ? normalizedWorkDays : null;
  const dailyHoursToSave = parsed.data.dailyHours ?? null;

  const baseUpdate = {
    full_name: parsed.data.fullName,
    email: parsed.data.email,
    job_title: parsed.data.jobTitle,
    monthly_hours: parsed.data.monthlyHours,
    active: parsed.data.active,
    is_active: parsed.data.active,
  };

  let { data: employee, error } = await supabase
    .from("employees")
    .update({
      ...baseUpdate,
      work_days: workDaysToSave,
      daily_hours: dailyHoursToSave,
    })
    .eq("id", parsed.data.id)
    .select("profile_id")
    .single();

  if (
    error &&
    (error.code === "42703" ||
      error.code === "PGRST204" ||
      error.message?.toLowerCase().includes("work_days") ||
      error.message?.toLowerCase().includes("daily_hours"))
  ) {
    if (workDaysToSave !== null || dailyHoursToSave !== null) {
      return {
        error:
          "As colunas de escala semanal ainda não foram criadas no banco de dados. Execute a migração 20260917000028_employee_work_schedule.sql no Supabase.",
      };
    }
    const retry = await supabase
      .from("employees")
      .update(baseUpdate)
      .eq("id", parsed.data.id)
      .select("profile_id")
      .single();
    employee = retry.data;
    error = retry.error;
  }

  if (error) {
    if (error.code === "23505") return { error: "Já existe um colaborador com esse e-mail." };
    return { error: translateError(error) };
  }

  if (employee?.profile_id) {
    let adminClient;
    try {
      adminClient = createAdminClient();
    } catch {
      adminClient = null;
    }
    const client = adminClient ?? supabase;
    await client
      .from("profiles")
      .update({
        full_name: parsed.data.fullName,
        active: parsed.data.active,
      })
      .eq("id", employee.profile_id);
  }

  revalidatePath(`/colaboradores/${parsed.data.id}`);
  revalidatePath("/colaboradores");
  revalidatePath("/configuracoes/usuarios");
  revalidatePath("/inicio");
  revalidatePath("/minhas-analises");
  revalidatePath("/apontamentos");
  revalidatePath("/banco-de-horas");
  return { success: "Dados salvos." };
}

export async function setEmployeeAreasAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { tenant } = await requireRole(["admin", "gestor"]);
  const employeeId = z.uuid().safeParse(formData.get("employeeId"));
  if (!employeeId.success) return { error: "Colaborador inválido." };

  const areaIds = formData.getAll("areaIds").filter((v): v is string => typeof v === "string");

  const supabase = await createClient();
  const { error: delError } = await supabase.from("employee_areas").delete().eq("employee_id", employeeId.data);
  if (delError) return { error: translateError(delError) };

  if (areaIds.length) {
    const { error } = await supabase
      .from("employee_areas")
      .insert(areaIds.map((areaId) => ({ tenant_id: tenant.id, employee_id: employeeId.data, area_id: areaId })));
    if (error) return { error: translateError(error) };
  }

  revalidatePath(`/colaboradores/${employeeId.data}`);
  return { success: "Áreas atualizadas." };
}

export async function setEmployeeCostAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["admin"]);
  const parsed = parseForm(employeeCostSchema, formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_employee_cost", {
    p_employee_id: parsed.data.employeeId,
    p_monthly_salary: parsed.data.monthlySalary,
    p_charges_percent: parsed.data.chargesPercent,
    p_charges_amount: parsed.data.chargesAmount,
    p_benefits: parsed.data.benefits,
    p_monthly_hours: parsed.data.monthlyHours,
    p_valid_from: parsed.data.validFrom,
  });
  if (error) return { error: translateError(error) };

  // Sincroniza as horas mensais vigentes no cadastro do colaborador
  await supabase
    .from("employees")
    .update({ monthly_hours: parsed.data.monthlyHours })
    .eq("id", parsed.data.employeeId);

  revalidatePath(`/colaboradores/${parsed.data.employeeId}`);
  revalidatePath("/colaboradores");
  revalidatePath("/inicio");
  revalidatePath("/minhas-analises");
  revalidatePath("/apontamentos");
  return { success: "Custo registrado com a nova vigência." };
}

export async function updateEmployeeCostAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["admin"]);
  const parsed = parseForm(updateEmployeeCostSchema, formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();

  const { error } = await supabase
    .from("employee_costs")
    .update({
      monthly_salary: parsed.data.monthlySalary,
      charges_percent: parsed.data.chargesPercent,
      charges_amount: parsed.data.chargesAmount,
      benefits: parsed.data.benefits,
      monthly_hours: parsed.data.monthlyHours,
      valid_from: parsed.data.validFrom,
      valid_to: parsed.data.validTo,
    })
    .eq("id", parsed.data.id)
    .eq("employee_id", parsed.data.employeeId);

  if (error) return { error: translateError(error) };

  // Se for a vigência mais recente, sincroniza as horas mensais vigentes no cadastro do colaborador
  const { data: latest } = await supabase
    .from("employee_costs")
    .select("id, monthly_hours")
    .eq("employee_id", parsed.data.employeeId)
    .order("valid_from", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latest?.id === parsed.data.id) {
    await supabase
      .from("employees")
      .update({ monthly_hours: parsed.data.monthlyHours })
      .eq("id", parsed.data.employeeId);
  }

  revalidatePath(`/colaboradores/${parsed.data.employeeId}`);
  revalidatePath("/colaboradores");
  revalidatePath("/dashboard");
  revalidatePath("/inicio");
  revalidatePath("/minhas-analises");
  revalidatePath("/apontamentos");
  return { success: "Vigência de custo atualizada com sucesso." };
}

export async function deleteEmployeeCostAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole(["admin"]);
  const parsed = parseForm(z.object({ id: z.uuid(), employeeId: z.uuid() }), formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();

  // Exclui a vigência de custo
  const { error } = await supabase
    .from("employee_costs")
    .delete()
    .eq("id", parsed.data.id)
    .eq("employee_id", parsed.data.employeeId);

  if (error) return { error: translateError(error) };

  // Se havia vigência anterior que foi fechada com valid_to, reabre a última restante como vigente
  const { data: latestRemaining } = await supabase
    .from("employee_costs")
    .select("id, valid_from, monthly_hours")
    .eq("employee_id", parsed.data.employeeId)
    .order("valid_from", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestRemaining) {
    await supabase
      .from("employee_costs")
      .update({ valid_to: null })
      .eq("id", latestRemaining.id);

    await supabase
      .from("employees")
      .update({ monthly_hours: latestRemaining.monthly_hours })
      .eq("id", parsed.data.employeeId);
  } else {
    await supabase
      .from("employees")
      .update({ monthly_hours: null })
      .eq("id", parsed.data.employeeId);
  }

  revalidatePath(`/colaboradores/${parsed.data.employeeId}`);
  revalidatePath("/colaboradores");
  revalidatePath("/dashboard");
  revalidatePath("/inicio");
  revalidatePath("/minhas-analises");
  revalidatePath("/apontamentos");
  return { success: "Vigência de custo excluída." };
}

const grantAccessSchema = z.object({
  employeeId: z.uuid(),
  email: z.email("Informe um e-mail válido.").trim().toLowerCase(),
  fullName: z.string().trim().min(2),
  role: roleSchema,
});

/** Convida o colaborador para acessar o sistema, já vinculado ao cadastro. */
export async function grantAccessAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { tenant } = await requireRole(["admin"]);
  const parsed = parseForm(grantAccessSchema, formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();

  // Valida o limite de usuários caso a empresa tenha cota configurada pelo Super Admin
  if (tenant.max_users !== null && tenant.max_users !== undefined && tenant.max_users > 0) {
    const [{ count: membersCount }, { count: pendingInvitesCount }] = await Promise.all([
      supabase.from("profiles").select("*", { count: "exact", head: true }).eq("tenant_id", tenant.id),
      supabase
        .from("invitations")
        .select("*", { count: "exact", head: true })
        .eq("tenant_id", tenant.id)
        .is("accepted_at", null),
    ]);

    const totalInUse = (membersCount ?? 0) + (pendingInvitesCount ?? 0);
    if (totalInUse >= tenant.max_users) {
      return {
        error: `Limite de usuários atingido (${totalInUse}/${tenant.max_users}). Sua empresa já atingiu o máximo de usuários permitidos. Para liberar o acesso deste colaborador, é necessário contratar um plano superior. Entre em contato com a administração para realizar o upgrade.`,
      };
    }
  }

  const { error } = await supabase.from("invitations").insert({
    tenant_id: tenant.id,
    email: parsed.data.email,
    full_name: parsed.data.fullName,
    role: parsed.data.role,
    employee_id: parsed.data.employeeId,
  });
  if (error) {
    if (error.code === "23505") return { error: "Já existe um convite pendente para este e-mail." };
    return { error: translateError(error) };
  }

  revalidatePath(`/colaboradores/${parsed.data.employeeId}`);

  // Tenta o e-mail automático primeiro; só gera link manual se o envio falhar
  // (evitando que generateLink invalide o token do e-mail recém-enviado).
  try {
    const admin = createAdminClient();
    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(parsed.data.email);
    if (!inviteError) {
      return {
        success: `Convite enviado por e-mail para ${parsed.data.email}. Se não chegar, use "Gerar link" na tela de usuários.`,
      };
    }
  } catch {
    // Segue para o link copiável abaixo
  }

  const origin = await getOrigin();
  const gerado = await createAccessLink(parsed.data.email, origin);

  if ("error" in gerado) {
    return {
      success: `Convite registrado, mas não foi possível enviar o e-mail nem gerar o link (${gerado.error}).`,
    };
  }

  return {
    success: `Convite criado para ${parsed.data.email}. Envie o link de acesso direto abaixo:`,
    link: gerado.link,
  };
}

export async function toggleEmployeeActiveAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { tenant, profile } = await requireRole(["admin", "gestor"]);
  const parsed = parseForm(
    z.object({
      id: z.uuid(),
      active: z.enum(["true", "false"]).transform((v) => v === "true"),
    }),
    formData,
  );
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();

  const { data: currentEmp } = await supabase
    .from("employees")
    .select("profile_id, full_name")
    .eq("id", parsed.data.id)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (!currentEmp) {
    return { error: "Colaborador não encontrado." };
  }

  if (currentEmp.profile_id) {
    if (!parsed.data.active && currentEmp.profile_id === profile.id) {
      return { error: "Você não pode desativar o seu próprio cadastro." };
    }

    const { data: targetProfile } = await supabase
      .from("profiles")
      .select("role, active")
      .eq("id", currentEmp.profile_id)
      .eq("tenant_id", tenant.id)
      .maybeSingle();

    if (targetProfile) {
      if (profile.role !== "admin" && targetProfile.role === "admin") {
        return { error: "Apenas administradores podem alterar o status de outro administrador." };
      }

      if (!parsed.data.active && targetProfile.role === "admin" && targetProfile.active) {
        const { count: adminCount } = await supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenant.id)
          .eq("role", "admin")
          .eq("active", true);

        if ((adminCount ?? 0) <= 1) {
          return { error: "Não é possível desativar o único administrador ativo da empresa." };
        }
      }
    }
  }

  const { data: employee, error } = await supabase
    .from("employees")
    .update({ active: parsed.data.active, is_active: parsed.data.active })
    .eq("id", parsed.data.id)
    .select("profile_id, full_name")
    .single();

  if (error) return { error: translateError(error) };

  // Sincroniza o bloqueio/desbloqueio no profile usando adminClient (funciona para gestor e admin)
  if (employee?.profile_id) {
    let adminClient;
    try {
      adminClient = createAdminClient();
    } catch {
      adminClient = null;
    }
    const client = adminClient ?? supabase;
    await client.from("profiles").update({ active: parsed.data.active }).eq("id", employee.profile_id);
  }

  revalidatePath("/colaboradores");
  revalidatePath(`/colaboradores/${parsed.data.id}`);
  revalidatePath("/dashboard");
  revalidatePath("/apontamentos");

  return {
    success: parsed.data.active
      ? `Colaborador "${employee?.full_name}" ativado com sucesso.`
      : `Colaborador "${employee?.full_name}" desativado. Novos lançamentos e acessos foram bloqueados.`,
  };
}

export async function deleteEmployeeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { tenant, profile } = await requireRole(["admin", "gestor"]);
  const parsed = parseForm(z.object({ id: z.uuid() }), formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();

  // 1. Busca o colaborador
  const { data: employee, error: fetchErr } = await supabase
    .from("employees")
    .select("id, full_name, email, profile_id, tenant_id")
    .eq("id", parsed.data.id)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (fetchErr || !employee) {
    return { error: "Colaborador não encontrado." };
  }

  // 2. Não permite que o usuário exclua a si mesmo
  if (employee.profile_id === profile.id) {
    return { error: "Você não pode excluir o seu próprio cadastro de colaborador." };
  }

  // 3. Validações de segurança para perfis vinculados
  if (employee.profile_id) {
    const { data: targetProfile } = await supabase
      .from("profiles")
      .select("id, role, active")
      .eq("id", employee.profile_id)
      .eq("tenant_id", tenant.id)
      .maybeSingle();

    if (targetProfile) {
      if (profile.role !== "admin" && targetProfile.role === "admin") {
        return { error: "Apenas administradores podem excluir outro administrador." };
      }

      if (targetProfile.role === "admin" && targetProfile.active) {
        const { count: adminCount } = await supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenant.id)
          .eq("role", "admin")
          .eq("active", true);

        if ((adminCount ?? 0) <= 1) {
          return { error: "Não é possível excluir o único administrador ativo da empresa." };
        }
      }
    }
  }

  // 4. Exclui o colaborador da tabela employees (as FKs possuem ON DELETE CASCADE)
  const { error: delErr } = await supabase
    .from("employees")
    .delete()
    .eq("id", employee.id)
    .eq("tenant_id", tenant.id);

  if (delErr) {
    return { error: translateError(delErr) };
  }

  // 5. Remove convites pendentes e limpa perfil/acesso se houver
  await supabase
    .from("invitations")
    .delete()
    .eq("tenant_id", tenant.id)
    .eq("employee_id", employee.id);

  if (employee.profile_id) {
    let admin = null;
    try {
      admin = createAdminClient();
    } catch {
      admin = null;
    }

    if (admin) {
      try {
        await admin
          .from("profiles")
          .delete()
          .eq("id", employee.profile_id)
          .eq("tenant_id", tenant.id);

        await admin.auth.admin.deleteUser(employee.profile_id);
      } catch {
        // Silencia erro se usuário auth já não existir
      }
    }
  }

  revalidatePath("/colaboradores");
  revalidatePath("/configuracoes/usuarios");
  revalidatePath("/dashboard");
  revalidatePath("/apontamentos");
  revalidatePath("/minhas-analises");

  redirect("/colaboradores");
}
