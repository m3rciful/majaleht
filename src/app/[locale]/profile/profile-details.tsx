import { getTranslations } from "next-intl/server";
import { getCurrentContext } from "@/server/current-building";

/** Who is signed in and their roles in each building. */
export async function ProfileDetails() {
  const t = await getTranslations("Profile");
  const { user, buildings } = await getCurrentContext();

  if (!user) return <p className="text-muted">{t("notSignedIn")}</p>;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-lg font-medium">{user.name}</p>
        <p className="text-muted">{user.email}</p>
        {process.env.NODE_ENV !== "production" && (
          <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-soft-foreground">
            {t("devUser", { email: user.email })}
          </p>
        )}
      </div>

      <section aria-labelledby="my-buildings">
        <h2 id="my-buildings" className="mb-2 text-lg font-semibold">
          {t("myBuildings")}
        </h2>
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
                    <li key={`${a.number}-${a.relation}`}>
                      {t(`relations.${a.relation}`)},{" "}
                      {t("apartment", { number: a.number })}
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
    </div>
  );
}
