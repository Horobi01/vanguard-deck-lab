"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireUser } from "@/lib/session";
import { validateDeck, type Restriction, type RideSlot, type RuleCard } from "@/lib/deck-rules";
import { summarize, type MatchRecord, type MatchSummary } from "@/lib/matchup-stats";
import { withUser, withoutUser } from "@/lib/db";

export type DeckActionState = {
  error?: string;
  success?: string;
  deckId?: string;
  versionId?: string;
  savedAt?: number;
};

export type MatchupPerformanceRow = {
  matchupId: string;
  name: string;
  from: MatchSummary;
  to: MatchSummary;
};

// Le performance dei match sono visibili solo al proprietario del deck (match e matchup
// non vengono mai condivisi). Per gli altri utenti si restituisce solo il flag "restricted".
export type VersionPerformance =
  | { restricted: true }
  | {
      restricted: false;
      from: MatchSummary;
      to: MatchSummary;
      matchups: MatchupPerformanceRow[];
    };

export type VersionComparisonState = {
  error?: string;
  comparison?: {
    fromVersion: number;
    toVersion: number;
    changes: {
      key: string;
      zone: "main" | "ride" | "g";
      rideSlot: string | null;
      fromName: string | null;
      toName: string | null;
      fromQuantity: number;
      toQuantity: number;
    }[];
    totals: {
      mainFrom: number;
      mainTo: number;
      rideFrom: number;
      rideTo: number;
      gFrom: number;
      gTo: number;
      gradeFrom: Record<string, number>;
      gradeTo: Record<string, number>;
      triggersFrom: Record<string, number>;
      triggersTo: Record<string, number>;
    };
    performance: VersionPerformance;
  };
};

