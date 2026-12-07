"use client";

import { LogOutIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n-provider";
import { signOutAction } from "@/lib/auth/sign-out";
import { cn } from "@/lib/utils";

export function SignOutButton({
  variant = "ghost",
  className,
}: {
  variant?: React.ComponentProps<typeof Button>["variant"];
  className?: string;
}) {
  const { dict } = useI18n();
  return (
    <form action={signOutAction} className="w-full">
      <Button type="submit" variant={variant} className={cn("w-full justify-start", className)}>
        <LogOutIcon />
        {dict.common.signOut}
      </Button>
    </form>
  );
}
