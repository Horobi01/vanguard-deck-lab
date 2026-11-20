"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { withUser } from "@/lib/db";

export type FriendActionState = {
  error?: string;
  success?: string;
};

export type FriendRelation = "friend" | "sent" | "received" | "none";

export type UserSearchResult = {
  userId: string;
  username: string;
  displayName: string | null;
  relation: FriendRelation;
  friendshipId: string | null;
};

export type UserSearchState = {
  error?: string;
  query?: string;
  results?: UserSearchResult[];
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_SEARCH_LENGTH = 3;
const SEARCH_LIMIT = 20;
const PERMISSIONS = ["read", "edit"];

function formString(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function postgresCode(error: unknown): string | null {
  return typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string"
    ? error.code
    : null;
}

// Gli id utente di Better Auth sono testo, non UUID.
function isUserId(value: string) {
  return value.length > 0 && value.length <= 128;
}

export async function searchUsersAction(
  _previousState: UserSearchState,
  formData: FormData
): Promise<UserSearchState> {
  const user = await requireUser();
  const query = formString(formData, "q").slice(0, 60);
  if (query.length < MIN_SEARCH_LENGTH) {
    return { error: `Inserisci almeno ${MIN_SEARCH_LENGTH} caratteri.`, query };
  }
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;

  const results = await withUser(user.id, async (client) => {
    const rows = await client.query<{
      user_id: string;
      username: string;
      display_name: string | null;
      friendship_id: string | null;
      status: string | null;
      requester_id: string | null;
    }>(
      `SELECT p.user_id, p.username, p.display_name,
              f.id AS friendship_id, f.status::text AS status, f.requester_id
         FROM user_profile p
         LEFT JOIN friendship f
           ON (f.requester_id = $1 AND f.addressee_id = p.user_id)
           OR (f.addressee_id = $1 AND f.requester_id = p.user_id)
        WHERE p.user_id <> $1
          AND (p.username ILIKE $2 OR p.display_name ILIKE $2)
        ORDER BY lower(p.username)
        LIMIT ${SEARCH_LIMIT}`,
      [user.id, pattern]
    );
    return rows.rows.map((row): UserSearchResult => {
      const relation: FriendRelation =
        row.status === "accepted"
          ? "friend"
          : row.status === "pending"
            ? row.requester_id === user.id
              ? "sent"
              : "received"
            : "none";
      return {
        userId: row.user_id,
        username: row.username,
        displayName: row.display_name,
        relation,
        friendshipId: relation === "received" ? row.friendship_id : null,
      };
    });
  });

  return { query, results };
}

export async function sendFriendRequestAction(
  targetUserId: string,
  _previousState: FriendActionState,
  _formData: FormData
): Promise<FriendActionState> {
  void _previousState;
  void _formData;
  const user = await requireUser();
  if (!isUserId(targetUserId) || targetUserId === user.id) {
    return { error: "Utente non valido." };
  }

  try {
    const result = await withUser(user.id, async (client) => {
      const target = await client.query(
        "SELECT 1 FROM user_profile WHERE user_id = $1",
        [targetUserId]
      );
      if (!target.rowCount) return { error: "Utente non trovato." };

      const existing = await client.query<{
        id: string;
        requester_id: string;
        status: string;
      }>(
        `SELECT id, requester_id, status::text AS status
           FROM friendship
          WHERE least(requester_id, addressee_id) = least($1::text, $2::text)
            AND greatest(requester_id, addressee_id) = greatest($1::text, $2::text)`,
        [user.id, targetUserId]
      );
      const row = existing.rows[0];
      if (row?.status === "accepted") return { error: "Siete già amici." };
      if (row?.status === "pending") {
        return {
          error:
            row.requester_id === user.id
              ? "Hai già inviato una richiesta a questo utente."
              : "Questo utente ti ha già inviato una richiesta: accettala dalle richieste ricevute.",
        };
      }
      // Eventuale richiesta rifiutata di versioni precedenti: va tolta per poterne inviare una nuova.
      if (row) await client.query("DELETE FROM friendship WHERE id = $1", [row.id]);

      await client.query(
        `INSERT INTO friendship (requester_id, addressee_id, status)
         VALUES ($1, $2, 'pending')`,
        [user.id, targetUserId]
      );
      return { success: "Richiesta inviata." };
    });

    if (!("error" in result)) revalidatePath("/friends");
    return result;
  } catch (error) {
    if (postgresCode(error) === "23505") {
      return { error: "Esiste già una richiesta o un'amicizia con questo utente." };
    }
    throw error;
  }
}

export async function acceptFriendRequestAction(
  friendshipId: string,
  _previousState: FriendActionState,
  _formData: FormData
): Promise<FriendActionState> {
  void _previousState;
  void _formData;
  const user = await requireUser();
  if (!UUID_PATTERN.test(friendshipId)) return { error: "Richiesta non valida." };

  const updated = await withUser(user.id, (client) =>
    client.query(
      `UPDATE friendship
          SET status = 'accepted'
        WHERE id = $1 AND addressee_id = $2 AND status = 'pending'`,
      [friendshipId, user.id]
    )
  );
  if (!updated.rowCount) {
    return { error: "Richiesta non trovata o già gestita." };
  }
  revalidatePath("/friends");
  return { success: "Richiesta accettata." };
}

export async function rejectFriendRequestAction(
  friendshipId: string,
  _previousState: FriendActionState,
  _formData: FormData
): Promise<FriendActionState> {
  void _previousState;
  void _formData;
  const user = await requireUser();
  if (!UUID_PATTERN.test(friendshipId)) return { error: "Richiesta non valida." };

  // Il rifiuto elimina la riga: il richiedente potrà inviare una nuova richiesta.
  const deleted = await withUser(user.id, (client) =>
    client.query(
      `DELETE FROM friendship
        WHERE id = $1 AND addressee_id = $2 AND status = 'pending'`,
      [friendshipId, user.id]
    )
  );
  if (!deleted.rowCount) {
    return { error: "Richiesta non trovata o già gestita." };
  }
  revalidatePath("/friends");
  return { success: "Richiesta rifiutata." };
}

export async function removeFriendAction(
  friendUserId: string,
  _previousState: FriendActionState,
  _formData: FormData
): Promise<FriendActionState> {
  void _previousState;
  void _formData;
  const user = await requireUser();
  if (!isUserId(friendUserId) || friendUserId === user.id) {
    return { error: "Utente non valido." };
  }

  // remove_friend elimina l'amicizia e revoca le condivisioni tra i due (migrazione 008).
  const result = await withUser(user.id, (client) =>
    client.query<{ removed: boolean }>(
      "SELECT remove_friend($1) AS removed",
      [friendUserId]
    )
  );
  if (!result.rows[0]?.removed) return { error: "Amicizia non trovata." };

  revalidatePath("/friends");
  revalidatePath("/decks/[id]", "page");
  return { success: "Amico rimosso." };
}

export async function shareDeckAction(
  _previousState: FriendActionState,
  formData: FormData
): Promise<FriendActionState> {
  void _previousState;
  const user = await requireUser();
  const deckId = formString(formData, "deckId");
  const friendId = formString(formData, "friendId");
  const permission = formString(formData, "permission");
  if (!UUID_PATTERN.test(deckId)) return { error: "Seleziona un Deck." };
  if (!isUserId(friendId) || friendId === user.id) {
    return { error: "Seleziona un amico." };
  }
  if (!PERMISSIONS.includes(permission)) return { error: "Permesso non valido." };

  const result = await withUser(user.id, async (client) => {
    const owned = await client.query(
      "SELECT 1 FROM deck WHERE id = $1 AND owner_id = $2",
      [deckId, user.id]
    );
    if (!owned.rowCount) {
      return { error: "Puoi condividere solo i Deck di cui sei proprietario." };
    }
    const friends = await client.query<{ ok: boolean }>(
      "SELECT are_friends($1, $2) AS ok",
      [user.id, friendId]
    );
    if (!friends.rows[0]?.ok) {
      return { error: "Puoi condividere i Deck solo con i tuoi amici." };
    }
    // Se il Deck è già condiviso con quell'amico si aggiorna solo il permesso.
    await client.query(
      `INSERT INTO deck_share (deck_id, shared_with_id, permission)
       VALUES ($1, $2, $3::share_permission)
       ON CONFLICT (deck_id, shared_with_id)
       DO UPDATE SET permission = EXCLUDED.permission`,
      [deckId, friendId, permission]
    );
    return { success: "Deck condiviso." };
  });

  if ("error" in result) return result;
  revalidatePath("/friends");
  revalidatePath(`/decks/${deckId}`);
  return result;
}

export async function updateDeckSharePermissionAction(
  shareId: string,
  _previousState: FriendActionState,
  formData: FormData
): Promise<FriendActionState> {
  void _previousState;
  const user = await requireUser();
  const permission = formString(formData, "permission");
  if (!UUID_PATTERN.test(shareId)) return { error: "Condivisione non valida." };
  if (!PERMISSIONS.includes(permission)) return { error: "Permesso non valido." };

  const updated = await withUser(user.id, (client) =>
    client.query<{ deck_id: string }>(
      `UPDATE deck_share s
          SET permission = $2::share_permission
         FROM deck d
        WHERE s.id = $1 AND d.id = s.deck_id AND d.owner_id = $3
        RETURNING s.deck_id`,
      [shareId, permission, user.id]
    )
  );
  const deckId = updated.rows[0]?.deck_id;
  if (!deckId) return { error: "Condivisione non trovata." };

  revalidatePath("/friends");
  revalidatePath(`/decks/${deckId}`);
  return { success: "Permesso aggiornato." };
}

export async function revokeDeckShareAction(
  shareId: string,
  _previousState: FriendActionState,
  _formData: FormData
): Promise<FriendActionState> {
  void _previousState;
  void _formData;
  const user = await requireUser();
  if (!UUID_PATTERN.test(shareId)) return { error: "Condivisione non valida." };

  const deleted = await withUser(user.id, (client) =>
    client.query<{ deck_id: string }>(
      `DELETE FROM deck_share s
        USING deck d
        WHERE s.id = $1 AND d.id = s.deck_id AND d.owner_id = $2
        RETURNING s.deck_id`,
      [shareId, user.id]
    )
  );
  const deckId = deleted.rows[0]?.deck_id;
  if (!deckId) return { error: "Condivisione non trovata." };

  revalidatePath("/friends");
  revalidatePath(`/decks/${deckId}`);
  return { success: "Accesso revocato." };
}