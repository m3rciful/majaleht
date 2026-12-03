import { z } from "zod";

/** The form of a building's Äriregister XML API account. */
export const rikAccountSchema = z.object({
  login: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
});
export type RikAccountInput = z.input<typeof rikAccountSchema>;
