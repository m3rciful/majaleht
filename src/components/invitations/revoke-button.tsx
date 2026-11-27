"use client";

import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { revokeInvitationAction } from "@/server/actions/invitations";

/** Cancels one pending invitation; the action refreshes the list. */
export function RevokeButton({ id, email }: { id: string; email: string }) {
  const t = useTranslations("Invitations");
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      isPending={pending}
      aria-label={t("revokeLabel", { email })}
      onPress={() => startTransition(() => revokeInvitationAction(id))}
    >
      {t("revoke")}
    </Button>
  );
}
