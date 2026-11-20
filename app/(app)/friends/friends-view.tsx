"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  acceptFriendRequestAction,
  rejectFriendRequestAction,
  removeFriendAction,
  revokeDeckShareAction,
  searchUsersAction,
  sendFriendRequestAction,
  shareDeckAction,
  updateDeckSharePermissionAction,
  type FriendActionState,
  type FriendRelation,
  type UserSearchResult,
  type UserSearchState,
} from "./actions";
import {
  ActionButton,
  PersonName,
  permissionLabel,
  type Person,
  type SharePermission,
} from "./parts";

export type FriendRequest = Person & { friendshipId: string };

export type OwnedDeck = {
  id: string;
  name: string;
  nation: string | null;
  archetype: string | null;
};

export type OutgoingShare = {
  id: string;
  deckId: string;
  permission: SharePermission;
  recipient: Person;
};

export type ReceivedDeck = {
  id: string;
  name: string;
  nation: string | null;
  archetype: string | null;
  permission: SharePermission;
  versionNumber: number | null;
  owner: Person;
};

type Tab = "friends" | "shared" | "received";

const INITIAL_ACTION_STATE: FriendActionState = {};
const INITIAL_SEARCH_STATE: UserSearchState = {};

export default function FriendsView({
  friends,
  requests,
  ownedDecks,
  outgoingShares,
  receivedDecks,
}: {
  friends: Person[];
  requests: FriendRequest[];
  ownedDecks: OwnedDeck[];
  outgoingShares: OutgoingShare[];
  receivedDecks: ReceivedDeck[];
}) {
  const [tab, setTab] = useState<Tab>("friends");

  return (
    <div className="vdl-fr">
      <div className="vdl-tabs" role="tablist" aria-label="Amici e Deck condivisi">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "friends"}
          className={tab === "friends" ? "is-selected" : ""}
          onClick={() => setTab("friends")}
        >
          Amici <span className="vdl-mono">{friends.length}</span>
          {requests.length > 0 && (
            <span className="vdl-fr-badge vdl-mono">{requests.length} nuove</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "shared"}
          className={tab === "shared" ? "is-selected" : ""}
          onClick={() => setTab("shared")}
        >
          Condivisi da me <span className="vdl-mono">{outgoingShares.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "received"}
          className={tab === "received" ? "is-selected" : ""}
          onClick={() => setTab("received")}
        >
          Ricevuti <span className="vdl-mono">{receivedDecks.length}</span>
        </button>
      </div>

      <div className="vdl-fr-panel" role="tabpanel">
        {tab === "friends" && <FriendsTab friends={friends} requests={requests} />}
        {tab === "shared" && (
          <SharedTab
            friends={friends}
            ownedDecks={ownedDecks}
            outgoingShares={outgoingShares}
          />
        )}
        {tab === "received" && <ReceivedTab decks={receivedDecks} />}
      </div>
    </div>
  );
}

/* ---------- Scheda Amici ---------- */

