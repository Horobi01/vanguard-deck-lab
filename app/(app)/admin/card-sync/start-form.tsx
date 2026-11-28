"use client";

import { useActionState } from "react";
import { startApiSyncAction, startFileSyncAction, type SyncActionState } from "./actions";

export function StartApiSyncForm() {
  const [state, formAction, pending] = useActionState(
    startApiSyncAction,
    {} as SyncActionState
  );

  return (
    <form action={formAction} className="vdl-sync-form">
      <div className="vdl-field">
        <label htmlFor="sync-expansions">ID delle espansioni</label>
        <input
          id="sync-expansions"
          name="expansions"
          className="vdl-input"
          placeholder="261, 260"
          required
          autoComplete="off"
          spellCheck={false}
        />
        <small className="vdl-sync-hint">
          Uno o più ID separati da virgola (massimo 20). Legge solo le carte Standard.
        </small>
      </div>
      <div className="vdl-sync-actions">
        <button type="submit" className="vdl-btn" disabled={pending}>
          {pending ? "Lettura in corso..." : "Leggi dal sito ufficiale"}
        </button>
      </div>
      {state.error && (
        <p className="vdl-feedback vdl-feedback-error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function StartFileSyncForm() {
  const [state, formAction, pending] = useActionState(
    startFileSyncAction,
    {} as SyncActionState
  );

  return (
    <form action={formAction} className="vdl-sync-form">
      <div className="vdl-field">
        <label htmlFor="sync-file">File CSV o JSON</label>
        <input
          id="sync-file"
          name="file"
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="vdl-input"
          required
        />
        <small className="vdl-sync-hint">
          Le 19 colonne di cards.csv (obbligatorie: name e card_number). Massimo 25 MB.
        </small>
      </div>
      <div className="vdl-sync-actions">
        <button type="submit" className="vdl-btn" disabled={pending}>
          {pending ? "Importazione in corso..." : "Importa il file"}
        </button>
      </div>
      {state.error && (
        <p className="vdl-feedback vdl-feedback-error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}