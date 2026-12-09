"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3Icon,
  BriefcaseIcon,
  Building2Icon,
  ChartLineIcon,
  CheckCheckIcon,
  ClockIcon,
  CreditCardIcon,
  LayersIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  LockIcon,
  ScaleIcon,
  ShieldCheckIcon,
  UsersIcon,
  UserCogIcon,
} from "lucide-react";
import type { AppRole } from "@/lib/database.types";
import { useI18n } from "@/components/i18n-provider";
import type { Dictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type NavGroupKey = keyof Dictionary["nav"]["groups"];
type NavItemKey = keyof Dictionary["nav"]["items"];

type NavItem = {
  href: string;
  labelKey: NavItemKey;
  icon: React.ComponentType<{ className?: string }>;
  roles: AppRole[];
  soon?: boolean;
};

const NAV: { groupKey: NavGroupKey; items: NavItem[] }[] = [
  {
    groupKey: "operation",
    items: [
      { href: "/inicio", labelKey: "home", icon: LayoutDashboardIcon, roles: ["admin", "gestor", "colaborador"] },
      { href: "/apontamentos", labelKey: "timeEntries", icon: ClockIcon, roles: ["admin", "gestor", "colaborador"] },
      {
        href: "/minhas-analises",
        labelKey: "myAnalytics",
        icon: ChartLineIcon,
        roles: ["admin", "gestor", "colaborador"],
      },
      { href: "/aprovacoes", labelKey: "approvals", icon: CheckCheckIcon, roles: ["admin", "gestor"] },
      { href: "/banco-de-horas", labelKey: "timeBank", icon: ScaleIcon, roles: ["admin", "gestor"] },
      { href: "/dashboard", labelKey: "dashboard", icon: BarChart3Icon, roles: ["admin", "gestor"] },
    ],
  },
  {
    groupKey: "records",
    items: [
      { href: "/clientes", labelKey: "clientsAndContracts", icon: BriefcaseIcon, roles: ["admin", "gestor"] },
      { href: "/colaboradores", labelKey: "employees", icon: UsersIcon, roles: ["admin", "gestor"] },
      { href: "/cadastros/areas", labelKey: "areas", icon: LayersIcon, roles: ["admin", "gestor"] },
      { href: "/cadastros/atividades", labelKey: "activities", icon: ListChecksIcon, roles: ["admin", "gestor", "colaborador"] },
    ],
  },
  {
    groupKey: "settings",
    items: [
      { href: "/configuracoes/empresa", labelKey: "company", icon: Building2Icon, roles: ["admin"] },
      { href: "/configuracoes/fechamento", labelKey: "periodLock", icon: LockIcon, roles: ["admin"] },
      { href: "/configuracoes/usuarios", labelKey: "users", icon: UserCogIcon, roles: ["admin"] },
      { href: "/configuracoes/assinatura", labelKey: "subscription", icon: CreditCardIcon, roles: ["admin"] },
    ],
  },
];

export function AppNav({
  role,
  isSuperAdmin = false,
  pendingApprovalsCount = 0,
  onNavigate,
}: {
  role: AppRole;
  isSuperAdmin?: boolean;
  pendingApprovalsCount?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { dict } = useI18n();

  const sections = [...NAV];
  if (isSuperAdmin) {
    sections.push({
      groupKey: "saas",
      items: [
        {
          href: "/super-admin",
          labelKey: "superAdmin",
          icon: ShieldCheckIcon,
          roles: ["admin", "gestor", "colaborador"],
        },
      ],
    });
  }

  return (
    <nav className="grid gap-3.5 text-sm">
      {sections.map((section) => {
        const items = section.items
          .filter((item) => item.roles.includes(role))
          .map((item) => {
            const label =
              item.href === "/clientes"
                ? role === "admin"
                  ? dict.nav.items.clientsAndContracts
                  : dict.nav.items.clients
                : dict.nav.items[item.labelKey];
            return { ...item, label };
          });
        if (!items.length) return null;
        return (
          <div key={section.groupKey} className="grid gap-1">
            <p className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {dict.nav.groups[section.groupKey]}
            </p>
            {items.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              if (item.soon) {
                return (
                  <span
                    key={item.href}
                    className="flex cursor-not-allowed items-center gap-2 rounded-lg px-2 py-1.5 text-muted-foreground/60"
                    title={dict.common.availableSoon}
                  >
                    <Icon className="size-4" />
                    {item.label}
                    <span className="ml-auto rounded-md bg-muted px-1.5 py-0.5 text-[10px]">
                      {dict.common.availableSoon}
                    </span>
                  </span>
                );
              }

              const isApprovals = item.href === "/aprovacoes";
              const hasApprovalPending = isApprovals && pendingApprovalsCount > 0;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted group",
                    active && "bg-muted font-medium text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="truncate">{item.label}</span>

                  {hasApprovalPending && (
                    <span
                      className="ml-auto flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400 shrink-0 shadow-2xs"
                      title={`${pendingApprovalsCount} apontamento(s) pendente(s) de aprovação`}
                    >
                      <ClockIcon className="size-3 text-amber-500 animate-pulse shrink-0" />
                      <span>{pendingApprovalsCount > 99 ? "99+" : pendingApprovalsCount}</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
