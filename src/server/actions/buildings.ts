"use server";

import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { CURRENT_BUILDING_COOKIE } from "@/lib/building/current";
import { buildingWizardSchema } from "@/lib/building/wizard";
import { requireSystemAdmin } from "../authz";
import { createBuildingFromWizard } from "../buildings";

export type CreateBuildingResult =
  { ok: true; buildingId: string } | { ok: false; error: "invalid" };

/**
 * Creates a building from the wizard. System admins only; the input is
 * validated again on the server. The new building becomes the current one.
 */
export async function createBuilding(
  input: unknown,
): Promise<CreateBuildingResult> {
  const admin = await requireSystemAdmin();
  const parsed = buildingWizardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const buildingId = await createBuildingFromWizard(
    getDb(),
    parsed.data,
    admin.id,
  );
  (await cookies()).set(CURRENT_BUILDING_COOKIE, buildingId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return { ok: true, buildingId };
}
