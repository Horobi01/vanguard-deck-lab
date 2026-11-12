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
    <form action={formAction} className="flex flex-col gap-3">
      <input
        name="name"
        placeholder="Nome"
        required
        className="rounded border border-gray-400 bg-transparent px-3 py-2"
      />
      <input
        name="email"
        type="email"
        placeholder="Email"
        required
        className="rounded border border-gray-400 bg-transparent px-3 py-2"
      />
      <input
        name="username"
        placeholder="Username"
        required
        className="rounded border border-gray-400 bg-transparent px-3 py-2"
      />
      <input
        name="password"
        type="password"
        placeholder="Password"
        required
        className="rounded border border-gray-400 bg-transparent px-3 py-2"
      />
      {state.error && <p className="text-sm text-red-500">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-green-500">{state.success}</p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
      >
        {pending ? "Creazione in corso..." : "Crea utente"}
      </button>
    </form>
  );
}