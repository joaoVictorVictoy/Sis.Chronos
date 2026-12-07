import { CheckCircle2Icon, CreditCardIcon, MessageCircleIcon, SparklesIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRole } from "@/lib/auth/session";
import { getServerI18n } from "@/lib/i18n/server";

export const metadata = { title: "Assinatura e Plano | Apontamento" };

export default async function AssinaturaPage() {
  const [{ tenant, subscription }, { locale, dict }] = await Promise.all([
    requireRole(["admin"]),
    getServerI18n(),
  ]);
  const isEn = locale === "en-US";

  const whatsappNumber = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "";
  const whatsappMsg = encodeURIComponent(
    `Olá! Sou administrador da empresa ${tenant.name} e gostaria de informações sobre a assinatura/renovação do plano.`
  );
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber.replace(/\D/g, "")}?text=${whatsappMsg}`
    : null;

  const isManual = subscription.billingMode === "manual";

  return (
    <div className="grid gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{dict.pages.subscription.title}</h1>
        <p className="text-muted-foreground">
          {isEn
            ? "Track your plan status, active term, and company billing method."
            : "Acompanhe o status do seu plano, período de vigência e formas de pagamento da sua empresa."}
        </p>
      </header>

      {/* Card do Status Atual */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 pb-4">
          <div className="grid gap-1">
            <CardTitle className="flex items-center gap-2">
              <CreditCardIcon className="size-5 text-primary" />
              {isEn ? "Subscription Status" : "Status da Assinatura"}
            </CardTitle>
            <CardDescription>
              {isEn ? "Details about your current plan and validity" : "Informações sobre o plano contratado e validade"}
            </CardDescription>
          </div>
          <Badge
            variant={subscription.isActive ? "default" : "destructive"}
            className="text-xs px-2.5 py-0.5 capitalize"
          >
            {subscription.statusLabel}
          </Badge>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-2">
          <div className="rounded-lg border bg-muted/40 p-4">
            <span className="text-xs text-muted-foreground block mb-1">
              {isEn ? "Current Plan" : "Plano Atual"}
            </span>
            <span className="text-lg font-bold capitalize">{tenant.plan_tier || "Pro"}</span>
          </div>

          <div className="rounded-lg border bg-muted/40 p-4">
            <span className="text-xs text-muted-foreground block mb-1">
              {isEn ? "Billing Model" : "Modelo de Cobrança"}
            </span>
            <span className="text-lg font-semibold">
              {isManual
                ? isEn
                  ? "Invoiced / Direct Pix"
                  : "Faturado / Pix Direto"
                : isEn
                  ? "Automatic (Stripe)"
                  : "Automático (Stripe)"}
            </span>
          </div>

          <div className="rounded-lg border bg-muted/40 p-4">
            <span className="text-xs text-muted-foreground block mb-1">
              {subscription.isTrial
                ? isEn
                  ? "Trial Ends"
                  : "Término do Teste"
                : isEn
                  ? "Expiration / Renewal"
                  : "Vencimento / Renovação"}
            </span>
            <span className="text-lg font-semibold">
              {subscription.formattedExpiration || (isEn ? "No end date" : "Sem data limite")}
            </span>
          </div>

          <div className="rounded-lg border bg-muted/40 p-4">
            <span className="text-xs text-muted-foreground block mb-1">
              {isEn ? "User Seats Limit" : "Limite de Usuários"}
            </span>
            <span className="text-lg font-semibold">
              {tenant.max_users
                ? `${tenant.max_users} ${isEn ? "users" : "usuários"}`
                : isEn
                  ? "Unlimited"
                  : "Ilimitado"}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Card de Informações e Regularização */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {isEn ? "Billing & Support Information" : "Informações de Cobrança & Suporte"}
          </CardTitle>
          <CardDescription>
            {isManual
              ? isEn
                ? "Your company has an invoiced contract managed directly with our sales team."
                : "Sua empresa possui um contrato faturado diretamente com nosso time comercial."
              : isEn
                ? "Manage invoices and payment methods."
                : "Gerenciamento de faturas e cartões."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isManual ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground leading-relaxed">
                {isEn ? (
                  <>
                    Your plan billing is managed directly by our team via <strong>Pix or bank invoice</strong>. To
                    renew early, adjust your user seat count, or request a duplicate invoice, get in touch with us.
                  </>
                ) : (
                  <>
                    As cobranças do seu plano são gerenciadas diretamente por nossa equipe via{" "}
                    <strong>Pix ou boleto bancário</strong>. Caso deseje renovar antecipadamente, alterar a quantidade
                    de colaboradores ou obter uma segunda via da fatura, entre em contato conosco.
                  </>
                )}
              </p>

              {whatsappUrl && (
                <div className="pt-2">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center justify-center rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700 gap-2 transition-colors"
                  >
                    <MessageCircleIcon className="size-4" />
                    {isEn ? "Contact Sales via WhatsApp" : "Falar com o Comercial via WhatsApp"}
                  </a>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {isEn
                ? "Your subscription billing is processed automatically."
                : "A cobrança da sua assinatura é processada de forma automática."}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Card de Recursos Inclusos */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <SparklesIcon className="size-4 text-primary" />
            {isEn ? "Features included in your plan" : "Recursos inclusos no seu plano"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2.5 sm:grid-cols-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <CheckCircle2Icon className="size-4 text-emerald-600 shrink-0" />
              <span>
                {isEn
                  ? "Daily and weekly time tracking with built-in timer"
                  : "Apontamento de horas diário e semanal com cronômetro"}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2Icon className="size-4 text-emerald-600 shrink-0" />
              <span>
                {isEn
                  ? "Real hourly labor cost and contribution margin"
                  : "Custo real hora-homem e margem de contribuição"}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2Icon className="size-4 text-emerald-600 shrink-0" />
              <span>
                {isEn
                  ? "Executive profitability dashboard by contract"
                  : "Painel executivo de rentabilidade por contrato"}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2Icon className="size-4 text-emerald-600 shrink-0" />
              <span>
                {isEn
                  ? "Full report exports in Excel and PDF"
                  : "Exportação completa de relatórios em Excel e PDF"}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2Icon className="size-4 text-emerald-600 shrink-0" />
              <span>
                {isEn
                  ? "Secure data isolation (Row Level Security)"
                  : "Isolamento seguro de dados (Row Level Security)"}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2Icon className="size-4 text-emerald-600 shrink-0" />
              <span>
                {isEn
                  ? "Approval workflow and period closing lock"
                  : "Controle de aprovação e fechamento de períodos"}
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
