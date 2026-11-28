"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { withUser } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export type CreateUserState = { error?: string; success?: string };

const USERNAME_REGEX = /^[A-Za-z0-9_]{3,30}$/;

export async function createUserAction(
  _previousState: CreateUserState,
  formData: FormData
): Promise<CreateUserState> {
  await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!name || !email || !password) {
    return { error: "Compila tutti i campi." };
  }

  if (!USERNAME_REGEX.test(username)) {
    return {
      error:
        "Username non valido: 3-30 caratteri, solo lettere, numeri e underscore.",
    };
  }

  const requestHeaders = await headers();

  let userId: string;
  try {
    const result = await auth.api.createUser({
      body: { email, password, name, role: "user" },
      headers: requestHeaders,
    });
    userId = result.user.id;
  } catch (error) {
    return {
      error:
        error instanceof Error ? error.message : "Creazione utente non riuscita.",
    };
  }

  try {
    await withUser(userId, (client) =>
      client.query(
        `INSERT INTO user_profile (user_id, username, display_name)
         VALUES ($1, $2, $3)`,
        [userId, username, name]
      )
    );
  } catch (error) {
    await auth.api.removeUser({ body: { userId }, headers: requestHeaders });

    const duplicate =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505";

    return {
      error: duplicate
        ? "Username già in uso."
        : "Creazione del profilo non riuscita.",
    };
  }

  return { success: `Utente ${username} creato.` };
}