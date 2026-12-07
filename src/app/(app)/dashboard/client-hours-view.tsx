"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpDownIcon,
  BriefcaseIcon,
  CheckCircle2Icon,
  ClockIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  LayersIcon,
  ListFilterIcon,
  RotateCcwIcon,
  SearchIcon,
  SheetIcon,
  TagIcon,
  UsersIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  LayoutGridIcon,
  LayoutListIcon,
  XIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTooltip } from "@/components/info-tooltip";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/page-header";
import { useI18n } from "@/components/i18n-provider";
import { interpolate } from "@/lib/i18n";
import { formatCurrency, formatDate, formatHours, formatPercent } from "@/lib/format";
import type { ClientHoursReport, ClientHoursSummary, ClientHoursEntry } from "@/lib/server/metrics.types";

export const ALL_CLIENTS_ID = "__todos__";

type CompanySortOrder = "hours" | "client_hours" | "client_asc" | "client_desc";

/** Ordena itens por horas totais ou agrupados/ordenados por empresa. */
function sortByCompanyPreference<T extends { minutes: number }>(
  items: T[],
  getClientName: (item: T) => string,
  sortOrder: CompanySortOrder
): T[] {
  if (sortOrder === "hours") {
    return [...items].sort((a, b) => b.minutes - a.minutes);
  }
  if (sortOrder === "client_hours") {
    const clientTotals = new Map<string, number>();
    for (const item of items) {
      const name = getClientName(item);
      clientTotals.set(name, (clientTotals.get(name) ?? 0) + item.minutes);
    }
    return [...items].sort((a, b) => {
      const ca = getClientName(a);
      const cb = getClientName(b);
      const diff = (clientTotals.get(cb) ?? 0) - (clientTotals.get(ca) ?? 0);
      if (diff !== 0) return diff;
      const nameDiff = ca.localeCompare(cb, "pt-BR");
      if (nameDiff !== 0) return nameDiff;
      return b.minutes - a.minutes;
    });
  }
  return [...items].sort((a, b) => {
    const ca = getClientName(a);
    const cb = getClientName(b);
    const nameDiff =
      sortOrder === "client_asc"
        ? ca.localeCompare(cb, "pt-BR")
        : cb.localeCompare(ca, "pt-BR");
    if (nameDiff !== 0) return nameDiff;
    return b.minutes - a.minutes;
  });
}

