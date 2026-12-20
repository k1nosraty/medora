import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";

const require = createRequire(import.meta.url);
const { Miniflare, Response, convertV4MiniflareOptions } = require("miniflare");
const { build } = require("esbuild");
const edgeRatePeriod = 60;

test("registration, password recovery and account deletion preserve authorization", { timeout: 20_000 }, async () => {
  const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(new URL("../../apps/compat-worker/", import.meta.url)),
    stdin: { resolveDir: fileURLToPath(new URL("../../apps/compat-worker/", import.meta.url)), contents: `
      export { default, EmailAccount, Operations, Promotions } from "./src/worker.mjs";
      import { Credentials } from "./src/worker.mjs";
      export class FailingCredentials extends Credentials {
        loseNextResetResponse() { this.loseResponse = true; }
        replacePassword(...args) {
          const result = super.replacePassword(...args);
          if (this.loseResponse) {
            this.loseResponse = false;
            throw new Error("Synthetic lost credential response");
          }
          return result;
        }
      }
    ` }, bundle: true, platform: "browser",
    format: "esm", external: ["cloudflare:workers", "node:crypto", "node:buffer"], write: false
  });
  const deliveries = [];
  let delivered;
  const options = (bindings = {}) => convertV4MiniflareOptions({
    modules: true, script: outputFiles[0].text, compatibilityDate: "2026-10-29",
    compatibilityFlags: ["nodejs_compat"],
    durableObjects: {
      EMAIL_ACCOUNTS: { className: "EmailAccount", useSQLite: true },
      CREDENTIALS: { className: "FailingCredentials", useSQLite: true },
      PROMOTIONS: { className: "Promotions", useSQLite: true },
      OPERATIONS: { className: "Operations", useSQLite: true }
    },
    ratelimits: { EMAIL_AUTH_LIMIT: { namespace_id: "750503", simple: { limit: 8, period: edgeRatePeriod } } },
    bindings: {
      EMAIL_AUTH_SECRET: "d".repeat(64), EMAIL_FROM: "login@medora.example", RESEND_API_KEY: "test",
      ADMIN_EMAIL: "Me@Example.com", PROMOTION_MEDIA_HOSTS: "media.example.com", SUPPORT_EMAILS: "english@example.com", ...bindings
    },
    outboundService: async request => {
      assert.equal(request.url, "https://api.resend.com/emails");
      deliveries.push(await request.json());
      delivered?.(deliveries.at(-1));
      return new Response(null, { status: 200 });
    }
  });
  const mf = new Miniflare(options());
  const origin = "https://medora.test";
  const auth = (route, body, cookie, ip = "192.0.2.2", requestOrigin = origin) =>
    mf.dispatchFetch(`${origin}/api/auth/${route}`, {
      method: body ? "POST" : "GET",
      headers: {
        "CF-Connecting-IP": ip, ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { Origin: requestOrigin, "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
  async function awaitDelivery(index) {
    for (let i = 0; deliveries.length <= index && i < 100; i++) await sleep(20);
    assert.ok(deliveries[index], "expected a synthetic email");
    return deliveries[index];
  }
  const readCode = index => deliveries[index].text.match(/[۰-۹]{6}/)[0].replace(/[۰-۹]/g, char => String(char.charCodeAt(0) & 15));
  const admin = (cookie, body, requestOrigin = origin) => mf.dispatchFetch(`${origin}/api/admin/promotion`, {
    method: body ? "PUT" : "GET",
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { Origin: requestOrigin, "Content-Type": "application/json" } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const accounts = (cookie, { query = "", body, requestOrigin = origin, method = "DELETE" } = {}) =>
    mf.dispatchFetch(`${origin}/api/admin/accounts?${query}`, {
      method: body ? method : "GET",
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { Origin: requestOrigin, "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
  const publicPromotion = async () => (await (await mf.dispatchFetch(`${origin}/api/promotion`)).json()).promotion;
  const cookieOf = response => response.headers.get("Set-Cookie").split(";")[0];
  const password = "river globe purple coat";
  const email = "me@example.com";
  const login = (username, password, ip) => auth("login", { username, password }, null, ip);
  try {
    assert.deepEqual(await (await auth("session")).json(), {
      available: true, registrationAvailable: true, email: null, username: null
    });
    assert.equal(await publicPromotion(), null);
    assert.equal((await admin()).status, 401);
    assert.equal((await auth("register-code", { email }, null, "192.0.2.2", "https://other.test")).status, 403);
    assert.equal((await auth("start", { email })).status, 404);
    assert.equal(deliveries.length, 0);

    const started = await auth("register-code", { email: " Me@Example.com " });
    assert.equal(started.status, 202);
    assert.match(started.headers.get("Cache-Control"), /no-store/);
    const { challenge } = await started.json();
    assert.deepEqual((await awaitDelivery(0)).to, [email]);
    assert.equal((await auth("register-code", { email }, null, "192.0.2.3")).status, 202);
    const codeProof = { email, challenge, code: readCode(0) };
    assert.equal((await auth("confirm-email", { ...codeProof, email: "someone@example.com" })).status, 400);
    const confirmation = await Promise.all([auth("confirm-email", codeProof), auth("confirm-email", codeProof)]);
    assert.deepEqual(confirmation.map(result => result.status).sort(), [200, 400]);
    const verified = confirmation.find(result => result.ok);
    assert.equal(verified.headers.has("Set-Cookie"), false);
    const { grant } = await verified.json();

    const signup = { email, grant, username: "Medora_Admin", password };
    assert.equal((await auth("register", { ...signup, grant: "" })).status, 401);
    assert.equal((await auth("register", { ...signup, email: "someone@example.com" })).status, 401);
    assert.equal((await auth("register", { ...signup, password: "short" })).status, 400);
    const registered = await auth("register", signup);
    assert.equal(registered.status, 200, await registered.clone().text());
    assert.match(registered.headers.get("Set-Cookie"), /^__Host-medora_session=/);
    assert.match(registered.headers.get("Set-Cookie"), /Secure; HttpOnly; SameSite=Lax/);
    const cookie = cookieOf(registered);
    assert.deepEqual(await registered.json(), { email, username: "medora_admin", admin: true });
    assert.deepEqual(await (await auth("session", null, cookie)).json(), {
      available: true, registrationAvailable: true, email, username: "medora_admin", admin: true
    });
    assert.equal((await auth("register", { ...signup, username: "alternate" })).status, 409);
    assert.equal((await auth("register-code", { email })).status, 202);
    assert.equal(deliveries.length, 1);

    const altered = cookie.slice(0, -1) + (cookie.endsWith("0") ? "1" : "0");
    assert.equal((await (await auth("session", null, altered)).json()).email, null);
    const promotion = { title: "A message", description: "Description", url: "https://example.com", enabled: true };
    assert.equal((await admin(altered, promotion)).status, 401);
    assert.equal((await admin(cookie, promotion, "https://other.test")).status, 403);
    assert.equal((await admin(cookie, { ...promotion, url: "javascript:alert(1)" })).status, 400);
    const published = (await (await admin(cookie, promotion)).json()).promotion;
    assert.equal(published.enabled, true);
    assert.equal((await publicPromotion()).id, published.id);
    const hidden = (await (await admin(cookie, { ...promotion, enabled: false })).json()).promotion;
    assert.equal(hidden.id, published.id);
    assert.equal(await publicPromotion(), null);
    const image = { ...promotion, url: "https://www.instagram.com/example/", mediaType: "image",
      mediaUrl: "https://media.example.com/poster.gif", linkLabel: "Instagram" };
    assert.equal((await admin(cookie, { ...image, mediaType: "html" })).status, 400);
    assert.equal((await admin(cookie, { ...image, mediaUrl: "http://example.com/poster.gif" })).status, 400);
    assert.equal((await admin(cookie, { ...image, mediaUrl: "https://other.example.com/poster.gif" })).status, 400);
    assert.equal((await admin(cookie, { ...image, startsAt: 10, endsAt: 5 })).status, 400);
    const scheduled = (await (await admin(cookie, { ...image, startsAt: Date.now() + 60_000 })).json()).promotion;
    assert.equal(scheduled.id, published.id);
    assert.notEqual(scheduled.creativeId, published.creativeId);
    assert.equal(await publicPromotion(), null);
    const live = (await (await admin(cookie, image)).json()).promotion;
    assert.equal(live.id, scheduled.id);
    assert.equal((await publicPromotion()).id, live.id);
    const expiredPromotion = (await (await admin(cookie, { ...image, mediaType: "video",
      mediaUrl: "https://media.example.com/spot.mp4", endsAt: Date.now() - 1000 })).json()).promotion;
    assert.equal(expiredPromotion.id, live.id);
    assert.notEqual(expiredPromotion.creativeId, live.creativeId);
    assert.equal(await publicPromotion(), null);
    assert.equal((await auth("logout", {}, cookie, "192.0.2.2", "https://other.test")).status, 403);
    assert.match((await auth("logout", {}, cookie)).headers.get("Set-Cookie"), /Max-Age=0/);
    assert.equal((await admin(cookie)).status, 401);
    const wrong = await login("medora_admin", "this is a wrong password");
    assert.equal(wrong.status, 401);
    assert.deepEqual(await wrong.json(), await (await login("nobody", password)).json());
    const loggedIn = await login("MEDORA_ADMIN", password);
    assert.equal(loggedIn.status, 200);
    assert.equal((await admin(cookieOf(loggedIn))).status, 200);
    assert.equal(deliveries.length, 1);

    const other = "english@example.com";
    const sent = await auth("register-code", { email: other, language: "en" });
    assert.equal(sent.status, 202);
    const englishChallenge = (await sent.json()).challenge;
    const englishDelivery = await awaitDelivery(1);
    assert.equal(englishDelivery.subject, "Verify your email for Medora");
    const secondProof = { email: other, challenge: englishChallenge, code: englishDelivery.text.match(/\b\d{6}\b/)[0] };
    const secondGrant = (await (await auth("confirm-email", secondProof)).json()).grant;
    const duplicate = await auth("register", { email: other, grant: secondGrant, username: "MEDORA_ADMIN", password });
    assert.equal(duplicate.status, 409);
    assert.equal((await duplicate.json()).error, "username_taken");
    const nonAdmin = await auth("register", { email: other, grant: secondGrant, username: "second_user", password });
    assert.equal(nonAdmin.status, 200);
    assert.equal((await admin(cookieOf(nonAdmin), promotion)).status, 403);
    const previewAdmin = cookieOf(loggedIn);
    const api = (path, method = "GET", session, body) => mf.dispatchFetch(origin + path, {
      method, headers: { Origin: origin, ...(session ? { Cookie: session } : {}),
        ...(body instanceof Uint8Array ? {} : { "Content-Type": "application/json" }) },
      body: body instanceof Uint8Array ? body : body === undefined ? undefined : JSON.stringify(body)
    });
    const adminAds = "/api/admin/promotion";
    const preview = adminAds + "/preview";
    assert.equal((await api(preview)).status, 401);
    assert.equal((await api(preview, "GET", cookieOf(nonAdmin))).status, 403);
    const gif = Uint8Array.from(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"));
    assert.equal((await api(adminAds + "/media", "POST", previewAdmin, new TextEncoder().encode("<html>invalid content</html>"))).status, 400);
    const upload = await api(adminAds + "/media", "POST", previewAdmin, gif);
    assert.equal(upload.status, 201, await upload.clone().text());
    const { id: mediaId } = await upload.json();
    const privateImage = { ...image, mediaId, mediaUrl: "" };
    assert.equal((await api(preview, "PUT", previewAdmin, privateImage)).status, 200);
    assert.equal(await publicPromotion(), null);
    for (let i = 0; i < 2; i++) {
      const { promotion: draft } = await (await api(preview, "GET", previewAdmin)).json();
      assert.equal(draft.url, image.url);
      const asset = await api(draft.mediaUrl, "GET", previewAdmin);
      assert.equal(asset.headers.get("Content-Type"), "image/gif");
      assert.deepEqual(new Uint8Array(await asset.arrayBuffer()), gif);
    }
    assert.equal((await api(adminAds + "/media/" + mediaId)).status, 401);
    const library = await (await api(adminAds + "/media", "GET", previewAdmin)).json();
    assert.equal(library.assets.find(asset => asset.id === mediaId).inPreview, true);
    assert.equal((await api("/api/promotion/media/" + mediaId)).status, 404);
    const campaign = (await (await api(adminAds, "PUT", previewAdmin, { ...privateImage, create: true })).json()).promotion;
    assert.equal((await publicPromotion()).mediaUrl, "/api/promotion/media/" + mediaId);
    assert.equal((await api(adminAds + "/media", "DELETE", previewAdmin, { id: mediaId })).status, 409);
    const partial = await mf.dispatchFetch(origin + "/api/promotion/media/" + mediaId, { headers: { Range: "bytes=0-5" } });
    assert.equal(partial.status, 206);
    assert.equal(await partial.text(), "GIF89a");
    assert.equal((await api("/api/promotion/events", "POST", undefined, { id: campaign.id, event: "impression" })).status, 204);
    assert.equal((await api(adminAds, "DELETE", previewAdmin, { id: campaign.id })).status, 409);
    assert.equal((await api(adminAds, "PUT", previewAdmin, { ...privateImage, id: campaign.id, archived: true })).status, 200);
    assert.equal(await publicPromotion(), null);
    assert.equal((await api(adminAds, "DELETE", previewAdmin, { id: campaign.id })).status, 200);

    const ops = "/api/admin/operations";
    assert.equal((await api("/api/operations/activity", "POST")).status, 204);
    assert.equal((await api(ops + "/export")).status, 401);
    assert.equal((await api(ops + "/export", "GET", cookieOf(nonAdmin))).status, 403);
    const exported = await api(ops + "/export", "GET", previewAdmin);
    assert.match(exported.headers.get("Content-Disposition"), /medora-server-data/);
    const lines = (await exported.text()).trim().split("\n").map(line => JSON.parse(line));
    assert.equal(lines.at(-1).type, "end");
    assert.equal(lines.find(line => line.type === "media_chunk").data, Buffer.from(gif).toString("base64"));
    assert.ok(lines.filter(line => line.type === "accounts").flatMap(line => line.rows)
      .every(row => Object.keys(row).sort().join() === "created_at,email,username"));
    assert.equal((await api(adminAds + "/media", "DELETE", previewAdmin, { id: mediaId })).status, 200);
    assert.equal((await api(adminAds + "/media/" + mediaId, "GET", previewAdmin)).status, 404);
    assert.equal((await api(ops, "GET", cookieOf(nonAdmin))).status, 403);
    assert.equal((await api(ops + "/tickets", "GET", cookieOf(nonAdmin))).status, 200);
    const setup = { notice: { title: "Notice", message: "Service info", start: null, end: null, enabled: true },
      flags: { promotions: 25, support: 100 } };
    assert.equal((await api(ops, "PUT", previewAdmin, setup)).status, 200);
    const dashboard = await (await api(ops, "GET", previewAdmin)).json();
    assert.ok(dashboard.audit.some(row => row.action === "operations_updated"));
    assert.equal(dashboard.activity[0].count, 1);
    assert.ok(dashboard.storage.promotions > 0);
    assert.equal(dashboard.flags.promotions, 25);
    assert.equal((await (await api("/api/operations")).json()).notice.title, "Notice");
    const submitted = await api("/api/support", "POST", cookieOf(nonAdmin), { message: "A sample issue", diagnostics: { platform: "iOS", permission: "default" } });
    assert.equal(submitted.status, 201);
    const { ticket } = await submitted.json();
    assert.equal((await api(ops + "/tickets", "PUT", previewAdmin, { id: ticket.id, reply: "Resolved", status: "closed" })).status, 200);
    assert.equal((await (await api("/api/support", "GET", cookieOf(nonAdmin))).json()).tickets[0].reply, "Resolved");
    assert.equal((await (await api("/api/support", "GET", previewAdmin)).json()).tickets.length, 0);

    assert.equal(deliveries.length, 2);

    const legacyEmail = "old@example.com";
    const sign = (purpose, value) => createHmac("sha256", "d".repeat(64)).update(`${purpose}:${value}`).digest("hex");
    const legacyId = sign("account-v1", legacyEmail);
    const objects = await mf.getDurableObjectNamespace("EMAIL_ACCOUNTS");
    const legacyToken = await objects.getByName(legacyId).createSession(legacyEmail);
    const value = `${legacyId}.${legacyToken}`;
    const legacyCookie = `__Host-medora_session=${value}.${sign("session-v1", value)}`;
    const legacy = await auth("register", { username: "legacy", password }, legacyCookie, "192.0.2.4");
    assert.equal(legacy.status, 200);
    assert.equal((await login("legacy", password)).status, 200);
    assert.equal(deliveries.length, 2);

    const expiredEmail = "expired@example.com";
    const expired = Date.now() - 60_000;
    const expiredGrant = `${expired}.${sign("enrollment-v1", `${sign("account-v1", expiredEmail)}.${expired}`)}`;
    assert.equal((await auth("register", { email: expiredEmail, grant: expiredGrant, username: "expired", password },
      null, "192.0.2.4")).status, 401);

    for (let i = 0; i < 10; i++) {
      assert.equal((await login("second_user", "this is a wrong password", `192.0.2.${10 + i}`)).status, 401);
    }
    // Independent sources cannot globally lock an account. The existing
    // independent edge limiter still limits repeated attempts per source.
    assert.equal((await login("second_user", password, "192.0.2.30")).status, 200);
    // Miniflare resets the limiter on wall-clock boundaries. If the requests
    // cross one, repeat with a fresh source and require a complete window.
    const rateWindow = () => Math.floor(Date.now() / (edgeRatePeriod * 1000));
    let limited;
    for (const source of ["192.0.2.250", "192.0.2.251"]) {
      const window = rateWindow();
      for (let i = 0; i < 8; i++) {
        assert.equal((await login("unregistered_user", password, source)).status, 401);
      }
      const response = await login("second_user", password, source);
      if (rateWindow() === window) {
        limited = response;
        break;
      }
    }
    assert.ok(limited, "expected all login attempts to fit in one rate-limit window");
    assert.equal(limited.status, 429);
    assert.equal(deliveries.length, 2);

    const adminCookie = cookieOf(loggedIn);
    const userCookie = cookieOf(nonAdmin);
    assert.equal((await accounts()).status, 401);
    assert.equal((await accounts(userCookie)).status, 403);
    const listed = await accounts(adminCookie);
    assert.equal(listed.headers.get("Cache-Control"), "no-store");
    const { users } = await listed.json();
    assert.deepEqual(users.map(user => Object.keys(user)), users.map(() => ["username", "email", "admin", "createdAt", "emailVerified", "tag"]));
    const administrator = users.find(user => user.admin);
    assert.equal((await accounts(adminCookie, { body: administrator })).status, 409);
    const filtered = (await (await accounts(adminCookie, { query: "q=english%40example.com" })).json()).users;
    assert.equal(filtered.length, 1);
    const deleted = filtered[0];
    assert.equal(deleted.username, "second_user");
    assert.equal((await accounts(adminCookie, { body: deleted, requestOrigin: "https://other.test" })).status, 403);
    assert.equal((await accounts(adminCookie, { body: deleted, method: "PATCH" })).status, 200);
    assert.equal((await (await auth("session", null, userCookie)).json()).email, null);

    assert.equal((await accounts(adminCookie, { body: deleted })).status, 200);
    assert.equal((await (await auth("session", null, userCookie)).json()).email, null);
    assert.equal((await login(deleted.username, password, "192.0.2.31")).status, 401);
    const repeatedSignup = { email: other, grant: secondGrant, username: deleted.username, password };
    assert.equal((await auth("register", repeatedSignup, null, "192.0.2.31")).status, 401);
    const newCode = await auth("register-code", { email: other });
    assert.equal(newCode.status, 202);
    const freshChallenge = (await newCode.json()).challenge;
    await awaitDelivery(2);
    const freshProof = { email: other, challenge: freshChallenge, code: readCode(2) };
    const freshGrant = (await (await auth("confirm-email", freshProof)).json()).grant;
    assert.equal((await auth("register", { ...repeatedSignup, grant: freshGrant }, null, "192.0.2.31")).status, 200);
    assert.equal((await accounts(adminCookie, { body: deleted })).status, 409);

    const legacyLogin = await login("legacy", password, "192.0.2.40");
    const unknownReset = await auth("reset-code", { email: "unknown@example.com" }, null, "192.0.2.40");
    assert.equal(unknownReset.status, 202);
    const unknownChallenge = (await unknownReset.json()).challenge;
    assert.equal((await auth("reset-password", { email: "unknown@example.com", challenge: unknownChallenge,
      code: "000000", password }, null, "192.0.2.40")).status, 400);
    const nextDelivery = new Promise(resolve => { delivered = resolve; });
    const reset = await auth("reset-code", { email: legacyEmail, language: "en" }, null, "192.0.2.40");
    assert.equal(reset.status, 202);
    const { challenge: resetChallenge } = await reset.json();
    const message = await nextDelivery;
    assert.deepEqual(message.to, [legacyEmail]);
    assert.equal(message.subject, "Reset your Medora password");
    const nextPassword = "long new purple password";
    const resetInput = { email: legacyEmail, challenge: resetChallenge, code: message.text.match(/\b\d{6}\b/)[0], password: nextPassword };
    assert.equal((await auth("confirm-email", resetInput, null, "192.0.2.40")).status, 400);
    assert.equal((await auth("reset-password", resetInput, null, "192.0.2.40", "https://other.test")).status, 403);
    const credentialIndex = (await mf.getDurableObjectNamespace("CREDENTIALS")).getByName("medora-credentials-v1");
    await credentialIndex.loseNextResetResponse();
    const interrupted = await auth("reset-password", resetInput, null, "192.0.2.41");
    assert.equal(interrupted.status, 503);
    assert.deepEqual(await interrupted.json(), { error: "reset_retry" });
    const afterInterrupted = await credentialIndex.find("legacy");
    const resets = await Promise.all([auth("reset-password", resetInput, null, "192.0.2.40"),
      auth("reset-password", resetInput, null, "192.0.2.40")]);
    assert.deepEqual(resets.map(result => result.status).sort(), [200, 400]);
    assert.equal((await credentialIndex.find("legacy")).salt, afterInterrupted.salt);
    assert.equal((await (await auth("session", null, cookieOf(legacyLogin))).json()).email, null);
    assert.equal((await login("legacy", password, "192.0.2.40")).status, 401);
    assert.equal((await login("legacy", nextPassword, "192.0.2.40")).status, 200);

    const contenders = [];
    for (const [index, username] of ["Shared_Name", " SHARED_NAME "].entries()) {
      const email = `contender${index}@example.com`;
      const ip = `192.0.2.${50 + index}`;
      const delivery = deliveries.length;
      const sent = await auth("register-code", { email }, null, ip);
      assert.equal(sent.status, 202);
      const { challenge } = await sent.json();
      await awaitDelivery(delivery);
      const verified = await auth("confirm-email", { email, challenge, code: readCode(delivery) }, null, ip);
      assert.equal(verified.status, 200);
      const { grant } = await verified.json();
      contenders.push({ email, grant, username, ip });
    }
    const registrations = await Promise.all(contenders.map(({ ip, ...user }) =>
      auth("register", { ...user, password }, null, ip).then(async result => ({
        status: result.status,
        ok: result.ok,
        body: await result.json()
      }))));
    assert.deepEqual(registrations.map(result => result.status).sort(), [200, 409]);
    assert.deepEqual(registrations.find(result => !result.ok).body, { error: "username_taken" });
    assert.equal(registrations.find(result => result.ok).body.username, "shared_name");
    const rotatingEmail = "rotate-code@example.com";
    const rotatingDelivery = deliveries.length;
    const rotatingCode = await (await auth("register-code", { email: rotatingEmail }, null, "192.0.2.60")).json();
    await awaitDelivery(rotatingDelivery);
    const priorCode = { email: rotatingEmail, challenge: rotatingCode.challenge, code: readCode(rotatingDelivery) };
    const beforeRotation = await login("legacy", nextPassword, "192.0.2.60");
    const legacyOwner = cookieOf(beforeRotation).split("=")[1].split(".")[0];
    const splitKeys = { EMAIL_ACCOUNT_ID_KEY: "a".repeat(64), EMAIL_SESSION_KEY: "b".repeat(64),
      EMAIL_CODE_KEY: "c".repeat(64), EMAIL_PASSWORD_KEY_ID: "test-v1", EMAIL_PASSWORD_KEY: "e".repeat(64) };
    await mf.setOptions(options(splitKeys));
    assert.equal((await auth("confirm-email", priorCode, null, "192.0.2.60")).status, 400);
    assert.equal((await (await auth("session", null, cookieOf(beforeRotation))).json()).email, null);
    const afterRotation = await login("legacy", nextPassword, "192.0.2.60");
    assert.equal(afterRotation.status, 200);
    assert.equal(cookieOf(afterRotation).split("=")[1].split(".")[0], legacyOwner);
    const index = (await mf.getDurableObjectNamespace("CREDENTIALS")).getByName("medora-credentials-v1");
    assert.equal((await index.find("legacy")).password_key, "test-v1");
    await mf.setOptions(options({ ...splitKeys, EMAIL_SESSION_KEY: "f".repeat(64), EMAIL_CODE_KEY: "1".repeat(64),
      EMAIL_AUTH_SECRET: null, EMAIL_ALLOW_LEGACY_PASSWORDS: "false" }));
    assert.equal((await (await auth("session", null, cookieOf(afterRotation))).json()).email, null);
    assert.equal((await login("legacy", nextPassword, "192.0.2.60")).status, 200);
    const finalLogin = await login("legacy", nextPassword, "192.0.2.61");
    assert.equal((await (await auth("session", null, cookieOf(finalLogin))).json()).username, "legacy");
  } finally {
    await mf.dispose();
  }
});
