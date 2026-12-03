// Comparing the KÜ of a building with Äriregister (docs/roadmap.md,
// "Настройки и обслуживание"). Pure: the search is in src/server/registry.ts.
import type { RikCompany, RikQuery } from "@/lib/registry/rik";

export type StoredKu = { kuName: string; kuRegCode: string | null };

export type KuRegistryCompany = Pick<
  RikCompany,
  "name" | "regCode" | "status" | "propertyAddresses"
>;

export type KuComparison =
  | {
      status: "found";
      company: KuRegistryCompany;
      changed: { name: boolean; regCode: boolean };
    }
  /** No registry code stored and no exact name match: the board picks one. */
  | { status: "choose"; candidates: KuRegistryCompany[] }
  | { status: "notFound" };

/** By the stored registry code, else by name. */
export function kuQuery(ku: StoredKu): RikQuery {
  return ku.kuRegCode ? { regCode: ku.kuRegCode } : ku.kuName;
}

const sameName = (a: string, b: string) =>
  a.replace(/\s+/g, " ").trim().toLocaleLowerCase("et") ===
  b.replace(/\s+/g, " ").trim().toLocaleLowerCase("et");

const pick = ({
  name,
  regCode,
  status,
  propertyAddresses,
}: RikCompany): KuRegistryCompany => ({
  name,
  regCode,
  status,
  propertyAddresses,
});

export function compareKu(ku: StoredKu, companies: RikCompany[]): KuComparison {
  const found = (company: RikCompany): KuComparison => ({
    status: "found",
    company: pick(company),
    changed: {
      name: company.name !== ku.kuName,
      regCode: company.regCode !== ku.kuRegCode,
    },
  });

  if (ku.kuRegCode) {
    const company = companies.find((c) => c.regCode === ku.kuRegCode);
    return company ? found(company) : { status: "notFound" };
  }
  // Deleted companies are not offered
  const active = companies.filter((c) => c.status !== "K");
  const exact = active.filter(
    (c) =>
      sameName(c.name, ku.kuName) ||
      c.formerNames.some((n) => sameName(n, ku.kuName)),
  );
  if (exact.length === 1 && exact[0]) return found(exact[0]);
  if (active.length === 0) return { status: "notFound" };
  return { status: "choose", candidates: active.map(pick) };
}

/** Status codes of Äriregister that the UI names; others are shown as is. */
export const KU_STATUSES = ["R", "L", "N", "K"] as const;
