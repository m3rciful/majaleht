import { Card, Chip } from "@heroui/react";
import { useTranslations } from "next-intl";

// Placeholder home screen: the planned MVP modules.
const modules = ["announcements", "readings", "faults", "documents"] as const;

export default function Home() {
  const t = useTranslations("Home");
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-6 sm:max-w-2xl">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-sm text-muted">{t("subtitle")}</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {modules.map((key) => (
          <Card key={key}>
            <Card.Header>
              <Card.Title>{t(`modules.${key}.title`)}</Card.Title>
              <Card.Description>
                {t(`modules.${key}.description`)}
              </Card.Description>
            </Card.Header>
            <Card.Footer>
              <Chip size="sm">{t("comingSoon")}</Chip>
            </Card.Footer>
          </Card>
        ))}
      </div>
    </main>
  );
}
