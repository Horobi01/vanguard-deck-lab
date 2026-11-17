"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireUser } from "@/lib/session";
import { withUser } from "@/lib/db";

export type MatchupActionState = {
  error?: string;
  success?: string;
  matchupId?: string;
  savedAt?: number;
};

export type MatchActionState = {
  error?: string;
  success?: string;
  savedAt?: number;
};

export type ActionResult = { error?: string };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEW_MATCHUP = "__new__";
const DIFFICULTIES = ["easy", "medium", "hard"];
const OUTCOMES = ["won", "lost"];
const TURNS = ["first", "second"];
const TEXT_LIMIT = 4000;
const DUPLICATE_MATCHUP = "Esiste già un matchup con questo nome in questo deck (anche archiviato).";

function formString(data: FormData, key: string, max: number) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function optional(data: FormData, key: string, max = TEXT_LIMIT) {
  return formString(data, key, max) || null;
}

function postgresCode(error: unknown): string | null {
  return typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string"
    ? error.code
    : null;
}

function refresh(includeDecks: boolean, deckId: string) {
  revalidatePath("/matchups");
  if (includeDecks) revalidatePath(`/decks/${deckId}`);
}

// ---------------------------------------------------------------------
// Matchup
// ---------------------------------------------------------------------

type MatchupFields = {
  archetypeName: string;
  representativeVanguard: string | null;
  opponentNation: string | null;
  difficulty: string | null;
  strengths: string | null;
  weaknesses: string | null;
  generalStrategy: string | null;
  importantCards: string | null;
  openingHandPriorities: string | null;
  strategyGoingFirst: string | null;
  strategyGoingSecond: string | null;
  generalNotes: string | null;
  personalObservations: string | null;
  testingIdeas: string | null;
  futureVersionChanges: string | null;
};

function blankMatchup(name: string): MatchupFields {
  return {
    archetypeName: name,
    representativeVanguard: null,
    opponentNation: null,
    difficulty: null,
    strengths: null,
    weaknesses: null,
    generalStrategy: null,
    importantCards: null,
    openingHandPriorities: null,
    strategyGoingFirst: null,
    strategyGoingSecond: null,
    generalNotes: null,
    personalObservations: null,
    testingIdeas: null,
    futureVersionChanges: null,
  };
}

function readMatchupFields(data: FormData): { fields?: MatchupFields; error?: string } {
  const archetypeName = formString(data, "archetypeName", 120);
  if (!archetypeName) return { error: "Inserisci il nome dell'archetipo." };
  const difficulty = formString(data, "difficulty", 10) || null;
  if (difficulty && !DIFFICULTIES.includes(difficulty)) {
    return { error: "La difficoltà selezionata non è valida." };
  }
  return {
    fields: {
      archetypeName,
      representativeVanguard: optional(data, "representativeVanguard", 120),
      opponentNation: optional(data, "opponentNation", 60),
      difficulty,
      strengths: optional(data, "strengths"),
      weaknesses: optional(data, "weaknesses"),
      generalStrategy: optional(data, "generalStrategy"),
      importantCards: optional(data, "importantCards"),
      openingHandPriorities: optional(data, "openingHandPriorities"),
      strategyGoingFirst: optional(data, "strategyGoingFirst"),
      strategyGoingSecond: optional(data, "strategyGoingSecond"),
      generalNotes: optional(data, "generalNotes"),
      personalObservations: optional(data, "personalObservations"),
      testingIdeas: optional(data, "testingIdeas"),
      futureVersionChanges: optional(data, "futureVersionChanges"),
    },
  };
}

async function ownsDeck(client: PoolClient, deckId: string, userId: string) {
  const result = await client.query(
    "SELECT 1 FROM deck WHERE id = $1 AND owner_id = $2",
    [deckId, userId]
  );
  return Boolean(result.rowCount);
}

async function nationExists(client: PoolClient, nation: string | null) {
  if (!nation) return true;
  const result = await client.query("SELECT 1 FROM nation WHERE name = $1", [nation]);
  return Boolean(result.rowCount);
}

