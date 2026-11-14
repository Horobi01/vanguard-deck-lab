import Link from "next/link";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import AnalyticsPicker from "../analytics/analytics-picker";
import TestHandSimulator, { type SimCard } from "./test-hand-simulator";

export const instant = false;

const MAIN_DECK_SIZE = 50;

type DeckOption = {
  id: string;
  name: string;
};

type VersionOption = {
  id: string;
  version_number: number;
  is_active: boolean;
};

type CardRow = {
  id: string;
  name: string;
  card_number: string;
  image_url: string | null;
  quantity: number;
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TestHandPage({
  searchParams,
}: {
  searchParams: Promise<{ deck?: string | string[]; version?: string | string[] }>;
}) {
  const [query, user] = await Promise.all([searchParams, requireUser()]);
  const requestedDeck = first(query.deck);
  const requestedVersion = first(query.version);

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
        versions: [] as VersionOption[],
        selectedVersion: null,
        lines: [] as CardRow[],
      };
    }

    const versionResult = await client.query<VersionOption>(
      `SELECT id, version_number, is_active
         FROM deck_version
        WHERE deck_id = $1
        ORDER BY version_number DESC`,
      [selectedDeck.id]
    );
    const versions = versionResult.rows;
    const selectedVersion =
      versions.find((version) => version.id === requestedVersion) ??
      versions.find((version) => version.is_active) ??
      versions[0] ??
      null;

    const cardResult = selectedVersion
      ? await client.query<CardRow>(
          `SELECT c.id, c.name, COALESCE(c.card_number, c.set_code || '-' || c.number) AS card_number,
                  c.image_url, dc.quantity
             FROM deck_card dc
             JOIN card c ON c.id = dc.card_id
            WHERE dc.deck_version_id = $1
              AND dc.zone = 'main'
            ORDER BY c.name`,
          [selectedVersion.id]
        )
      : { rows: [] as CardRow[] };

    return {
      decks,
      selectedDeck,
      versions,
      selectedVersion,
      lines: cardResult.rows,
    };
  });

  const cards: SimCard[] = data.lines.map((row) => ({
    id: row.id,
    name: row.name,
    cardNumber: row.card_number,
    imageUrl: row.image_url,
    quantity: row.quantity,
  }));
  const mainTotal = cards.reduce((sum, card) => sum + card.quantity, 0);

  return (
    <>
      <div className="vdl-head">
        <h1>Test Hand</h1>
      </div>

      {!data.selectedDeck ? (
        <section className="vdl-deck-empty">
          <h2>Nessun Deck per ora</h2>
          <p>
            Crea un Deck dalla sezione <Link href="/decks">I miei Deck</Link> per simulare una
            mano.
          </p>
        </section>
      ) : (
        <>
          <AnalyticsPicker
            basePath="/test-hand"
            decks={data.decks}
            versions={data.versions}
            deckId={data.selectedDeck.id}
            versionId={data.selectedVersion?.id ?? null}
          />
          {!data.selectedVersion ? (
            <section className="vdl-version-empty">
              <p>Questo Deck non ha ancora una versione.</p>
            </section>
          ) : mainTotal !== MAIN_DECK_SIZE ? (
            <section className="vdl-version-empty">
              <p>
                Il Main Deck di questa versione ha {mainTotal} carte: ne servono {MAIN_DECK_SIZE} per
                simulare una mano.
              </p>
            </section>
          ) : (
            <TestHandSimulator
              key={`${data.selectedDeck.id}:${data.selectedVersion.id}`}
              deckId={data.selectedDeck.id}
              versionId={data.selectedVersion.id}
              cards={cards}
            />
          )}
        </>
      )}
    </>
  );
}