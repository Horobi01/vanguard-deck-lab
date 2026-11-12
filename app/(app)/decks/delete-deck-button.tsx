"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { deleteDeckAction, type DeckActionState } from "./actions";

const INITIAL_STATE: DeckActionState = {};

export default function DeleteDeckButton({ deckId }: { deckId: string }) {
  const [state, formAction, pending] = useActionState(
    deleteDeckAction.bind(null, deckId),
    INITIAL_STATE
  );
  const router = useRouter();

  useEffect(() => {
    if (state.success) {
      router.push("/decks");
      router.refresh();
    }
  }, [router, state.success]);

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm("Eliminare definitivamente questo Deck e tutte le sue versioni?")) {
          event.preventDefault();
        }
      }}
    >
      <button
        type="submit"
        className="vdl-delete-deck-btn"
        aria-label="Elimina Deck"
        title="Elimina Deck"
        disabled={pending}
      >
        {pending ? "…" : "×"}
      </button>
      {state.error && <span className="vdl-delete-deck-error" role="alert">{state.error}</span>}
    </form>
  );
}
