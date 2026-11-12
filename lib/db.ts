import { Pool, PoolClient } from "pg";

const globalForPg = globalThis as unknown as { vdlPool?: Pool };

const pool =
  globalForPg.vdlPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== "production") {
  globalForPg.vdlPool = pool;
}

/**
 * Esegue `fn` dentro una transazione in cui app.user_id e' impostato
 * all'id dell'utente Better Auth, cosi' le policy RLS valgono davvero.
 * COMMIT se `fn` termina, ROLLBACK se lancia un errore.
 */
export async function withUser<T>(
  userId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.user_id', $1, true)", [userId]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Esegue `fn` senza impostare app.user_id.
 * Da usare SOLO per tabelle senza RLS (le carte): le tabelle private
 * restano protette dalle policy, che senza utente non restituiscono nulla.
 */
export async function withoutUser<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}