import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { withUser } from "@/lib/db";
import { requireUser } from "@/lib/session";
import DeleteAccount from "./delete-account";
import PasswordForm from "./password-form";
import ProfileForm from "./profile-form";
import SessionsList, { type SessionRow } from "./session-list";

export const instant = false;

export default async function SettingsPage() {
  const user = await requireUser();
  const current = await auth.api.getSession({ headers: await headers() });
  const currentSessionId = current?.session.id ?? null;

  const data = await withUser(user.id, async (client) => {
    const [profileResult, sessionsResult, adminResult] = await Promise.all([
      client.query<{ username: string; display_name: string | null }>(
        "SELECT username, display_name FROM user_profile WHERE user_id = $1",
        [user.id]
      ),
      client.query<{
        id: string;
        ip_address: string | null;
        user_agent: string | null;
        created_at: Date;
        updated_at: Date;
      }>(
        `SELECT id, "ipAddress" AS ip_address, "userAgent" AS user_agent,
                "createdAt" AS created_at, "updatedAt" AS updated_at
           FROM session
          WHERE "userId" = $1 AND "expiresAt" > now()
          ORDER BY "updatedAt" DESC`,
        [user.id]
      ),
      // true se questo utente e' un admin attivo e non ce ne sono altri (migrazione 009)
      client.query<{ is_last_admin: boolean }>(
        `SELECT (is_active_admin(u.role, u.banned)
                 AND NOT EXISTS (
                   SELECT 1 FROM "user" o
                    WHERE o.id <> u.id AND is_active_admin(o.role, o.banned)
                 )) AS is_last_admin
           FROM "user" u
          WHERE u.id = $1`,
        [user.id]
      ),
    ]);

    const sessions: SessionRow[] = sessionsResult.rows.map((row) => ({
      id: row.id,
      ipAddress: row.ip_address,
      userAgent: row.user_agent,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      isCurrent: row.id === currentSessionId,
    }));

    return {
      profile: profileResult.rows[0] ?? null,
      sessions,
      isLastAdmin: adminResult.rows[0]?.is_last_admin ?? false,
    };
  });

  return (
    <>
      <div className="vdl-head">
        <h1>Impostazioni</h1>
      </div>
      {data.profile ? (
        <div className="vdl-set">
          <section className="vdl-set-section">
            <h2 className="vdl-section-title">Profilo</h2>
            <ProfileForm
              username={data.profile.username}
              displayName={data.profile.display_name}
            />
          </section>
          <section className="vdl-set-section">
            <h2 className="vdl-section-title">Password</h2>
            <PasswordForm />
          </section>
          <section className="vdl-set-section">
            <h2 className="vdl-section-title">Sessioni attive</h2>
            <SessionsList sessions={data.sessions} />
          </section>
          <section className="vdl-set-section">
            <h2 className="vdl-section-title">Elimina account</h2>
            <DeleteAccount isLastAdmin={data.isLastAdmin} />
          </section>
        </div>
      ) : (
        <p className="vdl-empty">Profilo non trovato.</p>
      )}
    </>
  );
}