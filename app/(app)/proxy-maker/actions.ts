"use server";

import { requireUser } from "@/lib/session";
import { withUser } from "@/lib/db";
import { searchCardsCore } from "@/lib/card-search";
import type { RuleCard } from "@/lib/deck-rules";
import type { ProxyLine } from "./types";

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ricerca carte per il Proxy Maker: stessa query di searchDeckCards (Deck Builder),
 * ma senza richiedere il login, perche' il Proxy Maker e' accessibile anche in anonimo
 * (come il Card Database).
 */
export async function searchProxyCards(
    query: string,
    nation: string | null,
    grade: string,
    type: string,
    offset = 0,
    triggerType = ""
): Promise<RuleCard[]> {
    return searchCardsCore(query, nation, grade, type, offset, triggerType);
}

export type ProxyDeckVersionOption = {
    id: string;
    versionNumber: number;
    label: string | null;
    isActive: boolean;
};

/**
 * Elenca le versioni di un Deck per il selettore di import. Richiede il login e
 * rispetta le RLS (can_read_deck): un Deck non proprio e non condiviso non viene
 * trovato (la SELECT su "deck" restituisce zero righe).
 */
export async function listDeckVersionsForProxy(
    deckId: string
): Promise<{ error: string } | { versions: ProxyDeckVersionOption[] }> {
    const user = await requireUser();
    if (!UUID_PATTERN.test(deckId)) return { error: "Deck non valido." };

    return withUser(user.id, async (client) => {
        const deckResult = await client.query("SELECT 1 FROM deck WHERE id = $1", [deckId]);
        if (!deckResult.rowCount) {
            return { error: "Deck non trovato o non hai i permessi per accedervi." };
        }

        const versions = await client.query<{
            id: string;
            version_number: number;
            label: string | null;
            is_active: boolean;
        }>(
            `SELECT id, version_number, label, is_active
         FROM deck_version
        WHERE deck_id = $1
        ORDER BY version_number DESC`,
            [deckId]
        );

        return {
            versions: versions.rows.map((row) => ({
                id: row.id,
                versionNumber: row.version_number,
                label: row.label,
                isActive: row.is_active,
            })),
        };
    });
}

/**
 * Importa tutte le carte di una versione di Deck (Main + Ride + G Deck) come righe
 * per il Proxy Maker, con le quantita' unite per carta (una stessa carta puo' comparire
 * sia nel Main Deck sia nel Ride Deck: per la stampa conta il totale delle copie).
 * Richiede il login e rispetta le RLS (can_read_deck).
 */
export async function importDeckVersionForProxy(
    deckId: string,
    versionId: string
): Promise<
    | { error: string }
    | { lines: ProxyLine[]; deckName: string; versionNumber: number }
> {
    const user = await requireUser();
    if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(versionId)) {
        return { error: "Deck o versione non validi." };
    }

    return withUser(user.id, async (client) => {
        const deckResult = await client.query<{ name: string }>(
            "SELECT name FROM deck WHERE id = $1",
            [deckId]
        );
        const deck = deckResult.rows[0];
        if (!deck) return { error: "Deck non trovato o non hai i permessi per accedervi." };

        const versionResult = await client.query<{ version_number: number }>(
            "SELECT version_number FROM deck_version WHERE id = $1 AND deck_id = $2",
            [versionId, deckId]
        );
        const version = versionResult.rows[0];
        if (!version) return { error: "Versione non trovata." };

        const cardsResult = await client.query<{
            id: string;
            name: string;
            card_number: string;
            type: string | null;
            nation: string | null;
            grade: string | null;
            trigger_type: string | null;
            image_url: string | null;
            is_perfect_guard: boolean;
            races: string[];
            quantity: number;
        }>(
            `SELECT c.id, c.name, COALESCE(c.card_number, c.set_code || '-' || c.number) AS card_number,
              c.type, c.nation, c.grade, c.trigger_type, c.image_url,
              COALESCE(c.effect LIKE '%[CONT]:Sentinel%', false) AS is_perfect_guard,
              COALESCE(
                (SELECT array_agg(cr.race ORDER BY cr.ord)
                   FROM card_race cr WHERE cr.card_id = c.id),
                '{}'
              ) AS races,
              dc.quantity
         FROM deck_card dc
         JOIN card c ON c.id = dc.card_id
        WHERE dc.deck_version_id = $1
        ORDER BY CASE dc.zone WHEN 'ride' THEN 0 WHEN 'g' THEN 1 ELSE 2 END,
                 CASE dc.ride_slot
                   WHEN 'grade0' THEN 0 WHEN 'grade1' THEN 1
                   WHEN 'grade2' THEN 2 WHEN 'grade3' THEN 3 WHEN 'crest' THEN 4
                   ELSE 5
                 END,
                 c.grade NULLS LAST, c.name`,
            [versionId]
        );

        // Una stessa carta puo' apparire sia come Ride Deck sia come copia nel Main Deck:
        // per la stampa si uniscono in un'unica riga con la quantita' totale.
        const linesByCardId = new Map<string, ProxyLine>();
        for (const row of cardsResult.rows) {
            const existing = linesByCardId.get(row.id);
            if (existing) {
                existing.quantity += row.quantity;
                continue;
            }
            linesByCardId.set(row.id, {
                card: {
                    id: row.id,
                    name: row.name,
                    cardNumber: row.card_number,
                    type: row.type,
                    nation: row.nation,
                    grade: row.grade,
                    races: row.races,
                    triggerType: row.trigger_type,
                    imageUrl: row.image_url,
                    isPerfectGuard: row.is_perfect_guard,
                },
                quantity: row.quantity,
            });
        }

        return {
            lines: [...linesByCardId.values()],
            deckName: deck.name,
            versionNumber: version.version_number,
        };
    });
}