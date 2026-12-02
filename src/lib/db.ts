import "server-only";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

declare global {
  var __smPool: Pool | undefined;
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL אינו מוגדר. העתיקו את .env.example ל-.env.local והגדירו חיבור ל-PostgreSQL.");
  }
  return new Pool({ connectionString, max: 10 });
}

export function pool(): Pool {
  if (!globalThis.__smPool) globalThis.__smPool = createPool();
  return globalThis.__smPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []) {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export type Tx = PoolClient;

/** מריץ פונקציה בתוך טרנזקציה. שגיאה = ROLLBACK. */
export async function tx<T>(fn: (client: Tx) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