async function insertMatchup(client: PoolClient, deckId: string, f: MatchupFields) {
  const result = await client.query<{ id: string }>(
    `INSERT INTO matchup
       (deck_id, archetype_name, representative_vanguard, opponent_nation, difficulty,
        strengths, weaknesses, general_strategy, important_cards, opening_hand_priorities,
        strategy_going_first, strategy_going_second, general_notes, personal_observations,
        testing_ideas, future_version_changes)
     VALUES ($1, $2, $3, $4, $5::matchup_difficulty, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
     RETURNING id`,
    [
      deckId,
      f.archetypeName,
      f.representativeVanguard,
      f.opponentNation,
      f.difficulty,
      f.strengths,
      f.weaknesses,
      f.generalStrategy,
      f.importantCards,
      f.openingHandPriorities,
      f.strategyGoingFirst,
      f.strategyGoingSecond,
      f.generalNotes,
      f.personalObservations,
      f.testingIdeas,
      f.futureVersionChanges,
    ]
  );
  return result.rows[0].id;
}

export async function createMatchupAction(
  deckId: string,
  _previousState: MatchupActionState,
  formData: FormData
): Promise<MatchupActionState> {
  void _previousState;
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId)) return { error: "Deck non valido." };
  const parsed = readMatchupFields(formData);
  if (!parsed.fields) return { error: parsed.error };
  const fields = parsed.fields;

  try {
    const result = await withUser(user.id, async (client): Promise<MatchupActionState> => {
      if (!(await ownsDeck(client, deckId, user.id))) {
        return { error: "Deck non trovato o non di tua proprietà." };
      }
      if (!(await nationExists(client, fields.opponentNation))) {
        return { error: "La Nation selezionata non è valida." };
      }
      const matchupId = await insertMatchup(client, deckId, fields);
      return { success: "Matchup creato.", matchupId, savedAt: Date.now() };
    });
    if (result.success) refresh(false, deckId);
    return result;
  } catch (error) {
    if (postgresCode(error) === "23505") return { error: DUPLICATE_MATCHUP };
    throw error;
  }
}

export async function updateMatchupAction(
  deckId: string,
  matchupId: string,
  _previousState: MatchupActionState,
  formData: FormData
): Promise<MatchupActionState> {
  void _previousState;
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(matchupId)) {
    return { error: "Deck o matchup non validi." };
  }
  const parsed = readMatchupFields(formData);
  if (!parsed.fields) return { error: parsed.error };
  const f = parsed.fields;

  try {
    const result = await withUser(user.id, async (client): Promise<MatchupActionState> => {
      if (!(await nationExists(client, f.opponentNation))) {
        return { error: "La Nation selezionata non è valida." };
      }
      const updated = await client.query(
        `UPDATE matchup
            SET archetype_name = $3, representative_vanguard = $4, opponent_nation = $5,
                difficulty = $6::matchup_difficulty, strengths = $7, weaknesses = $8,
                general_strategy = $9, important_cards = $10, opening_hand_priorities = $11,
                strategy_going_first = $12, strategy_going_second = $13, general_notes = $14,
                personal_observations = $15, testing_ideas = $16, future_version_changes = $17
          WHERE id = $1 AND deck_id = $2`,
        [
          matchupId,
          deckId,
          f.archetypeName,
          f.representativeVanguard,
          f.opponentNation,
          f.difficulty,
          f.strengths,
          f.weaknesses,
          f.generalStrategy,
          f.importantCards,
          f.openingHandPriorities,
          f.strategyGoingFirst,
          f.strategyGoingSecond,
          f.generalNotes,
          f.personalObservations,
          f.testingIdeas,
          f.futureVersionChanges,
        ]
      );
      if (!updated.rowCount) return { error: "Matchup non trovato o non di tua proprietà." };
      return { success: "Matchup salvato.", matchupId, savedAt: Date.now() };
    });
    if (result.success) refresh(false, deckId);
    return result;
  } catch (error) {
    if (postgresCode(error) === "23505") return { error: DUPLICATE_MATCHUP };
    throw error;
  }
}

