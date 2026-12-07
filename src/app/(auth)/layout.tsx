import { ClockIcon } from "lucide-react";
import { LanguageToggle } from "@/components/language-toggle";
import { getServerI18n } from "@/lib/i18n/server";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const { dict } = await getServerI18n();

  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <div className="absolute top-4 right-4">
        <LanguageToggle compact />
      </div>
      <div className="flex items-center gap-2 text-lg font-semibold">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <ClockIcon className="size-5" />
        </span>
        {dict.meta.appName}
      </div>
      <div className="w-full max-w-sm">{children}</div>
      <p className="text-xs text-muted-foreground">{dict.meta.tagline}</p>
    </div>
  );
}
