"use client";

import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_PASSWORD: "La password non è corretta.",
};

export default function DeleteAccount({ isLastAdmin }: { isLastAdmin: boolean }) {
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isLastAdmin) {
    return (
      <p className="vdl-set-warning">
        Sei l&apos;unico amministratore attivo: non puoi eliminare l&apos;account
        finché non c&apos;è un altro amministratore attivo.
      </p>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed || !password) return;
    setError(null);
    setPending(true);
    try {
      const { error: deleteError } = await authClient.deleteUser({ password });
      if (deleteError) {
        setError(
          (deleteError.code && ERROR_MESSAGES[deleteError.code]) ||
            "Eliminazione non riuscita. Riprova."
        );
        setPending(false);
        return;
      }
      window.location.assign("/login");
    } catch {
      setError("Eliminazione non riuscita. Riprova.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="vdl-set-form">
      <p className="vdl-set-warning">
        L&apos;eliminazione è definitiva e irreversibile. Vengono cancellati il tuo
        account e tutti i dati collegati: Deck, versioni, match, matchup, Test Hand
        salvati e condivisioni. I Deck che hai condiviso con altri utenti non
        saranno più accessibili.
      </p>
      <div className="vdl-field">
        <label htmlFor="set-delete-password">Password attuale</label>
        <input
          id="set-delete-password"
          type="password"
          className="vdl-input"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
      </div>
      <label className="vdl-set-check">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        <span>Ho capito che l&apos;operazione non può essere annullata.</span>
      </label>
      <div className="vdl-set-actions">
        <button
          type="submit"
          className="vdl-quiet-button vdl-set-danger-btn"
          disabled={pending || !confirmed || !password}
        >
          Elimina definitivamente l&apos;account
        </button>
      </div>
      {error && (
        <p className="vdl-feedback vdl-feedback-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}