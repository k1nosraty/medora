import type { Pool } from "pg";
import {
  createHmac,
  randomBytes,
  randomInt,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { withTransaction } from "./db";
import { runScrypt } from "./password";
import { Conflict, type Repository } from "./repository";

export interface IdentitySettings {
  codeKey: string;
  passwordKey: string;
  passwordKeyId: string;
  mailKey: string;
}
export interface Mail {
  email: string;
  code: string;
  purpose: "register" | "reset";
  language?: "fa" | "en" | undefined;
}
export type Delivery = (mail: Mail, id: string) => Promise<void>;
const transaction = withTransaction;
const hmac = (key: string, data: string) =>
  createHmac("sha256", key).update(data).digest("hex");
const hexBytes = (v: string) => Uint8Array.from(Buffer.from(v, "hex"));
async function mailKey(key: string) {
  return crypto.subtle.importKey("raw", hexBytes(key), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
const proof = (key: string, id: string, code: string) =>
  hmac(key, "challenge:" + id + ":" + code);

export function identityService(
  pool: Pool,
  store: Repository,
  settings: IdentitySettings,
  deliver: Delivery,
) {
  const { passwordKey, passwordKeyId, codeKey } = settings;
  for (const k of [passwordKey, codeKey, settings.mailKey])
    if (!/^[a-f0-9]{64}$/i.test(k)) throw Error("Invalid identity key");
  const key = mailKey(settings.mailKey);
  return {
    async begin(
      email: string,
      purpose: Mail["purpose"],
      language?: Mail["language"],
      clientKey = "direct",
    ) {
      if (
        !(await store.loginBudget("identity:ip:" + clientKey, 30)) ||
        !(await store.loginBudget("identity:email:" + hmac(codeKey, "email:" + email), 10))
      )
        return null;
      const id = crypto.randomUUID(),
        code = String(randomInt(1000000)).padStart(6, "0");
      const iv = crypto.getRandomValues(new Uint8Array(12)),
        aad = new TextEncoder().encode(id);
      const cipher = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: aad },
        await key,
        new TextEncoder().encode(
          JSON.stringify({ email, purpose, code, language }),
        ),
      );
      await transaction(pool, async (c) => {
        await c.query(
          "INSERT INTO medora.challenges(id,email,purpose,proof,expires_at) VALUES($1,$2,$3,$4,now()+interval '10 minutes')",
          [id, email, purpose, proof(codeKey, id, code)],
        );
        const account = await c.query(
          "SELECT sync_generation FROM medora.accounts WHERE email=$1",
          [email],
        );
        if (
          (purpose === "register" && !account.rowCount) ||
          (purpose === "reset" && account.rows[0]?.sync_generation === 2)
        )
          await c.query(
            "INSERT INTO medora.mail_outbox(challenge,nonce,ciphertext) VALUES($1,$2,$3)",
            [id, Buffer.from(iv), Buffer.from(cipher)],
          );
      });
      return id;
    },
    async confirmRegistration(id: string, email: string, code: string) {
      return transaction(pool, async (c) => {
        const grant = randomBytes(32).toString("hex");
        const changed = await c.query(
          `UPDATE medora.challenges SET proof=$4,expires_at=now()+interval '10 minutes'
          WHERE id=$1 AND email=$2 AND purpose='register' AND proof=$3 AND attempts<5 AND expires_at>now() RETURNING id`,
          [id, email, proof(codeKey, id, code), proof(codeKey, id, grant)],
        );
        if (changed.rowCount) return grant;
        await c.query(
          "UPDATE medora.challenges SET attempts=attempts+1 WHERE id=$1 AND purpose='register' AND attempts<5",
          [id],
        );
        return null;
      });
    },
    async budget(action: string, clientKey = "direct", maximum = 30) {
      return store.loginBudget("identity:" + action + ":" + clientKey, maximum);
    },
    async finish(
      id: string,
      code: string,
      password: string,
      username: string | undefined,
    ) {
      const outcome = await transaction(pool, async (c) => {
        const result = await c.query(
          "SELECT email,purpose,proof FROM medora.challenges WHERE id=$1 AND expires_at>now() AND attempts<5 FOR UPDATE",
          [id],
        );
        const row = result.rows[0];
        if (
          !row ||
          !timingSafeEqual(
            Buffer.from(row.proof),
            Buffer.from(proof(codeKey, id, code)),
          )
        ) {
          if (row)
            await c.query(
              "UPDATE medora.challenges SET attempts=attempts+1 WHERE id=$1",
              [id],
            );
          return { ok: false as const };
        }
        if (row.purpose === "register") {
          if (!username) {
            await c.query(
              "UPDATE medora.challenges SET attempts=attempts+1 WHERE id=$1",
              [id],
            );
            return { ok: false as const };
          }
          const existingAccount = await c.query(
            "SELECT email FROM medora.accounts WHERE email=$1 OR username=$2 LIMIT 1",
            [row.email, username],
          );
          if (existingAccount.rowCount) {
            await c.query(
              "UPDATE medora.challenges SET attempts=attempts+1 WHERE id=$1",
              [id],
            );
            return {
              conflict:
                existingAccount.rows[0].email === row.email
                  ? "already_registered"
                  : "username_taken",
            };
          }
        }
        const salt = randomBytes(16).toString("hex"),
          input = hmac(passwordKey, "password-v1:" + password);
        const hash = await runScrypt(
          () =>
            new Promise<Buffer>((resolve, reject) =>
              scrypt(
                input,
                salt,
                32,
                { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 },
                (err, b) => (err ? reject(err) : resolve(b)),
              ),
            ),
        );
        if (row.purpose === "register") {
          await c.query(
            "SELECT set_config('medora.account_registration','true',true)",
          );
          const created = await c.query(
            "INSERT INTO medora.accounts(id,email,username,password_salt,password_proof,password_key,created_at,sync_generation) VALUES($1,$2,$3,$4,$5,$6,$7,2) ON CONFLICT DO NOTHING RETURNING id",
            [
              randomBytes(32).toString("hex"),
              row.email,
              username,
              salt,
              hash.toString("hex"),
              passwordKeyId,
              Date.now(),
            ],
          );
          if (!created.rowCount) {
            const existing = await c.query(
              "SELECT 1 FROM medora.accounts WHERE email=$1",
              [row.email],
            );
            await c.query(
              "UPDATE medora.challenges SET attempts=attempts+1 WHERE id=$1",
              [id],
            );
            return {
              conflict: existing.rowCount
                ? "already_registered"
                : "username_taken",
            };
          }
        } else {
          await c.query(
            "SELECT set_config('medora.password_reset','true',true)",
          );
          const changed = await c.query(
            "UPDATE medora.accounts SET password_salt=$1,password_proof=$2,password_key=$3 WHERE email=$4 AND sync_generation=2 RETURNING id",
            [salt, hash.toString("hex"), passwordKeyId, row.email],
          );
          if (!changed.rowCount) return { ok: false as const };
          for (const table of ["sessions", "legacy_session_access"]) {
            await c.query("DELETE FROM medora." + table + " WHERE owner=$1", [
              changed.rows[0].id,
            ]);
          }
        }
        await c.query(
          "DELETE FROM medora.challenges WHERE email=$1 AND purpose=$2",
          [row.email, row.purpose],
        );
        return { ok: true as const };
      });
      if ("conflict" in outcome) throw new Conflict(outcome.conflict);
      return outcome.ok;
    },
    async drain() {
      await pool.query("DELETE FROM medora.challenges WHERE expires_at<=now()");
      await pool.query(
        "DELETE FROM medora.login_attempts WHERE expires_at<=now()",
      );
      const lease = crypto.randomUUID();
      const pending = await pool.query(
        `UPDATE medora.mail_outbox q SET lease=$1,available_at=now()+interval '1 minute'
    FROM (SELECT q0.challenge FROM medora.mail_outbox q0 JOIN medora.challenges c ON c.id=q0.challenge
    WHERE q0.sent_at IS NULL AND q0.available_at<=now() AND c.expires_at>now() ORDER BY q0.available_at LIMIT 8 FOR UPDATE OF q0 SKIP LOCKED) jobs
    WHERE q.challenge=jobs.challenge RETURNING q.challenge,q.nonce,q.ciphertext`,
        [lease],
      );
      for (const job of pending.rows) {
        await transaction(pool, async (c) => {
          await c.query("SELECT medora.lock_writer()");
          const active = await c.query(
            `SELECT 1 FROM medora.mail_outbox q JOIN medora.challenges c ON c.id=q.challenge
          WHERE q.challenge=$1 AND q.lease=$2 AND q.sent_at IS NULL AND c.expires_at>now() FOR UPDATE OF q`,
            [job.challenge, lease],
          );
          if (!active.rowCount) return;
          const decrypted = await crypto.subtle.decrypt(
            {
              name: "AES-GCM",
              iv: Uint8Array.from(job.nonce as Buffer),
              additionalData: new TextEncoder().encode(job.challenge),
            },
            await key,
            Uint8Array.from(job.ciphertext as Buffer),
          );
          const bytes = new Uint8Array(decrypted);
          try {
            await deliver(
              JSON.parse(new TextDecoder().decode(bytes)),
              job.challenge,
            );
            await c.query(
              "UPDATE medora.mail_outbox SET sent_at=now(),ciphertext=''::bytea WHERE challenge=$1 AND lease=$2",
              [job.challenge, lease],
            );
          } finally {
            bytes.fill(0);
          }
        });
      }
    },
  };
}
export type IdentityService = ReturnType<typeof identityService>;
