"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  revokeDeckShareAction,
  shareDeckAction,
  type FriendActionState,
} from "../friends/actions";
import {
  ActionButton,
  PersonName,
  permissionLabel,
  type Person,
  type SharePermission,
} from "../friends/parts";

export type DeckShareEntry = {
  id: string;
  permission: SharePermission;
  recipient: Person;
};

const INITIAL_STATE: FriendActionState = {};

export default function DeckSharePanel({
  deckId,
  friends,
  shares,
}: {
  deckId: string;
  friends: Person[];
  shares: DeckShareEntry[];
}) {
  const [friendId, setFriendId] = useState("");
  const [permission, setPermission] = useState<SharePermission>("read");
  const [state, action, pending] = useActionState(shareDeckAction, INITIAL_STATE);

  return (
    <section className="vdl-share" aria-labelledby="deck-share-title">
      <h3 id="deck-share-title" className="vdl-share-title">Condivisione</h3>

      {friends.length === 0 ? (
        <p className="vdl-count">
          Per condividere questo Deck aggiungi prima degli amici dalla sezione{" "}
          <Link href="/friends" className="vdl-fr-link">Amici</Link>.
        </p>
      ) : (
        <>
          <form action={action} className="vdl-share-form">
            <input type="hidden" name="deckId" value={deckId} />
            <div className="vdl-field">
              <label htmlFor="deck-share-friend">Amico</label>
              <select
                id="deck-share-friend"
                name="friendId"
                className="vdl-input"
                value={friendId}
                onChange={(event) => setFriendId(event.target.value)}
              >
                <option value="">Seleziona…</option>
                {friends.map((friend) => (
                  <option key={friend.userId} value={friend.userId}>
                    {friend.displayName
                      ? `${friend.displayName} (@${friend.username})`
                      : friend.username}
                  </option>
                ))}
              </select>
            </div>
            <div className="vdl-field">
              <label htmlFor="deck-share-permission">Permesso</label>
              <select
                id="deck-share-permission"
                name="permission"
                className="vdl-input"
                value={permission}
                onChange={(event) => setPermission(event.target.value as SharePermission)}
              >
                <option value="read">Sola lettura</option>
                <option value="edit">Modifica</option>
              </select>
            </div>
            <button
              type="submit"
              className="vdl-quiet-button"
              disabled={pending || !friendId}
            >
              {pending ? "Condivisione..." : "Condividi"}
            </button>
          </form>
          <p className="vdl-count vdl-fr-note">
            Condividere di nuovo con lo stesso amico ne aggiorna il permesso.
          </p>
          {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
          {state.success && <p className="vdl-feedback vdl-feedback-success">{state.success}</p>}
        </>
      )}

      {shares.length === 0 ? (
        <p className="vdl-count">Questo Deck non è condiviso con nessuno.</p>
      ) : (
        <ul className="vdl-fr-list">
          {shares.map((share) => (
            <li className="vdl-fr-item" key={share.id}>
              <span className="vdl-fr-person">
                <PersonName person={share.recipient} />
                <span className="vdl-fr-status">{permissionLabel(share.permission)}</span>
              </span>
              <ActionButton
                action={revokeDeckShareAction.bind(null, share.id)}
                label="Revoca"
                pendingLabel="Revoca..."
                danger
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}