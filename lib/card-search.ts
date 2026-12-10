import { withoutUser } from "@/lib/db";
import type { RuleCard } from "@/lib/deck-rules";

export type CardSearchRow = {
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
};

export const CARD_SEARCH_PAGE_SIZE = 48;
export const CARD_SEARCH_TRIGGER_FILTERS = ["critical", "draw", "front", "heal", "over"];

export function toRuleCard(row: CardSearchRow): RuleCard {
    return {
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
    };
}

/**
 * Nucleo di ricerca carte condiviso tra decks/actions.ts (searchDeckCards, con login
 * obbligatorio tramite requireUser() nel chiamante) e proxy-maker/actions.ts
 * (searchProxyCards, senza login). Nessun file "use server": non diventa un'azione
 * server a se stante, resta una funzione interna che ciascun modulo chiamante espone
 * con le proprie regole di autenticazione. Query identica a quella storica di
 * searchDeckCards, nessuna modifica di comportamento.
 */
export async function searchCardsCore(
    query: string,
    nation: string | null,
    grade: string,
    type: string,
    offset = 0,
    triggerType = ""
): Promise<RuleCard[]> {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 50_000) {
        throw new Error("Posizione di ricerca non valida.");
    }
    if (triggerType !== "" && !CARD_SEARCH_TRIGGER_FILTERS.includes(triggerType)) {
        throw new Error("Tipo di trigger non valido.");
    }
    const search = query.trim().slice(0, 100);
    const searchPattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;

    return withoutUser(async (client) => {
        const result = await client.query<CardSearchRow>(
            `SELECT c.id, c.name, COALESCE(c.card_number, c.set_code || '-' || c.number) AS card_number,
              c.type, c.nation, c.grade, c.trigger_type, c.image_url,
              COALESCE(c.effect LIKE '%[CONT]:Sentinel%', false) AS is_perfect_guard,
              COALESCE(
                (SELECT array_agg(cr.race ORDER BY cr.ord)
                   FROM card_race cr WHERE cr.card_id = c.id),
                '{}'
              ) AS races
         FROM card c
        LEFT JOIN card_set cs ON cs.code = c.set_code
        WHERE ($1 = '' OR c.name ILIKE $2 OR c.card_number ILIKE $2
               OR (c.card_number IS NULL AND (c.set_code || '-' || c.number) ILIKE $2))
          AND ($3::text IS NULL OR c.nation IS NULL OR c.nation = $3)
          AND ($4 = '' OR regexp_replace(COALESCE(c.grade, ''), '[^0-9]', '', 'g') = $4)
          AND (
            $5 = ''
            OR (
              $5 = '__g_unit__'
              AND c.type = 'G Unit'
            )
            OR ($5 <> '__g_unit__' AND c.type = $5)
          )
          AND (
            $7::text = ''
            OR lower(trim(regexp_replace(COALESCE(c.trigger_type, ''), ' *trigger *$', '', 'i'))) = $7::text
          )
        ORDER BY
          CASE
            WHEN cs.code IN ('PR', 'D-PR')
              OR cs.code LIKE 'BSF%'
              OR cs.code LIKE 'BCS%'
              OR cs.code LIKE 'BRO%'
              OR cs.code LIKE 'BWC%'
              OR cs.code LIKE 'BSL%'
              OR cs.code LIKE 'BSFo%'
            THEN 1
            ELSE 0
          END ASC,
          cs.release_date DESC NULLS LAST,
          cs.code ASC,
          c.card_number ASC,
          c.id ASC
        LIMIT ${CARD_SEARCH_PAGE_SIZE}
       OFFSET $6`,
            [search, searchPattern, nation, grade, type, offset, triggerType]
        );
        return result.rows.map(toRuleCard);
    });
}