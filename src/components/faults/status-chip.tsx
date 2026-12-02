import { Chip } from "@heroui/react";
import { useTranslations } from "next-intl";
import type { FaultStatus } from "@/db/schema/enums";

const COLORS = {
  new: "warning",
  in_progress: "default",
  resolved: "success",
  rejected: "default",
} as const;

export function FaultStatusChip({ status }: { status: FaultStatus }) {
  const t = useTranslations("Faults");
  return (
    <Chip size="sm" color={COLORS[status]}>
      {t(`status.${status}`)}
    </Chip>
  );
}
