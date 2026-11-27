import { getTranslations } from "next-intl/server";
import { getCurrentContext } from "@/server/current-building";
import { BuildingSwitcher } from "./building-switcher";

/**
 * Top of every page: the current building, or a switcher if the user belongs
 * to several. Reads the session and a cookie: render inside <Suspense>.
 */
export async function BuildingHeader() {
  const { buildings, current } = await getCurrentContext();

  if (current && buildings.length > 1) {
    return <BuildingSwitcher buildings={buildings} currentId={current.id} />;
  }
  return <HeaderTitle text={current?.address} />;
}

/** Static fallback while the header loads; also used without a building. */
export async function HeaderTitle({ text }: { text?: string }) {
  const t = await getTranslations("Header");
  return (
    <p className="truncate text-base font-semibold">{text ?? t("appName")}</p>
  );
}
