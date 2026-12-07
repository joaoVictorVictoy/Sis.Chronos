"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { fromSystemAnnouncements } from "@/lib/supabase/announcements";
import { parseForm, type ActionState } from "@/lib/actions";
import { translateError } from "@/lib/auth/errors";
import { emailDomain, isPublicEmailDomain } from "@/lib/email-domain";
import { createAccessLink } from "@/lib/server/access-link";
import { getOrigin } from "@/lib/server/origin";
import {
  superAdminCreateTenantSchema,
  superAdminUpdateTenantSchema,
} from "@/lib/validation/schemas";
import { savePlatformSettings } from "./platform-settings";
import { setCustomMrrInNotes } from "@/lib/subscription/mrr";

/** Data simples (YYYY-MM-DD) vira fim do dia em Brasília; outros formatos passam intactos. */
function endOfDayBrt<T extends string | null | undefined>(value: T): T | string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T23:59:59-03:00`;
  }
  return value;
}

export async function toggleTenantStatusAction(tenantId: string, currentStatus: string) {
  await requireSuperAdmin();
  const admin = createAdminClient();

  const nextStatus = currentStatus === "suspended" ? "manual_active" : "suspended";

  const { error } = await admin
    .from("tenants")
    .update({ subscription_status: nextStatus })
    .eq("id", tenantId);

  if (error) {
    throw new Error(translateError(error));
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
}

export async function extendTrialAction(tenantId: string, daysToAdd: number) {
  await requireSuperAdmin();
  const admin = createAdminClient();

  const newTrialEnd = new Date(Date.now() + daysToAdd * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await admin
    .from("tenants")
    .update({
      subscription_status: "trialing",
      trial_ends_at: newTrialEnd,
    })
    .eq("id", tenantId);

  if (error) {
    throw new Error(translateError(error));
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
}

export async function renewSubscriptionAction(tenantId: string, daysToAdd: number) {
  await requireSuperAdmin();
  const admin = createAdminClient();

  if (!Number.isFinite(daysToAdd) || daysToAdd <= 0) {
    throw new Error("Quantidade de dias para renovação inválida.");
  }

  const { data: tenant, error: fetchErr } = await admin
    .from("tenants")
    .select("current_period_end")
    .eq("id", tenantId)
    .single();

  if (fetchErr || !tenant) {
    throw new Error("Empresa não encontrada.");
  }

  const currentEndMs = tenant.current_period_end
    ? new Date(tenant.current_period_end).getTime()
    : 0;
  const baseMs = Math.max(Date.now(), Number.isFinite(currentEndMs) ? currentEndMs : 0);
  const newPeriodEnd = new Date(baseMs + daysToAdd * 86400000).toISOString();

  const { error } = await admin
    .from("tenants")
    .update({
      subscription_status: "manual_active",
      current_period_end: newPeriodEnd,
    })
    .eq("id", tenantId);

  if (error) {
    throw new Error(translateError(error));
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");

  return { newPeriodEnd };
}

export async function deleteTenantAction(tenantId: string) {
  const { user } = await requireSuperAdmin();
  const admin = createAdminClient();

  // 1. Busca perfis da empresa para limpar usuários do Auth se necessário
  const { data: profiles } = await admin
    .from("profiles")
    .select("id")
    .eq("tenant_id", tenantId);

  // 2. Apaga a empresa (o cascade do Postgres apaga automaticamente contratos, colaboradores, apontamentos, etc.)
  const { error } = await admin.from("tenants").delete().eq("id", tenantId);
  if (error) {
    throw new Error(translateError(error));
  }

  // 3. Remove os logins correspondentes do Auth (exceto se for o próprio Super Admin logado)
  if (profiles && profiles.length > 0) {
    for (const p of profiles) {
      if (p.id !== user.id) {
        try {
          await admin.auth.admin.deleteUser(p.id);
        } catch {
          // ignora caso o usuário do Auth já não exista mais
        }
      }
    }
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
}

export async function updateTenantSubscriptionAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = parseForm(superAdminUpdateTenantSchema, formData);
  if (!parsed.ok) return parsed.state;

  const admin = createAdminClient();

  // Se veio customMrr, atualiza dentro de manualNotes
  const finalNotes = setCustomMrrInNotes(parsed.data.manualNotes, parsed.data.customMrr);

  const { error } = await admin
    .from("tenants")
    .update({
      subscription_status: parsed.data.subscriptionStatus,
      billing_mode: parsed.data.billingMode,
      plan_tier: parsed.data.planTier,
      current_period_end: endOfDayBrt(parsed.data.currentPeriodEnd),
      max_users: parsed.data.maxUsers,
      manual_notes: finalNotes,
    })
    .eq("id", parsed.data.tenantId);

  if (error) return { error: translateError(error) };

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
  return { success: "Assinatura da empresa atualizada com sucesso." };
}

export async function updateTenantMaxUsersAction(tenantId: string, maxUsers: number | null) {
  await requireSuperAdmin();
  const admin = createAdminClient();

  const { error } = await admin
    .from("tenants")
    .update({ max_users: maxUsers })
    .eq("id", tenantId);

  if (error) {
    throw new Error(translateError(error));
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
}

export type CreateTenantResultState = ActionState & {
  accessLink?: string;
};

export async function createTenantByAdminAction(
  _prev: CreateTenantResultState,
  formData: FormData
): Promise<CreateTenantResultState> {
  await requireSuperAdmin();
  const parsed = parseForm(superAdminCreateTenantSchema, formData);
  if (!parsed.ok) return parsed.state;

  const admin = createAdminClient();
  const rawDomain = emailDomain(parsed.data.ownerEmail);
  const domain = rawDomain && !isPublicEmailDomain(rawDomain) ? rawDomain : null;

  const finalNotes = setCustomMrrInNotes(parsed.data.manualNotes, parsed.data.customMrr);

  // 1. Cria a empresa
  const { data: newTenant, error: tenantErr } = await admin
    .from("tenants")
    .insert({
      name: parsed.data.companyName,
      cnpj: parsed.data.cnpj,
      email_domain: domain,
      subscription_status: parsed.data.subscriptionStatus,
      billing_mode: "manual",
      plan_tier: parsed.data.planTier,
      current_period_end: endOfDayBrt(parsed.data.currentPeriodEnd),
      max_users: parsed.data.maxUsers,
      manual_notes: finalNotes,
    })
    .select("id")
    .single();

  if (tenantErr || !newTenant) {
    return { error: tenantErr ? translateError(tenantErr) : "Falha ao criar empresa." };
  }

  // 2. Cria convite de administrador para o responsável
  const { error: invErr } = await admin.from("invitations").insert({
    tenant_id: newTenant.id,
    email: parsed.data.ownerEmail,
    full_name: parsed.data.ownerName,
    role: "admin",
    can_view_costs: true,
  });

  if (invErr) {
    return {
      error: `Empresa criada, mas ocorreu um erro no convite do responsável: ${translateError(invErr)}`,
    };
  }

  // 3. Gera o link direto de acesso (não envia e-mail nativo para não invalidar o link)
  const origin = await getOrigin();
  const accessResult = await createAccessLink(parsed.data.ownerEmail, origin);

  revalidatePath("/super-admin");

  if ("link" in accessResult) {
    return {
      success: `Empresa ${parsed.data.companyName} criada com sucesso!`,
      accessLink: accessResult.link,
    };
  }

  return {
    success: `Empresa ${parsed.data.companyName} criada com sucesso. Convite enviado para ${parsed.data.ownerEmail}.`,
  };
}

export async function generateAdminAccessLinkAction(
  email: string,
): Promise<{ ok: true; link: string } | { ok: false; error: string }> {
  await requireSuperAdmin();
  const origin = await getOrigin();
  const accessResult = await createAccessLink(email, origin);

  if ("link" in accessResult) {
    return { ok: true, link: accessResult.link };
  }

  return { ok: false, error: accessResult.error };
}

export type TenantHealthData = {
  clientsCount: number;
  contractsCount: number;
  employeesCount: number;
  activeEmployeesCount: number;
  recentEntriesCount: number;
  recentHoursTotal: number;
  lastEntryDate: string | null;
  status: "engaged" | "low_activity" | "inactive";
};

export async function getTenantHealthAction(tenantId: string): Promise<TenantHealthData> {
  await requireSuperAdmin();
  const admin = createAdminClient();

  // 1. Clientes
  const { count: clientsCount } = await admin
    .from("clients")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId);

  // 2. Contratos
  const { count: contractsCount } = await admin
    .from("contracts")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId);

  // 3. Colaboradores
  const { data: employees } = await admin
    .from("employees")
    .select("id, active")
    .eq("tenant_id", tenantId);

  const employeesCount = employees?.length ?? 0;
  const activeEmployeesCount = employees?.filter((e) => e.active).length ?? 0;

  // 4. Apontamentos nos últimos 30 dias (paginado para não truncar em 1.000 linhas)
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  const recentEntries: { id: string; minutes: number; entry_date: string }[] = [];
  const PAGE_SIZE = 1000;
  let from = 0;

  while (true) {
    const { data: page, error: entriesErr } = await admin
      .from("time_entries")
      .select("id, minutes, entry_date")
      .eq("tenant_id", tenantId)
      .gte("entry_date", thirtyDaysAgo)
      .order("entry_date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (entriesErr) {
      throw new Error(translateError(entriesErr));
    }

    if (!page || page.length === 0) break;
    recentEntries.push(...page);
    if (page.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  const recentEntriesCount = recentEntries.length;
  const recentMinutesTotal = recentEntries.reduce(
    (acc, curr) => acc + (Number(curr.minutes) || 0),
    0
  );
  const recentHoursTotal = Math.round((recentMinutesTotal / 60) * 10) / 10;

  // 5. Último apontamento histórico
  let lastEntryDate: string | null = null;
  if (recentEntries.length > 0) {
    lastEntryDate = recentEntries[0].entry_date;
  } else {
    const { data: lastEntry } = await admin
      .from("time_entries")
      .select("entry_date")
      .eq("tenant_id", tenantId)
      .order("entry_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    lastEntryDate = lastEntry?.entry_date ?? null;
  }

  let status: "engaged" | "low_activity" | "inactive" = "inactive";
  if (lastEntryDate) {
    const lastDate = new Date(`${lastEntryDate.slice(0, 10)}T12:00:00Z`);
    const diffDays = Math.floor((Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 7) {
      status = "engaged";
    } else if (diffDays <= 30) {
      status = "low_activity";
    } else {
      status = "inactive";
    }
  }

  return {
    clientsCount: clientsCount ?? 0,
    contractsCount: contractsCount ?? 0,
    employeesCount,
    activeEmployeesCount,
    recentEntriesCount,
    recentHoursTotal: Math.round(recentHoursTotal * 10) / 10,
    lastEntryDate,
    status,
  };
}

export async function updatePlatformSettingsAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperAdmin();
  const supportWhatsapp = String(formData.get("supportWhatsapp") ?? "").trim();
  const supportEmail = String(formData.get("supportEmail") ?? "").trim();
  const defaultTrialDays = parseInt(String(formData.get("defaultTrialDays") ?? "14"), 10) || 14;
  const allowPublicSignup =
    formData.get("allowPublicSignup") === "true" || formData.get("allowPublicSignup") === "on";

  await savePlatformSettings({
    supportWhatsapp,
    supportEmail,
    defaultTrialDays,
    allowPublicSignup,
  });

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
  return { success: "Configurações da plataforma atualizadas com sucesso!" };
}

type OriginalProfileSnapshot = {
  hadProfile: boolean;
  profile: {
    tenant_id: string;
    full_name: string;
    email: string;
    role: "admin" | "gestor" | "colaborador";
    can_view_costs: boolean;
    active: boolean;
  } | null;
};

export async function impersonateTenantAction(tenantId: string) {
  const { user } = await requireSuperAdmin();
  const admin = createAdminClient();

  const { data: tenant, error: tErr } = await admin
    .from("tenants")
    .select("id, name")
    .eq("id", tenantId)
    .single();

  if (tErr || !tenant) {
    throw new Error("Empresa não encontrada.");
  }

  const cookieStore = await cookies();
  const alreadyImpersonating = cookieStore.get("sa_impersonate_active")?.value === "true";

  // Só registra o snapshot original na entrada do modo suporte (evita sobrescrever ao trocar de empresa)
  if (!alreadyImpersonating) {
    const { data: currentProfile } = await admin
      .from("profiles")
      .select("tenant_id, full_name, email, role, can_view_costs, active")
      .eq("id", user.id)
      .maybeSingle();

    const snapshot: OriginalProfileSnapshot = {
      hadProfile: Boolean(currentProfile),
      profile: currentProfile
        ? {
            tenant_id: currentProfile.tenant_id,
            full_name: currentProfile.full_name,
            email: currentProfile.email,
            role: currentProfile.role,
            can_view_costs: currentProfile.can_view_costs,
            active: currentProfile.active,
          }
        : null,
    };

    cookieStore.set("sa_original_profile", JSON.stringify(snapshot), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
    });
  }

  // Atualiza ou insere o perfil do super admin para este tenant com permissão de admin
  const { error: pErr } = await admin.from("profiles").upsert(
    {
      id: user.id,
      tenant_id: tenantId,
      full_name: user.user_metadata?.full_name || user.email?.split("@")[0] || "Super Admin",
      email: user.email!,
      role: "admin",
      can_view_costs: true,
      active: true,
    },
    { onConflict: "id" }
  );

  if (pErr) {
    throw new Error("Falha ao configurar suporte: " + pErr.message);
  }

  cookieStore.set("sa_impersonate_active", "true", { path: "/", maxAge: 60 * 60 * 24 });
  cookieStore.set(
    "sa_impersonate_tenant_name",
    encodeURIComponent(tenant.name),
    { path: "/", maxAge: 60 * 60 * 24 }
  );
  cookieStore.set("sa_impersonate_tenant_id", tenant.id, { path: "/", maxAge: 60 * 60 * 24 });

  revalidatePath("/", "layout");
  redirect("/inicio");
}

export async function stopImpersonationAction() {
  const { user } = await requireSuperAdmin();
  const admin = createAdminClient();
  const cookieStore = await cookies();

  const snapshotRaw = cookieStore.get("sa_original_profile")?.value;
  let restored = false;

  if (snapshotRaw) {
    try {
      const snapshot = JSON.parse(snapshotRaw) as OriginalProfileSnapshot;
      if (!snapshot.hadProfile) {
        await admin.from("profiles").delete().eq("id", user.id);
        restored = true;
      } else if (snapshot.profile) {
        await admin
          .from("profiles")
          .update({
            tenant_id: snapshot.profile.tenant_id,
            full_name: snapshot.profile.full_name,
            email: snapshot.profile.email,
            role: snapshot.profile.role,
            can_view_costs: snapshot.profile.can_view_costs,
            active: snapshot.profile.active,
          })
          .eq("id", user.id);
        restored = true;
      }
    } catch {
      // Fallback abaixo caso o cookie esteja corrompido
    }
  }

  if (!restored) {
    const originalTenantId = cookieStore.get("sa_original_tenant_id")?.value;
    if (originalTenantId) {
      await admin
        .from("profiles")
        .update({ tenant_id: originalTenantId })
        .eq("id", user.id);
    }
  }

  cookieStore.delete("sa_impersonate_active");
  cookieStore.delete("sa_impersonate_tenant_name");
  cookieStore.delete("sa_impersonate_tenant_id");
  cookieStore.delete("sa_original_tenant_id");
  cookieStore.delete("sa_original_profile");

  revalidatePath("/", "layout");
  redirect("/super-admin");
}

export async function saveAnnouncementAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireSuperAdmin();
  const admin = createAdminClient();

  const title = String(formData.get("title") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const type = String(formData.get("type") ?? "info");
  const isActive = formData.get("isActive") === "true" || formData.get("isActive") === "on";

  if (isActive && (!title || !message)) {
    return { error: "Título e mensagem são obrigatórios para ativar o comunicado." };
  }

  try {
    const announcementsTable = fromSystemAnnouncements(admin);
    const { data: existing } = await announcementsTable
      .select("id")
      .neq("title", "[SYS_AUDIT_LOGS]")
      .neq("title", "[SYS_PLATFORM_SETTINGS]")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      const { error: updErr } = await announcementsTable
        .update({
          title: title || "Aviso do Sistema",
          message,
          type,
          is_active: isActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);

      if (updErr) return { error: `Erro ao atualizar comunicado: ${translateError(updErr)}` };
    } else {
      const { error: insErr } = await announcementsTable.insert({
        title: title || "Aviso do Sistema",
        message,
        type,
        is_active: isActive,
      });

      if (insErr) return { error: `Erro ao criar comunicado: ${translateError(insErr)}` };
    }

    revalidatePath("/", "layout");
    revalidatePath("/super-admin");
    return {
      success: isActive
        ? "Comunicado publicado com sucesso para todos os usuários!"
        : "Comunicado desativado com sucesso.",
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro desconhecido";
    return { error: `Erro ao salvar comunicado: ${msg}` };
  }
}

export type SuperAdminMember = {
  id: string;
  email: string;
  createdAt: string;
  source: "db" | "env";
};

export async function addSuperAdminAction(
  rawEmail: string,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  await requireSuperAdmin();
  const email = rawEmail.trim().toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Informe um endereço de e-mail válido." };
  }

  const admin = createAdminClient();
  const { data: existing, error: selErr } = await admin
    .from("super_admins")
    .select("id, email");

  if (selErr) {
    return { ok: false, error: translateError(selErr) };
  }

  const alreadyExists = (existing ?? []).some(
    (row) => String(row.email).trim().toLowerCase() === email,
  );
  if (alreadyExists) {
    return { ok: false, error: "Este e-mail já está cadastrado como Super Admin." };
  }

  const { error: insErr } = await admin.from("super_admins").insert({ email });
  if (insErr) {
    return { ok: false, error: translateError(insErr) };
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
  return { ok: true, message: `Super Admin ${email} adicionado com sucesso.` };
}

export async function removeSuperAdminAction(
  id: string,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  await requireSuperAdmin();
  const admin = createAdminClient();

  const { data: allRows, error: listErr } = await admin
    .from("super_admins")
    .select("id, email");

  if (listErr) {
    return { ok: false, error: translateError(listErr) };
  }

  const rows = allRows ?? [];
  const target = rows.find((r) => r.id === id);
  if (!target) {
    return { ok: false, error: "Registro de Super Admin não encontrado." };
  }

  if (rows.length <= 1) {
    return {
      ok: false,
      error: "Operação bloqueada: é obrigatório manter pelo menos 1 Super Admin no sistema.",
    };
  }

  const { error: delErr } = await admin.from("super_admins").delete().eq("id", id);
  if (delErr) {
    return { ok: false, error: translateError(delErr) };
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");
  return { ok: true, message: `Acesso de Super Admin removido para ${target.email}.` };
}

export type UpdateTenantUserCredentialsInput = {
  tenantId: string;
  userId: string;
  role: "admin" | "gestor" | "colaborador";
  canViewCosts: boolean;
  active: boolean;
  email: string;
  newPassword?: string;
};

export async function updateTenantUserCredentialsAction(
  input: UpdateTenantUserCredentialsInput,
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  await requireSuperAdmin();

  const validRoles = ["admin", "gestor", "colaborador"] as const;
  if (!validRoles.includes(input.role)) {
    return { ok: false, error: "Cargo inválido." };
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { ok: false, error: "Informe um e-mail válido." };
  }

  const nextPassword = input.newPassword?.trim() ?? "";
  if (nextPassword.length > 0 && nextPassword.length < 8) {
    return { ok: false, error: "A nova senha deve ter no mínimo 8 caracteres." };
  }

  const admin = createAdminClient();

  const { data: currentProfile, error: fetchErr } = await admin
    .from("profiles")
    .select("id, tenant_id, email, role, active")
    .eq("id", input.userId)
    .eq("tenant_id", input.tenantId)
    .maybeSingle();

  if (fetchErr) {
    return { ok: false, error: translateError(fetchErr) };
  }
  if (!currentProfile) {
    return { ok: false, error: "Usuário não encontrado nesta empresa." };
  }

  // Impede deixar a empresa sem nenhum administrador ativo
  const losingAdminAccess =
    currentProfile.role === "admin" &&
    currentProfile.active &&
    (input.role !== "admin" || !input.active);

  if (losingAdminAccess) {
    const { count: activeAdmins } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", input.tenantId)
      .eq("role", "admin")
      .eq("active", true);

    if ((activeAdmins ?? 0) <= 1) {
      return {
        ok: false,
        error:
          "Promova outro administrador antes de alterar o cargo ou desativar o único administrador ativo da empresa.",
      };
    }
  }

  const emailChanged = normalizedEmail !== currentProfile.email.trim().toLowerCase();
  const effectiveCanViewCosts =
    input.role === "admin" ? true : input.role === "gestor" ? Boolean(input.canViewCosts) : false;

  // 1. Atualiza credenciais de login no Supabase Auth (se e-mail ou senha mudaram)
  if (emailChanged || nextPassword.length > 0) {
    const authPayload: { email?: string; email_confirm?: boolean; password?: string } = {};
    if (emailChanged) {
      authPayload.email = normalizedEmail;
      authPayload.email_confirm = true;
    }
    if (nextPassword.length > 0) {
      authPayload.password = nextPassword;
    }

    const { error: authErr } = await admin.auth.admin.updateUserById(input.userId, authPayload);
    if (authErr) {
      return { ok: false, error: translateError(authErr) };
    }
  }

  // 2. Atualiza perfil (cargo, permissão de custos, status ativo e e-mail)
  const { error: profileErr } = await admin
    .from("profiles")
    .update({
      role: input.role,
      can_view_costs: effectiveCanViewCosts,
      active: input.active,
      email: normalizedEmail,
    })
    .eq("id", input.userId)
    .eq("tenant_id", input.tenantId);

  if (profileErr) {
    return { ok: false, error: translateError(profileErr) };
  }

  // 3. Sincroniza colaborador vinculado na mesma empresa (se existir)
  const employeeUpdate: { active: boolean; is_active: boolean; email?: string } = {
    active: input.active,
    is_active: input.active,
  };
  if (emailChanged) {
    employeeUpdate.email = normalizedEmail;
  }

  const { error: empErr } = await admin
    .from("employees")
    .update(employeeUpdate)
    .eq("tenant_id", input.tenantId)
    .eq("profile_id", input.userId);

  // Se houver conflito de e-mail único em employees, mantém sincronia de status sem falhar a operação principal
  if (empErr && emailChanged) {
    await admin
      .from("employees")
      .update({ active: input.active, is_active: input.active })
      .eq("tenant_id", input.tenantId)
      .eq("profile_id", input.userId);
  }

  revalidatePath("/super-admin");
  revalidatePath("/", "layout");

  const changes: string[] = [];
  if (input.role !== currentProfile.role) changes.push("cargo");
  if (input.active !== currentProfile.active) changes.push(input.active ? "reativação" : "desativação");
  if (emailChanged) changes.push("e-mail");
  if (nextPassword.length > 0) changes.push("senha");

  return {
    ok: true,
    message:
      changes.length > 0
        ? `Credenciais atualizadas (${changes.join(", ")}).`
        : "Permissões do usuário atualizadas com sucesso.",
  };
}