export async function archiveMatchupAction(
  deckId: string,
  matchupId: string,
  archive: boolean
): Promise<ActionResult> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(matchupId)) {
    return { error: "Deck o matchup non validi." };
  }
  const updated = await withUser(user.id, (client) =>
    client.query(
      `UPDATE matchup
          SET archived_at = CASE WHEN $3::boolean THEN now() ELSE NULL END
        WHERE id = $1 AND deck_id = $2`,
      [matchupId, deckId, archive]
    )
  );
  if (!updated.rowCount) return { error: "Matchup non trovato o non di tua proprietà." };
  refresh(false, deckId);
  return {};
}

export async function deleteMatchupAction(
  deckId: string,
  matchupId: string
): Promise<ActionResult> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(matchupId)) {
    return { error: "Deck o matchup non validi." };
  }
  try {
    const result = await withUser(user.id, async (client): Promise<ActionResult> => {
      const found = await client.query(
        "SELECT 1 FROM matchup WHERE id = $1 AND deck_id = $2 FOR UPDATE",
        [matchupId, deckId]
      );
      if (!found.rowCount) return { error: "Matchup non trovato o non di tua proprietà." };
      const count = await client.query<{ total: number }>(
        "SELECT COUNT(*)::int AS total FROM match WHERE matchup_id = $1",
        [matchupId]
      );
      const total = count.rows[0]?.total ?? 0;
      if (total > 0) {
        return {
          error: `Questo matchup ha ${total} ${total === 1 ? "match associato" : "match associati"} e non può essere eliminato: puoi archiviarlo.`,
        };
      }
      await client.query("DELETE FROM matchup WHERE id = $1 AND deck_id = $2", [
        matchupId,
        deckId,
      ]);
      return {};
    });
    if (!result.error) refresh(false, deckId);
    return result;
  } catch (error) {
    if (postgresCode(error) === "23503") {
      return { error: "Il matchup ha match associati e non può essere eliminato: puoi archiviarlo." };
    }
    throw error;
  }
}

// ---------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------

type MatchFields = {
  playedAt: string;
  versionId: string;
  matchupId: string | null; // null = nuovo matchup da creare con newMatchupName
  newMatchupName: string;
  diceResult: string;
  turnOrder: string;
  result: string;
  opponentName: string | null;
  eventName: string | null;
};

function readMatchFields(data: FormData): { fields?: MatchFields; error?: string } {
  const playedRaw = formString(data, "playedAt", 40);
  const played = new Date(playedRaw);
  if (!playedRaw || Number.isNaN(played.getTime())) {
    return { error: "Inserisci una data e un'ora valide." };
  }

  const versionId = formString(data, "versionId", 40);
  if (!UUID_PATTERN.test(versionId)) return { error: "Seleziona la versione del Deck." };

  const matchupRaw = formString(data, "matchupId", 40);
  let matchupId: string | null = null;
  let newMatchupName = "";
  if (matchupRaw === NEW_MATCHUP) {
    newMatchupName = formString(data, "newMatchupName", 120);
    if (!newMatchupName) return { error: "Inserisci il nome del nuovo matchup." };
  } else if (UUID_PATTERN.test(matchupRaw)) {
    matchupId = matchupRaw;
  } else {
    return { error: "Seleziona il matchup." };
  }

  const diceResult = formString(data, "diceResult", 10);
  if (!OUTCOMES.includes(diceResult)) return { error: "Indica il risultato del dado." };
  const turnOrder = formString(data, "turnOrder", 10);
  if (!TURNS.includes(turnOrder)) return { error: "Indica chi ha giocato per primo." };
  const result = formString(data, "result", 10);
  if (!OUTCOMES.includes(result)) return { error: "Indica il risultato del match." };

  return {
    fields: {
      playedAt: played.toISOString(),
      versionId,
      matchupId,
      newMatchupName,
      diceResult,
      turnOrder,
      result,
      opponentName: optional(data, "opponentName", 100),
      eventName: optional(data, "eventName", 120),
    },
  };
}

