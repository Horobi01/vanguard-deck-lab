"use client";

import { useActionState } from "react";
import {
  revokeOtherSessionsAction,
  revokeSessionAction,
  type SettingsActionState,
} from "./actions";

export type SessionRow = {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  updatedAt: string;
  isCurrent: boolean;
};

function DateTime({ value }: { value: string }) {
  return (
    <time dateTime={value} suppressHydrationWarning>
      {new Date(value).toLocaleString("it-IT", {
        dateStyle: "short",
        timeStyle: "short",
      })}
    </time>
  );
}

function RevokeSessionButton({ sessionId }: { sessionId: string }) {
  const [state, formAction, pending] = useActionState(
    revokeSessionAction.bind(null, sessionId),
    {} as SettingsActionState
  );

  return (
    <form action={formAction} className="vdl-set-inline">
      <button type="submit" className="vdl-quiet-button" disabled={pending}>
        Disconnetti
      </button>
      {state.error && (
        <span className="vdl-feedback vdl-feedback-error" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}

function RevokeOthersButton() {
  const [state, formAction, pending] = useActionState(
    revokeOtherSessionsAction,
    {} as SettingsActionState
  );

  return (
    <form action={formAction} className="vdl-set-form">
      <div className="vdl-set-actions">
        <button type="submit" className="vdl-quiet-button" disabled={pending}>
          Disconnetti tutte le altre sessioni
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

export default function SessionsList({ sessions }: { sessions: SessionRow[] }) {
  const hasOthers = sessions.some((session) => !session.isCurrent);

  return (
    <div className="vdl-set-sessions">
      <div className="vdl-set-table-wrap">
        <table className="vdl-an-table">
          <thead>
            <tr>
              <th>Dispositivo</th>
              <th>Accesso</th>
              <th>Ultima attività</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sessions.map((session) => (
              <tr key={session.id}>
                <td>
                  <span
                    className="vdl-set-agent"
                    title={session.userAgent ?? undefined}
                  >
                    {session.userAgent ?? "Non disponibile"}
                  </span>
                  {session.isCurrent && (
                    <span className="vdl-set-badge">Sessione corrente</span>
                  )}
                </td>
                <td>
                  <DateTime value={session.createdAt} />
                </td>
                <td>
                  <DateTime value={session.updatedAt} />
                </td>
                <td className="vdl-an-num">
                  {!session.isCurrent && <RevokeSessionButton sessionId={session.id} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasOthers ? (
        <RevokeOthersButton />
      ) : (
        <p className="vdl-count">Non ci sono altre sessioni attive.</p>
      )}
    </div>
  );
}