function FriendsTab({
  friends,
  requests,
}: {
  friends: Person[];
  requests: FriendRequest[];
}) {
  return (
    <>
      <section className="vdl-fr-block" aria-labelledby="friends-search-title">
        <h2 id="friends-search-title" className="vdl-section-title">Cerca utenti</h2>
        <UserSearch />
      </section>

      {requests.length > 0 && (
        <section className="vdl-fr-block" aria-labelledby="friends-requests-title">
          <h2 id="friends-requests-title" className="vdl-section-title">Richieste ricevute</h2>
          <ul className="vdl-fr-list">
            {requests.map((request) => (
              <li className="vdl-fr-item" key={request.friendshipId}>
                <PersonName person={request} />
                <span className="vdl-fr-actions">
                  <ActionButton
                    action={acceptFriendRequestAction.bind(null, request.friendshipId)}
                    label="Accetta"
                    pendingLabel="Accettazione..."
                  />
                  <ActionButton
                    action={rejectFriendRequestAction.bind(null, request.friendshipId)}
                    label="Rifiuta"
                    pendingLabel="Rifiuto..."
                  />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="vdl-fr-block" aria-labelledby="friends-list-title">
        <h2 id="friends-list-title" className="vdl-section-title">I miei amici</h2>
        {friends.length === 0 ? (
          <p className="vdl-count">Non hai ancora amici. Cerca un utente per inviargli una richiesta.</p>
        ) : (
          <ul className="vdl-fr-list">
            {friends.map((friend) => (
              <FriendRow key={friend.userId} friend={friend} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function UserSearch() {
  const [query, setQuery] = useState("");
  const [state, action, pending] = useActionState(searchUsersAction, INITIAL_SEARCH_STATE);

  return (
    <div className="vdl-fr-search">
      <form action={action} className="vdl-fr-search-form">
        <div className="vdl-field">
          <label htmlFor="friends-search">Username o nome</label>
          <input
            id="friends-search"
            name="q"
            className="vdl-input"
            value={query}
            maxLength={60}
            placeholder="Almeno 3 caratteri"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <button type="submit" className="vdl-btn" disabled={pending}>
          {pending ? "Ricerca..." : "Cerca"}
        </button>
      </form>
      {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
      {state.results &&
        (state.results.length === 0 ? (
          <p className="vdl-count">Nessun utente trovato per «{state.query}».</p>
        ) : (
          <ul className="vdl-fr-list">
            {state.results.map((result) => (
              <SearchRow key={`${state.query}:${result.userId}`} result={result} />
            ))}
          </ul>
        ))}
    </div>
  );
}

function SearchRow({ result }: { result: UserSearchResult }) {
  const [relation, setRelation] = useState<FriendRelation>(result.relation);

  return (
    <li className="vdl-fr-item">
      <PersonName person={result} />
      <span className="vdl-fr-actions">
        {relation === "friend" && <span className="vdl-fr-status">Già amici</span>}
        {relation === "sent" && <span className="vdl-fr-status">Richiesta inviata</span>}
        {relation === "received" && result.friendshipId && (
          <>
            <ActionButton
              action={acceptFriendRequestAction.bind(null, result.friendshipId)}
              label="Accetta"
              pendingLabel="Accettazione..."
              onDone={() => setRelation("friend")}
            />
            <ActionButton
              action={rejectFriendRequestAction.bind(null, result.friendshipId)}
              label="Rifiuta"
              pendingLabel="Rifiuto..."
              onDone={() => setRelation("none")}
            />
          </>
        )}
        {relation === "none" && (
          <ActionButton
            action={sendFriendRequestAction.bind(null, result.userId)}
            label="Invia richiesta"
            pendingLabel="Invio..."
            onDone={() => setRelation("sent")}
          />
        )}
      </span>
    </li>
  );
}

function FriendRow({ friend }: { friend: Person }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="vdl-fr-item">
      <PersonName person={friend} />
      <span className="vdl-fr-actions">
        {confirming ? (
          <>
            <span className="vdl-fr-status">Le condivisioni tra voi verranno revocate.</span>
            <ActionButton
              action={removeFriendAction.bind(null, friend.userId)}
              label="Conferma rimozione"
              pendingLabel="Rimozione..."
              danger
            />
            <button
              type="button"
              className="vdl-quiet-button"
              onClick={() => setConfirming(false)}
            >
              Annulla
            </button>
          </>
        ) : (
          <button
            type="button"
            className="vdl-quiet-button"
            onClick={() => setConfirming(true)}
          >
            Rimuovi
          </button>
        )}
      </span>
    </li>
  );
}

/* ---------- Scheda Condivisi da me ---------- */

function SharedTab({
  friends,
  ownedDecks,
  outgoingShares,
}: {
  friends: Person[];
  ownedDecks: OwnedDeck[];
  outgoingShares: OutgoingShare[];
}) {
  const sharedDecks = ownedDecks.filter((deck) =>
    outgoingShares.some((share) => share.deckId === deck.id)
  );

  return (
    <>
      <section className="vdl-fr-block" aria-labelledby="share-create-title">
        <h2 id="share-create-title" className="vdl-section-title">Condividi un Deck</h2>
        <ShareCreateForm decks={ownedDecks} friends={friends} />
      </section>

      <section className="vdl-fr-block" aria-labelledby="share-list-title">
        <h2 id="share-list-title" className="vdl-section-title">Deck condivisi</h2>
        {sharedDecks.length === 0 ? (
          <p className="vdl-count">Non hai ancora condiviso nessun Deck.</p>
        ) : (
          sharedDecks.map((deck) => (
            <div key={deck.id}>
              <h3 className="vdl-fr-deck-title">
                <Link href={`/decks/${deck.id}`} className="vdl-fr-link">{deck.name}</Link>
                <span className="vdl-fr-handle">
                  {[deck.nation, deck.archetype].filter(Boolean).join(" · ")}
                </span>
              </h3>
              <ul className="vdl-fr-list">
                {outgoingShares
                  .filter((share) => share.deckId === deck.id)
                  .map((share) => (
                    <OutgoingShareRow key={share.id} share={share} />
                  ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </>
  );
}

function ShareCreateForm({
  decks,
  friends,
}: {
  decks: OwnedDeck[];
  friends: Person[];
}) {
  const [deckId, setDeckId] = useState("");
  const [friendId, setFriendId] = useState("");
  const [permission, setPermission] = useState<SharePermission>("read");
  const [state, action, pending] = useActionState(shareDeckAction, INITIAL_ACTION_STATE);

  if (decks.length === 0) {
    return <p className="vdl-count">Non hai ancora Deck da condividere.</p>;
  }
  if (friends.length === 0) {
    return (
      <p className="vdl-count">
        Per condividere un Deck aggiungi prima almeno un amico dalla scheda Amici.
      </p>
    );
  }

  return (
    <>
      <form action={action} className="vdl-fr-share-form">
        <div className="vdl-field">
          <label htmlFor="share-deck">Deck</label>
          <select
            id="share-deck"
            name="deckId"
            className="vdl-input"
            value={deckId}
            onChange={(event) => setDeckId(event.target.value)}
          >
            <option value="">Seleziona…</option>
            {decks.map((deck) => (
              <option key={deck.id} value={deck.id}>{deck.name}</option>
            ))}
          </select>
        </div>
        <div className="vdl-field">
          <label htmlFor="share-friend">Amico</label>
          <select
            id="share-friend"
            name="friendId"
            className="vdl-input"
            value={friendId}
            onChange={(event) => setFriendId(event.target.value)}
          >
            <option value="">Seleziona…</option>
            {friends.map((friend) => (
              <option key={friend.userId} value={friend.userId}>
                {friend.displayName ? `${friend.displayName} (@${friend.username})` : friend.username}
              </option>
            ))}
          </select>
        </div>
        <div className="vdl-field">
          <label htmlFor="share-permission">Permesso</label>
          <select
            id="share-permission"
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
          className="vdl-btn"
          disabled={pending || !deckId || !friendId}
        >
          {pending ? "Condivisione..." : "Condividi"}
        </button>
      </form>
      <p className="vdl-count vdl-fr-note">
        Chi ha il permesso di modifica salva le sue modifiche come nuova versione del Deck.
        Condividere di nuovo con lo stesso amico ne aggiorna il permesso.
      </p>
      {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
      {state.success && <p className="vdl-feedback vdl-feedback-success">{state.success}</p>}
    </>
  );
}

function OutgoingShareRow({ share }: { share: OutgoingShare }) {
  const [permission, setPermission] = useState<SharePermission>(share.permission);
  const [state, action, pending] = useActionState(
    updateDeckSharePermissionAction.bind(null, share.id),
    INITIAL_ACTION_STATE
  );

  return (
    <li className="vdl-fr-item">
      <PersonName person={share.recipient} />
      <span className="vdl-fr-actions">
        <form action={action} className="vdl-fr-inline">
          <label className="vdl-sr-only" htmlFor={`permission-${share.id}`}>
            Permesso per {share.recipient.username}
          </label>
          <select
            id={`permission-${share.id}`}
            name="permission"
            className="vdl-input vdl-fr-select"
            value={permission}
            onChange={(event) => setPermission(event.target.value as SharePermission)}
          >
            <option value="read">Sola lettura</option>
            <option value="edit">Modifica</option>
          </select>
          <button
            type="submit"
            className="vdl-quiet-button"
            disabled={pending || permission === share.permission}
          >
            {pending ? "Salvataggio..." : "Aggiorna"}
          </button>
        </form>
        <ActionButton
          action={revokeDeckShareAction.bind(null, share.id)}
          label="Revoca accesso"
          pendingLabel="Revoca..."
          danger
        />
      </span>
      {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
    </li>
  );
}

/* ---------- Scheda Ricevuti ---------- */

function ReceivedTab({ decks }: { decks: ReceivedDeck[] }) {
  if (decks.length === 0) {
    return <p className="vdl-count">Nessun amico ha ancora condiviso un Deck con te.</p>;
  }

  return (
    <section className="vdl-fr-block" aria-labelledby="received-title">
      <h2 id="received-title" className="vdl-section-title">Deck ricevuti</h2>
      <div className="vdl-fr-table-wrap">
        <table className="vdl-an-table">
          <thead>
            <tr>
              <th scope="col">Deck</th>
              <th scope="col">Proprietario</th>
              <th scope="col">Permesso</th>
              <th scope="col">Versione attiva</th>
            </tr>
          </thead>
          <tbody>
            {decks.map((deck) => (
              <tr key={deck.id}>
                <td>
                  <Link href={`/decks/${deck.id}`} className="vdl-fr-link">{deck.name}</Link>
                  <span className="vdl-an-code">
                    {[deck.nation, deck.archetype].filter(Boolean).join(" · ")}
                  </span>
                </td>
                <td><PersonName person={deck.owner} /></td>
                <td>{permissionLabel(deck.permission)}</td>
                <td>
                  {deck.versionNumber ? (
                    <span className="vdl-mono">v{deck.versionNumber}</span>
                  ) : (
                    <span className="vdl-quiet">Nessuna versione</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}