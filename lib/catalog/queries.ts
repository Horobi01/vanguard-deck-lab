import { withUser } from "@/lib/db";
import type { SyncMessage } from "./types";

export type RunStatus = "running" | "staged" | "applied" | "no_changes" | "failed" | "cancelled";
export type RunSource = "official_api" | "csv" | "json";
export type StoredItemStatus = "new" | "existing" | "invalid" | "review";

export type RunRow = {
  id: string;
  source: RunSource;
  scope: Record<string, unknown>;
  status: RunStatus;
  requestedBy: string | null;
  startedAt: string;
  heartbeatAt: string;
  finishedAt: string | null;
  totalCount: number;
  newCount: number;
  existingCount: number;
  invalidCount: number;
  reviewCount: number;
  insertedCount: number;
  errorMessage: string | null;
  messages: SyncMessage[];
};

export type SetRow = {
  code: string;
  name: string | null;
  releaseDate: string | null;
  existsInCatalog: boolean;
};

export type ItemRow = {
  id: string;
  cardNumber: string | null;
  status: StoredItemStatus;
  name: string | null;
  type: string | null;
  nation: string | null;
  grade: string | null;
  imageUrl: string | null;
  problems: string[];
  overriddenFields: string[];
};

export const ITEMS_PAGE_SIZE = 50;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID_PATTERN.test(value);

type DbRun = {
  id: string;
  source: RunSource;
  scope: Record<string, unknown>;
  status: RunStatus;
  requested_by: string | null;
  started_at: Date;
  heartbeat_at: Date;
  finished_at: Date | null;
  total_count: number;
  new_count: number;
  existing_count: number;
  invalid_count: number;
  review_count: number;
  inserted_count: number;
  error_message: string | null;
  errors: unknown;
};

const RUN_SELECT = `
  SELECT r.id, r.source::text AS source, r.scope, r.status::text AS status,
         p.username AS requested_by, r.started_at, r.heartbeat_at, r.finished_at,
         r.total_count, r.new_count, r.existing_count, r.invalid_count, r.review_count,
         r.inserted_count, r.error_message, r.errors
    FROM catalog_sync_run r
    LEFT JOIN user_profile p ON p.user_id = r.requested_by`;

function toMessages(value: unknown): SyncMessage[] {
  if (!Array.isArray(value)) return [];
  const messages: SyncMessage[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const { level, context, message } = entry as Record<string, unknown>;
    if (
      (level === "info" || level === "warning" || level === "error") &&
      typeof context === "string" &&
      typeof message === "string"
    ) {
      messages.push({ level, context, message });
    }
  }
  return messages;
}

function mapRun(row: DbRun): RunRow {
  return {
    id: row.id,
    source: row.source,
    scope: row.scope ?? {},
    status: row.status,
    requestedBy: row.requested_by,
    startedAt: row.started_at.toISOString(),
    heartbeatAt: row.heartbeat_at.toISOString(),
    finishedAt: row.finished_at ? row.finished_at.toISOString() : null,
    totalCount: row.total_count,
    newCount: row.new_count,
    existingCount: row.existing_count,
    invalidCount: row.invalid_count,
    reviewCount: row.review_count,
    insertedCount: row.inserted_count,
    errorMessage: row.error_message,
    messages: toMessages(row.errors),
  };
}

// Le tabelle del catalogo sono leggibili solo da un admin attivo (RLS): withUser(adminId).

export async function getActiveRun(adminId: string): Promise<RunRow | null> {
  const result = await withUser(adminId, (client) =>
    client.query<DbRun>(`${RUN_SELECT} WHERE r.is_active LIMIT 1`)
  );
  return result.rows[0] ? mapRun(result.rows[0]) : null;
}

export async function listRuns(adminId: string, limit = 50): Promise<RunRow[]> {
  const result = await withUser(adminId, (client) =>
    client.query<DbRun>(`${RUN_SELECT} ORDER BY r.started_at DESC LIMIT $1`, [limit])
  );
  return result.rows.map(mapRun);
}

export async function getRun(adminId: string, runId: string): Promise<RunRow | null> {
  if (!isUuid(runId)) return null;
  const result = await withUser(adminId, (client) =>
    client.query<DbRun>(`${RUN_SELECT} WHERE r.id = $1`, [runId])
  );
  return result.rows[0] ? mapRun(result.rows[0]) : null;
}

export async function getRunSets(adminId: string, runId: string): Promise<SetRow[]> {
  const result = await withUser(adminId, (client) =>
    client.query<{
      set_code: string;
      name: string | null;
      release_date: string | null;
      exists_in_catalog: boolean;
    }>(
      `SELECT set_code, name, to_char(release_date, 'YYYY-MM-DD') AS release_date, exists_in_catalog
         FROM catalog_sync_set
        WHERE run_id = $1
        ORDER BY set_code`,
      [runId]
    )
  );
  return result.rows.map((row) => ({
    code: row.set_code,
    name: row.name,
    releaseDate: row.release_date,
    existsInCatalog: row.exists_in_catalog,
  }));
}

export async function getRunItems(
  adminId: string,
  runId: string,
  status: StoredItemStatus,
  page: number
): Promise<{ items: ItemRow[]; total: number }> {
  const result = await withUser(adminId, (client) =>
    client.query<{
      id: string;
      card_number: string | null;
      status: StoredItemStatus;
      name: string | null;
      type: string | null;
      nation: string | null;
      grade: string | null;
      image_url: string | null;
      problems: string[];
      overridden_fields: string[];
      total: string;
    }>(
      `SELECT id, card_number, status::text AS status,
              card->>'name' AS name, card->>'type' AS type, card->>'nation' AS nation,
              card->>'grade' AS grade, card->>'image_url' AS image_url,
              problems, overridden_fields, count(*) OVER() AS total
         FROM catalog_sync_item
        WHERE run_id = $1 AND status = $2::catalog_item_status
        ORDER BY card_number NULLS LAST, created_at
        LIMIT ${ITEMS_PAGE_SIZE} OFFSET $3`,
      [runId, status, (Math.max(1, page) - 1) * ITEMS_PAGE_SIZE]
    )
  );
  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      cardNumber: row.card_number,
      status: row.status,
      name: row.name,
      type: row.type,
      nation: row.nation,
      grade: row.grade,
      imageUrl: row.image_url,
      problems: row.problems,
      overriddenFields: row.overridden_fields,
    })),
  };
}