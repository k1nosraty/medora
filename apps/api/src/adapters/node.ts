import { serve } from "@hono/node-server";
import { Pool } from "pg";
import { s3Storage } from "../objects";
import { createRuntime } from "../runtime";
import { writerConnectionOptions } from "./writer-settings";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
function validatedPublicOrigin(raw: string | undefined): string {
  if (!raw) {
    throw new Error("PUBLIC_ORIGIN is required");
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("PUBLIC_ORIGIN must be a valid origin URL");
  }
  const loopback =
    parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (
    parsed.origin !== raw ||
    (parsed.protocol !== "https:" &&
      !(parsed.protocol === "http:" && loopback))
  ) {
    throw new Error(
      "PUBLIC_ORIGIN must be an https:// origin (or http:// on loopback for local development)",
    );
  }
  return parsed.origin;
}
const publicOrigin = validatedPublicOrigin(process.env.PUBLIC_ORIGIN);
const portRaw = process.env.PORT?.trim();
const port = portRaw ? Number(portRaw) : 8802;
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX ?? 20),
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  options: [
    writerConnectionOptions(process.env.MEDORA_LEGACY_WRITES_FENCED).options,
    "-c statement_timeout=15000",
    "-c idle_in_transaction_session_timeout=30000",
  ]
    .filter(Boolean)
    .join(" "),
});
// pg removes failed idle clients. Keep the server available and the diagnostic free of connection details.
pool.on("error", () => console.warn("database_connection_lost"));
const storage = process.env.S3_ENDPOINT
  ? s3Storage(
      process.env.S3_ENDPOINT,
      process.env.S3_BUCKET!,
      process.env.S3_ACCESS_KEY_ID!,
      process.env.S3_SECRET_ACCESS_KEY!,
      process.env.S3_REGION ?? "us-east-1",
    )
  : undefined;
if (process.env.S3_AUTO_CREATE_BUCKET === "true") {
  await storage?.initialize();
}
const { app, tick } = createRuntime(
  pool,
  { ...process.env, PUBLIC_ORIGIN: publicOrigin },
  storage,
);
let activeTick: Promise<void> | undefined;
let shuttingDown = false;
const runner = setInterval(() => {
  if (activeTick || shuttingDown) return;
  activeTick = tick()
    .catch(() => console.warn("background_job_deferred"))
    .finally(() => {
      activeTick = undefined;
    });
}, 5000);
runner.unref();
const server = serve({
  fetch: app.fetch,
  hostname: process.env.HOST ?? "127.0.0.1",
  port,
});
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(runner);
  const forceExit = setTimeout(() => process.exit(1), 15_000);
  forceExit.unref();
  server.close(async () => {
    try {
      await activeTick;
    } catch {
      // Logged by runner.
    }
    try {
      await pool.end();
    } catch {
      console.warn("database_pool_close_failed");
    } finally {
      clearTimeout(forceExit);
      process.exit(0);
    }
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