// Blocca deck e versione con lo stesso ordine usato dal builder e dal Test Hand,
// così un match non può essere registrato mentre la versione viene modificata.
async function lockDeckVersion(
  client: PoolClient,
  deckId: string,
  versionId: string,
  userId: string
) {
  const result = await client.query(
    `SELECT 1
       FROM deck d
       JOIN deck_version v ON v.deck_id = d.id
      WHERE d.id = $1 AND v.id = $2 AND d.owner_id = $3
      FOR UPDATE OF d, v`,
    [deckId, versionId, userId]
  );
  return Boolean(result.rowCount);
}

async function resolveMatchup(
  client: PoolClient,
  deckId: string,
  fields: MatchFields,
  currentMatchupId: string | null
): Promise<{ matchupId?: string; error?: string }> {
  if (fields.matchupId === null) {
    return { matchupId: await insertMatchup(client, deckId, blankMatchup(fields.newMatchupName)) };
  }
  const found = await client.query<{ archived: boolean }>(
    "SELECT archived_at IS NOT NULL AS archived FROM matchup WHERE id = $1 AND deck_id = $2",
    [fields.matchupId, deckId]
  );
  if (!found.rowCount) return { error: "Matchup non trovato." };
  if (found.rows[0].archived && fields.matchupId !== currentMatchupId) {
    return { error: "Il matchup selezionato è archiviato: ripristinalo oppure scegline un altro." };
  }
  return { matchupId: fields.matchupId };
}