type CardRow = {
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

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RIDE_SLOTS: RideSlot[] = ["grade0", "grade1", "grade2", "grade3", "crest"];
const DECK_CARD_PAGE_SIZE = 48;
const TRIGGER_FILTERS = ["critical", "draw", "front", "heal", "over"];

function formString(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function toRuleCard(row: CardRow): RuleCard {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseComposition(value: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (
    !isRecord(parsed) ||
    !Array.isArray(parsed.main) ||
    !Array.isArray(parsed.ride) ||
    ("gDeck" in parsed && !Array.isArray(parsed.gDeck))
  ) {
    return null;
  }
  const gDeckEntries = Array.isArray(parsed.gDeck) ? parsed.gDeck : [];

  const parseCardLines = (entries: unknown[]) => {
    const cards = new Map<string, number>();
    for (const entry of entries) {
      if (
        !isRecord(entry) ||
        typeof entry.cardId !== "string" ||
        !UUID_PATTERN.test(entry.cardId) ||
        !Number.isInteger(entry.quantity) ||
        Number(entry.quantity) < 1 ||
        Number(entry.quantity) > 50
      ) {
        return null;
      }
      cards.set(
        entry.cardId,
        (cards.get(entry.cardId) ?? 0) + Number(entry.quantity)
      );
      if ((cards.get(entry.cardId) ?? 0) > 50) return null;
    }
    return cards;
  };
  const mainByCard = parseCardLines(parsed.main);
  const gByCard = parseCardLines(gDeckEntries);
  if (!mainByCard || !gByCard) return null;

  const rideBySlot = new Map<RideSlot, string>();
  for (const entry of parsed.ride) {
    if (
      !isRecord(entry) ||
      typeof entry.cardId !== "string" ||
      !UUID_PATTERN.test(entry.cardId) ||
      typeof entry.slot !== "string" ||
      !RIDE_SLOTS.includes(entry.slot as RideSlot) ||
      rideBySlot.has(entry.slot as RideSlot)
    ) {
      return null;
    }
    rideBySlot.set(entry.slot as RideSlot, entry.cardId);
  }

  if (mainByCard.size > 200 || gByCard.size > 200 || rideBySlot.size > RIDE_SLOTS.length) {
    return null;
  }
  return { mainByCard, gByCard, rideBySlot };
}

async function loadCards(client: PoolClient, ids: string[]) {
  if (!ids.length) return new Map<string, RuleCard>();
  const result = await client.query<CardRow>(
    `SELECT c.id, c.name, COALESCE(c.card_number, c.set_code || '-' || c.number) AS card_number,
            c.type, c.nation, c.grade, c.trigger_type, c.image_url,
            COALESCE(c.effect LIKE '%[CONT]:Sentinel%', false) AS is_perfect_guard,
            COALESCE(
              (SELECT array_agg(cr.race ORDER BY cr.ord)
                 FROM card_race cr WHERE cr.card_id = c.id),
              '{}'
            ) AS races
       FROM card c
      WHERE c.id = ANY($1::uuid[])`,
    [ids]
  );
  return new Map(result.rows.map((row) => [row.id, toRuleCard(row)]));
}

async function loadRestrictions(client: PoolClient): Promise<Restriction[]> {
  const result = await client.query<{
    id: string;
    kind: Restriction["kind"];
    max_copies: number | null;
    notes: string | null;
    member_no: number;
    card_id: string;
  }>(
    `SELECT r.id, r.kind::text AS kind, r.max_copies, r.notes,
            m.member_no, m.card_id
       FROM card_restriction r
       JOIN card_restriction_member m ON m.restriction_id = r.id
      WHERE r.effective_from IS NULL OR r.effective_from <= CURRENT_DATE
      ORDER BY r.id, m.member_no, m.card_id`
  );
  const restrictions = new Map<string, Restriction>();
  for (const row of result.rows) {
    const restriction = restrictions.get(row.id) ?? {
      id: row.id,
      kind: row.kind,
      maxCopies: row.max_copies,
      notes: row.notes,
      members: [],
    };
    restriction.members.push({ memberNo: row.member_no, cardId: row.card_id });
    restrictions.set(row.id, restriction);
  }
  return [...restrictions.values()];
}

async function insertCompositionRows(
  client: PoolClient,
  deckId: string,
  versionId: string,
  composition: NonNullable<ReturnType<typeof parseComposition>>
) {
  const rows = [
    ...[...composition.mainByCard.entries()].map(([cardId, quantity]) => ({
      cardId,
      zone: "main",
      rideSlot: null,
      quantity,
    })),
    ...[...composition.gByCard.entries()].map(([cardId, quantity]) => ({
      cardId,
      zone: "g",
      rideSlot: null,
      quantity,
    })),
    ...[...composition.rideBySlot.entries()].map(([rideSlot, cardId]) => ({
      cardId,
      zone: "ride",
      rideSlot,
      quantity: 1,
    })),
  ];
  if (!rows.length) return;

  const values: unknown[] = [];
  const placeholders = rows.map((row, index) => {
    const offset = index * 6;
    values.push(row.cardId, deckId, versionId, row.zone, row.rideSlot, row.quantity);
    return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}::deck_zone, $${offset + 5}::ride_slot, $${offset + 6})`;
  });
  await client.query(
    `INSERT INTO deck_card (card_id, deck_id, deck_version_id, zone, ride_slot, quantity)
     VALUES ${placeholders.join(", ")}`,
    values
  );
}

function postgresCode(error: unknown): string | null {
  return typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string"
    ? error.code
    : null;
}

export async function searchDeckCards(
  query: string,
  nation: string | null,
  grade: string,
  type: string,
  offset = 0,
  triggerType = ""
): Promise<RuleCard[]> {
  await requireUser();
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 50_000) {
    throw new Error("Posizione di ricerca non valida.");
  }
  if (triggerType !== "" && !TRIGGER_FILTERS.includes(triggerType)) {
    throw new Error("Tipo di trigger non valido.");
  }
  const search = query.trim().slice(0, 100);
  const searchPattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;

  return withoutUser(async (client) => {
    const result = await client.query<CardRow>(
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
        LIMIT ${DECK_CARD_PAGE_SIZE}
       OFFSET $6`,
      [search, searchPattern, nation, grade, type, offset, triggerType]
    );
    return result.rows.map(toRuleCard);
  });
}

