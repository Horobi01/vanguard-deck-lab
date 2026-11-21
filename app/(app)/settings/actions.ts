"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";

export type SettingsActionState = {
  error?: string;
  success?: string;
};

const USERNAME_REGEX = /^[A-Za-z0-9_]{3,30}$/;
const DISPLAY_NAME_MAX = 60;

function formString(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function postgresCode(error: unknown): string | null {
  return typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string"
    ? error.code
    : null;
}

export async function updateProfileAction(
  _previousState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  void _previousState;
  const user = await requireUser();
  const username = formString(formData, "username");
  const displayName = formString(formData, "displayName");

  if (!USERNAME_REGEX.test(username)) {
    return {
      error:
        "Username non valido: 3-30 caratteri, solo lettere, numeri e underscore.",
    };
  }
  if (Array.from(displayName).length > DISPLAY_NAME_MAX) {
    return {
      error: `Il nome visualizzato può avere al massimo ${DISPLAY_NAME_MAX} caratteri.`,
    };
  }

  try {
    const updated = await withUser(user.id, (client) =>
      client.query(
        `UPDATE user_profile
            SET username = $2, display_name = $3
          WHERE user_id = $1`,
        [user.id, username, displayName === "" ? null : displayName]
      )
    );
    if (!updated.rowCount) return { error: "Profilo non trovato." };
  } catch (error) {
    const code = postgresCode(error);
    if (code === "23505") return { error: "Username già in uso." };
    if (code === "23514") {
      return {
        error:
          "Username non valido: 3-30 caratteri, solo lettere, numeri e underscore.",
      };
    }
    throw error;
  }

  revalidatePath("/settings");
  return { success: "Profilo aggiornato." };
}

export async function revokeSessionAction(
  sessionId: string,
  _previousState: SettingsActionState,
  _formData: FormData
): Promise<SettingsActionState> {
  void _previousState;
  void _formData;
  const user = await requireUser();
  if (!sessionId || sessionId.length > 128) return { error: "Sessione non valida." };

  const requestHeaders = await headers();
  const current = await auth.api.getSession({ headers: requestHeaders });
  if (current?.session.id === sessionId) {
    return { error: "Questa è la sessione corrente: per chiuderla esci dall'app." };
  }

  // Il token non viene mai inviato al browser: si ricava qui dall'id, solo per le sessioni dell'utente.
  const found = await withUser(user.id, (client) =>
    client.query<{ token: string }>(
      `SELECT token FROM session
        WHERE id = $1 AND "userId" = $2 AND "expiresAt" > now()`,
      [sessionId, user.id]
    )
  );
  const token = found.rows[0]?.token;
  if (!token) return { error: "Sessione non trovata o già scaduta." };

  try {
    await auth.api.revokeSession({ body: { token }, headers: requestHeaders });
  } catch {
    return { error: "Disconnessione non riuscita. Riprova." };
  }

  revalidatePath("/settings");
  return { success: "Sessione disconnessa." };
}

export async function revokeOtherSessionsAction(
  _previousState: SettingsActionState,
  _formData: FormData
): Promise<SettingsActionState> {
  void _previousState;
  void _formData;
  await requireUser();

  try {
    await auth.api.revokeOtherSessions({ headers: await headers() });
  } catch {
    return { error: "Disconnessione non riuscita. Riprova." };
  }

  revalidatePath("/settings");
  return { success: "Le altre sessioni sono state disconnesse." };
}