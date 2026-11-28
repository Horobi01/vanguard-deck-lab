import type { RunSource, RunStatus, StoredItemStatus } from "@/lib/catalog/queries";

export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  running: "In corso",
  staged: "In anteprima",
  applied: "Applicata",
  no_changes: "Nessuna novità",
  failed: "Fallita",
  cancelled: "Annullata",
};

export const ITEM_STATUS_LABELS: Record<StoredItemStatus, string> = {
  new: "Nuove",
  existing: "Già presenti",
  invalid: "Non valide",
  review: "Da verificare",
};

export const ITEM_STATUSES: StoredItemStatus[] = ["new", "review", "invalid", "existing"];

export const SOURCE_LABELS: Record<RunSource, string> = {
  official_api: "Sito ufficiale",
  csv: "File CSV",
  json: "File JSON",
};

export function describeScope(source: RunSource, scope: Record<string, unknown>): string {
  if (source === "official_api") {
    const expansions = Array.isArray(scope.expansions) ? scope.expansions.join(", ") : "";
    return expansions ? `Espansioni ${expansions}` : "-";
  }
  return typeof scope.filename === "string" ? scope.filename : "-";
}

export function formatDuration(startIso: string, endIso: string | null): string {
  if (!endIso) return "-";
  const seconds = Math.max(0, Math.round((Date.parse(endIso) - Date.parse(startIso)) / 1000));
  if (seconds < 60) return `${seconds} s`;
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}