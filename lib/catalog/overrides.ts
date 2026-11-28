import type { CardField, CatalogCard, OverrideMap } from "./types";

/**
 * Applica gli override alla carta (dopo la normalizzazione, prima della validazione).
 * Vanno usati solo per proporre carte nuove allo staging: il database non modifica mai
 * le carte esistenti.
 */
export function applyOverrides(
  card: CatalogCard,
  overrides: OverrideMap
): { card: CatalogCard; fields: CardField[] } {
  const list = card.card_number ? overrides.get(card.card_number) : undefined;
  if (!list?.length) return { card, fields: [] };

  const result = { ...card };
  const fields: CardField[] = [];
  for (const override of list) {
    result[override.field] = override.value;
    fields.push(override.field);
  }
  return { card: result, fields };
}