export async function createDeckAction(
  _previousState: DeckActionState,
  formData: FormData
): Promise<DeckActionState> {
  const user = await requireUser();
  const name = formString(formData, "name").slice(0, 100);
  const description = formString(formData, "description").slice(0, 2000);
  const nation = formString(formData, "nation") || null;
  const archetype = formString(formData, "archetype").slice(0, 120);

  if (!name) return { error: "Inserisci il nome del Deck." };

  const result = await withUser(user.id, async (client) => {
    const identity = await client.query<{ matches: boolean }>(
      "SELECT app_user_id() = $1 AS matches",
      [user.id]
    );
    if (!identity.rows[0]?.matches) {
      return { error: "La sessione utente non coincide con il contesto di sicurezza del database." };
    }
    const profile = await client.query<{ user_id: string }>(
      "SELECT user_id FROM user_profile WHERE user_id = $1 AND user_id = app_user_id()",
      [user.id]
    );
    const ownerId = profile.rows[0]?.user_id;
    if (!ownerId) {
      return { error: "Il profilo utente non è configurato nel database: impossibile creare il Deck." };
    }

    if (nation) {
      const validNation = await client.query(
        "SELECT 1 FROM nation WHERE name = $1",
        [nation]
      );
      if (!validNation.rowCount) return { error: "La Nation selezionata non è valida." };
    }

    await client.query("SAVEPOINT create_deck_insert");
    const id = randomUUID();
    try {
      await client.query(
        `INSERT INTO deck (id, owner_id, name, description, nation, format, archetype)
         VALUES ($1, $2, $3, $4, $5, 'Standard', $6)`,
        [id, ownerId, name, description || null, nation, archetype || null]
      );
    } catch (error) {
      await client.query("ROLLBACK TO SAVEPOINT create_deck_insert");
      if (postgresCode(error) !== "42501") throw error;

      const diagnostics = await client.query<{
        database_role: string;
        configured_user_matches: boolean;
        owner_matches_context: boolean;
        owner_matches_session: boolean;
        profile_exists: boolean;
        row_security: string;
        insert_policies: string | null;
      }>(
        `SELECT current_user AS database_role,
                app_user_id() = $1 AS configured_user_matches,
                $2::text = app_user_id() AS owner_matches_context,
                $2::text = $1::text AS owner_matches_session,
                EXISTS (SELECT 1 FROM user_profile WHERE user_id = app_user_id()) AS profile_exists,
                current_setting('row_security') AS row_security,
                (
                  SELECT string_agg(
                    policyname || ' [' || roles::text || '] WITH CHECK ' || COALESCE(with_check, '<none>'),
                    '; ' ORDER BY policyname
                  )
                    FROM pg_policies
                   WHERE schemaname = current_schema()
                     AND tablename = 'deck'
                     AND cmd IN ('INSERT', 'ALL')
                ) AS insert_policies`,
        [user.id, ownerId]
      );
      const detail = diagnostics.rows[0];
      console.error("Deck INSERT rejected by RLS", {
        databaseRole: detail.database_role,
        configuredUserMatches: detail.configured_user_matches,
        ownerMatchesContext: detail.owner_matches_context,
        ownerMatchesSession: detail.owner_matches_session,
        profileExists: detail.profile_exists,
        rowSecurity: detail.row_security,
        insertPolicies: detail.insert_policies,
      });
      return {
        error: `RLS ha rifiutato il Deck (ruolo DB: ${detail.database_role}; contesto/sessione: ${detail.configured_user_matches ? "coerenti" : "diversi"}; owner_id/contesto: ${detail.owner_matches_context ? "coerenti" : "diversi"}; owner_id/sessione: ${detail.owner_matches_session ? "coerenti" : "diversi"}; profilo presente: ${detail.profile_exists ? "sì" : "no"}; policy INSERT: ${detail.insert_policies ?? "assente"}).`,
      };
    }
    await client.query(
      `INSERT INTO deck_version (deck_id, version_number, label, is_active, created_by_id)
       VALUES ($1, 1, 'Versione 1', true, app_user_id())`,
      [id]
    );
    return { deckId: id };
  });

  if ("error" in result) return result;
  revalidatePath("/decks");
  return { success: "Deck creato.", deckId: result.deckId };
}

