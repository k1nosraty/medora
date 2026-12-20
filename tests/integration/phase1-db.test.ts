import { randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../apps/api/src/app";
import { repository } from "../../apps/api/src/repository";
import { verifier } from "../../apps/api/src/password";
import { familyService } from "../../apps/api/src/family";
import { householdService } from "../../apps/api/src/household";
import { saveBackup } from "../../apps/api/src/backups";
import { removeBackupObjects } from "../../apps/api/src/account-deletion";
import { promotionService } from "../../apps/api/src/promotions";
import { operationService } from "../../apps/api/src/operations";
import { identityService } from "../../apps/api/src/identity";
import { passwordProof } from "../../apps/compat-worker/src/accounts/auth-crypto.mjs";
import { fixtureDatabase } from "../../scripts/verification/fixture-database.mjs";

const url = fixtureDatabase(process.env.MEDORA_TEST_DATABASE_URL);

describe.skipIf(!url)("Phase 1 PostgreSQL security, parity, and reliability fixes", () => {
  const pool = new Pool({ connectionString: url });
  const store = repository(pool);
  const key = "4".repeat(64);
  const origin = "https://medora.test";

  afterAll(() => pool.end());

  it("sets __Host-medora_session with 30-day Max-Age and SameSite=Lax (Decision #1)", async () => {
    const id = randomUUID();
    const salt = randomBytes(16).toString("hex");
    const proof = await passwordProof(key, "a synthetic test password", salt);
    await pool.query(
      "INSERT INTO medora.accounts(id,email,username,password_key,password_salt,password_proof,sync_generation) VALUES ($1,$2,$3,'legacy',$4,$5,2)",
      [id, `${id}@example.test`, `u_${id.replaceAll("-", "").slice(0, 12)}`, salt, proof],
    );
    const app = createApp(store, verifier({ legacy: key }), {
      publicOrigin: origin,
      trustedIpHeader: "x-real-ip",
    });
    const res = await app.request(origin + "/api/v2/session", {
      method: "POST",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "X-Real-IP": "198.51.100.1",
      },
      body: JSON.stringify({
        username: `u_${id.replaceAll("-", "").slice(0, 12)}`,
        password: "a synthetic test password",
      }),
    });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("__Host-medora_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Max-Age=2592000");
  });

  it("returns 200 on /health and 503 maintenance on all other routes when maintenance=true (H-16)", async () => {
    const app = createApp(store, verifier({ legacy: key }), {
      publicOrigin: origin,
      maintenance: true,
    });
    expect((await app.request(origin + "/api/v2/health")).status).toBe(200);
    const profileRes = await app.request(origin + "/api/v2/profile");
    expect(profileRes.status).toBe(503);
    expect(profileRes.headers.get("Retry-After")).toBe("60");
    expect(await profileRes.json()).toEqual({ error: "maintenance" });
  });

  it("isolates per-IP login rate limits so IP A cannot lock out IP B (C-02)", async () => {
    const id = randomUUID();
    const uname = `ip_${id.replaceAll("-", "").slice(0, 12)}`;
    const salt = randomBytes(16).toString("hex");
    const proof = await passwordProof(key, "a synthetic test password", salt);
    await pool.query(
      "INSERT INTO medora.accounts(id,email,username,password_key,password_salt,password_proof,sync_generation) VALUES ($1,$2,$3,'legacy',$4,$5,2)",
      [id, `${id}@example.test`, uname, salt, proof],
    );
    const app = createApp(store, verifier({ legacy: key }), {
      publicOrigin: origin,
      trustedIpHeader: "x-real-ip",
    });
    const loginFrom = (ip: string, password: string) =>
      app.request(origin + "/api/v2/session", {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          "X-Real-IP": ip,
        },
        body: JSON.stringify({ username: uname, password }),
      });

    for (let i = 0; i < 10; i++) {
      expect((await loginFrom("203.0.113.10", "wrong-password-12345")).status).toBe(401);
    }
    expect((await loginFrom("203.0.113.10", "wrong-password-12345")).status).toBe(429);
    // Distinct IP B can still authenticate!
    expect((await loginFrom("203.0.113.20", "a synthetic test password")).status).toBe(200);
  });

  it("projects opaque public_id and logs view_water audits on /api/v2/families (H-04)", async () => {
    const a = randomUUID();
    const b = randomUUID();
    for (const p of [a, b]) {
      await pool.query(
        "INSERT INTO medora.accounts(id,email,username,password_salt,password_proof,password_key,sync_generation) VALUES ($1,$2,$3,'unused','unused','fixture',2)",
        [p, `${p}@example.test`, `f_${p.replaceAll("-", "").slice(0, 12)}`],
      );
    }
    const family = familyService(pool);
    const group = await family.create(a, "Audit House");
    if (!group) throw new Error("expected group");
    expect(await family.invite(a, group, `${b}@example.test`)).toBe(true);
    const invite = (await family.home(b)).invitations[0]!.id;
    expect(await family.accept(b, invite)).toBe(true);
    const homeB = await family.home(b);
    const memberA = (homeB.groups[0]!.members as Array<{ id: string; self: boolean }>).find(
      (m) => !m.self,
    )!;
    const memberB = (homeB.groups[0]!.members as Array<{ id: string; self: boolean }>).find(
      (m) => m.self,
    )!;
    expect(memberA.id).not.toBe(a);
    expect(await family.grant(a, group, memberB.id, true)).toBe(true);
    await store.push(a, {
      operation: randomUUID(),
      kind: "water",
      id: "w1",
      baseRevision: 0,
      body: { day: 15, time: "09:00", amount: 250 },
    });
    expect(await family.water(b, group, memberA.id, 15)).toEqual({ day: 15, amount: 250 });
    const audits = await pool.query(
      "SELECT action, subject FROM medora.access_audit WHERE family=$1 AND actor=$2 AND action='view_water'",
      [group, b],
    );
    expect(audits.rows).toEqual([{ action: "view_water", subject: a }]);
  });

  it("enforces persistent per-actor invite quota across delete-group cycles (H-05)", async () => {
    const owner = randomUUID();
    await pool.query(
      "INSERT INTO medora.accounts(id,email,username,password_salt,password_proof,password_key,sync_generation) VALUES ($1,$2,$3,'unused','unused','fixture',2)",
      [owner, `${owner}@example.test`, `h_${owner.replaceAll("-", "").slice(0, 12)}`],
    );
    const household = householdService(pool);
    const g1 = await household.command(owner, { action: "create", name: "Group 1" });
    const group1 = (g1 as { group: string }).group;
    for (let i = 0; i < 20; i++) {
      await pool.query(
        "INSERT INTO medora.access_audit(family,actor,action) VALUES($1,$2,'invite')",
        [group1, owner],
      );
    }
    await household.command(owner, { action: "delete-group", group: group1 });
    const g2 = await household.command(owner, { action: "create", name: "Group 2" });
    const group2 = (g2 as { group: string }).group;
    const blocked = await household.command(owner, {
      action: "invite",
      group: group2,
      email: "victim@example.test",
    });
    expect(blocked).toEqual({ error: "limit" });
  });

  it("short-circuits duplicate ready backups and cleans only stale ready=false rows (H-09)", async () => {
    const owner = randomUUID();
    await pool.query(
      "INSERT INTO medora.accounts(id,email,username,password_salt,password_proof,password_key,sync_generation) VALUES ($1,$2,$3,'unused','unused','fixture',2)",
      [owner, `${owner}@example.test`, `b_${owner.replaceAll("-", "").slice(0, 12)}`],
    );
    const objects = new Map<string, Uint8Array>();
    let puts = 0;
    const fakeStorage = {
      async put(k: string, b: Uint8Array) {
        puts++;
        objects.set(k, new Uint8Array(b));
      },
      async get(k: string) {
        const v = objects.get(k);
        return v ? v.slice().buffer : null;
      },
      async delete(k: string) {
        objects.delete(k);
      },
      async exists(k: string) {
        return objects.has(k);
      },
    };
    const payload = new Uint8Array(64);
    payload.set(new TextEncoder().encode("MEDORAW\x01"));
    const first = await saveBackup(store, fakeStorage, owner, payload.buffer);
    expect(first).not.toBeNull();
    expect(puts).toBe(1);
    const duplicate = await saveBackup(store, fakeStorage, owner, payload.buffer);
    expect(duplicate).toEqual(first);
    expect(puts).toBe(1); // short-circuited without touching S3

    const staleDigest = "a".repeat(64);
    const freshDigest = "b".repeat(64);
    await pool.query(
      "INSERT INTO medora.backups(owner,digest,bytes,ready,created_at) VALUES($1,$2,100,false,now()-interval '20 minutes')",
      [owner, staleDigest],
    );
    await pool.query(
      "INSERT INTO medora.backups(owner,digest,bytes,ready,created_at) VALUES($1,$2,100,false,now()-interval '2 minutes')",
      [owner, freshDigest],
    );
    const removedObjects: string[] = [];
    await store.cleanupStaleBackups(async (o, d) => {
      removedObjects.push(`${o}:${d}`);
    });
    const remaining = await pool.query<{ digest: string; ready: boolean }>(
      "SELECT digest,ready FROM medora.backups WHERE owner=$1 ORDER BY ready DESC, digest",
      [owner],
    );
    expect(remaining.rows.some((r) => r.digest === staleDigest)).toBe(false);
    expect(remaining.rows.some((r) => r.digest === freshDigest)).toBe(true);
    expect(remaining.rows.some((r) => r.ready)).toBe(true);
    expect(removedObjects).toContain(`${owner}:${staleDigest}`);
    expect(removedObjects).not.toContain(`${owner}:${freshDigest}`);
  });

  it("isolates poison-pill S3 delete failures and uses exists() instead of get() (M-06)", async () => {
    const owner = randomUUID();
    await pool.query(
      "INSERT INTO medora.accounts(id,email,username,password_salt,password_proof,password_key,sync_generation) VALUES ($1,$2,$3,'unused','unused','fixture',2)",
      [owner, `${owner}@example.test`, `c_${owner.replaceAll("-", "").slice(0, 12)}`],
    );
    const bad = "1".repeat(64);
    const good = "2".repeat(64);
    await pool.query(
      "INSERT INTO medora.account_deletions(owner) VALUES($1)",
      [owner],
    );
    await pool.query(
      "INSERT INTO medora.backup_cleanup(owner,digest) VALUES($1,$2),($1,$3)",
      [owner, bad, good],
    );
    let getCalls = 0;
    let existsCalls = 0;
    const storage = {
      async put() {},
      async get() {
        getCalls++;
        return null;
      },
      async exists(key: string) {
        existsCalls++;
        return key.endsWith(bad); // bad object still exists
      },
      async delete(key: string) {
        if (key.endsWith(bad)) throw new Error("s3_denied");
      },
    };
    await removeBackupObjects(pool, storage, owner);
    expect(getCalls).toBe(0);
    expect(existsCalls).toBe(1);
    const left = await pool.query<{ digest: string }>(
      "SELECT digest FROM medora.backup_cleanup WHERE owner=$1",
      [owner],
    );
    expect(left.rows).toEqual([{ digest: bad }]);
  });

  it("counts concurrent promotion events atomically without global advisory lock (C-03)", async () => {
    const ops = operationService(pool, store, {});
    const promo = promotionService(pool, store, ops, {});
    const cid = "c" + randomUUID().replaceAll("-", "").slice(0, 15);
    await Promise.all(
      Array.from({ length: 10 }, () => promo.campaigns.count(cid, "impression")),
    );
    const { rows } = await pool.query<{ value: { impression: number } }>(
      "SELECT value FROM medora.promotion_values WHERE key=$1",
      ["count:" + cid],
    );
    expect(rows[0]?.value.impression).toBe(10);
  });

  it("caps username_taken retries per registration grant before scrypt (H-06)", async () => {
    const takenId = randomUUID();
    const takenUser = `t_${takenId.replaceAll("-", "").slice(0, 12)}`;
    await pool.query(
      "INSERT INTO medora.accounts(id,email,username,password_salt,password_proof,password_key,sync_generation) VALUES ($1,$2,$3,'unused','unused','fixture',2)",
      [takenId, `${takenId}@example.test`, takenUser],
    );
    const identity = identityService(
      pool,
      store,
      {
        codeKey: "5".repeat(64),
        mailKey: "6".repeat(64),
        passwordKey: key,
        passwordKeyId: "legacy",
      },
      async () => {},
    );
    const email = `new_${randomUUID().slice(0, 8)}@example.test`;
    const challenge = await identity.begin(email, "register", "en", "198.51.100.99");
    expect(challenge).toBeTruthy();
    try {
      const outbox = await pool.query<{ nonce: Buffer; ciphertext: Buffer }>(
        "SELECT nonce, ciphertext FROM medora.mail_outbox WHERE challenge=$1",
        [challenge],
      );
      const mailKey = await crypto.subtle.importKey(
        "raw",
        Buffer.from("6".repeat(64), "hex"),
        "AES-GCM",
        false,
        ["decrypt"],
      );
      const plaintext = await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: Uint8Array.from(outbox.rows[0]!.nonce),
          additionalData: new TextEncoder().encode(challenge!),
        },
        mailKey,
        Uint8Array.from(outbox.rows[0]!.ciphertext),
      );
      const { code } = JSON.parse(new TextDecoder().decode(plaintext)) as { code: string };
      const grant = await identity.confirmRegistration(challenge!, email, code);
      expect(grant).toBeTruthy();
      for (let i = 0; i < 5; i++) {
        await expect(
          identity.finish(challenge!, grant!, "a synthetic test password", takenUser),
        ).rejects.toThrow("username_taken");
      }
      // 6th attempt is rejected because attempts reached 5!
      expect(
        await identity.finish(challenge!, grant!, "a synthetic test password", `ok_${takenId.replaceAll("-", "").slice(0, 10)}`),
      ).toBe(false);
    } finally {
      await pool.query("DELETE FROM medora.mail_outbox WHERE challenge=$1", [challenge]);
      await pool.query("DELETE FROM medora.challenges WHERE id=$1", [challenge]);
    }
  });
});
