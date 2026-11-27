"use client";

import { Button, FieldError, Input, Label, TextField } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { AppLocale } from "@/i18n/routing";
import {
  acceptInvitationAction,
  type AcceptInvitationState,
} from "@/server/actions/invitations";

const initial: AcceptInvitationState = { status: "idle" };

export function AcceptForm({
  locale,
  token,
}: {
  locale: AppLocale;
  token: string;
}) {
  const t = useTranslations("Invite");
  const [state, action, pending] = useActionState(
    acceptInvitationAction.bind(null, locale, token),
    initial,
  );

  if (state.status === "accepted") {
    return (
      <p
        role="status"
        className="rounded-lg bg-success-soft px-3 py-2 text-success-soft-foreground"
      >
        {t("accepted", { email: state.email })}
      </p>
    );
  }
  if (state.status === "notValid") {
    return <p role="alert">{t("invalid")}</p>;
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <TextField
        name="name"
        autoComplete="name"
        isRequired
        defaultValue={state.status === "invalidName" ? state.name : ""}
        isInvalid={state.status === "invalidName"}
      >
        <Label>{t("name")}</Label>
        <Input />
        <FieldError>{t("nameRequired")}</FieldError>
      </TextField>
      <Button type="submit" isPending={pending} className="w-full">
        {t("accept")}
      </Button>
    </form>
  );
}
