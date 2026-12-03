"use client";

import { Button, FieldError, Input, Label, TextField } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import type { RikAccountInput } from "@/lib/building/credentials";
import {
  checkRikAccountAction,
  deleteRikAccountAction,
  saveRikAccountAction,
  type CheckRikAccountResult,
} from "@/server/actions/building-credentials";

type Message = { tone: "success" | "danger" | "warning"; text: string };

const TONE: Record<Message["tone"], string> = {
  success: "bg-success-soft text-foreground",
  danger: "bg-danger-soft text-danger-soft-foreground",
  warning: "bg-warning-soft text-warning-soft-foreground",
};

function Notice({ message }: { message: Message | null }) {
  // Always rendered: a live region must exist before its text changes
  return (
    <p
      role="status"
      className={
        message ? `rounded-lg px-3 py-2 ${TONE[message.tone]}` : "sr-only"
      }
    >
      {message?.text}
    </p>
  );
}

/** The saved account: who saved it, check and remove. */
export function StoredRikAccount({
  buildingId,
  login,
  readable,
  saved,
}: {
  buildingId: string;
  login: string;
  /** The password can be decrypted (BETTER_AUTH_SECRET unchanged). */
  readable: boolean;
  saved: string;
}) {
  const t = useTranslations("RikAccount");
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, startTransition] = useTransition();

  const describe = (result: CheckRikAccountResult): Message => {
    switch (result.status) {
      case "ok":
        return { tone: "success", text: t("works") };
      case "refused":
        return {
          tone: "danger",
          text: t("refused", { message: result.message }),
        };
      case "unavailable":
        return { tone: "warning", text: t("unavailable") };
      case "unreadable":
        return { tone: "danger", text: t("unreadable") };
      case "missing":
        return { tone: "warning", text: t("none") };
    }
  };

  return (
    <section
      aria-labelledby="rik-stored"
      className="flex flex-col gap-3 rounded-xl border border-border p-4"
    >
      <h2 id="rik-stored" className="text-lg font-semibold">
        {t("stored")}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">{t("login")}</dt>
        <dd className="min-w-0 break-words">{login}</dd>
        <dt className="text-muted">{t("password")}</dt>
        <dd>{readable ? t("passwordHidden") : t("passwordUnreadable")}</dd>
      </dl>
      <p className="text-sm text-muted">{saved}</p>
      <Notice message={message} />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          isDisabled={pending}
          onPress={() =>
            startTransition(async () => {
              setMessage(null);
              setMessage(describe(await checkRikAccountAction(buildingId)));
            })
          }
        >
          {t("check")}
        </Button>
        <ConfirmButton
          heading={t("removeHeading")}
          body={t("removeBody")}
          confirm={t("remove")}
          action={() => deleteRikAccountAction(buildingId)}
        >
          {t("remove")}
        </ConfirmButton>
      </div>
    </section>
  );
}

/** Save a new account or replace the stored one. */
export function RikAccountForm({
  buildingId,
  replacing,
  login: initialLogin,
}: {
  buildingId: string;
  replacing: boolean;
  login: string;
}) {
  const t = useTranslations("RikAccount");
  const [login, setLogin] = useState(initialLogin);
  const [password, setPassword] = useState("");
  const [invalid, setInvalid] = useState<string[]>([]);
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    const input: RikAccountInput = { login, password };
    startTransition(async () => {
      const result = await saveRikAccountAction(buildingId, input);
      if (result.status === "invalid") {
        setInvalid(result.fields);
        return;
      }
      setInvalid([]);
      if (result.status === "refused") {
        setMessage({
          tone: "danger",
          text: t("refusedNotSaved", { message: result.message }),
        });
        return;
      }
      setPassword("");
      setMessage(
        result.checked
          ? { tone: "success", text: t("savedChecked") }
          : { tone: "warning", text: t("savedUnchecked") },
      );
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="rik-form"
      className="flex flex-col gap-4"
    >
      <h2 id="rik-form" className="text-lg font-semibold">
        {replacing ? t("replaceTitle") : t("addTitle")}
      </h2>
      <TextField
        value={login}
        onChange={setLogin}
        isInvalid={invalid.includes("login")}
        autoComplete="off"
      >
        <Label>{t("login")}</Label>
        <Input />
        <FieldError>{t("required")}</FieldError>
      </TextField>
      <TextField
        type="password"
        value={password}
        onChange={setPassword}
        isInvalid={invalid.includes("password")}
        autoComplete="new-password"
      >
        <Label>{t("password")}</Label>
        <Input />
        <FieldError>{t("required")}</FieldError>
      </TextField>
      <Notice message={message} />
      <div>
        <Button type="submit" isDisabled={pending}>
          {t("save")}
        </Button>
      </div>
    </form>
  );
}
