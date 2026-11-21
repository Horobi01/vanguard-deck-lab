"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_PASSWORD: "La password attuale non è corretta.",
  PASSWORD_TOO_SHORT: "La nuova password è troppo corta.",
  PASSWORD_TOO_LONG: "La nuova password è troppo lunga.",
};

type Feedback = { type: "error" | "success"; text: string };

export default function PasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    if (newPassword !== confirmPassword) {
      setFeedback({ type: "error", text: "Le due nuove password non coincidono." });
      return;
    }

    setPending(true);
    try {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (error) {
        setFeedback({
          type: "error",
          text:
            (error.code && ERROR_MESSAGES[error.code]) ||
            "Cambio password non riuscito. Riprova.",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        type: "success",
        text: "Password aggiornata. Le altre sessioni sono state disconnesse.",
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Cambio password non riuscito. Riprova." });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="vdl-set-form">
      <div className="vdl-field">
        <label htmlFor="set-current-password">Password attuale</label>
        <input
          id="set-current-password"
          type="password"
          className="vdl-input"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
      </div>
      <div className="vdl-field">
        <label htmlFor="set-new-password">Nuova password</label>
        <input
          id="set-new-password"
          type="password"
          className="vdl-input"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          autoComplete="new-password"
          required
        />
      </div>
      <div className="vdl-field">
        <label htmlFor="set-confirm-password">Conferma nuova password</label>
        <input
          id="set-confirm-password"
          type="password"
          className="vdl-input"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          autoComplete="new-password"
          required
        />
      </div>
      <div className="vdl-set-actions">
        <button type="submit" className="vdl-btn" disabled={pending}>
          Cambia password
        </button>
      </div>
      {feedback && (
        <p
          className={`vdl-feedback ${
            feedback.type === "error" ? "vdl-feedback-error" : "vdl-feedback-success"
          }`}
          role={feedback.type === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </p>
      )}
    </form>
  );
}