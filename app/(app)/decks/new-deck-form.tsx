"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createDeckAction, type DeckActionState } from "./actions";

const initialState: DeckActionState = {};

export default function NewDeckForm({
  nations,
}: {
  nations: string[];
}) {
  const [state, formAction, pending] = useActionState(createDeckAction, initialState);
  const router = useRouter();

  useEffect(() => {
    if (state.deckId) router.push(`/decks/${state.deckId}`);
  }, [router, state.deckId]);

  return (
    <details className="vdl-deck-create">
      <summary className="vdl-btn">Crea Deck</summary>
      <form action={formAction} className="vdl-deck-create-form">
        <div className="vdl-field">
          <label htmlFor="new-deck-name">Nome Deck</label>
          <input
            id="new-deck-name"
            className="vdl-input"
            name="name"
            maxLength={100}
            placeholder="Es. Dragon Empire — test BO1"
            required
          />
        </div>
        <div className="vdl-deck-create-grid">
          <div className="vdl-field">
            <label htmlFor="new-deck-nation">Nation</label>
            <select id="new-deck-nation" className="vdl-input" name="nation" defaultValue="">
              <option value="">Da definire</option>
              {nations.map((nation) => (
                <option key={nation} value={nation}>
                  {nation}
                </option>
              ))}
            </select>
          </div>
          <div className="vdl-field">
            <label htmlFor="new-deck-archetype">Vanguard / archetipo</label>
            <input
              id="new-deck-archetype"
              className="vdl-input"
              name="archetype"
              maxLength={120}
              placeholder="Opzionale"
            />
          </div>
        </div>
        <div className="vdl-field">
          <label htmlFor="new-deck-description">Descrizione</label>
          <textarea
            id="new-deck-description"
            className="vdl-input vdl-textarea"
            name="description"
            maxLength={2000}
            rows={2}
            placeholder="Note sul mazzo o sul testing"
          />
        </div>
        {state.error && <p className="vdl-feedback vdl-feedback-error">{state.error}</p>}
        <button type="submit" className="vdl-btn" disabled={pending}>
          {pending ? "Creazione..." : "Crea e apri il Deck"}
        </button>
      </form>
    </details>
  );
}
