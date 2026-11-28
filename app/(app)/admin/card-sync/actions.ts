"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { applyRun, cancelRun, parseExpansionIds, type SetInput } from "@/lib/catalog/apply";
import { catalogErrorMessage, CatalogError } from "@/lib/catalog/errors";
import { isUuid } from "@/lib/catalog/queries";
import { runCatalogSync } from "@/lib/catalog/runner";
import { requireAdmin } from "@/lib/session";

export type SyncActionState = { error?: string };

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export async function startApiSyncAction(
  _previousState: SyncActionState,
  formData: FormData
): Promise<SyncActionState> {
  void _previousState;
  const admin = await requireAdmin();

  let runId: string;
  try {
    const raw = formData.get("expansions");
    const expansionIds = parseExpansionIds(typeof raw === "string" ? raw : "");
    ({ runId } = await runCatalogSync(admin.id, { source: "official_api", expansionIds }));
  } catch (error) {
    return { error: catalogErrorMessage(error) };
  }

  revalidatePath("/admin/card-sync");
  redirect(`/admin/card-sync/${runId}`);
}

export async function startFileSyncAction(
  _previousState: SyncActionState,
  formData: FormData
): Promise<SyncActionState> {
  void _previousState;
  const admin = await requireAdmin();

  let runId: string;
  try {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new CatalogError("Seleziona un file CSV o JSON.");
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new CatalogError("Il file supera il limite di 25 MB.");
    }
    const name = file.name.toLowerCase();
    const source = name.endsWith(".csv") ? "csv" : name.endsWith(".json") ? "json" : null;
    if (!source) throw new CatalogError("Il file deve avere estensione .csv o .json.");

    ({ runId } = await runCatalogSync(admin.id, {
      source,
      filename: file.name.slice(0, 200),
      text: await file.text(),
    }));
  } catch (error) {
    return { error: catalogErrorMessage(error) };
  }

  revalidatePath("/admin/card-sync");
  redirect(`/admin/card-sync/${runId}`);
}

export async function applyRunAction(
  runId: string,
  _previousState: SyncActionState,
  formData: FormData
): Promise<SyncActionState> {
  void _previousState;
  const admin = await requireAdmin();
  if (!isUuid(runId)) return { error: "Sincronizzazione non valida." };

  const inputs = new Map<string, SetInput>();
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    const match = key.match(/^(name|date)::(.+)$/);
    if (!match) continue;
    const input = inputs.get(match[2]) ?? { code: match[2], name: "", date: "" };
    input[match[1] as "name" | "date"] = value;
    inputs.set(match[2], input);
  }

  try {
    await applyRun(admin.id, runId, [...inputs.values()], formData.get("acceptIncomplete") === "on");
  } catch (error) {
    return { error: catalogErrorMessage(error) };
  }

  revalidatePath("/admin/card-sync");
  redirect(`/admin/card-sync/${runId}`);
}

export async function cancelRunAction(
  runId: string,
  _previousState: SyncActionState,
  _formData: FormData
): Promise<SyncActionState> {
  void _previousState;
  void _formData;
  const admin = await requireAdmin();
  if (!isUuid(runId)) return { error: "Sincronizzazione non valida." };

  try {
    await cancelRun(admin.id, runId);
  } catch (error) {
    return { error: catalogErrorMessage(error) };
  }

  revalidatePath("/admin/card-sync");
  redirect("/admin/card-sync");
}