export async function saveDeckAction(
  deckId: string,
  versionId: string,
  _previousState: DeckActionState,
  formData: FormData
): Promise<DeckActionState> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(versionId)) {
    return { error: "Deck o versione non validi." };
  }

  const composition = parseComposition(formString(formData, "composition"));
  if (!composition) return { error: "La composizione inviata non è valida." };

  const name = formString(formData, "name").slice(0, 100);
  if (!name) return { error: "Il nome del Deck è obbligatorio." };

  try {
    const validationStatus = await withUser(user.id, async (client) => {
      const access = await client.query<{
        owner_id: string;
        nation: string | null;
      }>(
        `SELECT d.owner_id, d.nation
           FROM deck d
           JOIN deck_version v ON v.deck_id = d.id
          WHERE d.id = $1 AND v.id = $2 AND can_edit_deck(d.id)
          FOR UPDATE OF d, v`,
        [deckId, versionId]
      );
      const deck = access.rows[0];
      if (!deck) return { error: "Non hai i permessi per modificare questo Deck." } as const;

      if (deck.owner_id === user.id) {
        const history = await client.query<{ used: boolean }>(
          `SELECT (
             EXISTS (SELECT 1 FROM match WHERE deck_version_id = $1)
             OR EXISTS (SELECT 1 FROM simulation WHERE deck_version_id = $1)
           ) AS used`,
          [versionId]
        );
        if (history.rows[0]?.used) {
          return {
            error: "Questa versione è già usata nello storico. Crea una nuova versione per modificarla.",
          } as const;
        }
      }

      const ids = [...new Set([
        ...composition.mainByCard.keys(),
        ...composition.gByCard.keys(),
        ...composition.rideBySlot.values(),
      ])];
      const cards = await loadCards(client, ids);
      if (cards.size !== ids.length) {
        return { error: "Una o più carte non esistono più nel database." } as const;
      }

      if (deck.owner_id === user.id) {
        const description = formString(formData, "description").slice(0, 2000);
        const archetype = formString(formData, "archetype").slice(0, 120);
        const nation = formString(formData, "nation") || null;
        const coverImageUrl = formString(formData, "coverImageUrl").slice(0, 2048);
        if (coverImageUrl) {
          let parsedUrl: URL;
          try {
            parsedUrl = new URL(coverImageUrl);
          } catch {
            return { error: "L'URL della copertina non è valida." } as const;
          }
          if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
            return { error: "L'URL della copertina deve iniziare con http:// o https://." } as const;
          }
        }
        if (nation) {
          const validNation = await client.query(
            "SELECT 1 FROM nation WHERE name = $1",
            [nation]
          );
          if (!validNation.rowCount) {
            return { error: "La Nation selezionata non è valida." } as const;
          }
        }
        await client.query(
          `UPDATE deck
              SET name = $1, description = $2, nation = $3, archetype = $4,
                  cover_image_url = $5
            WHERE id = $6 AND owner_id = $7`,
          [name, description || null, nation, archetype || null, coverImageUrl || null, deckId, user.id]
        );
      }

      const restrictions = await loadRestrictions(client);
      const main = [...composition.mainByCard.entries()].map(([cardId, quantity]) => ({
        card: cards.get(cardId)!,
        quantity,
      }));
      const gDeck = [...composition.gByCard.entries()].map(([cardId, quantity]) => ({
        card: cards.get(cardId)!,
        quantity,
      }));
      const ride = Object.fromEntries(
        [...composition.rideBySlot.entries()].map(([slot, cardId]) => [slot, cards.get(cardId)!])
      );
      const validation = validateDeck({
        nation: deck.owner_id === user.id
          ? formString(formData, "nation") || null
          : deck.nation,
        main,
        gDeck,
        ride,
        restrictions,
      });

      let targetVersionId = versionId;
      if (deck.owner_id === user.id) {
        await client.query("DELETE FROM deck_card WHERE deck_version_id = $1", [versionId]);
      } else {
        const latest = await client.query<{ version_number: number }>(
          "SELECT max(version_number)::int AS version_number FROM deck_version WHERE deck_id = $1",
          [deckId]
        );
        const nextNumber = (latest.rows[0]?.version_number ?? 0) + 1;
        await client.query(
          "UPDATE deck_version SET is_active = false WHERE deck_id = $1 AND is_active",
          [deckId]
        );
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO deck_version
             (deck_id, version_number, label, revision_notes, is_active, derived_from_version_id, created_by_id)
           VALUES ($1, $2, $3, 'Versione salvata da un Deck condiviso', true, $4, $5)
           RETURNING id`,
          [deckId, nextNumber, `Versione ${nextNumber}`, versionId, user.id]
        );
        targetVersionId = inserted.rows[0].id;
      }
      await insertCompositionRows(client, deckId, targetVersionId, composition);
      return {
        status: validation.status,
        ...(targetVersionId !== versionId ? { versionId: targetVersionId } : {}),
      } as const;
    });

    if ("error" in validationStatus) return { error: validationStatus.error };
    revalidatePath("/decks");
    revalidatePath(`/decks/${deckId}`);
    const description =
      validationStatus.status === "valid"
        ? "Deck salvato e valido."
        : validationStatus.status === "warning"
          ? "Deck salvato: restano alcuni requisiti da completare."
          : "Deck salvato come bozza: sono presenti violazioni da correggere.";
    return {
      success: description,
      savedAt: Date.now(),
      versionId: validationStatus.versionId,
    };
  } catch (error) {
    if (postgresCode(error) === "23001") {
      return {
        error: "Questa versione ha match registrati e non può essere modificata. Crea una nuova versione.",
      };
    }
    throw error;
  }
}

export async function createDeckVersionAction(
  deckId: string,
  sourceVersionId: string | null,
  _previousState: DeckActionState,
  formData: FormData
): Promise<DeckActionState> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || (sourceVersionId && !UUID_PATTERN.test(sourceVersionId))) {
    return { error: "Deck o versione sorgente non validi." };
  }
  const hasSubmittedComposition = formData.has("composition");
  const submittedComposition = hasSubmittedComposition
    ? parseComposition(formString(formData, "composition"))
    : null;
  if (hasSubmittedComposition && !submittedComposition) {
    return { error: "La composizione inviata non è valida." };
  }
  const revisionNotes = formString(formData, "revisionNotes").slice(0, 2000);

  const version = await withUser(user.id, async (client) => {
    const deck = await client.query<{ id: string }>(
      "SELECT id FROM deck WHERE id = $1 AND can_edit_deck(id) FOR UPDATE",
      [deckId]
    );
    if (!deck.rowCount) return null;

    const source: string | null = sourceVersionId;
    let nextNumber = 1;
    if (source) {
      const sourceResult = await client.query<{ version_number: number }>(
        "SELECT version_number FROM deck_version WHERE id = $1 AND deck_id = $2 FOR UPDATE",
        [source, deckId]
      );
      if (!sourceResult.rowCount) return null;
      nextNumber = sourceResult.rows[0].version_number + 1;
    } else {
      const latest = await client.query<{ version_number: number | null }>(
        "SELECT max(version_number) AS version_number FROM deck_version WHERE deck_id = $1",
        [deckId]
      );
      nextNumber = (latest.rows[0]?.version_number ?? 0) + 1;
    }

    if (submittedComposition) {
      const ids = [...new Set([
        ...submittedComposition.mainByCard.keys(),
        ...submittedComposition.gByCard.keys(),
        ...submittedComposition.rideBySlot.values(),
      ])];
      const cards = await loadCards(client, ids);
      if (cards.size !== ids.length) return null;
    }

    await client.query(
      "UPDATE deck_version SET is_active = false WHERE deck_id = $1 AND is_active",
      [deckId]
    );
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO deck_version
         (deck_id, version_number, label, revision_notes, is_active, derived_from_version_id, created_by_id)
       VALUES ($1, $2, $3, $4, true, $5, $6)
       RETURNING id`,
      [deckId, nextNumber, `Versione ${nextNumber}`, revisionNotes || null, source, user.id]
    );
    const newVersionId = inserted.rows[0].id;
    if (submittedComposition) {
      await insertCompositionRows(client, deckId, newVersionId, submittedComposition);
    } else if (source) {
      await client.query(
        `INSERT INTO deck_card (deck_id, deck_version_id, card_id, zone, ride_slot, quantity)
         SELECT deck_id, $1, card_id, zone, ride_slot, quantity
           FROM deck_card
          WHERE deck_version_id = $2`,
        [newVersionId, source]
      );
    }
    return newVersionId;
  });

  if (!version) return { error: "Deck non trovato o non hai i permessi per creare versioni." };
  revalidatePath("/decks");
  revalidatePath(`/decks/${deckId}`);
  return { success: "Nuova versione creata.", versionId: version };
}

