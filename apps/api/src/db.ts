import type { Pool, PoolClient } from "pg";

/**
 * Runs work inside a PostgreSQL transaction.
 * If ROLLBACK fails after an error, destroys the client instead of returning
 * a potentially poisoned connection to pg.Pool, while preserving the original error.
 */
export async function withTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let rollbackError: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (err) {
      rollbackError = err instanceof Error ? err : new Error("rollback_failed");
    }
    throw error;
  } finally {
    client.release(rollbackError);
  }
}