export async function createMatchAction(
  deckId: string,
  _previousState: MatchActionState,
  formData: FormData
): Promise<MatchActionState> {
  void _previousState;
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId)) return { error: "Deck non valido." };
  const parsed = readMatchFields(formData);
  if (!parsed.fields) return { error: parsed.error };
  const fields = parsed.fields;
  const note = formString(formData, "note", TEXT_LIMIT);

  try {
    const result = await withUser(user.id, async (client): Promise<MatchActionState> => {
      if (!(await lockDeckVersion(client, deckId, fields.versionId, user.id))) {
        return { error: "Deck o versione non trovati." };
      }
      const matchup = await resolveMatchup(client, deckId, fields, null);
      if (!matchup.matchupId) return { error: matchup.error ?? "Matchup non valido." };

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO match
           (deck_id, deck_version_id, matchup_id, played_at, match_format,
            dice_result, turn_order, result, opponent_name, event_name)
         VALUES ($1, $2, $3, $4, 'BO1', $5::win_loss, $6::turn_order, $7::win_loss, $8, $9)
         RETURNING id`,
        [
          deckId,
          fields.versionId,
          matchup.matchupId,
          fields.playedAt,
          fields.diceResult,
          fields.turnOrder,
          fields.result,
          fields.opponentName,
          fields.eventName,
        ]
      );
      if (note) {
        await client.query(
          "INSERT INTO match_note (match_id, deck_id, body) VALUES ($1, $2, $3)",
          [inserted.rows[0].id, deckId, note]
        );
      }
      return { success: "Match registrato.", savedAt: Date.now() };
    });
    if (result.success) refresh(true, deckId);
    return result;
  } catch (error) {
    if (postgresCode(error) === "23505") return { error: DUPLICATE_MATCHUP };
    throw error;
  }
}

export async function updateMatchAction(
  deckId: string,
  matchId: string,
  _previousState: MatchActionState,
  formData: FormData
): Promise<MatchActionState> {
  void _previousState;
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(matchId)) {
    return { error: "Deck o match non validi." };
  }
  const parsed = readMatchFields(formData);
  if (!parsed.fields) return { error: parsed.error };
  const fields = parsed.fields;

  try {
    const result = await withUser(user.id, async (client): Promise<MatchActionState> => {
      if (!(await lockDeckVersion(client, deckId, fields.versionId, user.id))) {
        return { error: "Deck o versione non trovati." };
      }
      const existing = await client.query<{ matchup_id: string }>(
        "SELECT matchup_id FROM match WHERE id = $1 AND deck_id = $2 FOR UPDATE",
        [matchId, deckId]
      );
      if (!existing.rowCount) return { error: "Match non trovato o non di tua proprietà." };

      const matchup = await resolveMatchup(
        client,
        deckId,
        fields,
        existing.rows[0].matchup_id
      );
      if (!matchup.matchupId) return { error: matchup.error ?? "Matchup non valido." };

      await client.query(
        `UPDATE match
            SET deck_version_id = $3, matchup_id = $4, played_at = $5,
                dice_result = $6::win_loss, turn_order = $7::turn_order,
                result = $8::win_loss, opponent_name = $9, event_name = $10
          WHERE id = $1 AND deck_id = $2`,
        [
          matchId,
          deckId,
          fields.versionId,
          matchup.matchupId,
          fields.playedAt,
          fields.diceResult,
          fields.turnOrder,
          fields.result,
          fields.opponentName,
          fields.eventName,
        ]
      );
      return { success: "Match aggiornato.", savedAt: Date.now() };
    });
    if (result.success) refresh(true, deckId);
    return result;
  } catch (error) {
    if (postgresCode(error) === "23505") return { error: DUPLICATE_MATCHUP };
    throw error;
  }
}

export async function deleteMatchAction(
  deckId: string,
  matchId: string
): Promise<ActionResult> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(matchId)) {
    return { error: "Deck o match non validi." };
  }
  const deleted = await withUser(user.id, (client) =>
    client.query("DELETE FROM match WHERE id = $1 AND deck_id = $2", [matchId, deckId])
  );
  if (!deleted.rowCount) return { error: "Match non trovato o non di tua proprietà." };
  refresh(true, deckId);
  return {};
}

// ---------------------------------------------------------------------
// Note dei match
// ---------------------------------------------------------------------

function readNoteBody(body: string): { body?: string; error?: string } {
  const trimmed = typeof body === "string" ? body.trim() : "";
  if (!trimmed) return { error: "Scrivi il testo della nota." };
  if (trimmed.length > TEXT_LIMIT) {
    return { error: `La nota può avere al massimo ${TEXT_LIMIT} caratteri.` };
  }
  return { body: trimmed };
}

export async function addMatchNoteAction(
  deckId: string,
  matchId: string,
  body: string
): Promise<ActionResult> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(matchId)) {
    return { error: "Deck o match non validi." };
  }
  const parsed = readNoteBody(body);
  if (!parsed.body) return { error: parsed.error };
  const text = parsed.body;
  try {
    await withUser(user.id, (client) =>
      client.query(
        "INSERT INTO match_note (match_id, deck_id, body) VALUES ($1, $2, $3)",
        [matchId, deckId, text]
      )
    );
  } catch (error) {
    const code = postgresCode(error);
    if (code === "23503" || code === "42501") {
      return { error: "Match non trovato o non di tua proprietà." };
    }
    throw error;
  }
  refresh(false, deckId);
  return {};
}

export async function updateMatchNoteAction(
  deckId: string,
  noteId: string,
  body: string
): Promise<ActionResult> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(noteId)) {
    return { error: "Deck o nota non validi." };
  }
  const parsed = readNoteBody(body);
  if (!parsed.body) return { error: parsed.error };
  const text = parsed.body;
  const updated = await withUser(user.id, (client) =>
    client.query("UPDATE match_note SET body = $3 WHERE id = $1 AND deck_id = $2", [
      noteId,
      deckId,
      text,
    ])
  );
  if (!updated.rowCount) return { error: "Nota non trovata o non di tua proprietà." };
  refresh(false, deckId);
  return {};
}

export async function deleteMatchNoteAction(
  deckId: string,
  noteId: string
): Promise<ActionResult> {
  const user = await requireUser();
  if (!UUID_PATTERN.test(deckId) || !UUID_PATTERN.test(noteId)) {
    return { error: "Deck o nota non validi." };
  }
  const deleted = await withUser(user.id, (client) =>
    client.query("DELETE FROM match_note WHERE id = $1 AND deck_id = $2", [noteId, deckId])
  );
  if (!deleted.rowCount) return { error: "Nota non trovata o non di tua proprietà." };
  refresh(false, deckId);
  return {};
}