export async function activateDeckVersionAction(
  deckId: string,
  versionId: string
): Promise<void> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(versionId)) {
    throw new Error("Deck o versione non validi.");
  }
  const updated = await withUser(user.id, async (client) => {
    const access = await client.query(
      "SELECT 1 FROM deck WHERE id = $1 AND can_edit_deck(id) FOR UPDATE",
      [deckId]
    );
    if (!access.rowCount) return false;
    const version = await client.query(
      "SELECT 1 FROM deck_version WHERE id = $1 AND deck_id = $2",
      [versionId, deckId]
    );
    if (!version.rowCount) return false;
    await client.query(
      "UPDATE deck_version SET is_active = false WHERE deck_id = $1 AND is_active",
      [deckId]
    );
    await client.query(
      "UPDATE deck_version SET is_active = true WHERE id = $1 AND deck_id = $2",
      [versionId, deckId]
    );
    return true;
  });
  if (!updated) throw new Error("Versione non trovata o permesso di modifica mancante.");
  revalidatePath("/decks");
  revalidatePath(`/decks/${deckId}`);
}

export async function toggleDeckFavoriteAction(deckId: string): Promise<void> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId)) throw new Error("Deck non valido.");
  const updated = await withUser(user.id, (client) =>
    client.query(
      "UPDATE deck SET is_favorite = NOT is_favorite WHERE id = $1 AND owner_id = $2",
      [deckId, user.id]
    )
  );
  if (!updated.rowCount) throw new Error("Deck non trovato o non di tua proprietà.");
  revalidatePath("/decks");
}

