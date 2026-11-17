import Link from "next/link";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import type { MatchRecord } from "@/lib/matchup-stats";
import AnalyticsPicker from "../analytics/analytics-picker";
import MatchupsView from "./matchups-view";
import type { MatchupRow, NoteRow, VersionRow } from "./types";

export const instant = false;

type DeckOption = {
  id: string;
  name: string;
};

const ISO_UTC = `'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MatchupsPage({
  searchParams,
}: {
  searchParams: Promise<{ deck?: string | string[] }>;
}) {
  const [query, user] = await Promise.all([searchParams, requireUser()]);
  const requestedDeck = first(query.deck);

  const data = await withUser(user.id, async (client) => {
    const deckResult = await client.query<DeckOption>(
      `SELECT id, name
         FROM deck
        WHERE owner_id = $1
        ORDER BY is_favorite DESC, updated_at DESC, name`,
      [user.id]
    );
    const decks = deckResult.rows;
    const selectedDeck =
      decks.find((deck) => deck.id === requestedDeck) ?? decks[0] ?? null;
    if (!selectedDeck) {
      return {
        decks,
        selectedDeck: null,
        versions: [] as VersionRow[],
        matchups: [] as MatchupRow[],
        matches: [] as MatchRecord[],
        notes: [] as NoteRow[],
        nations: [] as string[],
      };
    }

    const [versions, matchups, matches, notes, nations] = await Promise.all([
      client.query<VersionRow>(
        `SELECT v.id, v.version_number AS "versionNumber", v.is_active AS "isActive",
                (v.locked_at IS NOT NULL OR COUNT(m.id) > 0) AS "locked",
                COUNT(m.id)::int AS "matchCount"
           FROM deck_version v
           LEFT JOIN match m ON m.deck_version_id = v.id
          WHERE v.deck_id = $1
          GROUP BY v.id
          ORDER BY v.version_number DESC`,
        [selectedDeck.id]
      ),
      client.query<MatchupRow>(
        `SELECT id, archetype_name AS "archetypeName",
                representative_vanguard AS "representativeVanguard",
                opponent_nation AS "opponentNation", difficulty::text AS "difficulty",
                strengths, weaknesses, general_strategy AS "generalStrategy",
                important_cards AS "importantCards",
                opening_hand_priorities AS "openingHandPriorities",
                strategy_going_first AS "strategyGoingFirst",
                strategy_going_second AS "strategyGoingSecond",
                general_notes AS "generalNotes",
                personal_observations AS "personalObservations",
                testing_ideas AS "testingIdeas",
                future_version_changes AS "futureVersionChanges",
                to_char(archived_at AT TIME ZONE 'UTC', ${ISO_UTC}) AS "archivedAt"
           FROM matchup
          WHERE deck_id = $1
          ORDER BY lower(archetype_name)`,
        [selectedDeck.id]
      ),
      client.query<MatchRecord>(
        `SELECT id, deck_version_id AS "versionId", matchup_id AS "matchupId",
                to_char(played_at AT TIME ZONE 'UTC', ${ISO_UTC}) AS "playedAt",
                dice_result::text AS "diceResult", turn_order::text AS "turnOrder",
                result::text AS "result", opponent_name AS "opponentName",
                event_name AS "eventName"
           FROM match
          WHERE deck_id = $1
          ORDER BY played_at DESC, created_at DESC`,
        [selectedDeck.id]
      ),
      client.query<NoteRow>(
        `SELECT id, match_id AS "matchId", body,
                to_char(created_at AT TIME ZONE 'UTC', ${ISO_UTC}) AS "createdAt"
           FROM match_note
          WHERE deck_id = $1
          ORDER BY created_at`,
        [selectedDeck.id]
      ),
      client.query<{ name: string }>("SELECT name FROM nation ORDER BY name"),
    ]);

    return {
      decks,
      selectedDeck,
      versions: versions.rows,
      matchups: matchups.rows,
      matches: matches.rows,
      notes: notes.rows,
      nations: nations.rows.map((row) => row.name),
    };
  });

  return (
    <>
      <div className="vdl-head">
        <h1>Matchups</h1>
      </div>

      {!data.selectedDeck ? (
        <section className="vdl-deck-empty">
          <h2>Nessun Deck per ora</h2>
          <p>
            Crea un Deck dalla sezione <Link href="/decks">I miei Deck</Link> per registrare i
            match e gestire i matchup.
          </p>
        </section>
      ) : (
        <>
          <AnalyticsPicker
            basePath="/matchups"
            showVersion={false}
            decks={data.decks}
            versions={[]}
            deckId={data.selectedDeck.id}
            versionId={null}
          />
          <MatchupsView
            key={data.selectedDeck.id}
            deckId={data.selectedDeck.id}
            versions={data.versions}
            matchups={data.matchups}
            matches={data.matches}
            notes={data.notes}
            nations={data.nations}
          />
        </>
      )}
    </>
  );
}