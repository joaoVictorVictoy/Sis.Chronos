"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { PencilLineIcon, TimerIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoTooltip } from "@/components/info-tooltip";
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";
import { minutesToInput } from "@/lib/time";
import type { ActivityOption, AreaOption, ClientAreaOption, ClientOption, ContractOption } from "./page";
import { EntryForm } from "./entry-form";
import { TimerCard } from "./timer-card";
import {
  getTimerServerSnapshot,
  getTimerSnapshot,
  parseTimer,
  subscribeTimer,
} from "./timer-store";

const MODES = [
  { id: "manual", label: "Lançamento manual", icon: PencilLineIcon },
  { id: "cronometro", label: "Cronômetro", icon: TimerIcon },
] as const;

type Mode = (typeof MODES)[number]["id"];

function computeTimerElapsedSeconds(elapsed: number, startedAt: number | null): number {
  return elapsed + (startedAt ? (Date.now() - startedAt) / 1000 : 0);
}

/** Alterna entre cronômetro e lançamento manual, mantendo todas as informações selecionadas. */
export function EntryModes({
  clients,
  areas,
  activities,
  contracts,
  clientAreas,
  today,
  lockedThrough,
  showBillable = true,
}: {
  clients: ClientOption[];
  areas: AreaOption[];
  activities: ActivityOption[];
  contracts: ContractOption[];
  clientAreas: ClientAreaOption[];
  today: string;
  lockedThrough: string | null;
  showBillable?: boolean;
}) {
  const { dict } = useI18n();
  const [mode, setMode] = useState<Mode>("manual");

  const raw = useSyncExternalStore(subscribeTimer, getTimerSnapshot, getTimerServerSnapshot);
  const timer = useMemo(() => parseTimer(raw), [raw]);

  // Valores iniciais derivados do timer salvo
  const initialClientId = useMemo(() => {
    if (timer.clientId) return timer.clientId;
    if (timer.contractId) {
      return contracts.find((c) => c.id === timer.contractId)?.clientId ?? "";
    }
    return "";
  }, [timer.clientId, timer.contractId, contracts]);

  const initialAreaId = useMemo(() => {
    if (timer.areaId) return timer.areaId;
    if (timer.activityId) {
      return activities.find((a) => a.id === timer.activityId)?.area_id ?? "";
    }
    return "";
  }, [timer.areaId, timer.activityId, activities]);

  // Estado compartilhado entre cronômetro e lançamento manual
  const [hydratedFromTimer, setHydratedFromTimer] = useState<boolean>(Boolean(raw));
  const [selectedClientId, setSelectedClientId] = useState<string>(initialClientId);
  const [selectedAreaId, setSelectedAreaId] = useState<string>(initialAreaId);
  const [selectedActivityId, setSelectedActivityId] = useState<string>(timer.activityId || "");
  const [description, setDescription] = useState<string>(timer.description || "");
  const [entryDate, setEntryDate] = useState<string>(today);
  const [duration, setDuration] = useState<string>("");
  const [startTime, setStartTime] = useState<string>("");
  const [endTime, setEndTime] = useState<string>("");
  const [useInterval, setUseInterval] = useState<boolean>(false);

  // Hidrata seleções do cronômetro salvo no localStorage após o mount no cliente
  if (!hydratedFromTimer && raw) {
    setHydratedFromTimer(true);
    if (!selectedClientId && initialClientId) setSelectedClientId(initialClientId);
    if (!selectedAreaId && initialAreaId) setSelectedAreaId(initialAreaId);
    if (!selectedActivityId && timer.activityId) setSelectedActivityId(timer.activityId);
    if (!description && timer.description) setDescription(timer.description);
  }

  // Ao trocar para inserção manual, preserva todas as seleções e, se houver tempo no cronômetro,
  // pré-preenche o campo de duração caso esteja vazio
  const handleModeSwitch = (nextMode: Mode) => {
    if (nextMode === "manual" && mode === "cronometro") {
      const seconds = computeTimerElapsedSeconds(timer.elapsed, timer.startedAt);
      if (seconds >= 60 && !duration) {
        const minutes = Math.max(1, Math.round(seconds / 60));
        setDuration(minutesToInput(minutes));
      }
    }
    setMode(nextMode);
  };

  const handleEntrySuccess = () => {
    setDescription("");
    setDuration("");
    setStartTime("");
    setEndTime("");
  };

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CardTitle>
            {mode === "cronometro" ? dict.timeEntries.timerMode : dict.timeEntries.manualMode}
          </CardTitle>
          <InfoTooltip
            side="right"
            text={
              mode === "cronometro"
                ? dict.timeEntries.timerTooltip
                : `${dict.timeEntries.manualTooltip}${lockedThrough ? dict.timeEntries.lockedPeriodHint : ""}`
            }
          />
        </div>

        <div role="tablist" aria-label={dict.timeEntries.pageTitle} className="flex rounded-lg border bg-muted/40 p-0.5">
          {MODES.map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            const label = item.id === "cronometro" ? dict.timeEntries.timerMode : dict.timeEntries.manualMode;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeSwitch(item.id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors cursor-pointer",
                  active ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" />
                {label}
              </button>
            );
          })}
        </div>
      </CardHeader>
      <CardContent>
        <div className={mode === "cronometro" ? "block" : "hidden"}>
          <TimerCard
            clients={clients}
            areas={areas}
            activities={activities}
            contracts={contracts}
            clientAreas={clientAreas}
            today={today}
            idPrefix="timer-"
            selectedClientId={selectedClientId}
            onClientChange={setSelectedClientId}
            selectedAreaId={selectedAreaId}
            onAreaChange={setSelectedAreaId}
            selectedActivityId={selectedActivityId}
            onActivityChange={setSelectedActivityId}
            description={description}
            onDescriptionChange={setDescription}
            entryDate={entryDate}
            onEntryDateChange={setEntryDate}
            onSuccess={handleEntrySuccess}
            showBillable={showBillable}
          />
        </div>
        <div className={mode === "manual" ? "block" : "hidden"}>
          <EntryForm
            clients={clients}
            areas={areas}
            activities={activities}
            contracts={contracts}
            clientAreas={clientAreas}
            today={today}
            idPrefix="manual-"
            selectedClientId={selectedClientId}
            onClientChange={setSelectedClientId}
            selectedAreaId={selectedAreaId}
            onAreaChange={setSelectedAreaId}
            selectedActivityId={selectedActivityId}
            onActivityChange={setSelectedActivityId}
            description={description}
            onDescriptionChange={setDescription}
            entryDate={entryDate}
            onEntryDateChange={setEntryDate}
            duration={duration}
            onDurationChange={setDuration}
            startTime={startTime}
            onStartTimeChange={setStartTime}
            endTime={endTime}
            onEndTimeChange={setEndTime}
            useInterval={useInterval}
            onUseIntervalChange={setUseInterval}
            onSuccess={handleEntrySuccess}
            showBillable={showBillable}
          />
        </div>
      </CardContent>
    </Card>
  );
}
