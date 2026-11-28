import { z } from "zod";
import { CatalogError, toCatalogError } from "./errors";
import { parseExpansionName } from "./expansion";
import { clean, normalizeApiCard, normalizeFileRow } from "./normalize";
import { applyOverrides } from "./overrides";
import { failRun, finishStaging, loadContext, stageItems, stageSets, startRun } from "./repo";
import { fetchExpansionPages, type FetchOptions } from "./official-api";
import { parseImportFile } from "./files";
import type { CatalogCard, ClassifyContext, OverrideMap, StagedItem, SyncInput, SyncMessage } from "./types";
import { classifyCard } from "./validate";

const MAX_EXPANSIONS_PER_RUN = 20;
const FILE_BATCH_SIZE = 500;

const inputSchema = z.union([
  z.object({
    source: z.literal("official_api"),
    expansionIds: z.array(z.number().int().min(1).max(99999)).min(1).max(MAX_EXPANSIONS_PER_RUN),
  }),
  z.object({
    source: z.literal("csv"),
    filename: z.string().min(1).max(200),
    text: z.string().min(1),
  }),
  z.object({
    source: z.literal("json"),
    filename: z.string().min(1).max(200),
    text: z.string().min(1),
  }),
]);

export type RunnerOptions = { fetchOptions?: FetchOptions };
export type SyncResult = { runId: string; status: "staged" | "no_changes" };

type RunState = {
  context: ClassifyContext;
  overrides: OverrideMap;
  seen: Set<string>;
  newSetCodes: Set<string>;
  setNames: Map<string, string>;
  messages: SyncMessage[];
};

function buildItem(
  card: CatalogCard,
  raw: unknown,
  reviewReasons: string[],
  state: RunState
): StagedItem {
  const overridden = applyOverrides(card, state.overrides);
  const finalCard = overridden.card;
  // un override sul tipo risolve i motivi di verifica legati al tipo
  const reasons = finalCard.type === null ? reviewReasons : [];

  let { status, problems } = classifyCard(finalCard, state.context, reasons);

  // prima occorrenza valida vince: le successive con la stessa chiave sono duplicati
  if (status !== "invalid" && finalCard.card_number) {
    if (state.seen.has(finalCard.card_number)) {
      status = "invalid";
      problems = [`duplicato nella sorgente: ${finalCard.card_number}`];
    } else {
      state.seen.add(finalCard.card_number);
    }
  }
  if (status === "new" && finalCard.card_number) {
    state.newSetCodes.add(finalCard.card_number.split("/")[0]);
  }

  return { status, problems, card: finalCard, raw, overridden_fields: overridden.fields };
}

async function collectFromApi(
  adminId: string,
  runId: string,
  expansionIds: number[],
  state: RunState,
  fetchOptions: FetchOptions
) {
  for (const expansionId of expansionIds) {
    let collected = 0;
    let excluded = 0;
    let declaredTotal = 0;

    for await (const page of fetchExpansionPages(expansionId, fetchOptions)) {
      declaredTotal = page.total;
      const items: StagedItem[] = [];

      for (const raw of page.items) {
        // solo Standard / D-Regulation: le altre non entrano nemmeno nello staging
        if (clean(raw.regulation) !== "D") {
          excluded++;
          continue;
        }
        collected++;
        const { card, reviewReasons } = normalizeApiCard(raw);
        items.push(buildItem(card, raw, reviewReasons, state));

        const { setCode, title } = parseExpansionName(raw.expansion_name);
        if (setCode && title) state.setNames.set(setCode, title);
      }

      // anche con zero carte: ogni chiamata aggiorna il segnale di attivita' del run
      await stageItems(adminId, runId, items);
    }

    state.messages.push({
      level: "info",
      context: `espansione ${expansionId}`,
      message: `${collected} carte Standard lette (l'API ne dichiara ${declaredTotal}).`,
    });
    if (excluded > 0) {
      state.messages.push({
        level: "info",
        context: `espansione ${expansionId}`,
        message: `${excluded} carte non Standard escluse.`,
      });
    }
    if (collected + excluded !== declaredTotal) {
      state.messages.push({
        level: "warning",
        context: `espansione ${expansionId}`,
        message: `L'API dichiara ${declaredTotal} carte ma ne ha restituite ${collected + excluded}.`,
      });
    }
  }
}

async function collectFromFile(
  adminId: string,
  runId: string,
  source: "csv" | "json",
  text: string,
  state: RunState
) {
  const rows = parseImportFile(source, text);
  state.messages.push({
    level: "info",
    context: "file",
    message: `${rows.length} righe lette.`,
  });

  for (let start = 0; start < rows.length; start += FILE_BATCH_SIZE) {
    const items = rows
      .slice(start, start + FILE_BATCH_SIZE)
      .map((row) => buildItem(normalizeFileRow(row), row, [], state));
    await stageItems(adminId, runId, items);
  }
}

/**
 * Esegue una sincronizzazione fino all'anteprima (stato "staged") o a "no_changes".
 * Non scrive mai nel catalogo: l'applicazione e' catalog_apply_run, dopo la conferma.
 * adminId deve venire da requireAdmin(); le funzioni SQL ricontrollano comunque l'admin.
 */
export async function runCatalogSync(
  adminId: string,
  rawInput: SyncInput,
  options: RunnerOptions = {}
): Promise<SyncResult> {
  const parsed = inputSchema.safeParse(rawInput);
  if (!parsed.success) throw new CatalogError("Parametri della sincronizzazione non validi.");
  const input = parsed.data;

  const scope =
    input.source === "official_api"
      ? { expansions: [...new Set(input.expansionIds)] }
      : { filename: input.filename };

  let runId: string;
  try {
    runId = await startRun(adminId, input.source, scope);
  } catch (error) {
    throw toCatalogError(error);
  }

  const messages: SyncMessage[] = [];
  try {
    const { context, overrides } = await loadContext(adminId);
    const state: RunState = {
      context,
      overrides,
      seen: new Set(),
      newSetCodes: new Set(),
      setNames: new Map(),
      messages,
    };

    if (input.source === "official_api") {
      await collectFromApi(
        adminId,
        runId,
        [...new Set(input.expansionIds)],
        state,
        options.fetchOptions ?? {}
      );
    } else {
      await collectFromFile(adminId, runId, input.source, input.text, state);
    }

    // nomi dei set solo per quelli con almeno una carta nuova; nessun nome si inventa
    const sets = [...state.setNames.entries()]
      .filter(([setCode]) => state.newSetCodes.has(setCode))
      .map(([set_code, name]) => ({ set_code, name }));
    if (sets.length) await stageSets(adminId, runId, sets);

    const status = await finishStaging(adminId, runId, messages);
    return { runId, status };
  } catch (error) {
    const converted = toCatalogError(error);
    messages.push({ level: "error", context: "run", message: converted.message });
    try {
      await failRun(adminId, runId, converted.message, messages);
    } catch {
      // il run potrebbe essere gia' stato chiuso: l'errore originale e' quello che conta
    }
    throw converted;
  }
}