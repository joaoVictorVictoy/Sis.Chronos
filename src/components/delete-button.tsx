"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormAlert, SubmitButton } from "@/components/form";
import { useI18n } from "@/components/i18n-provider";
import { initialActionState, type ActionState } from "@/lib/actions";

/**
 * Botão de excluir com confirmação. Se o registro tiver histórico vinculado,
 * o próprio servidor recusa (chave estrangeira) e a mensagem aparece dentro
 * do diálogo, sem fechá-lo — a pessoa decide inativar em vez de excluir.
 */
export function DeleteButton({
  action,
  hiddenFields,
  title,
  description,
  label,
  iconOnly = true,
  variant = "ghost",
  className,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  hiddenFields: Record<string, string>;
  title: string;
  description: string;
  label?: string;
  iconOnly?: boolean;
  variant?: "ghost" | "outline" | "destructive" | "secondary" | "default";
  className?: string;
}) {
  const { dict } = useI18n();
  const resolvedLabel = label ?? dict.common.delete;
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ActionState>(initialActionState);
  const [pending, startTransition] = useTransition();

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setState(initialActionState);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await action(state, formData);
      setState(result);
      if (result.success) {
        setOpen(false);
        toast.success(result.success);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant={variant}
            size={iconOnly ? "icon-sm" : "sm"}
            aria-label={resolvedLabel}
            title={resolvedLabel}
            className={className}
          >
            <Trash2Icon />
            {iconOnly ? null : resolvedLabel}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <FormAlert state={state} />
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>
            {dict.common.cancel}
          </DialogClose>
          <form onSubmit={handleSubmit}>
            {Object.entries(hiddenFields).map(([key, value]) => (
              <input key={key} type="hidden" name={key} value={value} />
            ))}
            <SubmitButton variant="destructive" pending={pending}>
              {dict.common.deletePermanently}
            </SubmitButton>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
