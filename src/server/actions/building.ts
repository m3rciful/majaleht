"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { CURRENT_BUILDING_COOKIE } from "@/lib/building/current";
import { getCurrentUser } from "../session";
import { getUserBuildings } from "../user-buildings";

/** Switches the building the user works in (building switcher). */
export async function selectBuilding(buildingId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");

  // Only a building the user belongs to can be chosen
  const buildings = await getUserBuildings(getDb(), user.id, {
    allBuildings: user.isSystemAdmin,
  });
  if (!buildings.some((b) => b.id === buildingId)) {
    throw new Error("No access to this building");
  }

  (await cookies()).set(CURRENT_BUILDING_COOKIE, buildingId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  refresh();
}
