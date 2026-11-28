import type { CatalogCard, ClassifyContext, ItemStatus } from "./types";

const CARD_NUMBER_FORMAT = /^[^/]+\/[^/]+$/;

/**
 * invalid  = dati inutilizzabili (esclusa e segnalata)
 * review   = ambigua o non classificabile (esclusa, da verificare)
 * new      = importabile; gli eventuali problemi sono solo avvisi
 */
export function classifyCard(
  card: CatalogCard,
  context: ClassifyContext,
  reviewReasons: string[] = []
): { status: ItemStatus; problems: string[] } {
  const invalid: string[] = [];
  if (!card.name) invalid.push("name mancante");
  if (!card.card_number) invalid.push("card_number mancante");
  else if (!CARD_NUMBER_FORMAT.test(card.card_number)) {
    invalid.push("card_number non nel formato <set>/<numero>");
  }
  if (card.regulation !== "Standard") invalid.push("regulation diversa da Standard");
  if (invalid.length) return { status: "invalid", problems: invalid };

  const review = [...reviewReasons];
  if (card.type !== null && !context.knownTypes.has(card.type)) {
    review.push(`type non riconosciuto: ${card.type}`);
  }
  if (card.nation !== null && !context.nations.has(card.nation)) {
    review.push(`nation non ammessa: ${card.nation}`);
  }
  if (card.type === "Trigger Unit" && !card.trigger_type) review.push("trigger_type mancante");
  if (card.type === null && !review.length) review.push("type mancante");
  if (review.length) return { status: "review", problems: review };

  const warnings: string[] = [];
  if (!card.image_url) warnings.push("immagine mancante");
  if (!card.source_url) warnings.push("source_url mancante");
  return { status: "new", problems: warnings };
}