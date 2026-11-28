export const FILTER_KEYS = [
  "q",
  "nation",
  "grade",
  "type",
  "trigger",
  "set",
  "rarity",
  "race",
] as const;

export type FilterKey = (typeof FILTER_KEYS)[number];
export type CardFilters = Record<FilterKey, string>;

export function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export function parseFilters(
  params: Record<string, string | string[] | undefined>
): CardFilters {
  const filters = {} as CardFilters;
  for (const key of FILTER_KEYS) {
    filters[key] = first(params[key]);
  }
  return filters;
}

/**
 * Condizioni SQL (alias `c` per la tabella card) e relativi parametri
 * per ricerca e filtri del Card Database. Usata da /cards e dall'export.
 */
export function buildCardWhere(filters: CardFilters): {
  conditions: string[];
  values: unknown[];
} {
  const conditions: string[] = [];
  const values: unknown[] = [];
  const add = (condition: string, value: string) => {
    values.push(value);
    conditions.push(condition.replaceAll("$#", `$${values.length}`));
  };

  if (filters.q) {
    const pattern = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
    add("(c.name ILIKE $# OR c.card_number ILIKE $#)", pattern);
  }
  if (filters.nation) add("c.nation = $#", filters.nation);
  if (filters.grade) add("c.grade = $#", filters.grade);
  if (filters.type) add("c.type = $#", filters.type);
  if (filters.trigger) {
    add("regexp_replace(c.trigger_type, ' Trigger$', '') = $#", filters.trigger);
  }
  if (filters.set) add("c.set_code = $#", filters.set);
  if (filters.rarity) add("c.rarity = $#", filters.rarity);
  if (filters.race) {
    add(
      "EXISTS (SELECT 1 FROM card_race cr WHERE cr.card_id = c.id AND cr.race = $#)",
      filters.race
    );
  }

  return { conditions, values };
}