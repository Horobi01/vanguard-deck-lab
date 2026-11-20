"use client";

import { useActionState } from "react";
import type { FriendActionState } from "./actions";

export type Person = {
  userId: string;
  username: string;
  displayName: string | null;
};

export type SharePermission = "read" | "edit";

const INITIAL_STATE: FriendActionState = {};

export function permissionLabel(permission: SharePermission) {
  return permission === "edit" ? "Modifica" : "Sola lettura";
}

export function PersonName({ person }: { person: Person }) {
  return (
    <span className="vdl-fr-person">
      <strong>{person.displayName || person.username}</strong>
      {person.displayName ? (
        <span className="vdl-mono vdl-fr-handle">@{person.username}</span>
      ) : null}
    </span>
  );
}

// Pulsante di un'azione senza campi: mostra l'attesa e l'eventuale errore accanto al pulsante.
export function ActionButton({
  action,
  label,
  pendingLabel,
  danger = false,
  onDone,
}: {
  action: (
    previousState: FriendActionState,
    formData: FormData
  ) => Promise<FriendActionState>;
  label: string;
  pendingLabel: string;
  danger?: boolean;
  onDone?: () => void;
}) {
  const [state, formAction, pending] = useActionState(
    async (previousState: FriendActionState, formData: FormData) => {
      const result = await action(previousState, formData);
      if (result.success) onDone?.();
      return result;
    },
    INITIAL_STATE
  );

  return (
    <form action={formAction} className="vdl-fr-inline">
      <button
        type="submit"
        className={`vdl-quiet-button${danger ? " vdl-fr-danger" : ""}`}
        disabled={pending}
      >
        {pending ? pendingLabel : label}
      </button>
      {state.error && (
        <span className="vdl-feedback vdl-feedback-error">{state.error}</span>
      )}
    </form>
  );
}