// Le 19 chiavi di cards.csv / cards.json, nello stesso ordine.
export const CARD_FIELDS = [
  "name",
  "source_url",
  "image_url",
  "type",
  "nation",
  "race",
  "grade",
  "power",
  "critical",
  "shield",
  "skill",
  "regulation",
  "card_number",
  "rarity",
  "illustrator",
  "effect",
  "flavor",
  "trigger_type",
  "trigger_power",
] as const;

export type CardField = (typeof CARD_FIELDS)[number];
export type CatalogCard = Record<CardField, string | null>;

// Stati con cui il codice propone una carta allo staging ("existing" lo decide il database).
export type ItemStatus = "new" | "invalid" | "review";

export type StagedItem = {
  status: ItemStatus;
  problems: string[];
  card: CatalogCard;
  raw: unknown;
  overridden_fields: CardField[];
};

export type SyncMessage = {
  level: "info" | "warning" | "error";
  context: string;
  message: string;
};

export type Override = { field: CardField; value: string | null; reason: string | null };
// chiave: "<set_code>/<number>", cioe' il card_number
export type OverrideMap = Map<string, Override[]>;

export type ClassifyContext = {
  nations: ReadonlySet<string>;
  knownTypes: ReadonlySet<string>;
};

export type SyncInput =
  | { source: "official_api"; expansionIds: number[] }
  | { source: "csv" | "json"; filename: string; text: string };