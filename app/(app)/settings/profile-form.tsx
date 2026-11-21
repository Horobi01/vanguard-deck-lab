"use client";

import { useActionState, useState } from "react";
import { updateProfileAction, type SettingsActionState } from "./actions";

export default function ProfileForm({
  username: initialUsername,
  displayName: initialDisplayName,
}: {
  username: string;
  displayName: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateProfileAction,
    {} as SettingsActionState
  );
  const [username, setUsername] = useState(initialUsername);
  const [displayName, setDisplayName] = useState(initialDisplayName ?? "");

  return (
    <form action={formAction} className="vdl-set-form">
      <div className="vdl-field">
        <label htmlFor="set-username">Username</label>
        <input
          id="set-username"
          name="username"
          className="vdl-input"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          required
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9_]{3,30}"
          autoComplete="off"
          spellCheck={false}
        />
        <small className="vdl-set-hint">
          3-30 caratteri: lettere, numeri e underscore. Amicizie e condivisioni
          non cambiano.
        </small>
      </div>
      <div className="vdl-field">
        <label htmlFor="set-display-name">Nome visualizzato</label>
        <input
          id="set-display-name"
          name="displayName"
          className="vdl-input"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          maxLength={60}
          placeholder={username}
          autoComplete="off"
        />
        <small className="vdl-set-hint">
          Facoltativo, massimo 60 caratteri. Se lo lasci vuoto viene usato lo
          username.
        </small>
      </div>
      <div className="vdl-set-actions">
        <button type="submit" className="vdl-btn" disabled={pending}>
          Salva profilo
        </button>
      </div>
      {state.error && (
        <p className="vdl-feedback vdl-feedback-error" role="alert">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="vdl-feedback vdl-feedback-success" role="status">
          {state.success}
        </p>
      )}
    </form>
  );
}