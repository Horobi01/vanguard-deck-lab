import Link from "next/link";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { toggleDeckFavoriteAction } from "./actions";
import DeleteDeckButton from "./delete-deck-button";
import NewDeckForm from "./new-deck-form";

export const instant = false;

type DeckRow = {
  id: string;
  name: string;
  nation: string | null;
  archetype: string | null;
  is_favorite: boolean;
  updated_at: Date;
  version_id: string | null;
  version_number: number | null;
  main_count: number;
  ride_count: number;
  g_count: number;
  owner_id: string;
  permission: "read" | "edit" | null;
};

export default async function DecksPage() {
  const user = await requireUser();
  const { decks, nations } = await withUser(user.id, async (client) => {
    const [deckResult, nationResult] = await Promise.all([
      client.query<DeckRow>(
        `SELECT d.id, d.name, d.nation, d.archetype, d.is_favorite, d.updated_at,
                d.owner_id, s.permission::text AS permission,
                v.id AS version_id, v.version_number,
                COALESCE(SUM(dc.quantity) FILTER (WHERE dc.zone = 'main'), 0)::int AS main_count,
                COUNT(dc.id) FILTER (WHERE dc.zone = 'ride')::int AS ride_count,
                COALESCE(SUM(dc.quantity) FILTER (WHERE dc.zone = 'g'), 0)::int AS g_count
           FROM deck d
           LEFT JOIN deck_share s
             ON s.deck_id = d.id AND s.shared_with_id = $1
           LEFT JOIN deck_version v
             ON v.deck_id = d.id AND v.is_active
           LEFT JOIN deck_card dc
             ON dc.deck_version_id = v.id
          GROUP BY d.id, s.permission, v.id, v.version_number
          ORDER BY d.is_favorite DESC, d.updated_at DESC, d.name`,
        [user.id]
      ),
      client.query<{ name: string }>("SELECT name FROM nation ORDER BY name"),
    ]);
    return {
      decks: deckResult.rows,
      nations: nationResult.rows.map((row) => row.name),
    };
  });

  const owned = decks.filter((deck) => deck.owner_id === user.id);
  const shared = decks.filter((deck) => deck.owner_id !== user.id);
  const formatDate = (date: Date) =>
    new Intl.DateTimeFormat("it-IT", { dateStyle: "medium" }).format(new Date(date));

  return (
    <>
      <div className="vdl-head vdl-deck-list-head">
        <div>
          <h1>I miei Deck</h1>
        </div>
        <NewDeckForm nations={nations} />
      </div>

      {decks.length === 0 ? (
        <section className="vdl-deck-empty">
          <h2>Nessun Deck per ora</h2>
        </section>
      ) : (
        <>
          {owned.length > 0 && (
            <section className="vdl-deck-section" aria-labelledby="owned-decks">
              <DeckTable decks={owned} formatDate={formatDate} userId={user.id} />
            </section>
          )}
        </>
      )}
    </>
  );
}

function DeckTable({
  decks,
  formatDate,
  userId,
}: {
  decks: DeckRow[];
  formatDate: (date: Date) => string;
  userId: string;
}) {
  return (
    <div className="vdl-deck-table-wrap">
      <table className="vdl-deck-table">
        <thead>
          <tr>
            <th scope="col">Deck</th>
            <th scope="col">Versione attiva</th>
            <th scope="col">Main Deck</th>
            <th scope="col">Ride Deck</th>
            <th scope="col">G Deck</th>
            <th scope="col">Modificato</th>
            <th scope="col"><span className="vdl-sr-only">Preferito</span></th>
            <th scope="col"><span className="vdl-sr-only">Azioni</span></th>
          </tr>
        </thead>
        <tbody>
          {decks.map((deck) => (
            <tr key={deck.id}>
              <td>
                <div className="vdl-deck-name-row">
                  <Link href={`/decks/${deck.id}`} className="vdl-deck-name">
                    {deck.name}
                  </Link>
                  {!deck.nation && (
                    <button
                      type="button"
                      className="vdl-deck-status-tooltip vdl-status-warning"
                      aria-label="Nation non selezionata"
                      title="Nation da definire"
                    >
                      i
                    </button>
                  )}
                </div>
                <span className="vdl-deck-meta">
                  {[deck.nation, deck.archetype].filter(Boolean).join(" · ")}
                  {deck.owner_id !== userId && deck.permission === "read" ? " · sola lettura" : ""}
                  {deck.owner_id !== userId && deck.permission === "edit" ? " · modificabile" : ""}
                </span>
              </td>
              <td>
                {deck.version_number ? (
                  <Link href={`/decks/${deck.id}`} className="vdl-mono">
                    v{deck.version_number}
                  </Link>
                ) : (
                  <span className="vdl-quiet">Nessuna versione</span>
                )}
              </td>
              <td>
                <span className="vdl-mono">{deck.main_count}/50</span>
                <button
                  type="button"
                  className={`vdl-deck-status-tooltip ${
                    deck.main_count === 50
                      ? "vdl-status-valid"
                      : deck.main_count < 50
                        ? "vdl-status-warning"
                        : "vdl-status-error"
                  }`}
                  aria-label={
                    deck.main_count === 50
                      ? "Conteggio Main Deck valido"
                      : deck.main_count < 50
                        ? `Main Deck in costruzione: mancano ${50 - deck.main_count} carte`
                        : `Main Deck da correggere: rimuovi ${deck.main_count - 50} carte`
                  }
                  title={
                    deck.main_count === 50
                      ? "Conteggio OK"
                      : deck.main_count < 50
                        ? `In costruzione: mancano ${50 - deck.main_count} carte`
                        : `Da correggere: rimuovi ${deck.main_count - 50} carte`
                  }
                >
                  i
                </button>
              </td>
              <td><span className="vdl-mono">{deck.ride_count}/5</span></td>
              <td><span className="vdl-mono">{deck.g_count}/16</span></td>
              <td className="vdl-mono">{formatDate(deck.updated_at)}</td>
              <td className="vdl-deck-favorite vdl-mono">
                {deck.owner_id === userId && (
                  <form action={toggleDeckFavoriteAction.bind(null, deck.id)}>
                    <button
                      type="submit"
                      className="vdl-favorite-btn"
                      aria-label={deck.is_favorite ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti"}
                      title={deck.is_favorite ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti"}
                    >
                      {deck.is_favorite ? "★" : "☆"}
                    </button>
                  </form>
                )}
              </td>
              <td className="vdl-deck-actions">
                {deck.owner_id === userId && <DeleteDeckButton deckId={deck.id} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
