import Link from "next/link";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import {
  MIN_MATCHES,
  formatRate,
  summarize,
  type MatchRecord,
  type MatchSummary,
} from "@/lib/matchup-stats";
import NewDeckForm from "../decks/new-deck-form";
import LocalTime from "../matchups/local-time";
import { Rate } from "../matchups/stat-parts";
import TrendTab from "../matchups/trend-tab";

export const instant = false;

const LATEST_MATCHES = 8;
const RECENT_DECKS = 5;
const ISO_UTC = `'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`;

type DeckRow = {
  id: string;
  name: string;
  nation: string | null;
  archetype: string | null;
  updatedAt: string;
  activeVersion: number | null;
};

type DashboardMatch = MatchRecord & { deckId: string };

type DeckStat = { deck: DeckRow; summary: MatchSummary };

function compareName(a: DeckStat, b: DeckStat) {
  return a.deck.name.localeCompare(b.deck.name) || a.deck.id.localeCompare(b.deck.id);
}

export default async function DashboardPage() {
  const user = await requireUser();

  const data = await withUser(user.id, async (client) => {
    const [decks, matches, nations] = await Promise.all([
      client.query<DeckRow>(
        `SELECT d.id, d.name, d.nation, d.archetype,
                to_char(d.updated_at AT TIME ZONE 'UTC', ${ISO_UTC}) AS "updatedAt",
                v.version_number AS "activeVersion"
           FROM deck d
           LEFT JOIN deck_version v ON v.deck_id = d.id AND v.is_active
          WHERE d.owner_id = $1
          ORDER BY d.updated_at DESC, d.id`,
        [user.id]
      ),
      client.query<DashboardMatch>(
        `SELECT m.id, m.deck_id AS "deckId", m.deck_version_id AS "versionId",
                m.matchup_id AS "matchupId",
                to_char(m.played_at AT TIME ZONE 'UTC', ${ISO_UTC}) AS "playedAt",
                m.dice_result::text AS "diceResult", m.turn_order::text AS "turnOrder",
                m.result::text AS "result", m.opponent_name AS "opponentName",
                m.event_name AS "eventName"
           FROM match m
           JOIN deck d ON d.id = m.deck_id
          WHERE d.owner_id = $1
          ORDER BY m.played_at ASC, m.id ASC`,
        [user.id]
      ),
      client.query<{ name: string }>("SELECT name FROM nation ORDER BY name"),
    ]);

    const latest = matches.rows.slice(-LATEST_MATCHES).reverse();
    const matchupNames = latest.length
      ? await client.query<{ id: string; name: string }>(
          `SELECT id, archetype_name AS name FROM matchup WHERE id = ANY($1::uuid[])`,
          [latest.map((match) => match.matchupId)]
        )
      : { rows: [] as { id: string; name: string }[] };

    return {
      decks: decks.rows,
      matches: matches.rows,
      nations: nations.rows.map((row) => row.name),
      matchupNames: new Map(matchupNames.rows.map((row) => [row.id, row.name])),
    };
  });

  const overall = summarize(data.matches);

  const byDeck = new Map<string, MatchRecord[]>();
  for (const match of data.matches) {
    const list = byDeck.get(match.deckId);
    if (list) list.push(match);
    else byDeck.set(match.deckId, [match]);
  }
  const deckStats: DeckStat[] = data.decks.map((deck) => ({
    deck,
    summary: summarize(byDeck.get(deck.id) ?? []),
  }));

  // Deck più giocato: più match totali. Deck migliore: win rate più alto con almeno 5 match,
  // a parità più match; poi nome e id come ordinamento stabile.
  const mostPlayed =
    deckStats
      .filter((stat) => stat.summary.total > 0)
      .sort((a, b) => b.summary.total - a.summary.total || compareName(a, b))[0] ?? null;
  const best =
    deckStats
      .filter((stat) => stat.summary.total >= MIN_MATCHES && stat.summary.winRate !== null)
      .sort(
        (a, b) =>
          (b.summary.winRate ?? 0) - (a.summary.winRate ?? 0) ||
          b.summary.total - a.summary.total ||
          compareName(a, b)
      )[0] ?? null;

  const deckNames = new Map(data.decks.map((deck) => [deck.id, deck.name]));
  const latestMatches = data.matches.slice(-LATEST_MATCHES).reverse();
  const recentDecks = data.decks.slice(0, RECENT_DECKS);

  return (
    <>
      <div className="vdl-head vdl-deck-list-head">
        <div>
          <h1>Dashboard</h1>
        </div>
        <div className="vdl-dash-actions">
          <Link href="/test-hand" className="vdl-quiet-button">
            Test Hand
          </Link>
          <NewDeckForm nations={data.nations} />
        </div>
      </div>

      <div className="vdl-an-summary">
        <div className="vdl-an-stat">
          <span>Deck</span>
          <strong className="vdl-mono">{data.decks.length}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Match registrati</span>
          <strong className="vdl-mono">{overall.total}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Win rate</span>
          <strong className="vdl-mono">{formatRate(overall.winRate)}</strong>
          <small>{overall.total} match</small>
        </div>
        <div className="vdl-an-stat">
          <span>Vittorie</span>
          <strong className="vdl-mono">{overall.wins}</strong>
        </div>
        <div className="vdl-an-stat">
          <span>Sconfitte</span>
          <strong className="vdl-mono">{overall.losses}</strong>
        </div>
      </div>

      <div className="vdl-dash-grid">
        <section className="vdl-deck-section" aria-label="Andamento del win rate">
          <h2 className="vdl-section-title">Win rate cumulativo</h2>
          <TrendTab matches={data.matches} />
        </section>

        <section className="vdl-deck-section" aria-label="Deck in evidenza">
          <h2 className="vdl-section-title">Deck in evidenza</h2>
          <div className="vdl-dash-facts">
            <div className="vdl-dash-fact">
              <span>Più giocato</span>
              {mostPlayed ? (
                <>
                  <Link href={`/decks/${mostPlayed.deck.id}`} className="vdl-deck-name">
                    {mostPlayed.deck.name}
                  </Link>
                  <small className="vdl-mono">{mostPlayed.summary.total} match</small>
                </>
              ) : (
                <p className="vdl-count">Nessun match registrato.</p>
              )}
            </div>
            <div className="vdl-dash-fact">
              <span>Migliore</span>
              {best ? (
                <>
                  <Link href={`/decks/${best.deck.id}`} className="vdl-deck-name">
                    {best.deck.name}
                  </Link>
                  <Rate wins={best.summary.wins} total={best.summary.total} label />
                </>
              ) : (
                <p className="vdl-count">
                  Nessun deck ha ancora almeno {MIN_MATCHES} match.
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      <div className="vdl-dash-grid">
        <section className="vdl-deck-section" aria-label="Ultimi match">
          <h2 className="vdl-section-title">Ultimi match</h2>
          {latestMatches.length === 0 ? (
            <p className="vdl-count">Nessun match registrato. Registrali dalla sezione Matchups.</p>
          ) : (
            <div className="vdl-mu-table-wrap">
              <table className="vdl-an-table">
                <thead>
                  <tr>
                    <th scope="col">Data e ora</th>
                    <th scope="col">Deck</th>
                    <th scope="col">Matchup</th>
                    <th scope="col">Turno</th>
                    <th scope="col">Risultato</th>
                  </tr>
                </thead>
                <tbody>
                  {latestMatches.map((match) => (
                    <tr key={match.id}>
                      <td>
                        <LocalTime iso={match.playedAt} />
                      </td>
                      <td>
                        <Link href={`/decks/${match.deckId}`} className="vdl-deck-name">
                          {deckNames.get(match.deckId) ?? "—"}
                        </Link>
                      </td>
                      <td>{data.matchupNames.get(match.matchupId) ?? "—"}</td>
                      <td>{match.turnOrder === "first" ? "Primo" : "Secondo"}</td>
                      <td>
                        <span className={`vdl-mu-result vdl-mu-result-${match.result}`}>
                          {match.result === "won" ? "Vinto" : "Perso"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="vdl-deck-section" aria-label="Deck modificati di recente">
          <h2 className="vdl-section-title">Deck modificati di recente</h2>
          {recentDecks.length === 0 ? (
            <p className="vdl-count">
              Nessun deck per ora. Creane uno con il pulsante in alto.
            </p>
          ) : (
            <div className="vdl-mu-table-wrap">
              <table className="vdl-an-table">
                <thead>
                  <tr>
                    <th scope="col">Deck</th>
                    <th scope="col">Versione attiva</th>
                    <th scope="col">Ultima modifica</th>
                  </tr>
                </thead>
                <tbody>
                  {recentDecks.map((deck) => (
                    <tr key={deck.id}>
                      <td>
                        <Link href={`/decks/${deck.id}`} className="vdl-deck-name">
                          {deck.name}
                        </Link>
                        {(deck.nation || deck.archetype) && (
                          <span className="vdl-an-code">
                            {[deck.nation, deck.archetype].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </td>
                      <td className="vdl-mono">
                        {deck.activeVersion ? `v${deck.activeVersion}` : "—"}
                      </td>
                      <td>
                        <LocalTime iso={deck.updatedAt} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}