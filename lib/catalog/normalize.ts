import { CARD_FIELDS, type CatalogCard } from "./types";

const IMAGE_BASE = "https://en.cf-vanguard.com/wordpress/wp-content/images/cardlist/";
const CARDLIST_URL = "https://en.cf-vanguard.com/cardlist/";

// card_kind dell'API -> type (come normalize_expansions.py). Il codice 4 si decide dal testo.
const KIND_TYPES: Record<string, string> = {
  "1": "Normal Unit",
  "2": "Trigger Unit",
  "5": "Normal Order",
  "6": "Blitz Order",
  "7": "Set Order",
  "8": "Trigger Order",
};

export const KNOWN_KIND_TYPES: readonly string[] = [...Object.values(KIND_TYPES), "Ride Deck Crest"];

// Regole di 003_import_cards.sql
const NO_VALUE_RACES = new Set(["", "-", "ー", "無"]);
const NATION_MAP: Record<string, string> = {
  "-": "",
  "Dark Zone": "Dark States",
  "Star Gate": "Brandt Gate",
};

export function clean(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

export function formatStat(prefix: string, value: unknown): string {
  const text = clean(value);
  return text === null ? prefix : `${prefix} ${text}`;
}

export function buildCardDetailUrl(cardNumber: string): string {
  const params = new URLSearchParams([
    ["cardno", cardNumber],
    ["regulation", "D"],
    ["nation", ""],
    ["clan", ""],
    ["keyword", ""],
    ["keyword_type[0]", "all"],
    ["kind[0]", "all"],
    ["grade[0]", "all"],
    ["power_from", ""],
    ["power_to", ""],
    ["rare", ""],
    ["trigger[0]", "all"],
    ["view", "image"],
  ]);
  return `${CARDLIST_URL}?${params.toString()}`;
}

function normalizeNation(value: unknown): string | null {
  const text = clean(value);
  if (text === null) return null;
  const mapped = text in NATION_MAP ? NATION_MAP[text] : text;
  return mapped === "" ? null : mapped;
}

function normalizeRace(value: unknown): string | null {
  const text = clean(value);
  return text === null || NO_VALUE_RACES.has(text) ? null : text;
}

/**
 * Correzioni uniformi, verificate sul catalogo (tutti i trigger seguono questa regola):
 * il tipo termina con "Trigger" e la potenza e' 100000000 per Over, 10000 per gli altri.
 */
export function applyUniformCorrections(card: CatalogCard): CatalogCard {
  const type = card.trigger_type;
  if (!type) return card;
  const triggerType = /trigger$/i.test(type) ? type : `${type} Trigger`;
  const triggerPower = /^over/i.test(triggerType) ? "100000000" : "10000";
  return { ...card, trigger_type: triggerType, trigger_power: triggerPower };
}

function emptyCard(): CatalogCard {
  const card = {} as CatalogCard;
  for (const field of CARD_FIELDS) card[field] = null;
  return card;
}

function parseTrigger(raw: unknown): { type: string | null; power: string | null } {
  const text = clean(raw);
  if (!text) return { type: null, power: null };
  const match = text.match(/^(.*?)\s*\+\s*([\d,]+)\s*$/);
  if (match) return { type: match[1].trim() || null, power: match[2].replace(/,/g, "") };
  return { type: text, power: null };
}

/** Record dell'API del sito (campi come in normalize_expansions.py) -> carta del catalogo. */
export function normalizeApiCard(item: Record<string, unknown>): {
  card: CatalogCard;
  reviewReasons: string[];
} {
  const reviewReasons: string[] = [];
  const cardNumber = clean(item.card_number);
  const kind = clean(item.card_kind) ?? "";

  let type: string | null = KIND_TYPES[kind] ?? null;
  if (kind === "4") {
    const text = (clean(item.text) ?? "").toLowerCase();
    type = text.includes("ride deck crest") ? "Ride Deck Crest" : null;
  }
  if (type === null) {
    reviewReasons.push(
      kind === ""
        ? "card_kind mancante"
        : kind === "4"
          ? "card_kind 4: tipo non determinabile"
          : `card_kind sconosciuto: ${kind}`
    );
  }

  const picture = clean(item.picture);
  const trigger = type === "Trigger Unit" ? parseTrigger(item.card_trigger) : { type: null, power: null };
  const regulation = clean(item.regulation);

  const card: CatalogCard = {
    name: clean(item.card_name),
    source_url: cardNumber ? buildCardDetailUrl(cardNumber) : null,
    image_url: picture ? IMAGE_BASE + picture.replace(/^\/+/, "") : null,
    type,
    nation: normalizeNation(item.country),
    race: normalizeRace(item.tribe),
    grade: formatStat("Grade", item.grade),
    power: formatStat("Power", item.power),
    critical: formatStat("Critical", item.critical),
    shield: formatStat("Shield", item.shield),
    skill: clean(item.skill_icon),
    regulation: regulation === "D" ? "Standard" : regulation,
    card_number: cardNumber,
    rarity: clean(item.rare),
    illustrator: clean(item.illustrator),
    effect: clean(item.text),
    flavor: clean(item.flavor),
    trigger_type: trigger.type,
    trigger_power: trigger.power,
  };

  return { card: applyUniformCorrections(card), reviewReasons };
}

/** Riga di un file CSV/JSON (le 19 colonne di cards.csv) -> carta del catalogo. */
export function normalizeFileRow(row: Record<string, unknown>): CatalogCard {
  const card = emptyCard();
  for (const field of CARD_FIELDS) card[field] = clean(row[field]);
  card.nation = normalizeNation(row.nation);
  card.race = normalizeRace(row.race);
  return applyUniformCorrections(card);
}