export function ClientHoursView({
  report,
  canSeeCosts = true,
  initialClientId,
}: {
  report: ClientHoursReport;
  canSeeCosts?: boolean;
  initialClientId?: string;
}) {
  const { locale, dict } = useI18n();
  const isEn = locale === "en-US";
  const ch = dict.dashboard.clientHours;
  const clients = report.clients;

  // Síntese consolidada de todos os clientes (Visão Geral da Empresa)
  const allClientsSummary = useMemo<ClientHoursSummary>(() => {
    let totalMinutes = 0;
    let billableMinutes = 0;
    let totalCost = 0;
    const allEntries: (ClientHoursEntry & { clientName?: string; clientId?: string })[] = [];
    const empIds = new Set<string>();

    for (const c of clients) {
      totalMinutes += c.totalMinutes;
      billableMinutes += c.billableMinutes;
      totalCost += c.totalCost;
      for (const e of c.entries) {
        allEntries.push({
          ...e,
          clientName: c.name,
          clientId: c.id,
        });
        empIds.add(e.employeeId);
      }
    }

    const totalHours = totalMinutes / 60;
    const billableHours = billableMinutes / 60;
    const nonBillableHours = (totalMinutes - billableMinutes) / 60;
    const billableShare = totalMinutes > 0 ? billableMinutes / totalMinutes : 0;

    return {
      id: ALL_CLIENTS_ID,
      name: ch.allClientsName,
      legalName: isEn ? "All Clients Consolidated" : "Todos os Clientes Consolidados",
      active: true,
      totalMinutes,
      totalHours,
      billableMinutes,
      billableHours,
      nonBillableHours,
      billableShare,
      totalCost,
      entriesCount: allEntries.length,
      employeesCount: empIds.size,
      byEmployee: [],
      byArea: [],
      byActivity: [],
      byContract: [],
      entries: allEntries,
    };
  }, [clients, ch.allClientsName, isEn]);

  // Encontra o cliente inicial: passado por param, ou o primeiro com horas, ou o primeiro da lista
  const defaultClient = useMemo(() => {
    if (initialClientId) {
      if (initialClientId === ALL_CLIENTS_ID) return allClientsSummary;
      const found = clients.find((c) => c.id === initialClientId);
      if (found) return found;
    }
    const withHours = clients.find((c) => c.totalMinutes > 0);
    return withHours ?? clients[0] ?? allClientsSummary;
  }, [clients, initialClientId, allClientsSummary]);

  const [selectedClientId, setSelectedClientId] = useState<string>(defaultClient?.id ?? "");
  const [search, setSearch] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState<string>("todos");
  const [areaFilter, setAreaFilter] = useState<string>("todas");
  const [activityFilter, setActivityFilter] = useState<string>("todas");
  const [billableFilter, setBillableFilter] = useState<"todos" | "sim" | "nao">("todos");
  const [viewMode, setViewMode] = useState<"areas" | "atividades" | "colaboradores" | "todas">("areas");
  const [isSlimView, setIsSlimView] = useState(true);
  const [activityLayout, setActivityLayout] = useState<"list" | "grid">("list");
  const [expandedAreas, setExpandedAreas] = useState<Record<string, boolean>>({});
  const [expandedActivities, setExpandedActivities] = useState<Record<string, boolean>>({});
  const [expandedEmployees, setExpandedEmployees] = useState<Record<string, boolean>>({});
  const [employeeGroupBy, setEmployeeGroupBy] = useState<"areas" | "empresas">("areas");
  const [companySortOrder, setCompanySortOrder] = useState<CompanySortOrder>("hours");
  const [expandedEmpClients, setExpandedEmpClients] = useState<Record<string, boolean>>({});
  const [expandedEmpAreas, setExpandedEmpAreas] = useState<Record<string, boolean>>({});
  const [areaGroupBy, setAreaGroupBy] = useState<"activities" | "empresas">("activities");
  const [expandedAreaClients, setExpandedAreaClients] = useState<Record<string, boolean>>({});
  const [showAreaEmployees, setShowAreaEmployees] = useState(false);
  const [individualAreaEmployees, setIndividualAreaEmployees] = useState<Record<string, boolean>>({});
  const [showActivityEmployees, setShowActivityEmployees] = useState(false);
  const [individualAreaActivityEmployees, setIndividualAreaActivityEmployees] = useState<Record<string, boolean>>({});
  const [isExtratoOpen, setIsExtratoOpen] = useState(false);

  const selectClient = (nextId: string) => {
    setSelectedClientId(nextId);
    setEmployeeFilter("todos");
    setAreaFilter("todas");
    setActivityFilter("todas");
    setBillableFilter("todos");
    setSearch("");
    setExpandedAreas({});
    setExpandedEmployees({});
    setExpandedActivities({});
    setExpandedEmpClients({});
    setExpandedEmpAreas({});
    setExpandedAreaClients({});
  };

  const renderCompanySortControl = () =>
    selectedClientId === ALL_CLIENTS_ID ? (
      <div className="flex items-center gap-1 rounded-lg border bg-muted/40 px-2 py-1 text-xs shadow-2xs">
        <ArrowUpDownIcon className="size-3 text-muted-foreground shrink-0" />
        <select
          aria-label={isEn ? "Sort companies" : "Organizar empresas"}
          title={isEn ? "Sort companies" : "Organizar empresas"}
          value={companySortOrder}
          onChange={(e) => setCompanySortOrder(e.target.value as CompanySortOrder)}
          className="bg-transparent text-xs font-medium text-foreground focus:outline-none cursor-pointer"
        >
          <option value="hours">{isEn ? "Most hours" : "Mais horas"}</option>
          <option value="client_hours">{isEn ? "Company (Most hours)" : "Empresa (Mais horas)"}</option>
          <option value="client_asc">{isEn ? "Company (A–Z)" : "Empresa (A–Z)"}</option>
          <option value="client_desc">{isEn ? "Company (Z–A)" : "Empresa (Z–A)"}</option>
        </select>
      </div>
    ) : null;

  const selectedClient = useMemo(() => {
    if (selectedClientId === ALL_CLIENTS_ID) {
      return allClientsSummary;
    }
    return clients.find((c) => c.id === selectedClientId) ?? defaultClient;
  }, [clients, selectedClientId, allClientsSummary, defaultClient]);

  // Opções de filtros dinâmicos extraídas dos lançamentos do cliente
  const filterOptions = useMemo(() => {
    if (!selectedClient) {
      return { employees: [], areas: [], activities: [] };
    }

    const empMap = new Map<string, string>();
    const areaSet = new Set<string>();
    const actMap = new Map<string, { id: string; name: string; areaName: string }>();

    for (const e of selectedClient.entries) {
      empMap.set(e.employeeId, e.employeeName);
      if (e.areaName) areaSet.add(e.areaName);
      actMap.set(e.activityId, { id: e.activityId, name: e.activityName, areaName: e.areaName });
    }

    const employees = Array.from(empMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const areas = Array.from(areaSet).sort((a, b) => a.localeCompare(b));

    const activities = Array.from(actMap.values()).sort((a, b) => a.name.localeCompare(b.name));

    return { employees, areas, activities };
  }, [selectedClient]);

  // Filtra as entradas do extrato em tempo real
  const filteredEntries = useMemo(() => {
    if (!selectedClient) return [];
    return selectedClient.entries.filter((entry) => {
      if (employeeFilter !== "todos" && entry.employeeId !== employeeFilter) {
        return false;
      }
      if (areaFilter !== "todas" && entry.areaName !== areaFilter) {
        return false;
      }
      if (activityFilter !== "todas" && entry.activityId !== activityFilter) {
        return false;
      }
      if (billableFilter === "sim" && !entry.billable) return false;
      if (billableFilter === "nao" && entry.billable) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const inDesc = entry.description?.toLowerCase().includes(q) ?? false;
        const inEmp = entry.employeeName.toLowerCase().includes(q);
        const inAct = entry.activityName.toLowerCase().includes(q);
        const inArea = entry.areaName.toLowerCase().includes(q);
        const inContract = entry.contractName?.toLowerCase().includes(q) ?? false;
        const inClient = (entry as { clientName?: string }).clientName?.toLowerCase().includes(q) ?? false;
        if (!inDesc && !inEmp && !inAct && !inArea && !inContract && !inClient) return false;
      }

      return true;
    });
  }, [selectedClient, employeeFilter, areaFilter, activityFilter, billableFilter, search]);

  // Métricas dinâmicas recalculadas sobre o filtro
  const metrics = useMemo(() => {
    let minutes = 0;
    let billableMins = 0;
    let cost = 0;
    const empSet = new Set<string>();

    for (const e of filteredEntries) {
      minutes += e.minutes;
      if (e.billable) billableMins += e.minutes;
      cost += e.costAmount;
      empSet.add(e.employeeId);
    }

    const hours = minutes / 60;
    const billableHours = billableMins / 60;
    const nonBillableHours = (minutes - billableMins) / 60;
    const billableShare = minutes > 0 ? billableMins / minutes : 0;

    return {
      minutes,
      hours,
      billableHours,
      nonBillableHours,
      billableShare,
      cost,
      employeesCount: empSet.size,
    };
  }, [filteredEntries]);

  // Agrupamento consolidado dinâmico por Área de Atuação
  const byAreaDynamic = useMemo(() => {
    if (!filteredEntries.length) return [];

    const map = new Map<
      string,
      {
        name: string;
        minutes: number;
        cost: number;
        billableMinutes: number;
        entriesCount: number;
        activitiesMap: Map<
          string,
          {
            id: string;
            name: string;
            clientName?: string;
            minutes: number;
            billable: boolean;
            cost: number;
            employeesMap: Map<string, { id: string; name: string; minutes: number; hours: number; cost: number }>;
          }
        >;
        employeesMap: Map<string, { id: string; name: string; minutes: number; cost: number; entriesCount: number }>;
      }
    >();

    for (const e of filteredEntries) {
      const areaKey = e.areaName || "Sem área";
      let area = map.get(areaKey);
      if (!area) {
        area = {
          name: areaKey,
          minutes: 0,
          cost: 0,
          billableMinutes: 0,
          entriesCount: 0,
          activitiesMap: new Map(),
          employeesMap: new Map(),
        };
        map.set(areaKey, area);
      }

      area.minutes += e.minutes;
      area.cost += e.costAmount;
      if (e.billable) area.billableMinutes += e.minutes;
      area.entriesCount += 1;

      const emp = area.employeesMap.get(e.employeeId) ?? {
        id: e.employeeId,
        name: e.employeeName,
        minutes: 0,
        cost: 0,
        entriesCount: 0,
      };
      emp.minutes += e.minutes;
      emp.cost += e.costAmount;
      emp.entriesCount += 1;
      area.employeesMap.set(e.employeeId, emp);

      const clientKey = (e as { clientName?: string }).clientName || "";
      const actKey = selectedClientId === ALL_CLIENTS_ID && clientKey ? `${e.activityId}__${clientKey}` : e.activityId;

      const act = area.activitiesMap.get(actKey) ?? {
        id: actKey,
        name: e.activityName,
        clientName: clientKey,
        minutes: 0,
        billable: e.billable,
        cost: 0,
        employeesMap: new Map(),
      };
      act.minutes += e.minutes;
      act.cost += e.costAmount;

      const actEmp = act.employeesMap.get(e.employeeId) ?? {
        id: e.employeeId,
        name: e.employeeName,
        minutes: 0,
        hours: 0,
        cost: 0,
      };
      actEmp.minutes += e.minutes;
      actEmp.hours = actEmp.minutes / 60;
      actEmp.cost += e.costAmount;
      act.employeesMap.set(e.employeeId, actEmp);

      area.activitiesMap.set(actKey, act);
    }

    const totalFilteredMins = metrics.minutes || 1;

    return Array.from(map.values())
      .map((a) => {
        const activities = sortByCompanyPreference(
          Array.from(a.activitiesMap.values()).map((act) => ({
            ...act,
            hours: act.minutes / 60,
            percentageInArea: a.minutes > 0 ? (act.minutes / a.minutes) * 100 : 0,
            employees: Array.from(act.employeesMap.values())
              .map((emp) => ({
                ...emp,
                percentageInActivity: act.minutes > 0 ? (emp.minutes / act.minutes) * 100 : 0,
              }))
              .sort((x, y) => y.minutes - x.minutes),
          })),
          (act) => (act as { clientName?: string }).clientName || "Atividades Internas / Sem Cliente",
          companySortOrder
        );

        const employees = Array.from(a.employeesMap.values())
          .map((emp) => ({
            ...emp,
            hours: emp.minutes / 60,
            percentageInArea: a.minutes > 0 ? (emp.minutes / a.minutes) * 100 : 0,
          }))
          .sort((x, y) => y.minutes - x.minutes);

        const areaClientsMap = new Map<
          string,
          {
            name: string;
            minutes: number;
            cost: number;
            activities: typeof activities;
          }
        >();
        for (const act of activities) {
          const clientBlockName =
            (act as { clientName?: string }).clientName ||
            (selectedClientId === ALL_CLIENTS_ID ? "Atividades Internas / Sem Cliente" : selectedClient?.name || "Sem cliente");
          let cl = areaClientsMap.get(clientBlockName);
          if (!cl) {
            cl = { name: clientBlockName, minutes: 0, cost: 0, activities: [] };
            areaClientsMap.set(clientBlockName, cl);
          }
          cl.minutes += act.minutes;
          cl.cost += act.cost;
          cl.activities.push(act);
        }

        const clients = sortByCompanyPreference(
          Array.from(areaClientsMap.values()).map((cl) => ({
            name: cl.name,
            minutes: cl.minutes,
            hours: cl.minutes / 60,
            cost: cl.cost,
            percentageInArea: a.minutes > 0 ? (cl.minutes / a.minutes) * 100 : 0,
            activities: [...cl.activities].sort((x, y) => y.minutes - x.minutes),
          })),
          (cl) => cl.name,
          companySortOrder === "client_hours" ? "hours" : companySortOrder
        );

        return {
          name: a.name,
          minutes: a.minutes,
          hours: a.minutes / 60,
          cost: a.cost,
          billableMinutes: a.billableMinutes,
          billableHours: a.billableMinutes / 60,
          billableShare: a.minutes > 0 ? (a.billableMinutes / a.minutes) * 100 : 0,
          percentage: (a.minutes / totalFilteredMins) * 100,
          entriesCount: a.entriesCount,
          activitiesCount: a.activitiesMap.size,
          activities,
          clients,
          employees,
        };
      })
      .sort((a, b) => b.minutes - a.minutes);
  }, [filteredEntries, metrics.minutes, selectedClientId, selectedClient?.name, companySortOrder]);

  // Agrupamento consolidado dinâmico por Atividade
  const byActivityDynamic = useMemo(() => {
    if (!filteredEntries.length) return [];

    const map = new Map<
      string,
      {
        id: string;
        name: string;
        clientName?: string;
        areaName: string;
        minutes: number;
        cost: number;
        billable: boolean;
        entriesCount: number;
        employeesMap: Map<string, { id: string; name: string; minutes: number; hours: number }>;
      }
    >();

    for (const e of filteredEntries) {
      const clientKey = (e as { clientName?: string }).clientName || "";
      const actKey = selectedClientId === ALL_CLIENTS_ID && clientKey ? `${e.activityId}__${clientKey}` : e.activityId;

      let act = map.get(actKey);
      if (!act) {
        act = {
          id: actKey,
          name: e.activityName,
          clientName: clientKey,
          areaName: e.areaName,
          minutes: 0,
          cost: 0,
          billable: e.billable,
          entriesCount: 0,
          employeesMap: new Map(),
        };
        map.set(actKey, act);
      }
      act.minutes += e.minutes;
      act.cost += e.costAmount;
      act.entriesCount += 1;

      const actEmp = act.employeesMap.get(e.employeeId) ?? {
        id: e.employeeId,
        name: e.employeeName,
        minutes: 0,
        hours: 0,
      };
      actEmp.minutes += e.minutes;
      actEmp.hours = actEmp.minutes / 60;
      act.employeesMap.set(e.employeeId, actEmp);
    }

    const totalFilteredMins = metrics.minutes || 1;

    return sortByCompanyPreference(
      Array.from(map.values()).map((a) => ({
        ...a,
        hours: a.minutes / 60,
        percentage: (a.minutes / totalFilteredMins) * 100,
        employees: Array.from(a.employeesMap.values()).sort((x, y) => y.minutes - x.minutes),
      })),
      (act) => (act as { clientName?: string }).clientName || "Atividades Internas / Sem Cliente",
      companySortOrder
    );
  }, [filteredEntries, metrics.minutes, selectedClientId, companySortOrder]);

  // Agrupamento consolidado dinâmico por Colaborador com atividades organizadas por Área
  const byEmployeeDynamic = useMemo(() => {
    if (!filteredEntries.length) return [];

    const map = new Map<
      string,
      {
        id: string;
        name: string;
        minutes: number;
        cost: number;
        entriesCount: number;
        areasMap: Map<
          string,
          {
            name: string;
            minutes: number;
            cost: number;
            activitiesMap: Map<
              string,
              {
                id: string;
                name: string;
                clientName?: string;
                areaName: string;
                minutes: number;
                hours: number;
                cost: number;
                billable: boolean;
              }
            >;
          }
        >;
        clientsMap: Map<
          string,
          {
            name: string;
            minutes: number;
            cost: number;
            activitiesMap: Map<
              string,
              {
                id: string;
                name: string;
                areaName: string;
                minutes: number;
                hours: number;
                cost: number;
                billable: boolean;
              }
            >;
          }
        >;
      }
    >();

    for (const e of filteredEntries) {
      let emp = map.get(e.employeeId);
      if (!emp) {
        emp = {
          id: e.employeeId,
          name: e.employeeName,
          minutes: 0,
          cost: 0,
          entriesCount: 0,
          areasMap: new Map(),
          clientsMap: new Map(),
        };
        map.set(e.employeeId, emp);
      }
      emp.minutes += e.minutes;
      emp.cost += e.costAmount;
      emp.entriesCount += 1;

      const areaKey = e.areaName || "Sem área";
      let empArea = emp.areasMap.get(areaKey);
      if (!empArea) {
        empArea = {
          name: areaKey,
          minutes: 0,
          cost: 0,
          activitiesMap: new Map(),
        };
        emp.areasMap.set(areaKey, empArea);
      }
      empArea.minutes += e.minutes;
      empArea.cost += e.costAmount;

      const clientKey = (e as { clientName?: string }).clientName || "";
      const actKey = selectedClientId === ALL_CLIENTS_ID && clientKey ? `${e.activityId}__${clientKey}` : e.activityId;

      const act = empArea.activitiesMap.get(actKey) ?? {
        id: actKey,
        name: e.activityName,
        clientName: clientKey,
        areaName: areaKey,
        minutes: 0,
        hours: 0,
        cost: 0,
        billable: e.billable,
      };
      act.minutes += e.minutes;
      act.hours = act.minutes / 60;
      act.cost += e.costAmount;
      empArea.activitiesMap.set(actKey, act);

      // Agrupamento paralelo por Empresa/Cliente
      const clientBlockName =
        clientKey || (selectedClientId === ALL_CLIENTS_ID ? "Interno (Sem Cliente)" : selectedClient?.name || "Sem cliente");
      let empClient = emp.clientsMap.get(clientBlockName);
      if (!empClient) {
        empClient = {
          name: clientBlockName,
          minutes: 0,
          cost: 0,
          activitiesMap: new Map(),
        };
        emp.clientsMap.set(clientBlockName, empClient);
      }
      empClient.minutes += e.minutes;
      empClient.cost += e.costAmount;

      const cActKey = `${e.activityId}__${areaKey}`;
      const cAct = empClient.activitiesMap.get(cActKey) ?? {
        id: cActKey,
        name: e.activityName,
        areaName: areaKey,
        minutes: 0,
        hours: 0,
        cost: 0,
        billable: e.billable,
      };
      cAct.minutes += e.minutes;
      cAct.hours = cAct.minutes / 60;
      cAct.cost += e.costAmount;
      empClient.activitiesMap.set(cActKey, cAct);
    }

    const totalFilteredMins = metrics.minutes || 1;

    return Array.from(map.values())
      .map((e) => {
        const areas = Array.from(e.areasMap.values())
          .map((ar) => {
            const activities = sortByCompanyPreference(
              Array.from(ar.activitiesMap.values()).map((act) => ({
                ...act,
                percentageInArea: ar.minutes > 0 ? (act.minutes / ar.minutes) * 100 : 0,
                percentageInEmployee: e.minutes > 0 ? (act.minutes / e.minutes) * 100 : 0,
              })),
              (act) => act.clientName || "Atividades Internas / Sem Cliente",
              companySortOrder
            );

            return {
              name: ar.name,
              minutes: ar.minutes,
              hours: ar.minutes / 60,
              cost: ar.cost,
              percentageInEmployee: e.minutes > 0 ? (ar.minutes / e.minutes) * 100 : 0,
              activities,
            };
          })
          .sort((x, y) => y.minutes - x.minutes);

        const clientsList = sortByCompanyPreference(
          Array.from(e.clientsMap.values()).map((cl) => {
            const activities = Array.from(cl.activitiesMap.values())
              .map((act) => ({
                ...act,
                percentageInClient: cl.minutes > 0 ? (act.minutes / cl.minutes) * 100 : 0,
              }))
              .sort((x, y) => y.minutes - x.minutes);

            return {
              name: cl.name,
              minutes: cl.minutes,
              hours: cl.minutes / 60,
              cost: cl.cost,
              percentageInEmployee: e.minutes > 0 ? (cl.minutes / e.minutes) * 100 : 0,
              activities,
            };
          }),
          (cl) => cl.name,
          companySortOrder === "client_hours" ? "hours" : companySortOrder
        );

        const totalActivitiesCount = areas.reduce((acc, ar) => acc + ar.activities.length, 0);

        return {
          id: e.id,
          name: e.name,
          minutes: e.minutes,
          hours: e.minutes / 60,
          cost: e.cost,
          entriesCount: e.entriesCount,
          percentage: (e.minutes / totalFilteredMins) * 100,
          totalActivitiesCount,
          areas,
          clients: clientsList,
        };
      })
      .sort((a, b) => b.minutes - a.minutes);
  }, [filteredEntries, metrics.minutes, selectedClientId, selectedClient?.name, companySortOrder]);

  // Alterna expansão de uma área para exibir suas atividades
  const toggleAreaExpand = (areaName: string) => {
    setExpandedAreas((prev) => ({
      ...prev,
      [areaName]: !prev[areaName],
    }));
  };

  // Alterna exibição de colaboradores dentro de uma área específica
  const toggleAreaEmployees = (areaName: string) => {
    setIndividualAreaEmployees((prev) => {
      const current = prev[areaName] ?? showAreaEmployees;
      return {
        ...prev,
        [areaName]: !current,
      };
    });
  };

  // Alterna exibição de colaboradores na frente das atividades dentro de uma área específica
  const toggleAreaActivityEmployees = (areaName: string) => {
    setIndividualAreaActivityEmployees((prev) => {
      const current = prev[areaName] ?? showActivityEmployees;
      return {
        ...prev,
        [areaName]: !current,
      };
    });
  };

  // Alterna expansão de uma atividade específica para exibir a subtabela de colaboradores (Drill-Down)
  const toggleActivityExpand = (activityKey: string) => {
    setExpandedActivities((prev) => ({
      ...prev,
      [activityKey]: !prev[activityKey],
    }));
  };

  // Alterna expansão de todas as atividades de uma área
  const toggleAllActivitiesInArea = (areaName: string, activities: { id: string }[]) => {
    const keys = activities.map((act) => `${areaName}-${act.id}`);
    const allExpanded = keys.length > 0 && keys.every((k) => expandedActivities[k]);
    setExpandedActivities((prev) => {
      const next = { ...prev };
      for (const k of keys) {
        next[k] = !allExpanded;
      }
      return next;
    });
  };

  // Verifica se todas as atividades de uma área estão expandidas
  const areAllAreaActivitiesExpanded = (areaName: string, activities: { id: string }[]) => {
    if (activities.length === 0) return false;
    return activities.every((act) => expandedActivities[`${areaName}-${act.id}`]);
  };

  // Alterna expansão de um colaborador para exibir suas atividades
  const toggleEmployeeExpand = (empId: string) => {
    setExpandedEmployees((prev) => ({
      ...prev,
      [empId]: !prev[empId],
    }));
  };

  const isAnyFilterActive =
    employeeFilter !== "todos" ||
    areaFilter !== "todas" ||
    activityFilter !== "todas" ||
    billableFilter !== "todos" ||
    search.trim() !== "";

  const resetFilters = () => {
    setEmployeeFilter("todos");
    setAreaFilter("todas");
    setActivityFilter("todas");
    setBillableFilter("todos");
    setSearch("");
  };

  // URL de exportação para este cliente ou geral
  const exportUrl = (format: "csv" | "xlsx" | "pdf") => {
    const params = new URLSearchParams({
      formato: format,
      periodo: "personalizado",
      de: report.period.from,
      ate: report.period.to,
    });
    if (selectedClient?.id && selectedClient.id !== ALL_CLIENTS_ID) {
      params.set("cliente", selectedClient.id);
    }
    return `/exportar/apontamentos?${params.toString()}`;
  };

  if (!selectedClient) {
    return (
      <Card>
        <CardContent className="py-12">
          <EmptyState>{ch.noClientsRegistered}</EmptyState>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6">
      {/* Grade de KPIs Dinâmicos Recalculados */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 h-16 w-16 translate-x-4 -translate-y-4 rounded-full bg-primary/10" />
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1 text-xs font-medium">
              <ClockIcon className="size-3.5 text-primary" />
              {ch.consolidatedHours}
              {isAnyFilterActive && (
                <span className="text-[10px] text-primary font-normal">{ch.filtered}</span>
              )}
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums">
              {formatHours(metrics.hours)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground flex items-center justify-between">
            <span>{interpolate(ch.decimalHours, { hours: metrics.hours.toFixed(1) })}</span>
            {isAnyFilterActive && (
              <span className="font-medium text-foreground">
                {formatPercent(selectedClient.totalMinutes > 0 ? metrics.minutes / selectedClient.totalMinutes : 0, locale)}{" "}
                {selectedClient.id === ALL_CLIENTS_ID ? ch.ofOverallTotal : ch.ofClient}
              </span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1 text-xs font-medium">
              <CheckCircle2Icon className="size-3.5 text-[--viz-good]" />
              {ch.billableHours}
            </CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums text-[--viz-good]">
              {formatHours(metrics.billableHours)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {interpolate(ch.billableUtilization, { pct: formatPercent(metrics.billableShare, locale) })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium">{ch.nonBillableHours}</CardDescription>
            <CardTitle className="text-3xl font-bold tabular-nums text-muted-foreground">
              {formatHours(metrics.nonBillableHours)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {interpolate(ch.nonBillableDesc, { pct: formatPercent(1 - metrics.billableShare, locale) })}
          </CardContent>
        </Card>

        {canSeeCosts ? (
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs font-medium">{ch.teamCost}</CardDescription>
              <CardTitle className="text-3xl font-bold tabular-nums">
                {formatCurrency(metrics.cost, locale)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {metrics.hours > 0
                ? interpolate(ch.avgCostPerHour, { rate: formatCurrency(metrics.cost / metrics.hours, locale) })
                : "—"}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1 text-xs font-medium">
                <UsersIcon className="size-3.5 text-primary" />
                {ch.teamAndEntries}
              </CardDescription>
              <CardTitle className="text-3xl font-bold tabular-nums">
                {metrics.employeesCount}{" "}
                <span className="text-lg font-normal text-muted-foreground">
                  {metrics.employeesCount === 1 ? ch.memberSingular : ch.memberPlural}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {interpolate(ch.entriesConsidered, { count: filteredEntries.length })}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Barra de Seleção de Cliente e Ações */}
      <Card className="border-primary/20 bg-card/60 backdrop-blur-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <BriefcaseIcon className="size-5 text-primary" />
              <CardTitle className="text-xl">
                {selectedClient.id === ALL_CLIENTS_ID
                  ? ch.titleAll
                  : interpolate(ch.titleClient, { name: selectedClient.name })}
              </CardTitle>
              <Badge variant="outline" className="ml-1 text-xs font-normal">
                {report.period.label}
              </Badge>
              <InfoTooltip
                side="right"
                text={dict.dashboard.tabs.tooltipClientHours}
              />
            </div>

            {/* Exportação e atalho de cadastro */}
            <div className="flex flex-wrap items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="outline" size="sm" className="gap-1.5 shadow-xs">
                      <DownloadIcon className="size-4" />
                      {selectedClient.id === ALL_CLIENTS_ID ? ch.exportAll : ch.exportClient}
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>
                    {selectedClient.id === ALL_CLIENTS_ID ? ch.allClientsName : selectedClient.name}
                  </DropdownMenuLabel>
                  <DropdownMenuItem render={<a href={exportUrl("xlsx")} download />}>
                    <FileSpreadsheetIcon className="size-4" />
                    {dict.common.excelLabel}
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<a href={exportUrl("csv")} download />}>
                    <SheetIcon className="size-4" />
                    {dict.common.csvLabel}
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<a href={exportUrl("pdf")} download />}>
                    <FileTextIcon className="size-4" />
                    {dict.common.pdfLabel}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {selectedClient.id === ALL_CLIENTS_ID ? (
                <Button
                  variant="ghost"
                  size="sm"
                  nativeButton={false}
                  render={<Link href="/clientes" />}
                >
                  {ch.viewAllClients}
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  nativeButton={false}
                  render={<Link href={`/clientes/${selectedClient.id}`} />}
                >
                  {ch.viewClientRecord}
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="grid gap-4 pt-0">
          {/* Seletor dropdown */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="w-full sm:w-80">
              <label htmlFor="client-select" className="mb-1 block text-xs font-medium text-muted-foreground">
                {ch.selectClient}
              </label>
              <select
                id="client-select"
                value={selectedClientId}
                onChange={(e) => selectClient(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-colors focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring font-medium"
              >
                <option value={ALL_CLIENTS_ID}>
                  🌐 {ch.allClientsName} ({formatHours(allClientsSummary.totalHours)})
                </option>
                <optgroup label={ch.individualClients}>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.totalHours > 0 ? `(${formatHours(c.totalHours)})` : ch.noHoursInMonth}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Visão do Cliente Selecionado */}
      {selectedClient.totalMinutes === 0 ? (
        <Card className="py-8">
          <CardContent className="flex flex-col items-center justify-center text-center">
            <ClockIcon className="mb-3 size-10 text-muted-foreground/40" />
            <h3 className="text-base font-semibold">{ch.noEntriesInPeriodTitle}</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {interpolate(ch.noEntriesInPeriodDesc, {
                name: selectedClient.name,
                from: formatDate(report.period.from, locale),
                to: formatDate(report.period.to, locale),
              })}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {isEn
                ? "Use the period filter at the top of the page to view other months or select another client."
                : "Utilize o filtro de período no topo da página para consultar outros meses ou selecione outro cliente."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Card Unificado: Filtros Cruzados do Cliente com Modos de Consolidação */}
          <Card className="border-dashed bg-muted/20">
            <CardHeader className="py-3 px-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ListFilterIcon className="size-4 text-primary" />
                  <span className="text-sm font-semibold">
                    {isEn ? "Client Cross-Filters" : "Filtros Cruzados do Cliente"}
                  </span>
                  {isAnyFilterActive && (
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      {isEn
                        ? "Active filter · consolidated data recalculated"
                        : "Filtro ativo · dados consolidados recalculados"}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border bg-background/80 p-1 text-xs shadow-2xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewMode("areas")}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all cursor-pointer ${
                        viewMode === "areas"
                          ? "bg-muted text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <LayersIcon className="size-3.5" />
                      {isEn ? "By Practice Area" : "Por Área de Atuação"}
                      <Badge variant="secondary" className="text-[10px] py-0 px-1 ml-0.5">
                        {byAreaDynamic.length}
                      </Badge>
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewMode("atividades")}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all cursor-pointer ${
                        viewMode === "atividades"
                          ? "bg-muted text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <TagIcon className="size-3.5" />
                      {isEn ? "By Activity" : "Por Atividade"}
                      <Badge variant="secondary" className="text-[10px] py-0 px-1 ml-0.5">
                        {byActivityDynamic.length}
                      </Badge>
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewMode("colaboradores")}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all cursor-pointer ${
                        viewMode === "colaboradores"
                          ? "bg-muted text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <UsersIcon className="size-3.5" />
                      {isEn ? "By Employee" : "Por Colaborador"}
                      <Badge variant="secondary" className="text-[10px] py-0 px-1 ml-0.5">
                        {byEmployeeDynamic.length}
                      </Badge>
                    </button>

                    <button
                      type="button"
                      onClick={() => setViewMode("todas")}
                      className={`hidden md:inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-all cursor-pointer ${
                        viewMode === "todas"
                          ? "bg-muted text-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {isEn ? "Full View" : "Visão Completa"}
                    </button>
                  </div>

                  {isAnyFilterActive && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={resetFilters}
                      className="h-7 gap-1 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <RotateCcwIcon className="size-3.5" />
                      {isEn ? "Clear filters" : "Limpar filtros"}
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4 pt-0 grid gap-3">
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {/* 1. Filtro por Colaborador */}
                <div className="grid gap-1">
                  <label htmlFor="filter-employee" className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <UsersIcon className="size-3" /> {isEn ? "Employee" : "Colaborador"}
                  </label>
                  <select
                    id="filter-employee"
                    value={employeeFilter}
                    onChange={(e) => setEmployeeFilter(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="todos">
                      {isEn
                        ? `All employees (${filterOptions.employees.length})`
                        : `Todos os colaboradores (${filterOptions.employees.length})`}
                    </option>
                    {filterOptions.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Filtro por Área de Atuação */}
                <div className="grid gap-1">
                  <label htmlFor="filter-area" className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <LayersIcon className="size-3" /> {isEn ? "Practice Area" : "Área de Atuação"}
                  </label>
                  <select
                    id="filter-area"
                    value={areaFilter}
                    onChange={(e) => setAreaFilter(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="todas">
                      {isEn
                        ? `All areas (${filterOptions.areas.length})`
                        : `Todas as áreas (${filterOptions.areas.length})`}
                    </option>
                    {filterOptions.areas.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Filtro por Atividade */}
                <div className="grid gap-1">
                  <label htmlFor="filter-activity" className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <TagIcon className="size-3" /> {isEn ? "Activity" : "Atividade"}
                  </label>
                  <select
                    id="filter-activity"
                    value={activityFilter}
                    onChange={(e) => setActivityFilter(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="todas">
                      {isEn
                        ? `All activities (${filterOptions.activities.length})`
                        : `Todas as atividades (${filterOptions.activities.length})`}
                    </option>
                    {filterOptions.activities
                      .filter((act) => areaFilter === "todas" || act.areaName === areaFilter)
                      .map((act) => (
                        <option key={act.id} value={act.id}>
                          {act.name} ({act.areaName})
                        </option>
                      ))}
                  </select>
                </div>

                {/* 4. Filtro por Faturabilidade */}
                <div className="grid gap-1">
                  <label htmlFor="filter-billable" className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <CheckCircle2Icon className="size-3" /> {isEn ? "Type" : "Tipo"}
                  </label>
                  <select
                    id="filter-billable"
                    value={billableFilter}
                    onChange={(e) => setBillableFilter(e.target.value as "todos" | "sim" | "nao")}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs shadow-xs focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="todos">{isEn ? "Billable & Internal" : "Faturáveis e Internas"}</option>
                    <option value="sim">{isEn ? "Billable only" : "Apenas faturáveis"}</option>
                    <option value="nao">{isEn ? "Internal / non-billable only" : "Apenas internas / não faturáveis"}</option>
                  </select>
                </div>

                {/* 5. Busca Textual */}
                <div className="grid gap-1">
                  <label htmlFor="filter-search" className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <SearchIcon className="size-3" /> {isEn ? "Quick search" : "Busca rápida"}
                  </label>
                  <div className="relative">
                    <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                    <Input
                      id="filter-search"
                      placeholder={isEn ? "Description, contract..." : "Descrição, contrato..."}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-8 text-xs h-9"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 1. VISÃO CONSOLIDADA POR ÁREA DE ATUAÇÃO (Foco solicitado pelo usuário) */}
          {(viewMode === "areas" || viewMode === "todas") && (
            <Card className="border-primary/20 shadow-xs">
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <LayersIcon className="size-4 text-primary" />
                    <CardTitle className="text-base font-semibold">
                      {isEn ? "Consolidated Hours by Practice Area" : "Horas Consolidadas Por Área de Atuação"}
                    </CardTitle>
                    <Badge variant="secondary" className="tabular-nums text-xs">
                      {byAreaDynamic.length}{" "}
                      {isEn
                        ? byAreaDynamic.length === 1
                          ? "active area"
                          : "active areas"
                        : byAreaDynamic.length === 1
                          ? "área ativa"
                          : "áreas ativas"}
                    </Badge>
                    <InfoTooltip
                      side="right"
                      text={
                        isEn
                          ? "Distribution of time and cost by practice area/specialty. Click an area to see detailed activities."
                          : "Distribuição do tempo e custo por especialidade jurídica/consultoria. Clique em cada área para detalhar as atividades executadas."
                      }
                    />
                  </div>

                  <div className="flex flex-col items-start sm:items-end gap-1.5 self-start sm:self-auto shrink-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1 text-xs shadow-2xs">
                        <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                        <span className="font-semibold text-foreground truncate max-w-48">{selectedClient.name}</span>
                      </div>
                    </div>

                    {areaFilter !== "todas" && (
                      <Badge variant="outline" className="text-xs gap-1 py-0.5 px-2">
                        <span>
                          {isEn ? "Filtered by area:" : "Filtrado pela área:"}{" "}
                          <strong className="text-foreground">{areaFilter}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setAreaFilter("todas")}
                          className="ml-0.5 rounded-full p-0.5 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                          aria-label={isEn ? "Remove area filter" : "Remover filtro de área"}
                          title={isEn ? "Remove area filter" : "Remover filtro de área"}
                        >
                          <XIcon className="size-3" />
                        </button>
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="grid gap-3 pt-0">
                {byAreaDynamic.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {isEn
                      ? "No practice areas found for the selected filters."
                      : "Nenhuma área encontrada para os filtros selecionados."}
                  </p>
                ) : (
                  byAreaDynamic.map((area) => {
                    const isExpanded = !!expandedAreas[area.name];

                    return (
                      <div
                        key={area.name}
                        className={`grid gap-3 rounded-xl border p-4 transition-all ${
                          areaFilter === area.name
                            ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                            : "bg-card hover:border-primary/40"
                        }`}
                      >
                        {/* Linha principal da Área */}
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-base text-foreground">{area.name}</span>
                              <Badge variant="outline" className="text-xs">
                                {area.activitiesCount}{" "}
                                {isEn
                                  ? area.activitiesCount === 1
                                    ? "activity"
                                    : "activities"
                                  : area.activitiesCount === 1
                                    ? "atividade"
                                    : "atividades"}
                              </Badge>
                              {areaFilter === "todas" ? (
                                <button
                                  type="button"
                                  onClick={() => setAreaFilter(area.name)}
                                  className="text-[11px] text-primary hover:underline cursor-pointer"
                                  title={isEn ? "Filter entire report by this area" : "Filtrar todo o relatório por esta área"}
                                >
                                  {isEn ? "(Filter this area only)" : "(Filtrar só esta área)"}
                                </button>
                              ) : null}
                            </div>
                            {area.employees.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-muted-foreground">
                                <span className="font-medium text-foreground">{isEn ? "Team:" : "Equipe:"}</span>
                                {area.employees.map((emp) => (
                                  <span
                                    key={emp.id}
                                    className="inline-flex items-center gap-1 bg-muted px-2 py-0.5 rounded-full text-[11px]"
                                  >
                                    <span className="font-medium text-foreground">{emp.name}</span>
                                    <span className="text-muted-foreground">· {formatHours(emp.hours)}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0 tabular-nums">
                            <div className="w-24 text-right">
                              <span className="text-base font-bold text-foreground block">
                                {formatHours(area.hours)}
                              </span>
                              {!isSlimView && (
                                <span className="text-xs text-muted-foreground">
                                  {isEn ? `${area.percentage.toFixed(1)}% of time` : `${area.percentage.toFixed(1)}% do tempo`}
                                </span>
                              )}
                            </div>

                            {!isSlimView && canSeeCosts && (
                              <div className="w-28 text-right border-l pl-3 hidden sm:block">
                                <span className="text-sm font-semibold text-foreground block">
                                  {area.cost > 0 ? formatCurrency(area.cost, locale) : "—"}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {formatPercent(area.billableShare / 100, locale)} {isEn ? "billable" : "faturável"}
                                </span>
                              </div>
                            )}

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => toggleAreaExpand(area.name)}
                              className="h-8 w-8 p-0 shrink-0 cursor-pointer"
                              title={
                                isExpanded
                                  ? isEn
                                    ? "Hide area breakdown"
                                    : "Ocultar detalhamento da área"
                                  : isEn
                                    ? "View area breakdown"
                                    : "Ver detalhamento da área"
                              }
                            >
                              {isExpanded ? <ChevronUpIcon className="size-4" /> : <ChevronDownIcon className="size-4" />}
                            </Button>
                          </div>
                        </div>

                        {/* Barra de Progresso visual da área */}
                        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary transition-all duration-300"
                            style={{ width: `${Math.min(100, area.percentage)}%` }}
                          />
                        </div>

                        {/* Detalhamento de Atividades dentro desta Área (Expansível) */}
                        {isExpanded && (
                          <div className="mt-2 grid gap-3.5 rounded-lg border bg-muted/20 p-3.5">
                            {/* Atividades executadas na área (COM SUBTABELA EXPANSÍVEL DRILL-DOWN) */}
                            <div className="grid gap-2">
                              <div className="flex items-center justify-between text-xs font-semibold text-foreground border-b pb-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="flex items-center gap-1.5">
                                    <TagIcon className="size-3.5 text-primary" />
                                    {isEn
                                      ? `Activities performed (${area.activities.length}):`
                                      : `Atividades executadas (${area.activities.length}):`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleAllActivitiesInArea(area.name, area.activities)}
                                    className="text-[11px] font-normal text-muted-foreground hover:text-primary underline cursor-pointer"
                                  >
                                    {areAllAreaActivitiesExpanded(area.name, area.activities)
                                      ? isEn
                                        ? "(Collapse all)"
                                        : "(Recolher todas)"
                                      : isEn
                                        ? "(Expand employees for all)"
                                        : "(Expandir colaboradores de todas)"}
                                  </button>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0 tabular-nums text-muted-foreground text-[11px] font-medium">
                                  {renderCompanySortControl()}

                                  {/* Alternador Por Atividade / Por Empresa */}
                                  <div className="inline-flex items-center rounded-md border bg-muted/60 p-0.5 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() => setAreaGroupBy("activities")}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer transition-colors ${
                                        areaGroupBy === "activities"
                                          ? "bg-background text-foreground shadow-2xs font-semibold"
                                          : "text-muted-foreground hover:text-foreground"
                                      }`}
                                    >
                                      <TagIcon className="size-3" />
                                      {isEn ? "Activities" : "Atividades"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setAreaGroupBy("empresas")}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer transition-colors ${
                                        areaGroupBy === "empresas"
                                          ? "bg-background text-foreground shadow-2xs font-semibold"
                                          : "text-muted-foreground hover:text-foreground"
                                      }`}
                                    >
                                      <BriefcaseIcon className="size-3" />
                                      {isEn ? "By Company" : "Por Empresa"}
                                    </button>
                                  </div>

                                  {/* Alternador de Layout Lista / Grade */}
                                  <div className="flex items-center rounded-md border bg-muted/60 p-0.5 mr-1">
                                    <button
                                      type="button"
                                      onClick={() => setActivityLayout("list")}
                                      className={`p-1 rounded cursor-pointer transition-colors ${
                                        activityLayout === "list"
                                          ? "bg-background text-foreground shadow-2xs font-semibold"
                                          : "text-muted-foreground hover:text-foreground"
                                      }`}
                                      title={isEn ? "List view" : "Visualização em Linhas/Lista"}
                                      aria-label={isEn ? "List view" : "Visualização em Linhas/Lista"}
                                    >
                                      <LayoutListIcon className="size-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActivityLayout("grid")}
                                      className={`p-1 rounded cursor-pointer transition-colors ${
                                        activityLayout === "grid"
                                          ? "bg-background text-foreground shadow-2xs font-semibold"
                                          : "text-muted-foreground hover:text-foreground"
                                      }`}
                                      title={isEn ? "Grid view" : "Visualização em Grade"}
                                      aria-label={isEn ? "Grid view" : "Visualização em Grade"}
                                    >
                                      <LayoutGridIcon className="size-3.5" />
                                    </button>
                                  </div>

                                  <span className="w-16 text-right">{isEn ? "Hours" : "Horas"}</span>
                                  {!isSlimView ? (
                                    <div className="flex items-center gap-2">
                                      <span className="w-14 text-right">{isEn ? "Share %" : "Part. %"}</span>
                                      {canSeeCosts && <span className="w-20 text-right">{isEn ? "Cost" : "Custo"}</span>}
                                      <button
                                        type="button"
                                        onClick={() => setIsSlimView(true)}
                                        className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted cursor-pointer transition-colors"
                                        title={isEn ? "Hide % and Cost" : "Ocultar % e Custo"}
                                      >
                                        <EyeOffIcon className="size-3.5" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setIsSlimView(false)}
                                      className="text-muted-foreground hover:text-primary p-1 rounded hover:bg-muted cursor-pointer transition-colors"
                                      title={isEn ? "Show % and Cost" : "Mostrar % e Custo"}
                                    >
                                      <EyeIcon className="size-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {areaGroupBy === "empresas" ? (
                                activityLayout === "grid" ? (
                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                    {area.clients.map((cl) => {
                                      const areaClKey = `${area.name}__${cl.name}`;
                                      const isClExpanded = expandedAreaClients[areaClKey] ?? false;

                                      return (
                                        <div
                                          key={cl.name}
                                          className={`rounded-lg border bg-card/90 p-3 shadow-2xs transition-all flex flex-col justify-between ${
                                            isClExpanded
                                              ? "border-primary/50 ring-1 ring-primary/20"
                                              : "hover:border-primary/40"
                                          }`}
                                        >
                                          <div>
                                            <div className="flex items-start justify-between gap-2 mb-2">
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                                                <span
                                                  className="font-semibold text-xs text-foreground leading-snug truncate"
                                                  title={cl.name}
                                                >
                                                  {cl.name}
                                                </span>
                                              </div>
                                                <Badge variant="outline" className="text-[10px] py-0 px-1.5 shrink-0 font-normal">
                                                  {cl.activities.length}{" "}
                                                  {isEn
                                                    ? cl.activities.length === 1
                                                      ? "activity"
                                                      : "activities"
                                                    : cl.activities.length === 1
                                                      ? "atividade"
                                                      : "atividades"}
                                                </Badge>
                                              </div>

                                              <div className="flex items-baseline justify-between border-b pb-2 mb-2">
                                                <div>
                                                  <span className="text-lg font-bold tabular-nums text-foreground">
                                                    {formatHours(cl.hours)}
                                                  </span>
                                                  {!isSlimView && (
                                                    <span className="text-[11px] text-muted-foreground ml-1.5 tabular-nums">
                                                      ({cl.percentageInArea.toFixed(1)}%)
                                                    </span>
                                                  )}
                                                </div>
                                                {!isSlimView && canSeeCosts && cl.cost > 0 && (
                                                  <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                                                    {formatCurrency(cl.cost, locale)}
                                                  </span>
                                                )}
                                              </div>
                                            </div>

                                            <div>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setExpandedAreaClients((prev) => ({
                                                    ...prev,
                                                    [areaClKey]: !(prev[areaClKey] ?? false),
                                                  }))
                                                }
                                                className="w-full flex items-center justify-between text-[11px] text-muted-foreground hover:text-primary transition-colors py-0.5 cursor-pointer"
                                              >
                                                <span className="flex items-center gap-1 font-medium">
                                                  <TagIcon className="size-3" />
                                                  {isClExpanded
                                                    ? isEn
                                                      ? "Hide activities"
                                                      : "Ocultar atividades"
                                                    : isEn
                                                      ? `View ${cl.activities.length} ${cl.activities.length === 1 ? "activity" : "activities"}`
                                                      : `Ver ${cl.activities.length} ${cl.activities.length === 1 ? "atividade" : "atividades"}`}
                                                </span>
                                              {isClExpanded ? (
                                                <ChevronDownIcon className="size-3.5 text-primary" />
                                              ) : (
                                                <ChevronRightIcon className="size-3.5" />
                                              )}
                                            </button>

                                            {isClExpanded && (
                                              <div className="mt-2 pt-2 border-t border-dashed space-y-1 max-h-48 overflow-y-auto">
                                                {cl.activities.map((act) => (
                                                  <div
                                                    key={act.id}
                                                    className="flex items-center justify-between text-[11px] py-0.5 px-1 rounded hover:bg-muted/40 gap-2"
                                                  >
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                      <span className="truncate text-foreground font-medium" title={act.name}>
                                                        {act.name}
                                                      </span>
                                                      <Badge
                                                        variant={act.billable ? "outline" : "secondary"}
                                                        className="text-[9px] py-0 px-1 shrink-0"
                                                      >
                                                        {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                                                      </Badge>
                                                    </div>
                                                    <span className="font-semibold tabular-nums text-foreground shrink-0">
                                                      {formatHours(act.hours)}
                                                    </span>
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="grid gap-1.5">
                                    {area.clients.map((cl) => {
                                      const areaClKey = `${area.name}__${cl.name}`;
                                      const isClExpanded = expandedAreaClients[areaClKey] ?? false;

                                      return (
                                        <div key={cl.name} className="grid gap-1 rounded-lg border bg-card/70 p-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedAreaClients((prev) => ({
                                                ...prev,
                                                [areaClKey]: !(prev[areaClKey] ?? false),
                                              }))
                                            }
                                            className="flex items-center justify-between text-xs w-full text-left cursor-pointer"
                                          >
                                            <div className="flex items-center gap-2 min-w-0 pr-2">
                                              {isClExpanded ? (
                                                <ChevronDownIcon className="size-3.5 text-primary shrink-0" />
                                              ) : (
                                                <ChevronRightIcon className="size-3.5 text-muted-foreground shrink-0" />
                                              )}
                                              <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                                              <span className="font-semibold text-foreground truncate">{cl.name}</span>
                                               <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal text-muted-foreground shrink-0">
                                                 {cl.activities.length}{" "}
                                                 {isEn
                                                   ? cl.activities.length === 1
                                                     ? "activity"
                                                     : "activities"
                                                   : cl.activities.length === 1
                                                     ? "atividade"
                                                     : "atividades"}
                                               </Badge>
                                             </div>
                                             <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                               <span className="font-bold text-foreground w-16 text-right">
                                                 {formatHours(cl.hours)}
                                               </span>
                                               {!isSlimView && (
                                                 <span className="text-muted-foreground text-[11px] w-14 text-right">
                                                   {cl.percentageInArea.toFixed(1)}%
                                                 </span>
                                               )}
                                               {!isSlimView && canSeeCosts && (
                                                 <span className="text-muted-foreground text-[11px] w-20 text-right">
                                                   {cl.cost > 0 ? formatCurrency(cl.cost, locale) : "—"}
                                                 </span>
                                               )}
                                             </div>
                                           </button>

                                           {isClExpanded && (
                                             <div className="mt-1 ml-5 pl-2.5 border-l border-primary/30 grid gap-1 pt-1">
                                               {cl.activities.map((act) => (
                                                 <div
                                                   key={act.id}
                                                   className="flex items-center justify-between text-xs py-1 px-2 rounded-md bg-muted/30 hover:bg-muted/50 transition-colors"
                                                 >
                                                   <div className="flex items-center gap-2 min-w-0 pr-2">
                                                     <span className="font-medium truncate text-foreground text-[11px]">
                                                       {act.name}
                                                     </span>
                                                     <Badge
                                                       variant={act.billable ? "outline" : "secondary"}
                                                       className="text-[9px] py-0 px-1 shrink-0"
                                                     >
                                                       {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                                                     </Badge>
                                                   </div>
                                                   <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                                     <span className="font-medium text-foreground w-16 text-right text-[11px]">
                                                       {formatHours(act.hours)}
                                                     </span>
                                                     {!isSlimView && (
                                                       <span className="text-muted-foreground text-[11px] w-14 text-right">
                                                         {act.percentageInArea.toFixed(1)}%
                                                       </span>
                                                     )}
                                                     {!isSlimView && canSeeCosts && (
                                                       <span className="text-muted-foreground text-[11px] w-20 text-right">
                                                         {act.cost > 0 ? formatCurrency(act.cost, locale) : "—"}
                                                       </span>
                                                     )}
                                                   </div>
                                                 </div>
                                               ))}
                                             </div>
                                           )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )
                              ) : activityLayout === "grid" ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                  {area.activities.map((act) => {
                                    const actKey = `${area.name}-${act.id}`;
                                    const isActExpanded = expandedActivities[actKey] ?? false;

                                    return (
                                      <div
                                        key={act.id}
                                        className={`rounded-lg border bg-card/90 p-3 shadow-2xs transition-all flex flex-col justify-between ${
                                          isActExpanded
                                            ? "border-primary/50 ring-1 ring-primary/20"
                                            : "hover:border-primary/40"
                                        }`}
                                      >
                                        <div>
                                          <div className="flex items-start justify-between gap-2 mb-2">
                                            <div className="flex flex-col gap-1 min-w-0">
                                              {selectedClientId === ALL_CLIENTS_ID && (act as { clientName?: string }).clientName && (
                                                <Badge
                                                  variant="outline"
                                                  className="text-[9px] py-0 px-1.5 font-medium text-primary border-primary/30 bg-primary/5 shrink-0 max-w-44 truncate w-fit"
                                                  title={`Empresa: ${(act as { clientName?: string }).clientName}`}
                                                >
                                                  {(act as { clientName?: string }).clientName}
                                                </Badge>
                                              )}
                                              <span
                                                className="font-semibold text-xs text-foreground leading-snug line-clamp-2"
                                                title={act.name}
                                              >
                                                {act.name}
                                              </span>
                                            </div>
                                            <Badge
                                              variant={act.billable ? "outline" : "secondary"}
                                              className="text-[10px] py-0 px-1 shrink-0"
                                            >
                                              {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                                            </Badge>
                                          </div>

                                          <div className="flex items-baseline justify-between border-b pb-2 mb-2">
                                            <div>
                                              <span className="text-lg font-bold tabular-nums text-foreground">
                                                {formatHours(act.hours)}
                                              </span>
                                              {!isSlimView && (
                                                <span className="text-[11px] text-muted-foreground ml-1.5 tabular-nums">
                                                  ({act.percentageInArea.toFixed(1)}%)
                                                </span>
                                              )}
                                            </div>
                                            {!isSlimView && canSeeCosts && (
                                              <span className="text-xs font-semibold text-foreground tabular-nums">
                                                {act.cost > 0 ? formatCurrency(act.cost, locale) : "—"}
                                              </span>
                                            )}
                                          </div>
                                        </div>

                                        <div>
                                          <button
                                            type="button"
                                            onClick={() => toggleActivityExpand(actKey)}
                                            className="w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground py-1 px-1.5 rounded hover:bg-muted/50 transition-colors cursor-pointer select-none"
                                          >
                                            <span className="inline-flex items-center gap-1.5 text-[11px]">
                                              <UsersIcon className="size-3 text-primary" />
                                              <span className="font-medium text-foreground">{act.employees.length}</span>{" "}
                                              {isEn
                                                ? act.employees.length === 1
                                                  ? "employee"
                                                  : "employees"
                                                : act.employees.length === 1
                                                  ? "colaborador"
                                                  : "colaboradores"}
                                            </span>
                                            {isActExpanded ? (
                                              <ChevronUpIcon className="size-3.5 text-primary" />
                                            ) : (
                                              <ChevronDownIcon className="size-3.5" />
                                            )}
                                          </button>

                                          {isActExpanded && (
                                            <div className="mt-2 pt-2 border-t border-dashed space-y-1 max-h-48 overflow-y-auto">
                                              {act.employees.map((emp) => (
                                                <div
                                                  key={emp.id}
                                                  className="flex items-center justify-between text-xs py-1 px-1.5 rounded bg-muted/40 hover:bg-muted/70 transition-colors"
                                                >
                                                  <div className="flex items-center gap-1.5 min-w-0 pr-1">
                                                    <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[9px] font-semibold text-primary">
                                                      {emp.name.charAt(0).toUpperCase()}
                                                    </span>
                                                    <span className="truncate text-foreground text-[11px] font-medium">
                                                      {emp.name}
                                                    </span>
                                                  </div>
                                                  <div className="flex items-center gap-2 shrink-0 tabular-nums text-[11px]">
                                                    <span className="font-semibold text-foreground">
                                                      {formatHours(emp.hours)}
                                                    </span>
                                                    {!isSlimView && (
                                                      <span className="text-muted-foreground text-[10px]">
                                                        {emp.percentageInActivity.toFixed(0)}%
                                                      </span>
                                                    )}
                                                    {!isSlimView && canSeeCosts && (
                                                      <span className="text-muted-foreground text-[10px]">
                                                        {emp.cost > 0 ? formatCurrency(emp.cost, locale) : "—"}
                                                      </span>
                                                    )}
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="grid gap-1.5">
                                  {area.activities.map((act) => {
                                    const actKey = `${area.name}-${act.id}`;
                                    const isActExpanded = expandedActivities[actKey] ?? false;

                                    return (
                                      <div
                                        key={act.id}
                                        className="grid gap-1 rounded-lg border bg-card/70 hover:border-primary/40 transition-colors"
                                      >
                                        {/* Linha principal da Atividade */}
                                        <div
                                          className="flex items-center justify-between text-xs py-2 px-2.5 cursor-pointer select-none"
                                          onClick={() => toggleActivityExpand(actKey)}
                                        >
                                          <div className="flex items-center gap-2 min-w-0 pr-2">
                                            <button
                                              type="button"
                                              className="p-0.5 text-muted-foreground hover:text-primary shrink-0 transition-transform"
                                              aria-label={
                                                isActExpanded
                                                  ? isEn
                                                    ? "Collapse activity"
                                                    : "Recolher atividade"
                                                  : isEn
                                                    ? "Expand activity"
                                                    : "Expandir atividade"
                                              }
                                            >
                                              {isActExpanded ? (
                                                <ChevronDownIcon className="size-3.5 text-primary" />
                                              ) : (
                                                <ChevronRightIcon className="size-3.5" />
                                              )}
                                            </button>
                                            {selectedClientId === ALL_CLIENTS_ID && (act as { clientName?: string }).clientName && (
                                              <Badge
                                                variant="outline"
                                                className="text-[10px] py-0 px-1.5 font-medium text-primary border-primary/30 bg-primary/5 shrink-0 max-w-44 truncate"
                                                title={`${isEn ? "Company" : "Empresa"}: ${(act as { clientName?: string }).clientName}`}
                                              >
                                                {(act as { clientName?: string }).clientName}
                                              </Badge>
                                            )}
                                            <span className="font-semibold text-foreground truncate">{act.name}</span>
                                            <Badge
                                              variant={act.billable ? "outline" : "secondary"}
                                              className="text-[10px] py-0 px-1 shrink-0"
                                            >
                                              {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                                            </Badge>
                                            <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1 shrink-0 ml-1">
                                              <UsersIcon className="size-3" />
                                              {act.employees.length}{" "}
                                              {isEn
                                                ? act.employees.length === 1
                                                  ? "employee"
                                                  : "employees"
                                                : act.employees.length === 1
                                                  ? "colaborador"
                                                  : "colaboradores"}
                                            </span>
                                          </div>

                                          <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                            <span className="font-bold text-foreground w-16 text-right">
                                              {formatHours(act.hours)}
                                            </span>
                                            {!isSlimView && (
                                              <span className="text-muted-foreground text-[11px] w-14 text-right">
                                                {act.percentageInArea.toFixed(1)}%
                                              </span>
                                            )}
                                            {!isSlimView && canSeeCosts && (
                                              <span className="text-muted-foreground text-[11px] w-20 text-right">
                                                {act.cost > 0 ? formatCurrency(act.cost, locale) : "—"}
                                              </span>
                                            )}
                                          </div>
                                        </div>

                                        {/* Subtabela Expansível (Drill-Down de colaboradores na atividade) */}
                                        {isActExpanded && (
                                          <div className="mt-0.5 mb-2 ml-4 mr-2 border-l-2 border-primary/30 pl-3 grid gap-1">
                                            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground font-semibold px-2 py-0.5 border-b border-border/40">
                                              <span>{isEn ? "Employee on activity" : "Colaborador na atividade"}</span>
                                              <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                                <span className="w-16 text-right">{isEn ? "Hours" : "Horas"}</span>
                                                {!isSlimView && <span className="w-14 text-right">{isEn ? "Share %" : "Part. %"}</span>}
                                                {!isSlimView && canSeeCosts && <span className="w-20 text-right">{isEn ? "Cost" : "Custo"}</span>}
                                              </div>
                                            </div>
                                            {act.employees.map((emp) => (
                                              <div
                                                key={emp.id}
                                                className="flex items-center justify-between text-xs py-1 px-2 rounded-md bg-muted/40 hover:bg-muted/70 transition-colors"
                                              >
                                                <div className="flex items-center gap-2 min-w-0 pr-2">
                                                  <span className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[9px] font-semibold text-primary">
                                                    {emp.name.charAt(0).toUpperCase()}
                                                  </span>
                                                  <span className="font-medium truncate text-foreground text-[11px]">
                                                    {emp.name}
                                                  </span>
                                                </div>
                                                <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                                  <span className="font-medium text-foreground w-16 text-right text-[11px]">
                                                    {formatHours(emp.hours)}
                                                  </span>
                                                  {!isSlimView && (
                                                    <span className="text-muted-foreground text-[11px] w-14 text-right">
                                                      {emp.percentageInActivity.toFixed(1)}%
                                                    </span>
                                                  )}
                                                  {!isSlimView && canSeeCosts && (
                                                    <span className="text-muted-foreground text-[11px] w-20 text-right">
                                                      {emp.cost > 0 ? formatCurrency(emp.cost, locale) : "—"}
                                                    </span>
                                                  )}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          )}

          {/* 2. VISÃO CONSOLIDADA POR ATIVIDADE */}
          {(viewMode === "atividades" || viewMode === "todas") && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <TagIcon className="size-4 text-primary" />
                    <CardTitle className="text-base font-semibold">
                      {isEn ? "Activities Performed for Client" : "Atividades Executadas no Cliente"}
                    </CardTitle>
                    <Badge variant="secondary" className="tabular-nums text-xs">
                      {byActivityDynamic.length}{" "}
                      {isEn
                        ? byActivityDynamic.length === 1
                          ? "activity"
                          : "activities"
                        : byActivityDynamic.length === 1
                          ? "atividade"
                          : "atividades"}
                    </Badge>
                    <InfoTooltip
                      side="right"
                      text={
                        isEn
                          ? "Time spent per individual task/activity type."
                          : "Tempo dedicado por tipo de tarefa/atividade individual."
                      }
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {renderCompanySortControl()}

                    {/* Alternador de Layout Lista / Grade */}
                    <div className="flex items-center rounded-md border bg-muted/60 p-0.5">
                      <button
                        type="button"
                        onClick={() => setActivityLayout("list")}
                        className={`p-1 rounded cursor-pointer transition-colors ${
                          activityLayout === "list"
                            ? "bg-background text-foreground shadow-2xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                        title={isEn ? "List view" : "Visualização em Linhas/Lista"}
                        aria-label={isEn ? "List view" : "Visualização em Linhas/Lista"}
                      >
                        <LayoutListIcon className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivityLayout("grid")}
                        className={`p-1 rounded cursor-pointer transition-colors ${
                          activityLayout === "grid"
                            ? "bg-background text-foreground shadow-2xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                        title={isEn ? "Grid view" : "Visualização em Grade"}
                        aria-label={isEn ? "Grid view" : "Visualização em Grade"}
                      >
                        <LayoutGridIcon className="size-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1 text-xs shadow-2xs">
                      <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                      <span className="font-semibold text-foreground truncate max-w-48">{selectedClient.name}</span>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowActivityEmployees((prev) => !prev);
                        setIndividualAreaActivityEmployees({});
                      }}
                      className="h-7 text-xs gap-1 shadow-xs cursor-pointer"
                    >
                      <UsersIcon className="size-3.5" />
                      {showActivityEmployees
                        ? isEn
                          ? "Hide employees"
                          : "Esconder colaboradores"
                        : isEn
                          ? "Show employees"
                          : "Mostrar colaboradores"}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 pt-0">
                {byActivityDynamic.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {isEn
                      ? "No activities found for the selected filters."
                      : "Nenhuma atividade encontrada para os filtros selecionados."}
                  </p>
                ) : activityLayout === "grid" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {byActivityDynamic.map((act) => (
                      <div
                        key={act.id}
                        className="rounded-lg border bg-card/90 p-3 shadow-2xs hover:border-primary/40 transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="min-w-0 flex-1">
                              {selectedClientId === ALL_CLIENTS_ID && (act as { clientName?: string }).clientName && (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] py-0 px-1 font-medium text-primary border-primary/30 bg-primary/5 mb-1 inline-flex max-w-full truncate"
                                  title={`${isEn ? "Company" : "Empresa"}: ${(act as { clientName?: string }).clientName}`}
                                >
                                  {(act as { clientName?: string }).clientName}
                                </Badge>
                              )}
                              <span className="font-semibold text-xs text-foreground leading-snug line-clamp-2 block" title={act.name}>
                                {act.name}
                              </span>
                              <span className="text-[11px] text-muted-foreground block mt-0.5">
                                {isEn ? "Area:" : "Área:"} <strong className="text-foreground font-normal">{act.areaName}</strong>
                              </span>
                            </div>
                            <Badge
                              variant={act.billable ? "outline" : "secondary"}
                              className="text-[10px] py-0 px-1 shrink-0"
                            >
                              {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                            </Badge>
                          </div>

                          <div className="flex items-baseline justify-between border-b pb-2 mb-2">
                            <div>
                              <span className="text-lg font-bold tabular-nums text-foreground">
                                {formatHours(act.hours)}
                              </span>
                              {!isSlimView && (
                                <span className="text-[11px] text-muted-foreground ml-1.5 tabular-nums">
                                  ({act.percentage.toFixed(1)}%)
                                </span>
                              )}
                            </div>
                            {!isSlimView && canSeeCosts && (
                              <span className="text-xs font-semibold text-foreground tabular-nums">
                                {act.cost > 0 ? formatCurrency(act.cost, locale) : "—"}
                              </span>
                            )}
                          </div>

                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden mb-2">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                act.billable ? "bg-[--viz-good]" : "bg-muted-foreground/60"
                              }`}
                              style={{ width: `${Math.min(100, act.percentage)}%` }}
                            />
                          </div>
                        </div>

                        {showActivityEmployees && act.employees.length > 0 && (
                          <div className="mt-1 pt-2 border-t border-dashed space-y-1 max-h-36 overflow-y-auto">
                            {act.employees.map((emp) => (
                              <div
                                key={emp.id}
                                className="flex items-center justify-between text-xs py-0.5 px-1.5 rounded bg-muted/40"
                              >
                                <span className="truncate text-foreground text-[11px]">{emp.name}</span>
                                <span className="font-semibold text-foreground text-[11px] tabular-nums">
                                  {formatHours(emp.hours)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  byActivityDynamic.map((act) => (
                    <div key={act.id} className="grid gap-1.5 rounded-lg border p-3">
                      <div className="flex items-center justify-between text-sm">
                        <div className="min-w-0 flex flex-wrap items-center gap-2">
                          {selectedClientId === ALL_CLIENTS_ID && (act as { clientName?: string }).clientName && (
                            <Badge
                              variant="outline"
                              className="text-[10px] py-0 px-1.5 font-medium text-primary border-primary/30 bg-primary/5 shrink-0 max-w-44 truncate"
                              title={`${isEn ? "Company" : "Empresa"}: ${(act as { clientName?: string }).clientName}`}
                            >
                              {(act as { clientName?: string }).clientName}
                            </Badge>
                          )}
                          <span className="font-medium truncate">{act.name}</span>
                          <Badge
                            variant={act.billable ? "outline" : "secondary"}
                            className="text-[10px] py-0 px-1.5 shrink-0"
                          >
                            {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                          </Badge>
                          {showActivityEmployees && act.employees.map((emp) => (
                            <span
                              key={emp.id}
                              className="inline-flex items-center gap-1 bg-muted px-2 py-0.5 rounded-full text-[11px] shrink-0"
                            >
                              <span className="font-medium text-foreground">{emp.name}</span>
                              <span className="text-muted-foreground">· {formatHours(emp.hours)}</span>
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-4 shrink-0 tabular-nums">
                          <span className="font-semibold text-foreground w-16 text-right">{formatHours(act.hours)}</span>
                          {!isSlimView && (
                            <span className="text-xs text-muted-foreground w-14 text-right">
                              {act.percentage.toFixed(1)}%
                            </span>
                          )}
                          {!isSlimView && canSeeCosts && (
                            <span className="text-xs text-muted-foreground w-20 text-right">
                              {act.cost > 0 ? formatCurrency(act.cost, locale) : "—"}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {isEn ? "Area:" : "Área:"} <strong className="text-foreground font-normal">{act.areaName}</strong>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            act.billable ? "bg-[--viz-good]" : "bg-muted-foreground/60"
                          }`}
                          style={{ width: `${Math.min(100, act.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {/* 3. VISÃO CONSOLIDADA POR COLABORADOR */}
          {(viewMode === "colaboradores" || viewMode === "todas") && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <UsersIcon className="size-4 text-primary" />
                    <CardTitle className="text-base font-semibold">
                      {isEn ? "Team Assigned to Client" : "Equipe Alocada no Cliente"}
                    </CardTitle>
                    <Badge variant="secondary" className="tabular-nums text-xs">
                      {byEmployeeDynamic.length}{" "}
                      {isEn
                        ? byEmployeeDynamic.length === 1
                          ? "person"
                          : "people"
                        : byEmployeeDynamic.length === 1
                          ? "pessoa"
                          : "pessoas"}
                    </Badge>
                    <InfoTooltip
                      side="right"
                      text={
                        isEn
                          ? "Distribution of hours and activities performed by each team member."
                          : "Distribuição das horas e atividades executadas por cada colaborador da equipe."
                      }
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {renderCompanySortControl()}

                    <div className="inline-flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setEmployeeGroupBy("areas")}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                          employeeGroupBy === "areas"
                            ? "bg-card text-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <LayersIcon className="size-3" />
                        {isEn ? "By Area" : "Por Área"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmployeeGroupBy("empresas")}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                          employeeGroupBy === "empresas"
                            ? "bg-card text-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <BriefcaseIcon className="size-3" />
                        {isEn ? "By Company" : "Por Empresa"}
                      </button>
                    </div>

                    {/* Alternador de Layout Lista / Grade (Quadrados) */}
                    <div className="flex items-center rounded-md border bg-muted/60 p-0.5">
                      <button
                        type="button"
                        onClick={() => setActivityLayout("list")}
                        className={`p-1 rounded cursor-pointer transition-colors ${
                          activityLayout === "list"
                            ? "bg-background text-foreground shadow-2xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                        title={isEn ? "List view" : "Visualização em Linhas/Lista"}
                        aria-label={isEn ? "List view" : "Visualização em Linhas/Lista"}
                      >
                        <LayoutListIcon className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivityLayout("grid")}
                        className={`p-1 rounded cursor-pointer transition-colors ${
                          activityLayout === "grid"
                            ? "bg-background text-foreground shadow-2xs font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                        title={isEn ? "Grid view (cards)" : "Visualização em Grade (Quadrados)"}
                        aria-label={isEn ? "Grid view (cards)" : "Visualização em Grade (Quadrados)"}
                      >
                        <LayoutGridIcon className="size-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1 text-xs shadow-2xs">
                      <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                      <span className="font-semibold text-foreground truncate max-w-48">{selectedClient.name}</span>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3 pt-0">
                {byEmployeeDynamic.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {isEn
                      ? "No employees found for the selected filters."
                      : "Nenhum colaborador encontrado para os filtros selecionados."}
                  </p>
                ) : (
                  byEmployeeDynamic.map((emp) => {
                    const isEmpExpanded = !!expandedEmployees[emp.id];

                    return (
                      <div key={emp.id} className="grid gap-2 rounded-xl border bg-card p-3.5 hover:border-primary/40 transition-colors">
                        {/* Linha principal do colaborador (clicável para expandir/recolher) */}
                        <div
                          className="flex items-center justify-between text-sm cursor-pointer select-none"
                          onClick={() => toggleEmployeeExpand(emp.id)}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            <span className="p-0.5 text-muted-foreground hover:text-primary shrink-0 transition-transform">
                              {isEmpExpanded ? (
                                <ChevronDownIcon className="size-3.5 text-primary" />
                              ) : (
                                <ChevronRightIcon className="size-3.5" />
                              )}
                            </span>
                            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                              {emp.name.charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <span className="font-semibold text-foreground text-sm block truncate">{emp.name}</span>
                              {emp.areas.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-muted-foreground">
                                  <span className="font-medium text-foreground">{isEn ? "Areas:" : "Áreas:"}</span>
                                  {emp.areas.map((ar) => (
                                    <span
                                      key={ar.name}
                                      className="inline-flex items-center gap-1 bg-muted px-2 py-0.5 rounded-full text-[10px]"
                                    >
                                      <span className="font-medium text-foreground">{ar.name}</span>
                                      <span className="text-muted-foreground">· {formatHours(ar.hours)}</span>
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 tabular-nums">
                            <span className="font-bold text-foreground text-sm w-16 text-right">
                              {formatHours(emp.hours)}
                            </span>
                            {!isSlimView && (
                              <span className="text-xs text-muted-foreground w-14 text-right">
                                {emp.percentage.toFixed(1)}%
                              </span>
                            )}
                            {!isSlimView && canSeeCosts && (
                              <span className="text-xs text-muted-foreground w-20 text-right">
                                {emp.cost > 0 ? formatCurrency(emp.cost, locale) : "—"}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Barra de Progresso do Colaborador */}
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary transition-all duration-300"
                            style={{ width: `${Math.min(100, emp.percentage)}%` }}
                          />
                        </div>

                        {/* Lista de Atividades executadas pelo Colaborador (Por Área ou Por Empresa) */}
                        {isEmpExpanded && employeeGroupBy === "areas" && emp.areas.length > 0 && (
                          <div className="mt-2 ml-4 mr-1 border-l-2 border-primary/30 pl-3 grid gap-2.5">
                            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground font-semibold px-2 py-0.5 border-b border-border/40">
                              <span>
                                {isEn
                                  ? `Activities grouped by Area (${emp.totalActivitiesCount})`
                                  : `Atividades organizadas por Área (${emp.totalActivitiesCount})`}
                              </span>
                              <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                <span className="w-16 text-right">{isEn ? "Hours" : "Horas"}</span>
                                {!isSlimView && <span className="w-14 text-right">{isEn ? "Share %" : "Part. %"}</span>}
                                {!isSlimView && canSeeCosts && <span className="w-20 text-right">{isEn ? "Cost" : "Custo"}</span>}
                              </div>
                            </div>

                            {activityLayout === "grid" ? (
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {emp.areas.map((ar) => {
                                  const areaBlockKey = `${emp.id}__${ar.name}`;
                                  const isAreaBlockExpanded = expandedEmpAreas[areaBlockKey] ?? false;

                                  return (
                                    <div
                                      key={ar.name}
                                      className={`rounded-lg border bg-card/90 p-3 shadow-2xs transition-all flex flex-col justify-between ${
                                        isAreaBlockExpanded
                                          ? "border-primary/50 ring-1 ring-primary/20"
                                          : "hover:border-primary/40"
                                      }`}
                                    >
                                      <div>
                                        <div className="flex items-start justify-between gap-2 mb-2">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <LayersIcon className="size-3.5 text-primary shrink-0" />
                                            <span className="font-semibold text-xs text-foreground leading-snug truncate" title={ar.name}>
                                              {ar.name}
                                            </span>
                                          </div>
                                          <Badge variant="outline" className="text-[10px] py-0 px-1.5 shrink-0 font-normal">
                                            {ar.activities.length}{" "}
                                            {isEn
                                              ? ar.activities.length === 1
                                                ? "activity"
                                                : "activities"
                                              : ar.activities.length === 1
                                                ? "atividade"
                                                : "atividades"}
                                          </Badge>
                                        </div>

                                        <div className="flex items-baseline justify-between border-b pb-2 mb-2">
                                          <div>
                                            <span className="text-lg font-bold tabular-nums text-foreground">
                                              {formatHours(ar.hours)}
                                            </span>
                                            {!isSlimView && (
                                              <span className="text-[11px] text-muted-foreground ml-1.5 tabular-nums">
                                                ({ar.percentageInEmployee.toFixed(1)}%)
                                              </span>
                                            )}
                                          </div>
                                          {!isSlimView && canSeeCosts && ar.cost > 0 && (
                                            <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                                              {formatCurrency(ar.cost, locale)}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedEmpAreas((prev) => ({
                                              ...prev,
                                              [areaBlockKey]: !(prev[areaBlockKey] ?? false),
                                            }))
                                          }
                                          className="w-full flex items-center justify-between text-[11px] text-muted-foreground hover:text-primary transition-colors py-0.5 cursor-pointer"
                                        >
                                          <span className="flex items-center gap-1 font-medium">
                                            <TagIcon className="size-3" />
                                            {isAreaBlockExpanded
                                              ? isEn
                                                ? "Hide activities"
                                                : "Ocultar atividades"
                                              : isEn
                                                ? `View ${ar.activities.length} ${ar.activities.length === 1 ? "activity" : "activities"}`
                                                : `Ver ${ar.activities.length} ${ar.activities.length === 1 ? "atividade" : "atividades"}`}
                                          </span>
                                          {isAreaBlockExpanded ? (
                                            <ChevronDownIcon className="size-3.5 text-primary" />
                                          ) : (
                                            <ChevronRightIcon className="size-3.5" />
                                          )}
                                        </button>

                                        {isAreaBlockExpanded && (
                                          <div className="mt-2 pt-2 border-t border-dashed space-y-1 max-h-48 overflow-y-auto">
                                            {ar.activities.map((act) => (
                                              <div
                                                key={act.id}
                                                className="flex items-center justify-between text-[11px] py-0.5 px-1 rounded hover:bg-muted/40 gap-2"
                                              >
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                  {selectedClientId === ALL_CLIENTS_ID && (act as { clientName?: string }).clientName && (
                                                    <Badge
                                                      variant="outline"
                                                      className="text-[9px] py-0 px-1 font-medium text-primary border-primary/30 bg-primary/5 shrink-0 max-w-28 truncate"
                                                      title={(act as { clientName?: string }).clientName}
                                                    >
                                                      {(act as { clientName?: string }).clientName}
                                                    </Badge>
                                                  )}
                                                  <span className="truncate text-foreground font-medium" title={act.name}>
                                                    {act.name}
                                                  </span>
                                                </div>
                                                <span className="font-semibold tabular-nums text-foreground shrink-0">
                                                  {formatHours(act.hours)}
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                            emp.areas.map((ar) => {
                              const areaBlockKey = `${emp.id}__${ar.name}`;
                              const isAreaBlockExpanded = expandedEmpAreas[areaBlockKey] ?? true;

                              return (
                              <div key={ar.name} className="grid gap-1.5 rounded-lg border bg-muted/20 p-2.5">
                                {/* Linha de cabeçalho da Área com Total da Soma */}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedEmpAreas((prev) => ({
                                      ...prev,
                                      [areaBlockKey]: !(prev[areaBlockKey] ?? true),
                                    }))
                                  }
                                  className={`flex items-center justify-between text-xs font-semibold text-foreground w-full text-left cursor-pointer ${
                                    isAreaBlockExpanded ? "pb-1 border-b border-border/30" : ""
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0 pr-2">
                                    {isAreaBlockExpanded ? (
                                      <ChevronDownIcon className="size-3.5 text-primary shrink-0" />
                                    ) : (
                                      <ChevronRightIcon className="size-3.5 text-muted-foreground shrink-0" />
                                    )}
                                    <LayersIcon className="size-3.5 text-primary shrink-0" />
                                    <span className="font-bold text-foreground truncate">{ar.name}</span>
                                    <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal text-muted-foreground shrink-0">
                                      {ar.activities.length}{" "}
                                      {isEn
                                        ? ar.activities.length === 1
                                          ? "activity"
                                          : "activities"
                                        : ar.activities.length === 1
                                          ? "atividade"
                                          : "atividades"}
                                    </Badge>
                                  </div>

                                  <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                    <span className="font-bold text-foreground w-16 text-right">
                                      {formatHours(ar.hours)}
                                    </span>
                                    {!isSlimView && (
                                      <span className="text-muted-foreground text-[11px] w-14 text-right">
                                        {ar.percentageInEmployee.toFixed(1)}%
                                      </span>
                                    )}
                                    {!isSlimView && canSeeCosts && (
                                      <span className="text-muted-foreground text-[11px] w-20 text-right">
                                        {ar.cost > 0 ? formatCurrency(ar.cost, locale) : "—"}
                                      </span>
                                    )}
                                  </div>
                                </button>

                                {/* Atividades pertencentes a esta Área */}
                                {isAreaBlockExpanded && (
                                <div className="grid gap-1 pt-0.5">
                                  {ar.activities.map((act) => (
                                    <div
                                      key={act.id}
                                      className="flex items-center justify-between text-xs py-1 px-2 rounded-md bg-card/70 hover:bg-card transition-colors"
                                    >
                                      <div className="flex items-center gap-2 min-w-0 pr-2">
                                        {selectedClientId === ALL_CLIENTS_ID && (act as { clientName?: string }).clientName && (
                                          <Badge
                                            variant="outline"
                                            className="text-[10px] py-0 px-1.5 font-medium text-primary border-primary/30 bg-primary/5 shrink-0 max-w-44 truncate"
                                            title={`${isEn ? "Company" : "Empresa"}: ${(act as { clientName?: string }).clientName}`}
                                          >
                                            {(act as { clientName?: string }).clientName}
                                          </Badge>
                                        )}
                                        <span className="font-medium truncate text-foreground text-[11px]">{act.name}</span>
                                        <Badge
                                          variant={act.billable ? "outline" : "secondary"}
                                          className="text-[9px] py-0 px-1 shrink-0"
                                        >
                                          {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                                        </Badge>
                                      </div>

                                      <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                        <span className="font-medium text-foreground w-16 text-right text-[11px]">
                                          {formatHours(act.hours)}
                                        </span>
                                        {!isSlimView && (
                                          <span className="text-muted-foreground text-[11px] w-14 text-right">
                                            {act.percentageInArea.toFixed(1)}%
                                          </span>
                                        )}
                                        {!isSlimView && canSeeCosts && (
                                          <span className="text-muted-foreground text-[11px] w-20 text-right">
                                            {act.cost > 0 ? formatCurrency(act.cost, locale) : "—"}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                )}
                              </div>
                              );
                            })
                            )}
                          </div>
                        )}

                        {isEmpExpanded && employeeGroupBy === "empresas" && emp.clients.length > 0 && (
                          <div className="mt-2 ml-4 mr-1 border-l-2 border-primary/30 pl-3 grid gap-2.5">
                            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground font-semibold px-2 py-0.5 border-b border-border/40">
                              <span>{isEn ? `By Company (${emp.clients.length})` : `Por Empresa (${emp.clients.length})`}</span>
                              <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                <span className="w-16 text-right">{isEn ? "Hours" : "Horas"}</span>
                                {!isSlimView && <span className="w-14 text-right">{isEn ? "Share %" : "Part. %"}</span>}
                                {!isSlimView && canSeeCosts && <span className="w-20 text-right">{isEn ? "Cost" : "Custo"}</span>}
                              </div>
                            </div>

                            {activityLayout === "grid" ? (
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {emp.clients.map((cl) => {
                                  const blockKey = `${emp.id}__${cl.name}`;
                                  const isBlockExpanded = expandedEmpClients[blockKey] ?? false;

                                  return (
                                    <div
                                      key={cl.name}
                                      className={`rounded-lg border bg-card/90 p-3 shadow-2xs transition-all flex flex-col justify-between ${
                                        isBlockExpanded
                                          ? "border-primary/50 ring-1 ring-primary/20"
                                          : "hover:border-primary/40"
                                      }`}
                                    >
                                      <div>
                                        <div className="flex items-start justify-between gap-2 mb-2">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                                            <span className="font-semibold text-xs text-foreground leading-snug truncate" title={cl.name}>
                                              {cl.name}
                                            </span>
                                          </div>
                                          <Badge variant="outline" className="text-[10px] py-0 px-1.5 shrink-0 font-normal">
                                            {cl.activities.length}{" "}
                                            {isEn
                                              ? cl.activities.length === 1
                                                ? "activity"
                                                : "activities"
                                              : cl.activities.length === 1
                                                ? "atividade"
                                                : "atividades"}
                                          </Badge>
                                        </div>

                                        <div className="flex items-baseline justify-between border-b pb-2 mb-2">
                                          <div>
                                            <span className="text-lg font-bold tabular-nums text-foreground">
                                              {formatHours(cl.hours)}
                                            </span>
                                            {!isSlimView && (
                                              <span className="text-[11px] text-muted-foreground ml-1.5 tabular-nums">
                                                ({cl.percentageInEmployee.toFixed(1)}%)
                                              </span>
                                            )}
                                          </div>
                                          {!isSlimView && canSeeCosts && cl.cost > 0 && (
                                            <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                                              {formatCurrency(cl.cost, locale)}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedEmpClients((prev) => ({
                                              ...prev,
                                              [blockKey]: !(prev[blockKey] ?? false),
                                            }))
                                          }
                                          className="w-full flex items-center justify-between text-[11px] text-muted-foreground hover:text-primary transition-colors py-0.5 cursor-pointer"
                                        >
                                          <span className="flex items-center gap-1 font-medium">
                                            <TagIcon className="size-3" />
                                            {isBlockExpanded
                                              ? isEn
                                                ? "Hide activities"
                                                : "Ocultar atividades"
                                              : isEn
                                                ? `View ${cl.activities.length} ${cl.activities.length === 1 ? "activity" : "activities"}`
                                                : `Ver ${cl.activities.length} ${cl.activities.length === 1 ? "atividade" : "atividades"}`}
                                          </span>
                                          {isBlockExpanded ? (
                                            <ChevronDownIcon className="size-3.5 text-primary" />
                                          ) : (
                                            <ChevronRightIcon className="size-3.5" />
                                          )}
                                        </button>

                                        {isBlockExpanded && (
                                          <div className="mt-2 pt-2 border-t border-dashed space-y-1 max-h-48 overflow-y-auto">
                                            {cl.activities.map((act) => (
                                              <div
                                                key={act.id}
                                                className="flex items-center justify-between text-[11px] py-0.5 px-1 rounded hover:bg-muted/40 gap-2"
                                              >
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                  <Badge
                                                    variant="outline"
                                                    className="text-[9px] py-0 px-1 font-normal text-muted-foreground shrink-0"
                                                  >
                                                    {act.areaName}
                                                  </Badge>
                                                  <span className="truncate text-foreground font-medium" title={act.name}>
                                                    {act.name}
                                                  </span>
                                                </div>
                                                <span className="font-semibold tabular-nums text-foreground shrink-0">
                                                  {formatHours(act.hours)}
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                            emp.clients.map((cl) => {
                              const blockKey = `${emp.id}__${cl.name}`;
                              const isBlockExpanded = expandedEmpClients[blockKey] ?? true;

                              return (
                                <div key={cl.name} className="grid gap-1.5 rounded-lg border bg-muted/20 p-2.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedEmpClients((prev) => ({
                                        ...prev,
                                        [blockKey]: !(prev[blockKey] ?? true),
                                      }))
                                    }
                                    className="flex items-center justify-between text-xs font-semibold text-foreground pb-1 border-b border-border/30 w-full text-left cursor-pointer"
                                  >
                                    <div className="flex items-center gap-2 min-w-0 pr-2">
                                      {isBlockExpanded ? (
                                        <ChevronDownIcon className="size-3.5 text-primary shrink-0" />
                                      ) : (
                                        <ChevronRightIcon className="size-3.5 text-muted-foreground shrink-0" />
                                      )}
                                      <BriefcaseIcon className="size-3.5 text-primary shrink-0" />
                                      <span className="font-bold text-foreground truncate">{cl.name}</span>
                                      <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal text-muted-foreground shrink-0">
                                        {cl.activities.length}{" "}
                                        {isEn
                                          ? cl.activities.length === 1
                                            ? "activity"
                                            : "activities"
                                          : cl.activities.length === 1
                                            ? "atividade"
                                            : "atividades"}
                                      </Badge>
                                    </div>

                                    <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                      <span className="font-bold text-foreground w-16 text-right">
                                        {formatHours(cl.hours)}
                                      </span>
                                      {!isSlimView && (
                                        <span className="text-muted-foreground text-[11px] w-14 text-right">
                                          {cl.percentageInEmployee.toFixed(1)}%
                                        </span>
                                      )}
                                      {!isSlimView && canSeeCosts && (
                                        <span className="text-muted-foreground text-[11px] w-20 text-right">
                                          {cl.cost > 0 ? formatCurrency(cl.cost, locale) : "—"}
                                        </span>
                                      )}
                                    </div>
                                  </button>

                                  {isBlockExpanded && (
                                    <div className="grid gap-1 pt-0.5">
                                      {cl.activities.map((act) => (
                                        <div
                                          key={act.id}
                                          className="flex items-center justify-between text-xs py-1 px-2 rounded-md bg-card/70 hover:bg-card transition-colors"
                                        >
                                          <div className="flex items-center gap-2 min-w-0 pr-2">
                                            <Badge
                                              variant="outline"
                                              className="text-[10px] py-0 px-1.5 font-normal text-muted-foreground shrink-0"
                                            >
                                              {act.areaName}
                                            </Badge>
                                            <span className="font-medium truncate text-foreground text-[11px]">{act.name}</span>
                                            <Badge
                                              variant={act.billable ? "outline" : "secondary"}
                                              className="text-[9px] py-0 px-1 shrink-0"
                                            >
                                              {act.billable ? (isEn ? "Billable" : "Faturável") : isEn ? "Internal" : "Interna"}
                                            </Badge>
                                          </div>

                                          <div className="flex items-center gap-4 shrink-0 tabular-nums">
                                            <span className="font-medium text-foreground w-16 text-right text-[11px]">
                                              {formatHours(act.hours)}
                                            </span>
                                            {!isSlimView && (
                                              <span className="text-muted-foreground text-[11px] w-14 text-right">
                                                {act.percentageInClient.toFixed(1)}%
                                              </span>
                                            )}
                                            {!isSlimView && canSeeCosts && (
                                              <span className="text-muted-foreground text-[11px] w-20 text-right">
                                                {act.cost > 0 ? formatCurrency(act.cost, locale) : "—"}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          )}

          {/* Extrato Detalhado de Apontamentos (Tabela Completa com Filtros Aplicados) */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-lg font-semibold">
                    {isEn ? "Full Time Entry Statement" : "Extrato Completo de Lançamentos"}
                  </CardTitle>
                  <InfoTooltip
                    side="right"
                    text={
                      selectedClient.id === ALL_CLIENTS_ID
                        ? isEn
                          ? "Itemized list of all hours logged across the company in the period."
                          : "Lista item a item de todas as horas apontadas na empresa no período."
                        : isEn
                          ? `Itemized list of all hours logged for ${selectedClient.name} in the period.`
                          : `Lista item a item de todas as horas apontadas em ${selectedClient.name} no período.`
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
                  {isAnyFilterActive && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={resetFilters}
                      className="h-8 gap-1.5 text-xs"
                    >
                      <RotateCcwIcon className="size-3.5" />
                      {isEn ? "Reset filters" : "Resetar filtros"}
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsExtratoOpen((prev) => !prev)}
                    className="h-8 gap-1.5 text-xs shadow-xs cursor-pointer"
                  >
                    {isExtratoOpen ? (
                      <>
                        <ChevronUpIcon className="size-3.5" />
                        {isEn ? "Hide statement" : "Esconder extrato"}
                      </>
                    ) : (
                      <>
                        <ChevronDownIcon className="size-3.5" />
                        {isEn ? `View statement (${filteredEntries.length})` : `Ver extrato (${filteredEntries.length})`}
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Barra de resumo dos filtros */}
              <div className="mt-2 flex flex-wrap items-center justify-between border-t pt-2 text-xs text-muted-foreground">
                <span>
                  {isEn ? (
                    <>
                      Showing <strong>{filteredEntries.length}</strong> of <strong>{selectedClient.entriesCount}</strong> entries
                    </>
                  ) : (
                    <>
                      Mostrando <strong>{filteredEntries.length}</strong> de <strong>{selectedClient.entriesCount}</strong> apontamentos
                    </>
                  )}
                </span>
                <span className="tabular-nums">
                  {isEn ? "Filtered total:" : "Total filtrado:"}{" "}
                  <strong className="text-foreground">{formatHours(metrics.hours)}</strong>
                  {canSeeCosts && metrics.cost > 0 ? ` · ${formatCurrency(metrics.cost, locale)}` : ""}
                </span>
              </div>
            </CardHeader>

            {isExtratoOpen && (
              <CardContent className="p-0">
              {filteredEntries.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  {isEn
                    ? "No time entries match the applied filters."
                    : "Nenhum apontamento corresponde aos filtros aplicados."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-24">{isEn ? "Date" : "Data"}</TableHead>
                        {selectedClient.id === ALL_CLIENTS_ID && <TableHead>{isEn ? "Client" : "Cliente"}</TableHead>}
                        <TableHead>{isEn ? "Employee" : "Colaborador"}</TableHead>
                        <TableHead>{isEn ? "Activity / Area" : "Atividade / Área"}</TableHead>
                        <TableHead>{isEn ? "Contract" : "Contrato"}</TableHead>
                        <TableHead>{isEn ? "Billable" : "Faturável"}</TableHead>
                        <TableHead className="text-right">{isEn ? "Duration" : "Duração"}</TableHead>
                        <TableHead>{isEn ? "Status" : "Situação"}</TableHead>
                        {canSeeCosts && <TableHead className="text-right">{isEn ? "Cost" : "Custo"}</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredEntries.map((entry) => (
                        <TableRow key={entry.id} className="text-sm">
                          <TableCell className="font-medium whitespace-nowrap text-muted-foreground">
                            {formatDate(entry.entryDate, locale)}
                          </TableCell>
                          {selectedClient.id === ALL_CLIENTS_ID && (
                            <TableCell className="font-medium whitespace-nowrap text-foreground text-xs">
                              {(entry as { clientName?: string }).clientName || "—"}
                            </TableCell>
                          )}
                          <TableCell className="font-medium whitespace-nowrap">
                            {entry.employeeName}
                          </TableCell>
                          <TableCell>
                            <p className="font-medium leading-tight" title={entry.description ?? undefined}>
                              {entry.activityName}
                            </p>
                            <p className="text-xs text-muted-foreground leading-tight">{entry.areaName}</p>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {entry.contractName ? (
                              <span className="font-medium text-foreground">{entry.contractName}</span>
                            ) : (
                              <span>{isEn ? "Ad-hoc / General" : "Avulso / Geral"}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={entry.billable ? "outline" : "secondary"}
                              className="text-[10px] font-normal"
                            >
                              {entry.billable ? (isEn ? "Yes" : "Sim") : isEn ? "No" : "Não"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                            {formatHours(entry.hours)}
                            {entry.startTime && entry.endTime ? (
                              <p className="text-[11px] font-normal text-muted-foreground">
                                {entry.startTime} - {entry.endTime}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={entry.status === "aprovado" ? "saudavel" : "atencao"} />
                          </TableCell>
                          {canSeeCosts && (
                            <TableCell className="text-right tabular-nums text-xs">
                              {entry.costAmount > 0 ? formatCurrency(entry.costAmount, locale) : "—"}
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          )}
        </Card>
        </>
      )}
    </div>
  );
}
