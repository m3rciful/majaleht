import { useTranslations } from "next-intl";
import type { MeterLocation, MeterType } from "@/db/schema/enums";

/** "Cold water (bathroom)", or the type alone for a meter without a place. */
export function useMeterName() {
  const t = useTranslations("Readings");
  return (m: { type: MeterType; location: MeterLocation | null }) =>
    m.location
      ? t("meterName", {
          type: t(`meterTypes.${m.type}`),
          location: t(`meterLocations.${m.location}`),
        })
      : t(`meterTypes.${m.type}`);
}

/** A meter's name as text (server and client). */
export function MeterName({
  meter,
}: {
  meter: { type: MeterType; location: MeterLocation | null };
}) {
  return useMeterName()(meter);
}
