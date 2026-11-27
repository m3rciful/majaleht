"use client";

import { useTranslations } from "next-intl";
import { ConfirmButton } from "@/components/confirm-button";
import type { BuildingRole } from "@/db/schema/enums";
import { removeBuildingRoleAction } from "@/server/actions/board";

/** Takes one person off their role, after asking. */
export function RemoveRoleButton({
  id,
  name,
  role,
}: {
  id: string;
  name: string;
  role: BuildingRole;
}) {
  const t = useTranslations("Board");
  const profile = useTranslations("Profile");
  const roleName = profile(`roles.${role}`);
  return (
    <ConfirmButton
      label={t("removeLabel", { name, role: roleName })}
      heading={t("removeHeading", { name })}
      body={t("removeBody", { role: roleName })}
      confirm={t("remove")}
      action={() => removeBuildingRoleAction(id)}
    >
      {t("remove")}
    </ConfirmButton>
  );
}
