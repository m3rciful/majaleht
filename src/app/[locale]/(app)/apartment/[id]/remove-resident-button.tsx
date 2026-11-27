"use client";

import { useTranslations } from "next-intl";
import { ConfirmButton } from "@/components/confirm-button";
import { removeResidentAction } from "@/server/actions/apartment-members";

/** Takes a resident off the apartment, after asking. */
export function RemoveResidentButton({
  id,
  name,
  apartmentNumber,
}: {
  id: string;
  name: string;
  apartmentNumber: string;
}) {
  const t = useTranslations("Apartment");
  return (
    <ConfirmButton
      label={t("removeLabel", { name })}
      heading={t("removeHeading", { name })}
      body={t("removeBody", { number: apartmentNumber })}
      confirm={t("remove")}
      action={() => removeResidentAction(id)}
    >
      {t("remove")}
    </ConfirmButton>
  );
}
