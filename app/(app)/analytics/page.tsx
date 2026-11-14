import Link from "next/link";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { computeDeckAnalytics } from "@/lib/deck-analytics";
import type { DeckLine, RideSlot, RuleCard } from "@/lib/deck-rules";
import {
  computeTestHandStats,
  parseTestHands,
  type ParsedTestHand,
  type TestHandCardInfo,
} from "@/lib/test-hand-stats";
import DeckAnalyticsView from "../decks/deck-analytics-view";
import AnalyticsPicker from "./analytics-picker";
import TestHandStatsView from "./test-hand-stats-view";

export const instant = false;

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
  type: string | null;
  nation: string | null;
  grade: string | null;
  trigger_type: string | null;
  image_url: string | null;
  is_perfect_guard: boolean;
  races: string[];
  zone: "main" | "ride";
  ride_slot: RideSlot | null;
  quantity: number;
};

type HandCardRow = {
  id: string;
  name: string;
  card_number: string;
  grade: string | null;
  image_url: string | null;
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AnalyticsPage({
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
        testHands: [] as ParsedTestHand[],
        handCards: [] as HandCardRow[],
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
                  c.type, c.nation, c.grade, c.trigger_type, c.image_url,
                  COALESCE(c.effect LIKE '%[CONT]:Sentinel%', false) AS is_perfect_guard,
                  COALESCE(
                    (SELECT array_agg(cr.race ORDER BY cr.ord)
                       FROM card_race cr WHERE cr.card_id = c.id),
                    '{}'
                  ) AS races,
                  dc.zone::text AS zone, dc.ride_slot::text AS ride_slot, dc.quantity
             FROM deck_card dc
             JOIN card c ON c.id = dc.card_id
            WHERE dc.deck_version_id = $1
              AND dc.zone IN ('main', 'ride')`,
          [selectedVersion.id]
        )
      : { rows: [] as CardRow[] };

    const simulationResult = selectedVersion
      ? await client.query<{ details: unknown }>(
          `SELECT details
             FROM simulation
            WHERE deck_version_id = $1 AND mode = 'manual'
            ORDER BY created_at DESC`,
          [selectedVersion.id]
        )
      : { rows: [] as { details: unknown }[] };
    const testHands = parseTestHands(simulationResult.rows.map((row) => row.details));
    const handCardIds = [
      ...new Set(testHands.flatMap((hand) => [...hand.initialHand, ...hand.returned])),
    ];
    const handCardResult = handCardIds.length
      ? await client.query<HandCardRow>(
          `SELECT id, name, COALESCE(card_number, set_code || '-' || number) AS card_number, grade, image_url
             FROM card
            WHERE id = ANY($1::uuid[])`,
          [handCardIds]
        )
      : { rows: [] as HandCardRow[] };

    return {
      decks,
      selectedDeck,
      versions,
      selectedVersion,
      lines: cardResult.rows,
      testHands,
      handCards: handCardResult.rows,
    };
  });

  const main: DeckLine[] = [];
  const ride: Partial<Record<RideSlot, RuleCard>> = {};
  for (const row of data.lines) {
    const card: RuleCard = {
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
    if (row.zone === "main") main.push({ card, quantity: row.quantity });
    else if (row.ride_slot) ride[row.ride_slot] = card;
  }
  const analytics = computeDeckAnalytics({ main, ride });

  const handCardInfo = new Map<string, TestHandCardInfo>(
    data.handCards.map((row) => [
      row.id,
      {
        name: row.name,
        cardNumber: row.card_number,
        grade: row.grade,
        imageUrl: row.image_url,
      },
    ])
  );
  const testHandStats = computeTestHandStats(data.testHands, handCardInfo);

  return (
    <>
      <div className="vdl-head">
        <h1>Deck Analytics</h1>
      </div>

      {!data.selectedDeck ? (
        <section className="vdl-deck-empty">
          <h2>Nessun Deck per ora</h2>
          <p>
            Crea un Deck dalla sezione <Link href="/decks">I miei Deck</Link> per vedere le
            statistiche.
          </p>
        </section>
      ) : (
        <>
          <AnalyticsPicker
            decks={data.decks}
            versions={data.versions}
            deckId={data.selectedDeck.id}
            versionId={data.selectedVersion?.id ?? null}
          />
          {!data.selectedVersion ? (
            <section className="vdl-version-empty">
              <p>Questo Deck non ha ancora una versione.</p>
            </section>
          ) : (
            <>
              <DeckAnalyticsView analytics={analytics} />
              <TestHandStatsView stats={testHandStats} />
            </>
          )}
        </>
      )}
    </>
  );
}