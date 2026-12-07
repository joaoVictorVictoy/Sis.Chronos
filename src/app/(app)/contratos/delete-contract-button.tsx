"use client";

import { DeleteButton } from "@/components/delete-button";
import { useI18n } from "@/components/i18n-provider";
import { deleteContractAction } from "./actions";

export function DeleteContractButton({
  contractId,
  contractName,
  redirectToClient = false,
  label,
  iconOnly = false,
  variant = "ghost",
  className,
}: {
  contractId: string;
  contractName: string;
  redirectToClient?: boolean;
  label?: string;
  iconOnly?: boolean;
  variant?: "ghost" | "outline" | "destructive" | "secondary" | "default";
  className?: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const resolvedLabel = label ?? (isEn ? "Delete contract" : "Excluir contrato");
  const hiddenFields: Record<string, string> = { id: contractId };
  if (redirectToClient) {
    hiddenFields.redirectToClient = "true";
  }

  return (
    <DeleteButton
      action={deleteContractAction}
      hiddenFields={hiddenFields}
      title={isEn ? "Delete contract" : "Excluir contrato"}
      description={
        isEn
          ? `Are you sure you want to delete the contract "${contractName}"? This action will remove the contract and its linked items. If there are time entries linked, deletion will be blocked to protect history.`
          : `Tem certeza que deseja excluir o contrato "${contractName}"? Esta ação removerá o contrato e seus vínculos associados. Se houver apontamentos de horas vinculados, a exclusão será bloqueada para proteger o histórico.`
      }
      label={resolvedLabel}
      iconOnly={iconOnly}
      variant={variant}
      className={className}
    />
  );
}
