import { Chip } from "@heroui/react";
import { useTranslations } from "next-intl";

/** Page of an MVP module that is not built yet (phase 2). */
export function ModulePlaceholder({
  module,
}: {
  module: "readings" | "faults" | "documents";
}) {
  const t = useTranslations("Modules");
  return (
    <section>
      <h1 className="mb-2 text-2xl font-semibold">{t(`${module}.title`)}</h1>
      <p className="mb-4 text-muted">{t(`${module}.description`)}</p>
      <Chip size="sm">{t("comingSoon")}</Chip>
    </section>
  );
}
