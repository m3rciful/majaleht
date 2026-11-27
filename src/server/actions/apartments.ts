"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { apartmentEditSchema } from "@/lib/building/apartment";
import { requirePermission } from "../access";
import { getApartment, updateApartment } from "../apartments";

export type UpdateApartmentResult =
  | { status: "saved" }
  | { status: "invalid"; fields: { field: string; message: string }[] };

/** Saves one apartment; the board only (`building.manage`). */
export async function updateApartmentAction(
  id: unknown,
  input: unknown,
): Promise<UpdateApartmentResult> {
  const apartmentId = z.uuid().parse(id);
  const db = getDb();
  const apartment = await getApartment(db, apartmentId);
  if (!apartment) throw new Error("Unknown apartment");
  const user = await requirePermission(apartment.buildingId, "building.manage");

  const parsed = apartmentEditSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "invalid",
      fields: parsed.error.issues.map((i) => ({
        field: String(i.path[0]),
        message: i.message,
      })),
    };
  }
  await updateApartment(db, apartmentId, parsed.data, user.id);
  refresh();
  return { status: "saved" };
}
