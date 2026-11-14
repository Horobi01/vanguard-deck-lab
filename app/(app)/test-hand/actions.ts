"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { withUser } from "@/lib/db";

export type SaveTestHandState = {
  error?: string;
  success?: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HAND_SIZE = 5;
const MAIN_DECK_SIZE = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseIds(value: unknown, maxLength: number): string[] | null {
  if (!Array.isArray(value) || value.length > maxLength) return null;
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !UUID_PATTERN.test(item)) return null;
    ids.push(item);
  }
  return ids;
}

function parseDetails(value: unknown) {
  if (
    !isRecord(value) ||
    !isRecord(value.mulligan) ||
    typeof value.mulligan.kept !== "boolean"
  ) {
    return null;
  }
  const initialHand = parseIds(value.initialHand, HAND_SIZE);
  const returned = parseIds(value.mulligan.returned, HAND_SIZE);
  const drawn = parseIds(value.mulligan.drawn, HAND_SIZE);
  const draws = parseIds(value.draws, MAIN_DECK_SIZE - HAND_SIZE);
  if (!initialHand || !returned || !drawn || !draws || initialHand.length !== HAND_SIZE) {
    return null;
  }
  const kept = value.mulligan.kept;
  if (kept) {
    if (returned.length > 0 || drawn.length > 0) return null;
  } else if (returned.length === 0 || drawn.length !== returned.length) {
    return null;
  }
  return { initialHand, mulligan: { kept, returned, drawn }, draws };
}

function countCards(ids: string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

function fits(ids: string[], limits: Map<string, number>) {
  for (const [id, count] of countCards(ids)) {
    if (count > (limits.get(id) ?? 0)) return false;
  }
  return true;
}

export async function saveTestHandAction(
  deckId: string,
  versionId: string,
  input: unknown
): Promise<SaveTestHandState> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(versionId)) {
    return { error: "Deck o versione non validi." };
  }
  const details = parseDetails(input);
  if (!details) return { error: "Il Test Hand inviato non è valido." };

  const result = await withUser(user.id, async (client): Promise<SaveTestHandState> => {
    const access = await client.query(
      `SELECT 1
         FROM deck d
         JOIN deck_version v ON v.deck_id = d.id
        WHERE d.id = $1 AND v.id = $2 AND d.owner_id = $3
        FOR UPDATE OF d, v`,
      [deckId, versionId, user.id]
    );
    if (!access.rowCount) return { error: "Deck o versione non trovati." };

    const rows = await client.query<{ card_id: string; quantity: number }>(
      `SELECT card_id, quantity
         FROM deck_card
        WHERE deck_version_id = $1 AND zone = 'main'`,
      [versionId]
    );
    const quantities = new Map(rows.rows.map((row) => [row.card_id, row.quantity]));
    const total = rows.rows.reduce((sum, row) => sum + row.quantity, 0);
    if (total !== MAIN_DECK_SIZE) {
      return {
        error: `Il Main Deck di questa versione ha ${total} carte: ne servono ${MAIN_DECK_SIZE}.`,
      };
    }

    const { initialHand, mulligan, draws } = details;
    const keptCards = [...initialHand];
    for (const id of mulligan.returned) {
      const index = keptCards.indexOf(id);
      if (index === -1) return { error: "Il Test Hand inviato non è coerente." };
      keptCards.splice(index, 1);
    }
    const finalHand = [...keptCards, ...mulligan.drawn, ...draws];

    if (
      !fits(initialHand, quantities) ||
      !fits([...initialHand, ...mulligan.drawn], quantities) ||
      !fits(finalHand, quantities)
    ) {
      return { error: "Il Test Hand contiene carte non presenti nel Main Deck di questa versione." };
    }

    await client.query(
      `INSERT INTO simulation (deck_id, deck_version_id, user_id, mode, batch_size, details)
       VALUES ($1, $2, $3, 'manual', NULL, $4::jsonb)`,
      [deckId, versionId, user.id, JSON.stringify(details)]
    );
    return { success: "Test Hand salvato." };
  });

  if (result.error) return result;
  revalidatePath(`/decks/${deckId}`);
  return result;
}