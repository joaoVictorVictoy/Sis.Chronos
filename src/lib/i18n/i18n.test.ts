import { describe, expect, it } from "vitest";
import { getDictionary, interpolate, normalizeLocale } from "./index";
import { formatCurrency, formatDate, formatNumber, formatPercent } from "@/lib/format";
import { resolvePeriod } from "@/lib/periods";

describe("i18n", () => {
  it("normalizes supported locales and falls back to pt-BR", () => {
    expect(normalizeLocale("pt-BR")).toBe("pt-BR");
    expect(normalizeLocale("en-US")).toBe("en-US");
    expect(normalizeLocale("en")).toBe("en-US");
    expect(normalizeLocale("en-GB")).toBe("en-US");
    expect(normalizeLocale("es-ES")).toBe("pt-BR");
    expect(normalizeLocale(null)).toBe("pt-BR");
    expect(normalizeLocale(undefined)).toBe("pt-BR");
  });

  it("interpolates variables in templates", () => {
    expect(interpolate("Olá, {name} ({count})", { name: "Ana", count: 3 })).toBe("Olá, Ana (3)");
    expect(interpolate("Hello, {name}", { name: "Ana" })).toBe("Hello, Ana");
  });

  it("returns translated dictionaries for pt-BR and en-US", () => {
    const pt = getDictionary("pt-BR");
    const en = getDictionary("en-US");
    expect(pt.nav.items.home).toBe("Início");
    expect(en.nav.items.home).toBe("Home");
    expect(pt.common.roles.admin).toBe("Administrador");
    expect(en.common.roles.admin).toBe("Administrator");
  });

  it("formats dates and numbers per locale while keeping BRL currency", () => {
    expect(formatDate("2026-12-07", "pt-BR")).toBe("07/12/2026");
    expect(formatDate("2026-12-07", "en-US")).toBe("12/07/2026");

    expect(formatNumber(1234.5, "pt-BR")).toBe("1.234,5");
    expect(formatNumber(1234.5, "en-US")).toBe("1,234.5");

    expect(formatPercent(0.254, "pt-BR")).toBe("25,4%");
    expect(formatPercent(0.254, "en-US")).toBe("25.4%");

    expect(formatCurrency(1234.56, "pt-BR")).toContain("1.234,56");
    expect(formatCurrency(1234.56, "pt-BR")).toContain("R$");
    expect(formatCurrency(1234.56, "en-US")).toContain("1,234.56");
    expect(formatCurrency(1234.56, "en-US")).toContain("R$");
  });

  it("resolves period labels in English when locale is en-US", () => {
    const current = resolvePeriod("2026-12-07", {}, "en-US");
    expect(current.label).toBe("December 2026 (to date)");

    const custom = resolvePeriod("2026-12-07", { periodo: "personalizado", de: "2026-12-01", ate: "2026-12-05" }, "en-US");
    expect(custom.label).toBe("Custom period");
  });
});
