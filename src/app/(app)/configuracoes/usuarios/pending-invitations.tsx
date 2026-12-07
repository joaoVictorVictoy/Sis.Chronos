"use client";

import { useActionState } from "react";
import { LinkIcon } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CopyLink } from "@/components/copy-link";
import { FormAlert, SubmitButton } from "@/components/form";
import { initialActionState } from "@/lib/actions";
import { formatDateTime } from "@/lib/format";
import type { Tables } from "@/lib/database.types";
import { accessLinkAction, cancelInvitationAction } from "./actions";

function Invitation({ invitation }: { invitation: Tables<"invitations"> }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  const roleLabel = isEn
    ? { admin: "Administrator", gestor: "Manager", colaborador: "Employee" }[invitation.role]
    : { admin: "Administrador", gestor: "Gestor", colaborador: "Colaborador" }[invitation.role];
  const [cancelState, cancelAction] = useActionState(cancelInvitationAction, initialActionState);
  const [linkState, linkAction] = useActionState(accessLinkAction, initialActionState);

  return (
    <div className="grid gap-2 rounded-lg border px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid">
          <span className="font-medium">{invitation.full_name}</span>
          <span className="text-xs text-muted-foreground">
            {invitation.email} · {isEn ? "sent on" : "enviado em"} {formatDateTime(invitation.created_at, locale)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{roleLabel}</Badge>
          <form action={linkAction}>
            <input type="hidden" name="email" value={invitation.email} />
            <SubmitButton variant="outline" size="sm">
              <LinkIcon />
              {isEn ? "Generate link" : "Gerar link"}
            </SubmitButton>
          </form>
          <form action={cancelAction}>
            <input type="hidden" name="invitationId" value={invitation.id} />
            <SubmitButton variant="ghost" size="sm">
              {isEn ? "Cancel" : "Cancelar"}
            </SubmitButton>
          </form>
        </div>
      </div>

      {cancelState.error ? <p className="text-sm text-destructive">{cancelState.error}</p> : null}
      {linkState.error ? <FormAlert state={linkState} /> : null}
      {linkState.link ? <CopyLink link={linkState.link} /> : null}
    </div>
  );
}

export function PendingInvitations({ invitations }: { invitations: Tables<"invitations">[] }) {
  const { locale } = useI18n();
  const isEn = locale === "en-US";
  return (
    <Card>
      <CardHeader>
        <CardTitle>{isEn ? "Pending invitations" : "Convites pendentes"}</CardTitle>
        <CardDescription>
          {isEn ? (
            <>
              The invitation is accepted when the user opens the link and sets a password. Because automatic emails are
              rate-limited, use <strong>Generate link</strong> and share it via WhatsApp or Teams.
            </>
          ) : (
            <>
              O convite é aceito quando a pessoa abre o link e cria a senha. Como o e-mail automático do Supabase é
              limitado, use <strong>Gerar link</strong> e mande por WhatsApp ou Teams.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {invitations.map((invitation) => (
          <Invitation key={invitation.id} invitation={invitation} />
        ))}
      </CardContent>
    </Card>
  );
}
