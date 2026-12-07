"use client";

import { GlobeIcon } from "lucide-react";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

/** Seletor de idioma (PT / EN) sincronizado via cookie e Server Components. */
export function LanguageToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { locale, dict, isSwitching, setLocale } = useI18n();

  return (
    <div
      role="radiogroup"
      aria-label={dict.language.ariaLabel}
      className={cn(
        "flex items-center rounded-lg border bg-muted/40 p-0.5",
        compact ? "w-auto" : "w-full",
        isSwitching && "opacity-70",
        className,
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center text-muted-foreground",
          compact ? "px-1.5" : "px-2",
        )}
        aria-hidden
      >
        <GlobeIcon className="size-3.5" />
      </span>
      {LOCALE_OPTIONS.map((option) => {
        const active = locale === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.label}
            disabled={isSwitching}
            onClick={() => setLocale(option.value)}
            className={cn(
              "flex items-center justify-center rounded-md text-xs transition-colors cursor-pointer",
              compact ? "px-2 py-1" : "flex-1 px-2 py-1.5",
              active
                ? "bg-card font-medium text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {compact ? option.shortLabel : option.label.split(" ")[0]}
          </button>
        );
      })}
    </div>
  );
}
