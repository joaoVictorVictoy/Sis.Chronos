import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeftIcon, ClockIcon, MegaphoneIcon, ShieldAlertIcon, SparklesIcon } from "lucide-react";
import { AppNav } from "@/components/app-nav";
import { LanguageToggle } from "@/components/language-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireContext } from "@/lib/auth/session";
import { interpolate } from "@/lib/i18n";
import { getServerI18n } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { fromSystemAnnouncements } from "@/lib/supabase/announcements";
import { getPendingCounts } from "@/lib/pending-actions";
import { stopImpersonationAction } from "@/app/super-admin/(dashboard)/actions";
import { cn } from "@/lib/utils";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const [{ profile, tenant, employeeId, subscription, isSuperAdmin }, { dict }] = await Promise.all([
    requireContext(),
    getServerI18n(),
  ]);
  const supabase = await createClient();

  const cookieStore = await cookies();
  const isImpersonating = isSuperAdmin && cookieStore.get("sa_impersonate_active")?.value === "true";
  const impersonatedTenantName = decodeURIComponent(
    cookieStore.get("sa_impersonate_tenant_name")?.value || tenant.name
  );

  let activeAnnouncement: { title: string; message: string; type: string } | null = null;
  try {
    const { data: ann } = await fromSystemAnnouncements(supabase)
      .select("title, message, type")
      .eq("is_active", true)
      .neq("title", "[SYS_AUDIT_LOGS]")
      .neq("title", "[SYS_PLATFORM_SETTINGS]")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (ann) activeAnnouncement = ann;
  } catch {
    // Silencia caso a tabela ainda não exista no banco
  }

  const { missingDaysCount, pendingApprovalsCount } = await getPendingCounts({
    supabase,
    tenantId: tenant.id,
    employeeId,
    role: profile.role,
  });

  return (
    <div className="flex min-h-svh flex-col lg:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-b bg-sidebar p-4 lg:sticky lg:top-0 lg:h-svh lg:w-64 lg:border-r lg:border-sidebar-border lg:border-b-0 lg:overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ClockIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{tenant.name}</p>
              <p className="text-xs text-muted-foreground">{dict.meta.appName}</p>
            </div>
          </div>
          <NotificationBell
            missingDaysCount={missingDaysCount}
            pendingApprovalsCount={pendingApprovalsCount}
            side="bottom"
            align="start"
          />
        </div>

        <div className="lg:flex-1 lg:overflow-y-auto lg:pr-1 min-h-0">
          <AppNav
            role={profile.role}
            isSuperAdmin={isSuperAdmin}
            pendingApprovalsCount={pendingApprovalsCount}
          />
        </div>

        <div className="grid gap-2 border-t pt-3 shrink-0">
          <div className="px-2 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate text-sm font-medium">{profile.full_name}</p>
              {isSuperAdmin && (
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                  Super Admin
                </span>
              )}
            </div>
            <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
            <Badge variant="secondary" className="mt-1">
              {dict.common.roles[profile.role]}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            <SignOutButton />
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-x-hidden p-4 lg:p-8">
        <div className="mx-auto w-full max-w-6xl">
          {/* Banner de Modo Suporte do Super Admin */}
          {isImpersonating && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-500/40 bg-indigo-500/15 p-3 text-xs text-indigo-950 dark:text-indigo-200 shadow-sm animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-white shadow-xs">
                  <ShieldAlertIcon className="size-3.5" />
                </span>
                <span>
                  {dict.layout.supportBannerPrefix} <strong>{impersonatedTenantName}</strong>{" "}
                  {dict.layout.supportBannerSuffix}
                </span>
              </div>
              <form action={stopImpersonationAction}>
                <Button
                  size="sm"
                  type="submit"
                  className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium cursor-pointer gap-1.5 shadow-xs"
                >
                  <ArrowLeftIcon className="size-3.5" />
                  {dict.layout.backToSuperAdmin}
                </Button>
              </form>
            </div>
          )}

          {/* Banner de Comunicado Global do Sistema */}
          {activeAnnouncement && (
            <div
              className={cn(
                "mb-6 flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs shadow-xs",
                activeAnnouncement.type === "warning" &&
                  "border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200",
                activeAnnouncement.type === "success" &&
                  "border-emerald-500/30 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200",
                activeAnnouncement.type === "info" &&
                  "border-blue-500/30 bg-blue-500/10 text-blue-950 dark:text-blue-200"
              )}
            >
              <div className="flex items-center gap-2.5">
                <MegaphoneIcon className="size-4 shrink-0 text-primary" />
                <span>
                  <strong className="font-semibold">{activeAnnouncement.title}: </strong>
                  {activeAnnouncement.message}
                </span>
              </div>
            </div>
          )}

          {subscription.isTrial && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <SparklesIcon className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  <strong className="font-semibold">{dict.layout.trialPrefix}</strong>{" "}
                  {interpolate(dict.layout.trialBody, { days: subscription.daysRemaining ?? 0 })}
                </span>
              </div>
              {profile.role === "admin" && (
                <Link
                  href="/configuracoes/assinatura"
                  className="font-medium underline hover:text-amber-950 dark:hover:text-amber-100 shrink-0"
                >
                  {dict.layout.viewSubscription}
                </Link>
              )}
            </div>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}