export async function deleteDeckAction(
  deckId: string,
  _previousState: DeckActionState
): Promise<DeckActionState> {
  void _previousState;
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId)) return { error: "Deck non valido." };

  try {
    const deleted = await withUser(user.id, async (client) => {
      const deck = await client.query<{ id: string }>(
        "SELECT id FROM deck WHERE id = $1 AND owner_id = $2 FOR UPDATE",
        [deckId, user.id]
      );
      if (!deck.rowCount) return { error: "Deck non trovato o non di tua proprietà." };

      const history = await client.query<{ used: boolean }>(
        `SELECT (
           EXISTS (
             SELECT 1
               FROM match m
               JOIN deck_version v ON v.id = m.deck_version_id
              WHERE v.deck_id = $1
           )
           OR EXISTS (
             SELECT 1
               FROM simulation s
               JOIN deck_version v ON v.id = s.deck_version_id
              WHERE v.deck_id = $1
           )
         ) AS used`,
        [deckId]
      );
      if (history.rows[0]?.used) {
        return {
          error: "Questo Deck ha match o simulazioni associati e non può essere eliminato.",
        };
      }

      await client.query("DELETE FROM deck WHERE id = $1 AND owner_id = $2", [
        deckId,
        user.id,
      ]);
      return { deleted: true as const };
    });

    if ("error" in deleted) return deleted;
    revalidatePath("/decks");
    revalidatePath(`/decks/${deckId}`);
    return { success: "Deck eliminato." };
  } catch (error) {
    if (postgresCode(error) === "23503") {
      return {
        error: "Il Deck è collegato ad altri dati e non può essere eliminato.",
      };
    }
    throw error;
  }
}

