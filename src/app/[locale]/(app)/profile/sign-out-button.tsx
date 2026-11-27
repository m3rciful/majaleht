"use client";

import { Button } from "@heroui/react";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { signOut } from "@/server/actions/auth";

export function SignOutButton() {
  const t = useTranslations("Profile");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      isPending={pending}
      onPress={() => startTransition(() => signOut(locale))}
    >
      {t("signOut")}
    </Button>
  );
}
