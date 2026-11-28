import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const getOptionalUser = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
});

export const requireUser = cache(async () => {
  const user = await getOptionalUser();

  if (!user) {
    redirect("/login");
  }

  return user;
});

/**
 * Stessa regola di is_active_admin() nel database: l'utente e' admin se
 * il ruolo contiene "admin" e l'utente non e' bannato.
 */
export function isAdminUser(user: {
  role?: string | null;
  banned?: boolean | null;
}) {
  if (user.banned) return false;
  return (user.role ?? "")
    .split(",")
    .map((role) => role.trim())
    .includes("admin");
}

export const requireAdmin = cache(async () => {
  const user = await requireUser();

  if (!isAdminUser(user)) {
    redirect("/");
  }

  return user;
});