// Editing one apartment (phase 1, step 7): rooms, area, share in common
// property, vacancy. The form sends strings as typed; this schema turns them
// into column values. Estonian and Russian write decimals with a comma.
import { z } from "zod";
import { APARTMENT_STATUSES } from "@/db/schema/enums";

/** "" → null; "54,3" → 54.3; anything else that is not a number → NaN. */
export function parseDecimal(value: string): number | null {
  const s = value.trim().replace(/\s/g, "").replace(",", ".");
  if (s === "") return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}

const optionalInt = (max: number) =>
  z
    .string()
    .transform(parseDecimal)
    .refine(
      (n) => n === null || (Number.isInteger(n) && n >= 0 && n <= max),
      "invalid",
    );

export const apartmentEditSchema = z
  .object({
    rooms: optionalInt(20).refine((n) => n !== 0, "invalid"),
    areaM2: z
      .string()
      // At most two decimals (numeric(8,2)); checked on the text, not the float
      .refine((s) => !/[.,]\d{3,}\s*$/.test(s), "invalid")
      .transform(parseDecimal)
      .refine((n) => n === null || (n > 0 && n < 1_000_000), "invalid"),
    shareNumerator: optionalInt(1_000_000_000),
    shareDenominator: optionalInt(1_000_000_000).refine(
      (n) => n !== 0,
      "invalid",
    ),
    status: z.enum(APARTMENT_STATUSES),
  })
  .superRefine((v, ctx) => {
    // A share is both parts or none, and at most the whole
    const [num, den] = [v.shareNumerator, v.shareDenominator];
    if ((num === null) !== (den === null)) {
      ctx.addIssue({
        code: "custom",
        path: [num === null ? "shareNumerator" : "shareDenominator"],
        message: "incomplete",
      });
    } else if (num !== null && den !== null && den > 0 && num > den) {
      ctx.addIssue({
        code: "custom",
        path: ["shareNumerator"],
        message: "invalid",
      });
    }
  });

export type ApartmentEditInput = z.input<typeof apartmentEditSchema>;
export type ApartmentEdit = z.output<typeof apartmentEditSchema>;
