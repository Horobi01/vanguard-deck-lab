import { notFound } from "next/navigation";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import type { Restriction, RuleCard } from "@/lib/deck-rules";
import DeckEditor from "../deck-editor";
import type { DeckShareEntry } from "../deck-share-panel";
import type { Person, SharePermission } from "../../friends/parts";

export const instant = false;

type Deck = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  nation: string | null;
  archetype: string | null;
  cover_image_url: string | null;
  is_favorite: boolean;
  permission: "read" | "edit" | null;
};

type Version = {
  id: string;
  version_number: number;
  label: string | null;
  revision_notes: string | null;
  is_active: boolean;
  created_at: Date;
  created_by_id: string | null;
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
  zone: "main" | "ride" | "g";
  ride_slot: "grade0" | "grade1" | "grade2" | "grade3" | "crest" | null;
  quantity: number;
};

type SearchCardRow = Omit<CardRow, "zone" | "ride_slot" | "quantity">;

type PersonRow = {
  user_id: string;
  username: string;
  display_name: string | null;
};

type ShareRow = PersonRow & { id: string; permission: string };

export default async function DeckPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
}) {
  const [{ id }, query, user] = await Promise.all([
    params,
    searchParams,
    requireUser(),
  ]);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const data = await withUser(user.id, async (client) => {
    const deckResult = await client.query<Deck>(
      `SELECT d.id, d.owner_id, d.name, d.description, d.nation, d.archetype,
              d.cover_image_url, d.is_favorite, s.permission::text AS permission
         FROM deck d
         LEFT JOIN deck_share s
           ON s.deck_id = d.id AND s.shared_with_id = $2
        WHERE d.id = $1`,
      [id, user.id]
    );
    const deck = deckResult.rows[0];
    if (!deck) return null;

    const isOwner = deck.owner_id === user.id;

    const [versionResult, nationsResult] = await Promise.all([
      client.query<Version>(
        `SELECT id, version_number, label, revision_notes, is_active, created_at, created_by_id
           FROM deck_version
          WHERE deck_id = $1
          ORDER BY version_number DESC`,
        [id]
      ),
      client.query<{ name: string }>("SELECT name FROM nation ORDER BY name"),
    ]);
    const versions = versionResult.rows;
    const requestedVersion = Array.isArray(query.version) ? query.version[0] : query.version;
    const selected =
      versions.find((version) => version.id === requestedVersion) ??
      versions.find((version) => version.is_active) ??
      versions[0] ??
      null;

    const [cardsResult, restrictionsResult, historyResult, searchResult, friendsResult, sharesResult] =
      await Promise.all([
        selected
          ? client.query<CardRow>(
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
                ORDER BY CASE dc.zone WHEN 'ride' THEN 0 WHEN 'g' THEN 1 ELSE 2 END,
                         CASE dc.ride_slot
                           WHEN 'grade0' THEN 0 WHEN 'grade1' THEN 1
                           WHEN 'grade2' THEN 2 WHEN 'grade3' THEN 3 WHEN 'crest' THEN 4
                           ELSE 5
                         END,
                         c.grade NULLS LAST, c.name`,
              [selected.id]
            )
          : Promise.resolve({ rows: [] as CardRow[] }),
        client.query<{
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
        ),
        selected
          ? client.query<{ locked: boolean }>(
              `SELECT (
                 EXISTS (SELECT 1 FROM deck_version WHERE id = $1 AND locked_at IS NOT NULL)
                 OR EXISTS (SELECT 1 FROM match WHERE deck_version_id = $1)
                 OR EXISTS (SELECT 1 FROM simulation WHERE deck_version_id = $1)
               ) AS locked`,
              [selected.id]
            )
          : Promise.resolve({ rows: [{ locked: false }] }),
        client.query<SearchCardRow>(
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
            WHERE ($1::text IS NULL OR c.nation IS NULL OR c.nation = $1)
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
            LIMIT 48`,
          [deck.nation]
        ),
        // Amici e condivisioni servono solo al proprietario (blocco Condivisione dei Dettagli Deck).
        isOwner
          ? client.query<PersonRow>(
              `SELECT p.user_id, p.username, p.display_name
                 FROM friendship f
                 JOIN user_profile p
                   ON p.user_id = CASE WHEN f.requester_id = $1
                                       THEN f.addressee_id ELSE f.requester_id END
                WHERE f.status = 'accepted' AND $1 IN (f.requester_id, f.addressee_id)
                ORDER BY lower(p.username)`,
              [user.id]
            )
          : Promise.resolve({ rows: [] as PersonRow[] }),
        isOwner
          ? client.query<ShareRow>(
              `SELECT s.id, s.permission::text AS permission,
                      p.user_id, p.username, p.display_name
                 FROM deck_share s
                 JOIN user_profile p ON p.user_id = s.shared_with_id
                WHERE s.deck_id = $1
                ORDER BY lower(p.username)`,
              [id]
            )
          : Promise.resolve({ rows: [] as ShareRow[] }),
      ]);

    const restrictions = new Map<string, Restriction>();
    for (const row of restrictionsResult.rows) {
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

    const toRuleCard = (card: SearchCardRow): RuleCard => ({
      id: card.id,
      name: card.name,
      cardNumber: card.card_number,
      type: card.type,
      nation: card.nation,
      grade: card.grade,
      triggerType: card.trigger_type,
      imageUrl: card.image_url,
      isPerfectGuard: card.is_perfect_guard,
      races: card.races,
    });

    const toPerson = (row: PersonRow): Person => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
    });

    return {
      deck,
      versions,
      selected,
      cards: cardsResult.rows.map((card) => ({
        card: toRuleCard(card),
        zone: card.zone,
        rideSlot: card.ride_slot,
        quantity: card.quantity,
      })),
      restrictions: [...restrictions.values()],
      locked: historyResult.rows[0]?.locked ?? false,
      initialCards: searchResult.rows.map(toRuleCard),
      nations: nationsResult.rows.map((row) => row.name),
      friends: friendsResult.rows.map(toPerson),
      shares: sharesResult.rows.map(
        (row): DeckShareEntry => ({
          id: row.id,
          permission: row.permission as SharePermission,
          recipient: toPerson(row),
        })
      ),
    };
  });

  if (!data) notFound();
  const editable =
    data.deck.owner_id === user.id || data.deck.permission === "edit";
  const owner = data.deck.owner_id === user.id;
  const locked =
    data.locked ||
    (!owner &&
      data.deck.permission === "edit" &&
      data.selected?.created_by_id !== user.id);

  return (
    <DeckEditor
      key={`${data.deck.id}:${data.selected?.id ?? "no-version"}`}
      deck={data.deck}
      versions={data.versions}
      selectedVersion={data.selected}
      cards={data.cards}
      initialCards={data.initialCards}
      restrictions={data.restrictions}
      nations={data.nations}
      editable={editable}
      owner={owner}
      locked={locked}
      friends={data.friends}
      shares={data.shares}
    />
  );
}