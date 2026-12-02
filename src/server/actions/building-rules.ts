"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { applyRulesEdit, rulesEditSchema } from "@/lib/building/rules";
import { requirePermission } from "../access";
import { getBuildingRules, saveBuildingRules } from "../building-rules";
import { getDocumentBuildingId } from "../documents";

export type UpdateRulesResult =
  | { status: "saved" }
  | { status: "invalid"; fields: { field: string; message: string }[] };

/** Saves the rules page; the board only (`building.manage`). */
export async function updateRulesAction(
  buildingId: unknown,
  input: unknown,
): Promise<UpdateRulesResult> {
  const id = z.uuid().parse(buildingId);
  const user = await requirePermission(id, "building.manage");
  const parsed = rulesEditSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "invalid",
      fields: parsed.error.issues.map((i) => ({
        field: String(i.path[0]),
        message: i.message,
      })),
    };
  }
  const db = getDb();
  const source = parsed.data.rulesSourceDocumentId;
  if (source && (await getDocumentBuildingId(db, source)) !== id) {
    return {
      status: "invalid",
      fields: [{ field: "rulesSourceDocumentId", message: "invalid" }],
    };
  }
  const rules = applyRulesEdit(await getBuildingRules(db, id), parsed.data);
  await saveBuildingRules(db, id, rules, user.id);
  refresh();
  return { status: "saved" };
}
