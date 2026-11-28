import { withUser } from "@/lib/db";
import { CatalogError, toCatalogError } from "./errors";
import { getRunSets } from "./queries";

export const MAX_EXPANSIONS = 20;

/** "261, 260 261" -> [261, 260] */
export function parseExpansionIds(text: string): number[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) throw new CatalogError("Inserisci almeno un ID di espansione.");

  const ids: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,5}$/.test(part) || Number(part) < 1) {
      throw new CatalogError(`ID di espansione non valido: ${part}`);
    }
    ids.push(Number(part));
  }
  const unique = [...new Set(ids)];
  if (unique.length > MAX_EXPANSIONS) {
    throw new CatalogError(`Puoi leggere al massimo ${MAX_EXPANSIONS} espansioni per volta.`);
  }
  return unique;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type SetInput = { code: string; name: string; date: string };

/**
 * Salva nome e data dei set nuovi e applica il run, tutto in un'unica transazione.
 * Con nome o data mancanti serve la conferma esplicita (acceptIncomplete).
 * Le carte gia' presenti non vengono mai toccate: lo garantisce catalog_apply_run.
 */
export async function applyRun(
  adminId: string,
  runId: string,
  inputs: SetInput[],
  acceptIncomplete: boolean
): Promise<void> {
  const sets = (await getRunSets(adminId, runId)).filter((set) => !set.existsInCatalog);
  const byCode = new Map(inputs.map((input) => [input.code, input]));

  const updates: { code: string; name: string | null; date: string | null }[] = [];
  const incomplete: string[] = [];
  for (const set of sets) {
    const input = byCode.get(set.code);
    const name = (input ? input.name : (set.name ?? "")).trim() || null;
    const date = (input ? input.date : (set.releaseDate ?? "")).trim() || null;
    if (date !== null && !isValidIsoDate(date)) {
      throw new CatalogError(`Data non valida per il set ${set.code}: ${date}`);
    }
    if (name === null || date === null) incomplete.push(set.code);
    updates.push({ code: set.code, name, date });
  }

  if (incomplete.length > 0 && !acceptIncomplete) {
    throw new CatalogError(
      `Nome o data mancanti per: ${incomplete.join(", ")}. Compilali oppure conferma di applicare comunque.`
    );
  }

  try {
    await withUser(adminId, async (client) => {
      for (const update of updates) {
        await client.query("SELECT catalog_update_stage_set($1::uuid, $2, $3, $4::date)", [
          runId,
          update.code,
          update.name,
          update.date,
        ]);
      }
      await client.query("SELECT catalog_apply_run($1::uuid)", [runId]);
    });
  } catch (error) {
    throw toCatalogError(error);
  }
}

export async function cancelRun(adminId: string, runId: string): Promise<void> {
  try {
    await withUser(adminId, (client) =>
      client.query("SELECT catalog_cancel_run($1::uuid)", [runId])
    );
  } catch (error) {
    throw toCatalogError(error);
  }
}   