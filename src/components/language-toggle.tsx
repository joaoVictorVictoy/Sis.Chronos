"use client";

import { GlobeIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

/** Botão simples de alternância de idioma (PT ↔ EN). */
export function LanguageToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { locale, isSwitching, setLocale } = useI18n();
  const isPt = locale === "pt-BR";
  const nextLocale = isPt ? "en-US" : "pt-BR";
  const label = isPt ? "PT" : "EN";
  const tooltip = isPt ? "Mudar para English (US)" : "Switch to Português (BR)";

  return (
    <button
      type="button"
      onClick={() => setLocale(nextLocale)}
      disabled={isSwitching}
      title={tooltip}
      aria-label={tooltip}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-transparent text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer",
        compact ? "border-border/60 bg-background/80 px-2.5 py-1.5" : "h-8 px-2.5",
        isSwitching && "opacity-60",
        className,
      )}
    >
      <GlobeIcon className="size-3.5" />
      <span>{label}</span>
    </button>
  );
}
