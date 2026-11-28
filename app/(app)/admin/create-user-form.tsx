"use client";

import { useActionState } from "react";
import { createUserAction, type CreateUserState } from "./actions";

const initialState: CreateUserState = {};

export default function CreateUserForm() {
  const [state, formAction, pending] = useActionState(
    createUserAction,
    initialState
  );

  return (
    <form action={formAction} className="vdl-adm-form">
      <div className="vdl-field">
        <label htmlFor="adm-name">Nome</label>
        <input
          id="adm-name"
          name="name"
          className="vdl-input"
          required
          autoComplete="off"
        />
      </div>
      <div className="vdl-field">
        <label htmlFor="adm-email">Email</label>
        <input
          id="adm-email"
          name="email"
          type="email"
          className="vdl-input"
          required
          autoComplete="off"
        />
      </div>
      <div className="vdl-field">
        <label htmlFor="adm-username">Username</label>
        <input
          id="adm-username"
          name="username"
          className="vdl-input"
          required
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div className="vdl-field">
        <label htmlFor="adm-password">Password</label>
        <input
          id="adm-password"
          name="password"
          type="password"
          className="vdl-input"
          required
          autoComplete="new-password"
        />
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
      <div className="vdl-adm-actions">
        <button type="submit" className="vdl-btn" disabled={pending}>
          {pending ? "Creazione in corso..." : "Crea utente"}
        </button>
      </div>
    </form>
  );
}