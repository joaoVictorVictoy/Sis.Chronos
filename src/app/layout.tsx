import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AuthHashHandler } from "@/components/auth-hash-handler";
import { I18nProvider } from "@/components/i18n-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { getLocale } from "@/lib/i18n/server";
import "./globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Apontamento | Horas e rentabilidade de contratos",
  description:
    "Apontamento de horas com custo real por colaborador e rentabilidade por contrato: receita, custo, margem e projeção.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full bg-background text-foreground">
        <ThemeProvider>
          <I18nProvider initialLocale={locale}>
            <AuthHashHandler />
            {children}
            <Toaster position="top-right" richColors />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
