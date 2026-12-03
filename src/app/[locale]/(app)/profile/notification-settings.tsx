"use client";

import { Checkbox, CheckboxGroup, Description, Label } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import type { NotificationKind } from "@/db/schema/enums";
import { setNotificationAction } from "@/server/actions/notifications";

/** Which e-mails the user gets; each change is saved at once. */
export function NotificationSettings({
  kinds,
  enabled: initial,
}: {
  /** The kinds that concern this user (new fault reports: the board). */
  kinds: NotificationKind[];
  enabled: NotificationKind[];
}) {
  const t = useTranslations("Notifications");
  const [enabled, setEnabled] = useState<string[]>(initial);
  const [status, setStatus] = useState<"saved" | "failed" | null>(null);
  const [, startTransition] = useTransition();

  function change(next: string[]) {
    const kind = [...kinds].find(
      (k) => next.includes(k) !== enabled.includes(k),
    );
    if (!kind) return;
    const on = next.includes(kind);
    const before = enabled;
    setEnabled(next);
    setStatus(null);
    startTransition(async () => {
      try {
        await setNotificationAction(kind, on);
        setStatus("saved");
      } catch {
        setEnabled(before);
        setStatus("failed");
      }
    });
  }

  return (
    <section id="notifications" className="flex scroll-mt-20 flex-col gap-3">
      <CheckboxGroup value={enabled} onChange={change}>
        <Label>{t("title")}</Label>
        <Description>{t("intro")}</Description>
        {kinds.map((kind) => (
          <Checkbox key={kind} value={kind}>
            <Checkbox.Content>
              <Checkbox.Control>
                <Checkbox.Indicator />
              </Checkbox.Control>
              <Label>{t(`kinds.${kind}`)}</Label>
            </Checkbox.Content>
          </Checkbox>
        ))}
      </CheckboxGroup>
      <p role="status" className={status ? "text-sm" : "sr-only"}>
        {status === "saved" && t("saved")}
        {status === "failed" && t("failed")}
      </p>
    </section>
  );
}
