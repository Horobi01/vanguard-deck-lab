import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import FriendsView, {
  type FriendRequest,
  type OutgoingShare,
  type OwnedDeck,
  type ReceivedDeck,
} from "./friends-view";
import type { Person, SharePermission } from "./parts";

export const instant = false;

type PersonRow = {
  user_id: string;
  username: string;
  display_name: string | null;
};

const toPerson = (row: PersonRow): Person => ({
  userId: row.user_id,
  username: row.username,
  displayName: row.display_name,
});

export default async function FriendsPage() {
  const user = await requireUser();

  const data = await withUser(user.id, async (client) => {
    const [friendsResult, requestsResult, decksResult, sharesResult, receivedResult] =
      await Promise.all([
        client.query<PersonRow>(
          `SELECT p.user_id, p.username, p.display_name
             FROM friendship f
             JOIN user_profile p
               ON p.user_id = CASE WHEN f.requester_id = $1
                                   THEN f.addressee_id ELSE f.requester_id END
            WHERE f.status = 'accepted' AND $1 IN (f.requester_id, f.addressee_id)
            ORDER BY lower(p.username)`,
          [user.id]
        ),
        client.query<PersonRow & { friendship_id: string }>(
          `SELECT f.id AS friendship_id, p.user_id, p.username, p.display_name
             FROM friendship f
             JOIN user_profile p ON p.user_id = f.requester_id
            WHERE f.status = 'pending' AND f.addressee_id = $1
            ORDER BY f.created_at DESC`,
          [user.id]
        ),
        client.query<{
          id: string;
          name: string;
          nation: string | null;
          archetype: string | null;
        }>(
          `SELECT id, name, nation, archetype
             FROM deck
            WHERE owner_id = $1
            ORDER BY lower(name)`,
          [user.id]
        ),
        client.query<PersonRow & { id: string; deck_id: string; permission: string }>(
          `SELECT s.id, s.deck_id, s.permission::text AS permission,
                  p.user_id, p.username, p.display_name
             FROM deck_share s
             JOIN deck d ON d.id = s.deck_id
             JOIN user_profile p ON p.user_id = s.shared_with_id
            WHERE d.owner_id = $1
            ORDER BY lower(p.username)`,
          [user.id]
        ),
        client.query<
          PersonRow & {
            id: string;
            name: string;
            nation: string | null;
            archetype: string | null;
            permission: string;
            version_number: number | null;
          }
        >(
          `SELECT d.id, d.name, d.nation, d.archetype, s.permission::text AS permission,
                  v.version_number, p.user_id, p.username, p.display_name
             FROM deck_share s
             JOIN deck d ON d.id = s.deck_id
             JOIN user_profile p ON p.user_id = d.owner_id
             LEFT JOIN deck_version v ON v.deck_id = d.id AND v.is_active
            WHERE s.shared_with_id = $1
            ORDER BY d.updated_at DESC, d.name`,
          [user.id]
        ),
      ]);

    const friends: Person[] = friendsResult.rows.map(toPerson);
    const requests: FriendRequest[] = requestsResult.rows.map((row) => ({
      ...toPerson(row),
      friendshipId: row.friendship_id,
    }));
    const ownedDecks: OwnedDeck[] = decksResult.rows;
    const outgoingShares: OutgoingShare[] = sharesResult.rows.map((row) => ({
      id: row.id,
      deckId: row.deck_id,
      permission: row.permission as SharePermission,
      recipient: toPerson(row),
    }));
    const receivedDecks: ReceivedDeck[] = receivedResult.rows.map((row) => ({
      id: row.id,
      name: row.name,
      nation: row.nation,
      archetype: row.archetype,
      permission: row.permission as SharePermission,
      versionNumber: row.version_number,
      owner: toPerson(row),
    }));
    return { friends, requests, ownedDecks, outgoingShares, receivedDecks };
  });

  return (
    <>
      <div className="vdl-head">
        <h1>Amici e Deck condivisi</h1>
      </div>
      <FriendsView
        friends={data.friends}
        requests={data.requests}
        ownedDecks={data.ownedDecks}
        outgoingShares={data.outgoingShares}
        receivedDecks={data.receivedDecks}
      />
    </>
  );
}