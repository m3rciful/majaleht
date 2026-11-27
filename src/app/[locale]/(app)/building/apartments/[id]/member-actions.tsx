"use client";

import { Button } from "@heroui/react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import type { MemberRelation } from "@/db/schema/enums";
import {
  endMembershipAction,
  setRepresentativeAction,
} from "@/server/actions/apartments";

/** The board's buttons for one person of an apartment. */
export function MemberActions({
  member,
  apartmentNumber,
}: {
  member: {
    id: string;
    name: string;
    relation: MemberRelation;
    isVotingRepresentative: boolean;
  };
  apartmentNumber: string;
}) {
  const t = useTranslations("Building");
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      {member.relation === "owner" && !member.isVotingRepresentative && (
        <Button
          variant="secondary"
          size="sm"
          // Not isPending: the button goes away, and React Aria's pending
          // announcement would point at a removed element
          isDisabled={pending}
          aria-label={t("makeRepresentativeLabel", { name: member.name })}
          onPress={() =>
            startTransition(() => setRepresentativeAction(member.id))
          }
        >
          {t("makeRepresentative")}
        </Button>
      )}
      <ConfirmButton
        label={t("removeMemberLabel", { name: member.name })}
        heading={t("removeMemberHeading", { name: member.name })}
        body={t("removeMemberBody", { number: apartmentNumber })}
        confirm={t("removeMember")}
        action={() => endMembershipAction(member.id)}
      >
        {t("removeMember")}
      </ConfirmButton>
    </div>
  );
}
