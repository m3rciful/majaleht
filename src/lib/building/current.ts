// Which building the user works in. Pure logic; the choice itself is kept in
// a cookie (src/server/current-building.ts).

/** Cookie with the id of the building chosen in the switcher. */
export const CURRENT_BUILDING_COOKIE = "majaleht_building";

/**
 * The chosen building if the user still has access to it, otherwise the
 * first one. `null` if the user has no buildings.
 */
export function pickCurrentBuilding<T extends { id: string }>(
  buildings: T[],
  chosenId: string | undefined,
): T | null {
  return buildings.find((b) => b.id === chosenId) ?? buildings[0] ?? null;
}
