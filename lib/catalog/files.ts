import { parse } from "csv-parse/sync";
import { z } from "zod";
import { CatalogError } from "./errors";

// Il catalogo ha circa 14.000 carte: un file molto piu' grande non e' un'importazione sensata.
export const MAX_IMPORT_ROWS = 20_000;

const REQUIRED_COLUMNS = ["name", "card_number"] as const;
const rowsSchema = z.array(z.record(z.string(), z.unknown()));

function checkRows(rows: Record<string, unknown>[]) {
  if (rows.length === 0) throw new CatalogError("Il file non contiene nessuna riga.");
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new CatalogError(
      `Il file contiene ${rows.length} righe: il massimo ammesso e' ${MAX_IMPORT_ROWS}.`
    );
  }
  const columns = new Set(Object.keys(rows[0]));
  const missing = REQUIRED_COLUMNS.filter((column) => !columns.has(column));
  if (missing.length) {
    throw new CatalogError(`Mancano le colonne obbligatorie: ${missing.join(", ")}.`);
  }
  return rows;
}

export function parseCsvText(text: string): Record<string, unknown>[] {
  let records: unknown;
  try {
    records = parse(text, {
      bom: true,
      columns: (header: string[]) => header.map((name) => name.replace(/^\uFEFF/, "").trim()),
      skip_empty_lines: true,
    });
  } catch (error) {
    throw new CatalogError(
      `File CSV non valido: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  const parsed = rowsSchema.safeParse(records);
  if (!parsed.success) throw new CatalogError("File CSV non valido.");
  return checkRows(parsed.data);
}

export function parseJsonText(text: string): Record<string, unknown>[] {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new CatalogError(
      `File JSON non valido: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  const parsed = rowsSchema.safeParse(json);
  if (!parsed.success) {
    throw new CatalogError("Il file JSON deve contenere un array di oggetti (una carta per oggetto).");
  }
  return checkRows(parsed.data);
}

export function parseImportFile(source: "csv" | "json", text: string) {
  return source === "csv" ? parseCsvText(text) : parseJsonText(text);
}