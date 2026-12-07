export const SUPPORTED_LOCALES = ["pt-BR", "en-US"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "pt-BR";

export const LOCALE_COOKIE = "chronos_locale";

export const LOCALE_OPTIONS: readonly { value: Locale; shortLabel: string; label: string }[] = [
  { value: "pt-BR", shortLabel: "PT", label: "Português (BR)" },
  { value: "en-US", shortLabel: "EN", label: "English (US)" },
];

export function normalizeLocale(value?: string | null): Locale {
  if (!value) return DEFAULT_LOCALE;
  const cleaned = value.trim().toLowerCase();
  if (cleaned === "en" || cleaned === "en-us" || cleaned.startsWith("en-")) {
    return "en-US";
  }
  return "pt-BR";
}
