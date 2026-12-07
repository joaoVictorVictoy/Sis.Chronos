"use client";

import { useSearchParams } from "next/navigation";
import { DownloadIcon, FileSpreadsheetIcon, FileTextIcon, SheetIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/components/i18n-provider";
import type { ExportDataset } from "@/lib/export/datasets";

/** Exporta o relatório mantendo o período e os filtros da URL. */
export function ExportMenu({
  dataset,
  label,
  scope,
}: {
  dataset: ExportDataset;
  label?: string;
  scope?: "meus" | "todos";
}) {
  const params = useSearchParams();
  const { dict } = useI18n();

  const formats = [
    { format: "csv", label: dict.common.csvLabel, icon: SheetIcon },
    { format: "xlsx", label: dict.common.excelLabel, icon: FileSpreadsheetIcon },
    { format: "pdf", label: dict.common.pdfLabel, icon: FileTextIcon },
  ] as const;

  const href = (format: string) => {
    const search = new URLSearchParams();
    for (const key of ["periodo", "de", "ate"]) {
      const value = params.get(key);
      if (value) search.set(key, value);
    }
    if (scope) search.set("escopo", scope);
    search.set("formato", format);
    return `/exportar/${dataset}?${search.toString()}`;
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm">
            <DownloadIcon />
            {label ?? dict.common.export}
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{dict.common.downloadWithCurrentFilter}</DropdownMenuLabel>
        {formats.map((item) => {
          const Icon = item.icon;
          return (
            <DropdownMenuItem key={item.format} render={<a href={href(item.format)} download />}>
              <Icon />
              {item.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