export async function compareDeckVersionsAction(
  deckId: string,
  _previousState: VersionComparisonState,
  formData: FormData
): Promise<VersionComparisonState> {
  const user = await requireUser();
  const fromVersionId = formString(formData, "fromVersionId");
  const toVersionId = formString(formData, "toVersionId");
  if (
    !UUID_PATTERN.test(deckId) ||
    !UUID_PATTERN.test(fromVersionId) ||
    !UUID_PATTERN.test(toVersionId) ||
    fromVersionId === toVersionId
  ) {
    return { error: "Seleziona due versioni diverse." };
  }

  return withUser(user.id, async (client) => {
    const versions = await client.query<{ id: string; version_number: number }>(
      `SELECT id, version_number
         FROM deck_version
        WHERE deck_id = $1 AND id = ANY($2::uuid[])`,
      [deckId, [fromVersionId, toVersionId]]
    );
    if (versions.rowCount !== 2) {
      return { error: "Non puoi confrontare queste versioni." };
    }

    const numbers = new Map(versions.rows.map((version) => [version.id, version.version_number]));
    const rows = await client.query<{
      deck_version_id: string;
      card_id: string;
      name: string;
      zone: "main" | "ride" | "g";
      ride_slot: string | null;
      quantity: number;
      grade: string | null;
      type: string | null;
      trigger_type: string | null;
    }>(
      `SELECT dc.deck_version_id, c.id AS card_id, c.name, dc.zone::text AS zone,
              dc.ride_slot::text AS ride_slot, dc.quantity, c.grade, c.type, c.trigger_type
         FROM deck_card dc
         JOIN card c ON c.id = dc.card_id
        WHERE dc.deck_id = $1 AND dc.deck_version_id = ANY($2::uuid[])
        ORDER BY dc.zone, dc.ride_slot NULLS FIRST, c.grade, c.name`,
      [deckId, [fromVersionId, toVersionId]]
    );

    const before = new Map<string, (typeof rows.rows)[number]>();
    const after = new Map<string, (typeof rows.rows)[number]>();
    const totals = {
      mainFrom: 0,
      mainTo: 0,
      rideFrom: 0,
      rideTo: 0,
      gFrom: 0,
      gTo: 0,
      gradeFrom: {} as Record<string, number>,
      gradeTo: {} as Record<string, number>,
      triggersFrom: {} as Record<string, number>,
      triggersTo: {} as Record<string, number>,
    };
    for (const row of rows.rows) {
      const isBefore = row.deck_version_id === fromVersionId;
      const key =
        row.zone === "ride"
          ? `ride:${row.ride_slot}`
          : `${row.zone}:${row.card_id}`;
      (isBefore ? before : after).set(key, row);
      if (row.zone === "main" && (row.trigger_type || row.type === "Trigger Order")) {
        const triggerLabel =
          row.trigger_type?.replace(/\s*trigger\s*$/i, "").trim() || "Non classificato";
        const triggerTotals = isBefore ? totals.triggersFrom : totals.triggersTo;
        triggerTotals[triggerLabel] = (triggerTotals[triggerLabel] ?? 0) + row.quantity;
      }
      if (row.zone === "ride") {
        if (isBefore) totals.rideFrom += 1;
        else totals.rideTo += 1;
      } else if (row.zone === "g") {
        if (isBefore) totals.gFrom += row.quantity;
        else totals.gTo += row.quantity;
      } else {
        if (isBefore) {
          totals.mainFrom += row.quantity;
          if (row.grade) {
            totals.gradeFrom[row.grade] =
              (totals.gradeFrom[row.grade] ?? 0) + row.quantity;
          }
        } else {
          totals.mainTo += row.quantity;
          if (row.grade) {
            totals.gradeTo[row.grade] =
              (totals.gradeTo[row.grade] ?? 0) + row.quantity;
          }
        }
      }
    }

    const keys = new Set([...before.keys(), ...after.keys()]);
    const changes = [...keys]
      .map((key) => {
        const from = before.get(key);
        const to = after.get(key);
        if (
          from &&
          to &&
          from.card_id === to.card_id &&
          from.quantity === to.quantity
        ) {
          return null;
        }
        return {
          key,
          zone: (from ?? to)!.zone,
          rideSlot: (from ?? to)!.ride_slot,
          fromName: from?.name ?? null,
          toName: to?.name ?? null,
          fromQuantity: from?.quantity ?? 0,
          toQuantity: to?.quantity ?? 0,
        };
      })
      .filter((change): change is NonNullable<typeof change> => change !== null);

    // Performance dei match: solo per il proprietario (match e matchup non sono mai condivisi).
    // Ogni versione usa esclusivamente i match con il proprio deck_version_id.
    const ownership = await client.query<{ is_owner: boolean }>(
      "SELECT owner_id = $2 AS is_owner FROM deck WHERE id = $1",
      [deckId, user.id]
    );
    let performance: VersionPerformance = { restricted: true };
    if (ownership.rows[0]?.is_owner === true) {
      const matchRows = await client.query<{
        id: string;
        deck_version_id: string;
        matchup_id: string;
        played_at: Date;
        dice_result: "won" | "lost";
        turn_order: "first" | "second";
        result: "won" | "lost";
        opponent_name: string | null;
        event_name: string | null;
      }>(
        `SELECT m.id, m.deck_version_id, m.matchup_id, m.played_at,
                m.dice_result::text AS dice_result, m.turn_order::text AS turn_order,
                m.result::text AS result, m.opponent_name, m.event_name
           FROM match m
          WHERE m.deck_id = $1 AND m.deck_version_id = ANY($2::uuid[])`,
        [deckId, [fromVersionId, toVersionId]]
      );

      const fromMatches: MatchRecord[] = [];
      const toMatches: MatchRecord[] = [];
      for (const row of matchRows.rows) {
        const record: MatchRecord = {
          id: row.id,
          versionId: row.deck_version_id,
          matchupId: row.matchup_id,
          playedAt: new Date(row.played_at).toISOString(),
          diceResult: row.dice_result,
          turnOrder: row.turn_order,
          result: row.result,
          opponentName: row.opponent_name,
          eventName: row.event_name,
        };
        (row.deck_version_id === fromVersionId ? fromMatches : toMatches).push(record);
      }

      const matchupIds = [
        ...new Set([...fromMatches, ...toMatches].map((match) => match.matchupId)),
      ];
      const matchupNames = new Map<string, string>();
      if (matchupIds.length) {
        const matchupRows = await client.query<{ id: string; archetype_name: string }>(
          `SELECT id, archetype_name
             FROM matchup
            WHERE deck_id = $1 AND id = ANY($2::uuid[])`,
          [deckId, matchupIds]
        );
        for (const row of matchupRows.rows) matchupNames.set(row.id, row.archetype_name);
      }

      const matchups: MatchupPerformanceRow[] = matchupIds
        .map((matchupId) => ({
          matchupId,
          name: matchupNames.get(matchupId) ?? "Archetipo sconosciuto",
          from: summarize(fromMatches.filter((match) => match.matchupId === matchupId)),
          to: summarize(toMatches.filter((match) => match.matchupId === matchupId)),
        }))
        .sort(
          (a, b) =>
            b.from.total + b.to.total - (a.from.total + a.to.total) ||
            a.name.localeCompare(b.name)
        );

      performance = {
        restricted: false,
        from: summarize(fromMatches),
        to: summarize(toMatches),
        matchups,
      };
    }

    return {
      comparison: {
        fromVersion: numbers.get(fromVersionId)!,
        toVersion: numbers.get(toVersionId)!,
        changes,
        totals,
        performance,
      },
    };
  });
}