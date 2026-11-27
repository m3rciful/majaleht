"use client";

import { Button, FieldError, Input, Label, TextField } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import type { AppLocale } from "@/i18n/routing";
import { requestLoginLink, type LoginLinkState } from "@/server/actions/auth";

const initial: LoginLinkState = { status: "idle" };

export function LoginForm({ locale }: { locale: AppLocale }) {
  const t = useTranslations("Login");
  const [state, action, pending] = useActionState(
    requestLoginLink.bind(null, locale),
    initial,
  );
  // "Use another address" hides the confirmation of this particular answer
  const [dismissed, setDismissed] = useState<LoginLinkState | null>(null);

  if (state.status === "sent" && dismissed !== state) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p
          role="status"
          className="rounded-lg bg-success-soft px-3 py-2 text-success-soft-foreground"
        >
          {t("sent", { email: state.email })}
        </p>
        <Button variant="secondary" onPress={() => setDismissed(state)}>
          {t("sendAgain")}
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <TextField
        name="email"
        type="email"
        autoComplete="email"
        isRequired
        defaultValue={state.status === "idle" ? "" : state.email}
        isInvalid={state.status === "invalid"}
      >
        <Label>{t("email")}</Label>
        <Input inputMode="email" />
        <FieldError>{t("invalidEmail")}</FieldError>
      </TextField>
      <Button type="submit" isPending={pending} className="w-full">
        {t("submit")}
      </Button>
    </form>
  );
}
