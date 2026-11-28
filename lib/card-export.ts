import { stringify } from "csv-stringify/sync";
import { buildCardWhere, type CardFilters } from "@/lib/card-filters";
import { withoutUser } from "@/lib/db";

// Stesse 19 colonne, nello stesso ordine, di cards.csv.
export const EXPORT_COLUMNS = [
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

export type ExportFormat = "csv" | "json";

type ExportRow = Record<(typeof EXPORT_COLUMNS)[number], string | null>;

const BATCH_SIZE = 1000;

// Lettura a blocchi con keyset su card_number (univoco): niente OFFSET, memoria costante.
async function fetchBatch(
  filters: CardFilters | null,
  after: string | null
): Promise<ExportRow[]> {
  const where: { conditions: string[]; values: unknown[] } = filters
    ? buildCardWhere(filters)
    : { conditions: [], values: [] };
  if (after !== null) {
    where.values.push(after);
    where.conditions.push(`c.card_number > $${where.values.length}`);
  }
  const whereSql = where.conditions.length
    ? `WHERE ${where.conditions.join(" AND ")}`
    : "";

  return withoutUser(async (client) => {
    const result = await client.query<ExportRow>(
      `SELECT
         c.name,
         c.source_url,
         c.image_url,
         c.type,
         c.nation,
         (SELECT string_agg(cr.race, '/' ORDER BY cr.ord)
            FROM card_race cr
           WHERE cr.card_id = c.id) AS race,
         c.grade,
         c.power,
         c.critical,
         c.shield,
         c.skill,
         c.regulation,
         c.card_number,
         c.rarity,
         c.illustrator,
         c.effect,
         c.flavor,
         c.trigger_type,
         c.trigger_power
       FROM card c
       ${whereSql}
       ORDER BY c.card_number
       LIMIT ${BATCH_SIZE}`,
      where.values
    );
    return result.rows;
  });
}

/**
 * Esporta le carte in streaming. `filters` null = catalogo completo.
 * CSV: UTF-8 con BOM, righe CRLF, campi vuoti come stringa vuota.
 * JSON: array di oggetti con tutte le 19 chiavi, campi vuoti come null.
 */
export function cardExportStream(
  format: ExportFormat,
  filters: CardFilters | null
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let after: string | null = null;
  let opened = false;
  let wroteAny = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const rows = await fetchBatch(filters, after);
        let text = "";

        if (format === "csv") {
          if (!opened) text += "\uFEFF";
          text += stringify(rows, {
            header: !opened,
            columns: [...EXPORT_COLUMNS],
            record_delimiter: "windows",
            // Un "a capo" dentro un campo deve stare tra virgolette, altrimenti
            // i parser CSV (compreso \copy di PostgreSQL) lo leggono come nuova riga.
            quoted_match: /[\r\n]/,
          });
        } else {
          if (!opened) text += "[";
          for (const row of rows) {
            text +=
              (wroteAny ? ",\n" : "\n") +
              "  " +
              JSON.stringify(row, null, 2).replace(/\n/g, "\n  ");
            wroteAny = true;
          }
        }
        opened = true;

        const last = rows[rows.length - 1];
        if (last) after = last.card_number;

        const finished = rows.length < BATCH_SIZE;
        if (finished && format === "json") text += wroteAny ? "\n]\n" : "]\n";

        if (text) controller.enqueue(encoder.encode(text));
        if (finished) controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}