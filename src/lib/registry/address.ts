// Short address of a building as stored in `buildings.address`
// ("Ahtme mnt 35, Kohtla-Järve linn"), from the parts the registries return.

type AddressParts = {
  /** Street and house number ("lähiaadress"), e.g. "Ahtme mnt 35". */
  street: string;
  /** Village, small town or city district, e.g. "Ahtme linnaosa". */
  settlement?: string | null;
  /** Municipality, e.g. "Kohtla-Järve linn", "Kuusalu vald", "Tallinn". */
  municipality?: string | null;
};

/** City districts ("linnaosa") are left out: the city name is enough. */
export function shortAddress({
  street,
  settlement,
  municipality,
}: AddressParts): string {
  const parts = [street];
  if (
    settlement &&
    settlement !== municipality &&
    !settlement.endsWith("linnaosa")
  ) {
    parts.push(settlement);
  }
  if (municipality) parts.push(municipality);
  return parts.map((p) => p.trim()).join(", ");
}

/**
 * Parts of a full address in registry order, most general first:
 * "Ida-Viru maakond, Kohtla-Järve linn, Ahtme linnaosa, Ahtme mnt 35".
 */
export function addressParts(full: string): Required<AddressParts> {
  const parts = full.split(", ").map((p) => p.trim());
  return {
    street: parts.at(-1) ?? full,
    municipality: parts.length >= 3 ? (parts[1] ?? null) : null,
    settlement: parts.length > 3 ? (parts[2] ?? null) : null,
  };
}

/** Short address from a full one in registry order. */
export const shortAddressFromFull = (full: string): string =>
  shortAddress(addressParts(full));
