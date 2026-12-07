"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";

const subscribeNever = () => () => {};
const isClient = () => true;
const isServer = () => false;

/** Botão simples de alternância de tema (claro ↔ escuro). */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const { dict } = useI18n();
  const mounted = useSyncExternalStore(subscribeNever, isClient, isServer);

  if (!mounted) {
    return <div className={cn("size-8 shrink-0 rounded-lg bg-muted/40", className)} aria-hidden />;
  }

  const isDark = resolvedTheme === "dark";
  const label = isDark ? dict.theme.light : dict.theme.dark;

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      title={`${dict.theme.ariaLabel}: ${label}`}
      aria-label={`${dict.theme.ariaLabel}: ${label}`}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer",
        className,
      )}
    >
      {isDark ? <SunIcon className="size-4" /> : <MoonIcon className="size-4" />}
    </button>
  );
}
