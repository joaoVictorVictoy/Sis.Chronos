import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, Trash2Icon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/format";
import type { Tables } from "@/lib/database.types";
import { CostHistory, EmployeeAreasForm, EmployeeDetailsForm, GrantAccessForm, NewCostForm } from "./employee-detail";
import { DeleteEmployeeButton } from "../delete-employee-button";
import { EmployeeLeavesManager } from "../employee-leaves-manager";
import type { LeaveRecord } from "../../minhas-analises/leaves-dialog";

export const metadata = { title: "Colaborador | Apontamento" };

export default async function EmployeePage({ params }: PageProps<"/colaboradores/[id]">) {
  const { id } = await params;
  const [{ tenant, profile }, { locale }] = await Promise.all([requireRole(["admin", "gestor"]), getServerI18n()]);
  const isEn = locale === "en-US";
  const supabase = await createClient();

  const [
    { data: employee },
    { data: areas },
    { data: employeeAreas },
    { data: invitation },
    { data: leaves },
  ] = await Promise.all([
    supabase.from("employees").select("*").eq("id", id).maybeSingle(),
    supabase.from("areas").select("id, name, active").order("name"),
    supabase.from("employee_areas").select("area_id").eq("employee_id", id),
    supabase.from("invitations").select("email, role, created_at").eq("employee_id", id).is("accepted_at", null).maybeSingle(),
    supabase
      .from("employee_leaves")
      .select("id, start_date, end_date, type, notes, employee_id")
      .eq("employee_id", id)
      .order("start_date", { ascending: false }),
  ]);

  if (!employee) notFound();

  const isAdmin = profile.role === "admin";
  const canSeeCosts = isAdmin || profile.can_view_costs;

  const { data: costs } = canSeeCosts
    ? await supabase.from("employee_costs").select("*").eq("employee_id", id).order("valid_from", { ascending: false })
    : { data: [] };

  return (
    <div className="grid gap-6">
      <Link
        href="/colaboradores"
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        {isEn ? "Employees" : "Colaboradores"}
      </Link>

      <PageHeader title={employee.full_name} description={employee.job_title ?? (isEn ? "No job title set" : "Sem cargo definido")}>
        <div className="flex flex-wrap items-center gap-2">
          {employee.profile_id ? <Badge variant="secondary">{isEn ? "system access" : "com acesso ao sistema"}</Badge> : null}
          {!employee.active ? <Badge variant="secondary">{isEn ? "inactive" : "inativo"}</Badge> : null}
          <DeleteEmployeeButton
            employeeId={employee.id}
            employeeName={employee.full_name}
            variant="outline"
            className="text-destructive hover:bg-destructive/10 border-destructive/30 hover:border-destructive/60 h-8 text-xs cursor-pointer gap-1.5"
          />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "Details" : "Dados"}</CardTitle>
          </CardHeader>
          <CardContent>
            <EmployeeDetailsForm employee={employee as Tables<"employees">} defaultMonthlyHours={Number(tenant.monthly_hours)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "Practice areas" : "Áreas de atuação"}</CardTitle>
            <CardDescription>
              {isEn ? "Used to filter analytics and suggest activities." : "Usadas para filtrar análises e sugerir atividades."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EmployeeAreasForm
              employeeId={employee.id}
              areas={(areas ?? []) as Pick<Tables<"areas">, "id" | "name" | "active">[]}
              selected={(employeeAreas ?? []).map((a) => a.area_id)}
            />
          </CardContent>
        </Card>
      </div>

      <EmployeeLeavesManager
        employees={[{ id: employee.id, full_name: employee.full_name, active: employee.active }]}
        leaves={(leaves ?? []) as LeaveRecord[]}
        defaultEmployeeId={employee.id}
      />

      {canSeeCosts ? (
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "Cost & effective dates" : "Custo e vigência"}</CardTitle>
            <CardDescription>
              {isEn
                ? "Hourly cost = (salary + payroll taxes + benefits) ÷ available hours. Each change creates a new effective period, preserving calculations for prior periods."
                : "Custo hora = (salário + encargos + benefícios) ÷ horas disponíveis. Cada alteração cria uma nova vigência, preservando os cálculos dos períodos anteriores."}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            {isAdmin ? (
              <NewCostForm
                employeeId={employee.id}
                defaultMonthlyHours={Number(costs?.[0]?.monthly_hours ?? employee.monthly_hours ?? tenant.monthly_hours)}
                today={todayISO()}
              />
            ) : null}
            <CostHistory costs={(costs ?? []) as Tables<"employee_costs">[]} canDelete={isAdmin} />
          </CardContent>
        </Card>
      ) : null}

      {isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle>{isEn ? "System access" : "Acesso ao sistema"}</CardTitle>
            <CardDescription>
              {employee.profile_id
                ? isEn
                  ? "This person already has a login. Manage their role in Settings → Users & access."
                  : "Esta pessoa já tem login. Gerencie o perfil em Configurações → Usuários e acessos."
                : isEn
                  ? "Invite this person to log their own hours."
                  : "Convide a pessoa para apontar as próprias horas."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {employee.profile_id ? (
              <Link href="/configuracoes/usuarios" className="text-sm font-medium underline">
                {isEn ? "Go to users & access" : "Ir para usuários e acessos"}
              </Link>
            ) : invitation ? (
              <p className="text-sm text-muted-foreground">
                {isEn ? (
                  <>
                    Pending invitation for <span className="font-medium text-foreground">{invitation.email}</span>. They
                    join the company when signing up with that email.
                  </>
                ) : (
                  <>
                    Convite pendente para <span className="font-medium text-foreground">{invitation.email}</span>. A pessoa
                    entra na empresa ao se cadastrar com esse e-mail.
                  </>
                )}
              </p>
            ) : (
              <GrantAccessForm employee={employee as Tables<"employees">} />
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card className="border-destructive/20 bg-destructive/5">
        <CardHeader>
          <CardTitle className="text-base text-destructive flex items-center gap-2">
            <Trash2Icon className="size-4" />
            {isEn ? "Danger Zone" : "Zona de Perigo"}
          </CardTitle>
          <CardDescription>
            {isEn ? "Permanent deletion of this employee's record." : "Exclusão definitiva do cadastro deste colaborador."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {isEn ? "Delete this employee" : "Excluir este colaborador"}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {isEn ? (
                <>
                  This will permanently remove <strong>{employee.full_name}</strong>, their cost history, and associated
                  permissions.
                </>
              ) : (
                <>
                  Esta ação removerá definitivamente o colaborador <strong>{employee.full_name}</strong>, seu histórico
                  de custos e permissões associadas.
                </>
              )}
            </p>
          </div>
          <DeleteEmployeeButton
            employeeId={employee.id}
            employeeName={employee.full_name}
            variant="destructive"
            label={isEn ? "Delete Employee" : "Excluir Colaborador"}
            iconOnly={false}
          />
        </CardContent>
      </Card>
    </div>
  );
}
