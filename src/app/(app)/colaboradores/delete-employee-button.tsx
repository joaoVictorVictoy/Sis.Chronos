"use client";

import { DeleteButton } from "@/components/delete-button";
import { useI18n } from "@/components/i18n-provider";
import { deleteEmployeeAction } from "./actions";

export function DeleteEmployeeButton({
  employeeId,
  employeeName,
  variant = "ghost",
  label,
  iconOnly = false,
  className,
}: {
  employeeId: string;
  employeeName: string;
  variant?: "ghost" | "outline" | "destructive" | "secondary" | "default";
  label?: string;
  iconOnly?: boolean;
  className?: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const resolvedLabel = label ?? (isEn ? "Delete employee" : "Excluir colaborador");

  return (
    <DeleteButton
      action={deleteEmployeeAction}
      hiddenFields={{ id: employeeId }}
      title={isEn ? `Delete employee · ${employeeName}` : `Excluir colaborador · ${employeeName}`}
      description={
        isEn
          ? `Are you sure you want to delete "${employeeName}"? This will remove the employee, cost history, and any system access permissions. This operation cannot be undone.`
          : `Tem certeza que deseja excluir o cadastro de "${employeeName}"? Esta ação removerá o colaborador, histórico de custos e eventuais permissões de acesso ao sistema. Esta operação é irreversível.`
      }
      label={resolvedLabel}
      iconOnly={iconOnly}
      variant={variant}
      className={className}
    />
  );
}
