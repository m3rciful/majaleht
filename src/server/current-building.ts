// The signed-in user, their buildings and the building they work in now.
// Reads cookies: render it inside <Suspense> (cacheComponents).
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db/client";
import {
  CURRENT_BUILDING_COOKIE,
  pickCurrentBuilding,
} from "@/lib/building/current";
import { getCurrentUser, type CurrentUser } from "./session";
import { getUserBuildings, type UserBuilding } from "./user-buildings";

export type CurrentContext = {
  user: CurrentUser | null;
  buildings: UserBuilding[];
  current: UserBuilding | null;
};

/** Cached per request: header and page share one database round trip. */
export const getCurrentContext = cache(async (): Promise<CurrentContext> => {
  const user = await getCurrentUser();
  if (!user) return { user: null, buildings: [], current: null };

  const buildings = await getUserBuildings(getDb(), user.id, {
    allBuildings: user.isSystemAdmin,
  });
  const chosen = (await cookies()).get(CURRENT_BUILDING_COOKIE)?.value;
  return { user, buildings, current: pickCurrentBuilding(buildings, chosen) };
});
