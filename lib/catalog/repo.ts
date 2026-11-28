import { withUser } from "@/lib/db";
import { CARD_FIELDS, type CardField, type ClassifyContext, type OverrideMap, type StagedItem, type SyncMessage } from "./types";
import { KNOWN_KIND_TYPES } from "./normalize";

const FIELD_SET = new Set<string>(CARD_FIELDS);

export async function loadContext(
  adminId: string
): Promise<{ context: ClassifyContext; overrides: OverrideMap }> {
  return withUser(adminId, async (client) => {
    const nations = await client.query<{ name: string }>("SELECT name FROM nation");
    const types = await client.query<{ type: string }>(
      "SELECT DISTINCT type FROM card WHERE type IS NOT NULL"
    );
    // catalog_override e' leggibile solo da un admin attivo (RLS)
    const rows = await client.query<{
      set_code: string;
      number: string;
      field: string;
      value: string | null;
      reason: string | null;
    }>("SELECT set_code, number, field, value, reason FROM catalog_override ORDER BY set_code, number, field");

    const overrides: OverrideMap = new Map();
    for (const row of rows.rows) {
      if (!FIELD_SET.has(row.field)) continue;
      const key = `${row.set_code}/${row.number}`;
      const list = overrides.get(key) ?? [];
      list.push({ field: row.field as CardField, value: row.value, reason: row.reason });
      overrides.set(key, list);
    }

    return {
      context: {
        nations: new Set(nations.rows.map((row) => row.name)),
        knownTypes: new Set([...KNOWN_KIND_TYPES, ...types.rows.map((row) => row.type)]),
      },
      overrides,
    };
  });
}

export async function startRun(
  adminId: string,
  source: "official_api" | "csv" | "json",
  scope: Record<string, unknown>
): Promise<string> {
  const result = await withUser(adminId, (client) =>
    client.query<{ id: string }>("SELECT catalog_start_run($1::catalog_source, $2::jsonb) AS id", [
      source,
      JSON.stringify(scope),
    ])
  );
  return result.rows[0].id;
}

export async function stageItems(adminId: string, runId: string, items: StagedItem[]) {
  await withUser(adminId, (client) =>
    client.query("SELECT catalog_stage_items($1::uuid, $2::jsonb)", [runId, JSON.stringify(items)])
  );
}

export async function stageSets(
  adminId: string,
  runId: string,
  sets: { set_code: string; name: string }[]
) {
  await withUser(adminId, (client) =>
    client.query("SELECT catalog_stage_sets($1::uuid, $2::jsonb)", [runId, JSON.stringify(sets)])
  );
}

export async function finishStaging(
  adminId: string,
  runId: string,
  messages: SyncMessage[]
): Promise<"staged" | "no_changes"> {
  const result = await withUser(adminId, (client) =>
    client.query<{ status: "staged" | "no_changes" }>(
      "SELECT catalog_finish_staging($1::uuid, $2::jsonb) AS status",
      [runId, JSON.stringify(messages)]
    )
  );
  return result.rows[0].status;
}

export async function failRun(
  adminId: string,
  runId: string,
  message: string,
  messages: SyncMessage[]
) {
  await withUser(adminId, (client) =>
    client.query("SELECT catalog_fail_run($1::uuid, $2, $3::jsonb)", [
      runId,
      message,
      JSON.stringify(messages),
    ])
  );
}