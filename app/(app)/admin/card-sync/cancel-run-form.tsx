"use client";

import { useActionState } from "react";
import { cancelRunAction, type SyncActionState } from "./actions";

export default function CancelRunForm({ runId }: { runId: string }) {
  const [state, formAction, pending] = useActionState(
    cancelRunAction.bind(null, runId),
    {} as SyncActionState
  );

  return (
    <form action={formAction} className="vdl-sync-inline">
      <button type="submit" className="vdl-quiet-button vdl-sync-danger-btn" disabled={pending}>
        Annulla sincronizzazione
      </button>
      {state.error && (
        <span className="vdl-feedback vdl-feedback-error" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}