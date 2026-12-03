import { getTranslations } from "next-intl/server";
import { getDb } from "@/db/client";
import { Link } from "@/i18n/navigation";
import { getCurrentContext } from "@/server/current-building";
import { can } from "@/lib/permissions";
import { getInviteOptions } from "@/server/invite-options";
import { getNotificationPreferences } from "@/server/notifications/preferences";
import type { NotificationKind } from "@/db/schema/enums";
import { NotificationSettings } from "./notification-settings";

/** Who is signed in and their roles in each building. */
export async function ProfileDetails() {
  const t = await getTranslations("Profile");
  const { user, buildings, current } = await getCurrentContext();

  if (!user) return <p className="text-muted">{t("notSignedIn")}</p>;
  const here = current && (await getInviteOptions(getDb(), user, current.id));
  const mayInvite = !!here?.options;
  const mayManage = !!here && can(here.access, "building.manage");
  const onBoard = buildings.some((b) =>
    b.roles.some((r) => r === "chairman" || r === "board_member"),
  );
  const kinds: NotificationKind[] = onBoard
    ? ["announcement", "fault_new", "fault_status"]
    : ["announcement", "fault_status"];
  const preferences = await getNotificationPreferences(getDb(), user.id);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-lg font-medium">{user.name}</p>
        <p className="text-muted">{user.email}</p>
      </div>

      <section aria-labelledby="my-buildings">
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <h2 id="my-buildings" className="text-lg font-semibold">
            {t("myBuildings")}
          </h2>
          <div className="flex flex-wrap justify-end gap-x-4 gap-y-1">
            {mayManage && (
              <Link href="/building" className="text-sm font-medium underline">
                {t("manageBuilding")}
              </Link>
            )}
            {mayInvite && (
              <Link
                href="/invitations"
                className="text-sm font-medium underline"
              >
                {t("invitePeople")}
              </Link>
            )}
            {user.isSystemAdmin && (
              <Link href="/admin" className="text-sm font-medium underline">
                {t("system")}
              </Link>
            )}
          </div>
        </div>
        {buildings.length === 0 ? (
          <p className="text-muted">{t("noBuildings")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {buildings.map((b) => (
              <li key={b.id} className="rounded-xl border border-border p-4">
                <p className="font-medium">{b.address}</p>
                <p className="mb-2 text-sm text-muted">{b.kuName}</p>
                <ul className="text-sm">
                  {b.roles.map((role) => (
                    <li key={role}>{t(`roles.${role}`)}</li>
                  ))}
                  {b.apartments.map((a) => (
                    <li key={a.id}>
                      {t(`relations.${a.relation}`)},{" "}
                      <Link
                        href={`/apartment/${a.id}`}
                        className="font-medium underline"
                      >
                        {t("apartment", { number: a.number })}
                      </Link>
                      {a.isVotingRepresentative &&
                        ` (${t("votingRepresentative")})`}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
      <NotificationSettings
        kinds={kinds}
        enabled={kinds.filter((k) => preferences[k])}
      />
    </div>
  );
}
