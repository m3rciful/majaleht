"use client";

import { Button, FieldError, Input, Label, TextField } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { AppLocale } from "@/i18n/routing";
import { completeSetup, type SetupState } from "@/server/actions/setup";

const initial: SetupState = { status: "idle" };

export function SetupForm({
  locale,
  token,
}: {
  locale: AppLocale;
  token: string;
}) {
  const t = useTranslations("Setup");
  const [state, action, pending] = useActionState(
    completeSetup.bind(null, locale, token),
    initial,
  );

  if (state.status === "done") {
    return (
      <p
        role="status"
        className="rounded-lg bg-success-soft px-3 py-2 text-success-soft-foreground"
      >
        {t("done", { email: state.email })}
      </p>
    );
  }
  if (state.status === "closed") {
    return <p role="alert">{t("closed")}</p>;
  }

  const invalid = state.status === "invalid" ? state.fields : {};
  const values =
    state.status === "invalid" ? state.values : { name: "", email: "" };

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <TextField
        name="name"
        autoComplete="name"
        isRequired
        defaultValue={values.name}
        isInvalid={!!invalid.name}
      >
        <Label>{t("name")}</Label>
        <Input />
        <FieldError>{t("nameRequired")}</FieldError>
      </TextField>
      <TextField
        name="email"
        type="email"
        autoComplete="email"
        isRequired
        defaultValue={values.email}
        isInvalid={!!invalid.email}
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
