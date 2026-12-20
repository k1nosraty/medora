# Central Issue Register

This is the **single source of truth** for every finding identified during the 20 December 2026 audit. Companion documents reference findings strictly by ID.

### Classification Legend
- **Confirmed Defect** — Verified bug or broken behavior directly demonstrated by source code/config inspection.
- **Security Vulnerability** — Exploitable security, privacy, auth, DoS, or access-control weakness verified in source code/config.
- **Potential Risk** — Design, infrastructure, or platform-limit hazard whose runtime impact depends on load, scale, or unverified hosted behavior.
- **Optional Improvement** — Maintainability, observability, UX, documentation, or dead-code hygiene improvement.

### Summary Table

| ID | Severity | Area | Classification | Title | Status |
| --- | --- | --- | --- | --- | --- |
| [C-01](#c-01) | Critical | Cloudflare Backend | Confirmed Defect | Migration backup & restore rejects all sleep and cycle reminders | Fixed (local test) |
| [C-02](#c-02) | Critical | VPS Backend | Security Vulnerability | Unauthenticated global auth/enrollment DoS, targeted lockout, & scrypt CPU exhaustion | Fixed (PG integration tested) |
| [C-03](#c-03) | Critical | VPS Backend | Security Vulnerability | Unauthenticated DB connection-pool exhaustion via global lock & external I/O in txns | Fixed (PG integration tested) |
| [C-04](#c-04) | Critical | Migration / Shared | Confirmed Defect | No production CF→PG acquisition path & one-way transition trigger deadlock | Open |
| [H-01](#h-01) | High | Shared Backend (CF+VPS) | Security Vulnerability | `cycleLocalOnly` privacy bypass & date-existence oracle in delegated care | Fixed (local test) |
| [H-02](#h-02) | High | Cloudflare Backend | Security Vulnerability | Account deletion bypass via concurrent password reset race | Fixed (`pnpm test:compat` 45/45 pass) |
| [H-03](#h-03) | High | VPS Backend | Confirmed Defect | PostgreSQL AB-BA deadlocks & exclusive locks on read-only family `view` | Partial (`view` lock downgraded; full lock-order stress pending) |
| [H-04](#h-04) | High | VPS Backend | Security Vulnerability | `GET /api/v2/families` leaks raw `accounts.id` & bypasses audit/generation checks | Fixed (PG integration tested) |
| [H-05](#h-05) | High | VPS Backend | Security Vulnerability | Outbound invitation email bombing via delete-and-recreate group bypass | Fixed (PG integration tested) |
| [H-06](#h-06) | High | VPS Backend | Security Vulnerability | Unlimited username enumeration & scrypt CPU DoS on `/identity/{register,verify}` | Fixed (PG integration tested) |
| [H-07](#h-07) | High | VPS Backend | Security Vulnerability | Optional `PUBLIC_ORIGIN` breaks TLS writes & enables Host-header phishing in invite emails | Fixed (typecheck & build pass) |
| [H-08](#h-08) | High | VPS Backend | Confirmed Defect | `reminders.tick()` 5s full table scan & 12-device starvation causing missed reminders | Fixed (migration `021`, `UNION` drain, revoked prune) |
| [H-09](#h-09) | High | VPS Backend | Confirmed Defect | Permanent backup quota leakage on failed uploads & redundant 16 MiB S3 re-writes | Fixed (PG integration tested) |
| [H-10](#h-10) | High | Cloudflare Backend | Security Vulnerability | Unbounded `reminder-devices` array enables DO alarm subrequest DoS | Fixed (`pnpm test:compat` 45/45 pass) |
| [H-11](#h-11) | High | Cloudflare Backend | Confirmed Defect | `MEDSRV01` PBKDF2 600k > Workers 100k cap & `keyFingerprint` omits split auth keys | Partial (split keys added to `fingerprint`; `MEDSRV01` kept legacy read-only) |
| [H-12](#h-12) | High | Cloudflare Backend | Confirmed Defect | `fencedObject` triggers infinite 60s DO alarm storm when fenced | Fixed (exp backoff 60s→60m) |
| [H-13](#h-13) | High | Infrastructure (VPS) | Potential Risk | Missing prod TLS Caddyfile, hardened Compose, & `apply.mjs` in Dockerfile `CMD` | Fixed (templates added; prod deploy unverified) |
| [H-14](#h-14) | High | Infra / Security Headers | Confirmed Defect | Ignored `static.headers` & drifting CSP/HSTS/`X-Frame-Options`/cache headers | Fixed (unified `_headers`, Caddy, Hono, worker) |
| [H-15](#h-15) | High | Infra / CI/CD (CF) | Potential Risk | Wrangler name collision, `workers_dev: true`, no portable rate limits, unpinned CI | Partial (live `medorapp.ir` custom domain + `workers_dev: false` set; GH Action SHA pins pending) |
| [H-16](#h-16) | High | VPS Backend | Confirmed Defect | `MEDORA_MAINTENANCE=true` ignored across VPS HTTP routes & background jobs | Fixed (PG integration tested) |
| [H-17](#h-17) | High | Frontend (Dual-Backend) | Confirmed Defect | Broken admin promotion media URLs & legacy username setup in `/api/v2` mode | Fixed (`productPath` & missing-grant guard) |
| [H-18](#h-18) | High | Frontend (Security) | Security Vulnerability | Unvalidated URL protocol sinks in promotion rendering (vanilla DOM XSS sink) | Fixed (local test) |
| [H-19](#h-19) | High | Frontend (Reliability) | Confirmed Defect | Missing Error Boundaries, blank conflict diff, permanent print-hide trap, Journal crash | Fixed (boundaries, `key`, print cleanup/dir, storage guard) |
| [H-20](#h-20) | High | Migration / Testing | Confirmed Defect | Migration error swallowing, non-transactional `importObjects`, test & lint blind spots | Partial (`apply.mjs` rollback, `pg_dump`/`pg_restore` stderr, & `MEDORA_REQUIRE_DB=1` fail-closed fixed; ESLint `.mjs` pending) |
| [M-01](#m-01) | Medium | Frontend / Shared | Confirmed Defect | `accountTransport` 2× round-trips, `productPath` frozen bypass, sticky 503 cache | Fixed (`cachedScope`, `503` reset, full query forwarding) |
| [M-02](#m-02) | Medium | VPS Backend | Confirmed Defect | Uncaught `InvalidCare` in household writes returns `503` instead of `400`/`413` | Fixed (typecheck & build pass) |
| [M-03](#m-03) | Medium | VPS Backend | Confirmed Defect | Shutdown races (`node.ts`), missing `pool.on("error")` (`worker.ts`), unguarded `ROLLBACK` | Fixed (`withTransaction` across all `apps/api` services + `SIGINT`/drain) |
| [M-04](#m-04) | Medium | VPS Backend | Potential Risk | Silent `admin-accounts` disable without `EMAIL_SESSION_KEY` & `legacy` writer default | Fixed (`MEDORA_ADMIN_TAG_KEY` + VPS bootstrap docs) |
| [M-05](#m-05) | Medium | VPS Backend (DB) | Potential Risk | Unbounded table growth, missing indexes, & singleton `lock_writer()` contention | Fixed (migration `021` + `operations.maintenance()` pruning) |
| [M-06](#m-06) | Medium | VPS Backend | Confirmed Defect | `removeBackupObjects` poison-pill rollback & 16 MiB `GET` instead of `HEAD` | Fixed (PG integration tested) |
| [M-07](#m-07) | Medium | VPS Backend | Optional Improvement | Zero error logging on unhandled `503` exceptions & background job failures | Fixed (observed in test stderr) |
| [M-08](#m-08) | Medium | Cloudflare Backend | Confirmed Defect | 4Hz deletion alarm spin, `scryptSync` inside DO lock, missing admin `recentSession` | Partial (4Hz spin fixed; async scrypt & `recentSession` pending) |
| [M-09](#m-09) | Medium | Cloudflare Backend | Potential Risk | Export 1,000-subrequest ceiling & uncached 8 MiB public media OOM risk | Partial (1 MiB export & chunk null-check fixed; media cache pending) |
| [M-10](#m-10) | Medium | Cloudflare Backend | Confirmed Defect | Unpruned `reminder:<id>` index, release lease race, & `family/routes.mjs` `TypeError` | Partial (`claimId` & `isUuid` fixed; dead-device prune pending) |
| [M-11](#m-11) | Medium | Frontend | Optional Improvement | 236 KB `.ttf`, 2× escaped Persian JS, eager dual-language precache, dead modules in `dist/` | Partial (`charset: utf8`, `.woff2`, `/design/` gallery HTML gated while keeping runtime `matte-3d`/`optical-glass` artwork; lazy i18n pending) |
| [M-12](#m-12) | Medium | Frontend | Confirmed Defect | Nested React roots, missing effect deps, dropped rapid taps, admin `JSON.parse` crash | Fixed (FIFO `careMutation`, safe `JSON.parse`, cycle reset, effect deps, `clearWaterChart`; `test:e2e` 18/18 pass) |
| [M-13](#m-13) | Medium | Frontend / Tools | Potential Risk | `private-care.js` raw key reuse (no HKDF) & `/pilot/` unaware of `/api/v2` | Partial (`/pilot/` removed from prod `dist/`; HKDF pending) |
| [M-14](#m-14) | Medium | Docs / Infra | Confirmed Defect | OpenAPI/env/deployment doc drift, unpinned Docker tags, root Caddy, `pause` backup drill | Partial (`.env.example` & OpenAPI route parity done; Docker digests pending) |
| [L-01](#l-01) | Low | VPS Backend | Confirmed Defect | `s3Storage` XML/`+` key decoding & non-`us-east-1` bucket creation XML | Fixed (XML/`+` decoded & region XML added) |
| [L-02](#l-02) | Low | Both Backends / Scripts | Confirmed Defect | Minor auth, family `days:"keep"`, export audit, rate-limit fail-open, & CLI usage bugs | Fixed (`ADMIN_EMAIL`, `days:"keep"`, 404-before-VAPID, `waitUntil`, `nosniff`, CLI paths) |
| [L-03](#l-03) | Low | Frontend | Optional Improvement | `sw.js` `navigate()` catch, 6 missing Admin EN strings, Journal `<nav>`, native `confirm()` | Partial (`sw.js` fallback/catch, `<nav aria-label>`, & 6 Admin EN strings fixed; native `confirm()` optional) |
| [I-01](#i-01) | Info | Cloudflare Backend | Optional Improvement | Dead SQL table `password_attempts` | Open |
| [I-02](#i-02) | Info | Cloudflare Backend | Optional Improvement | Dead `saved.linkRejected` branch in compat path | Open |
| [I-03](#i-03) | Info | Cloudflare Backend | Optional Improvement | Redundant `Credentials` RPC in `GET /api/auth/session` | Open |
| [I-04](#i-04) | Info | Shared / CF Backend | Optional Improvement | Divergent `clean()` helpers across `operations/routes.mjs` and `server-shared/family/care.mjs` | Open |
| [I-05](#i-05) | Info | Frontend / Compat | Optional Improvement | Verbatim duplication of `product-assets/public/medication` and `compat-worker/public/medication` | Open |

---

## Critical Findings

### C-01
- **Title:** Migration backup & restore rejects all sleep and cycle reminders
- **Severity:** Critical | **Area:** Cloudflare Backend | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/compat-worker/src/operations/backup-validation.mjs:99-100](../../apps/compat-worker/src/operations/backup-validation.mjs#L99-L100) (`validateReminders`)
  - Called by [backup-parts.mjs:150](../../apps/compat-worker/src/operations/backup-parts.mjs#L150), [migration.mjs:210](../../apps/compat-worker/src/operations/migration.mjs#L210)
  - Scheduler producers: [packages/domain/src/browser/reminder-schedule.js:93,196,205](../../packages/domain/src/browser/reminder-schedule.js#L93), [packages/server-shared/src/reminders/copy.mjs:4-10](../../packages/server-shared/src/reminders/copy.mjs#L4-L10)
- **Evidence:** `validateReminders()` checks `next.kinds` against `["dose", "water", "appointment", "routine"]`, omitting `"sleepBed"`, `"sleepWake"`, and `"cycle"`.
- **Impact:** Any single production device with an upcoming sleep or cycle reminder causes `/api/migration/parts/backup` (`409 invalid_source_reminders`) and `/api/migration/backup` (`500 backup_failed`) to abort, completely blocking production migration snapshots.
- **Recommended Fix:** Export the authoritative reminder kind list from `@medora/domain` (including `sleepBed`, `sleepWake`, `cycle`) and reuse it in `backup-validation.mjs`.
- **Acceptance Criteria:**
  - `validateReminders()` accepts all 7 reminder kinds emitted by `nextCareReminder()`.
  - `validateReminders()` still rejects unknown strings.
  - `/api/migration/parts/{backup,verify,restore}` succeed end-to-end when devices have scheduled `sleepBed`, `sleepWake`, and `cycle` reminders.
- **Recommended Tests:** Extend `tests/compatibility/reminder-delivery.test.mjs` (or a new `tests/compatibility/backup-validation.test.mjs`) to export, verify, and restore fixtures containing all 7 reminder kinds plus 1 invalid kind.
- **Verified Status:** Confirmed by code inspection; **not** yet fixed or runtime-tested on production data.

### C-02
- **Title:** Unauthenticated global authentication & enrollment DoS, targeted lockout, & scrypt CPU exhaustion
- **Severity:** Critical | **Area:** VPS Backend | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/api/src/auth.ts:24-35](../../apps/api/src/auth.ts#L24-L35) (`login`)
  - [apps/api/src/identity.ts:66-70](../../apps/api/src/identity.ts#L66-L70) (`begin`)
  - [apps/api/src/repository.ts:126-138](../../apps/api/src/repository.ts#L126-L138) (`loginBudget`)
  - [apps/api/src/password.ts:10-18](../../apps/api/src/password.ts#L10-L18) (`verifier`)
  - [apps/api/src/reminders.ts:89](../../apps/api/src/reminders.ts#L89), [apps/api/src/promotions.ts:39](../../apps/api/src/promotions.ts#L39), [apps/api/src/operations.ts:141](../../apps/api/src/operations.ts#L141)
- **Evidence:** Both `POST /api/v2/session` and `POST /api/v2/identity/challenges` share one global bucket `"service"` (1,500/15m). `reminders/enroll` (300/15m), `promotion/events` (900/15m), and `operations/activity` (900/15m) also use global buckets with zero per-IP limiting. Per-account login/challenge buckets (10/15m) have no IP scoping and never reset on success. Every login executes `scrypt(N=16384, r=8, p=5, maxmem=32MiB)` with no concurrency cap.
- **Impact:** A single unauthenticated attacker can lock out all users globally for 15 minutes, permanently lock out any known username/email (including admin), or saturate Node's 4-thread libuv pool with concurrent `scrypt` jobs.
- **Recommended Fix:** Separate rate-limit buckets per endpoint; enforce per-IP throttling at both reverse proxy and app layer (using trusted proxy headers only); key per-account login throttling by `(ip, account)` plus progressive global per-account backoff; guard `scrypt` with a bounded semaphore/queue.
- **Acceptance Criteria:**
  - Exhausting rate limit from IP A does not block IP B on `/session`, `/identity/challenges`, `/reminders/enroll`, `/promotion/events`, or `/operations/activity`.
  - Failed attempts against username `alice` from IP A do not lock out `alice` from IP B (within the higher global per-account safety ceiling).
  - Concurrent random-username login bursts return `429`/`503` promptly without starving `/api/v2/health`.
- **Recommended Tests:** Add Vitest integration tests (requires `MEDORA_TEST_DATABASE_URL`) simulating two distinct client IPs against `/session`, `/identity/challenges`, and `/reminders/enroll`, plus a concurrent login burst test asserting `/api/v2/health` stays responsive.
- **Verified Status:** Confirmed by code inspection.

### C-03
- **Title:** Unauthenticated database connection-pool exhaustion via global advisory lock & external I/O inside DB transactions
- **Severity:** Critical | **Area:** VPS Backend | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/api/src/adapters/node.ts:8-12](../../apps/api/src/adapters/node.ts#L8-L12) (`pool`, `max: 8`)
  - [apps/api/src/promotions.ts:47](../../apps/api/src/promotions.ts#L47), [apps/api/src/promotion-storage.ts:39-45](../../apps/api/src/promotion-storage.ts#L39-L45) (`pg_advisory_xact_lock(694211261)`)
  - [apps/api/src/repository.ts:83-99](../../apps/api/src/repository.ts#L83-L99) (`finishBackup`), [apps/api/src/backups.ts:25-30](../../apps/api/src/backups.ts#L25-L30)
  - [apps/api/src/admin-export.ts:13-55](../../apps/api/src/admin-export.ts#L13-L55)
  - [apps/api/src/identity.ts:217-247](../../apps/api/src/identity.ts#L217-L247), [apps/api/src/reminders.ts:145-168](../../apps/api/src/reminders.ts#L145-L168), [apps/api/src/release-notifications.ts:115-143](../../apps/api/src/release-notifications.ts#L115-L143), [apps/api/src/account-deletion.ts:88-106](../../apps/api/src/account-deletion.ts#L88-L106)
- **Evidence:** `pg.Pool` has `max: 8` with no `connectionTimeoutMillis`, `statement_timeout`, or `idle_in_transaction_session_timeout`. Unauthenticated `POST /api/v2/promotion/events` blocks on global advisory lock `694211261` (also held by 8 MiB media uploads across 65 sequential `INSERT`s). `finishBackup` holds a DB connection, `accounts FOR UPDATE`, and `lock_writer() FOR SHARE` during two 16 MiB S3 HTTP calls (up to 60s). `admin-export.ts` holds a `REPEATABLE READ` transaction across the entire HTTP stream.
- **Impact:** 8 concurrent unauthenticated requests during a media upload—or 8 slow S3 backup calls—exhaust the entire pool, hanging `/api/v2/health` and blocking writer freeze/handoff transitions.
- **Recommended Fix:** Move all S3/mail/push HTTP I/O outside DB transactions (using short reservation/lease updates); replace global `pg_advisory_xact_lock` on promotion event counters with lock-free atomic SQL upserts; size `pg.Pool` appropriately and configure `connectionTimeoutMillis`, `idleTimeoutMillis`, `statement_timeout`, and `idle_in_transaction_session_timeout`.
- **Acceptance Criteria:**
  - Zero DB connections are held open during S3 `PUT`/`GET`/`DELETE`, Resend HTTP calls, or Web Push HTTP calls.
  - `POST /api/v2/promotion/events` does not acquire `pg_advisory_xact_lock(694211261)`.
  - `pg.Pool` rejects queued waits after `connectionTimeoutMillis` instead of hanging indefinitely.
- **Recommended Tests:** Integration test with an intentionally delayed S3/mail mock verifying `/api/v2/health` and concurrent care reads succeed with `< 200ms` latency while 10 backup uploads or mail drains are in flight.
- **Verified Status:** Confirmed by code inspection.

### C-04
- **Title:** No production Cloudflare-to-PostgreSQL acquisition path & one-way transition trigger deadlocks subsequent handoffs
- **Severity:** Critical | **Area:** Migration / Shared Architecture | **Classification:** Confirmed Defect
- **Locations:**
  - [scripts/migration/object-archive.mjs:73-93](../../scripts/migration/object-archive.mjs#L73-L93) (`exportObjects`)
  - [scripts/migration/writer-transition.mjs:11-27,228](../../scripts/migration/writer-transition.mjs#L11-L27) (`beginFixtureTransition`)
  - [migrations/server/008_transition_state.sql:1-10](../../migrations/server/008_transition_state.sql#L1-L10) (`one_way_writer`)
  - [scripts/migration/postgres-handoff.mjs:36-56,65-95](../../scripts/migration/postgres-handoff.mjs#L36-L56) (`initializePrimary`, `freeze`)
- **Evidence:** `exportObjects()` reads raw on-disk `.sqlite` files per DO namespace (unavailable on hosted Cloudflare). The HTTP exporter (`migrate-care.mjs` → `MEDSRV02`) has no PostgreSQL importer. `beginFixtureTransition()` enforces loopback-only `MEDORA_TEST_DATABASE_URL` and moves `writer_transition.phase` to `'rehearsal'`. `008_transition_state.sql` prevents returning from `'rehearsal'` to `'open'`, while `postgres-handoff.mjs` strictly requires `writer_transition.phase = 'open'`.
- **Impact:** Production CF→PG cutover is blocked, and any database migrated through `writer-transition.mjs` is permanently locked out of subsequent `postgres-handoff.mjs` provider/VPS moves.
- **Recommended Fix:** Implement an authorized production importer (e.g., from verified `MEDSRV02` + census snapshots) and introduce an explicit post-cutover active phase (or migration path) recognized by `postgres-handoff.mjs` once legacy DOs are retired.
- **Acceptance Criteria:**
  - A fresh PostgreSQL DB populated via the production importer can transition to active production traffic and subsequently execute a full `postgres-handoff.mjs` freeze → copy → verify → activate drill to a second PostgreSQL/S3 target.
  - No loopback-only bypasses exist in the production cutover path; explicit operator authorization/snapshot verification remains enforced.
- **Recommended Tests:** End-to-end isolated rehearsal importing a synthetic `MEDSRV02` export (containing all 7 reminder kinds, family grants, campaigns, tickets, and sessions) into PostgreSQL #1, then handing off via `postgres-handoff.mjs` to PostgreSQL #2.
- **Verified Status:** Confirmed by code inspection.

---

## High-Severity Findings

### H-01
- **Title:** `cycleLocalOnly` privacy bypass & date-existence oracle in delegated family care
- **Severity:** High | **Area:** Shared Backend (CF + VPS) | **Classification:** Security Vulnerability
- **Locations:**
  - [packages/server-shared/src/family/care.mjs:141-150](../../packages/server-shared/src/family/care.mjs#L141-L150) (`applyFamilyChange`)
  - [apps/api/src/household-access.ts:91-101](../../apps/api/src/household-access.ts#L91-L101) (`delegated`)
  - Contrast: [packages/domain/src/browser/family.js:69,84](../../packages/domain/src/browser/family.js#L69) (`sharedCare`)
- **Evidence:** `sharedCare()` hides `cycleRecords` when `settings.cycleLocalOnly === true`, but `applyFamilyChange()` only checks `cycleIsEnabled(records.settings)` and never checks `cycleLocalOnly`. It also returns `"already_recorded"` (`409`) if `Object.hasOwn(cycles, day)`.
- **Impact:** A family member with a `cycle` + `record` grant can write `cycleRecords` even after the owner turns on `cycleLocalOnly`, and can probe historical dates via `409 already_recorded` vs `200`.
- **Recommended Fix:** In `care.mjs:142`, reject immediately when `records.settings?.cycleLocalOnly === true` before checking `Object.hasOwn(cycles, day)`.
- **Acceptance Criteria:** Delegated `record` for `kind: "cycle"` returns `forbidden`/`invalid` whenever `cycleLocalOnly === true`, regardless of whether the target `day` already has a cycle entry.
- **Recommended Tests:** Add test cases in both `tests/compatibility/family.test.mjs` (CF) and `tests/security/family.test.ts` (VPS) covering existing-day and empty-day delegated cycle writes with `cycleLocalOnly: true`.
- **Verified Status:** Confirmed by code inspection.

### H-02
- **Title:** Account deletion bypass via concurrent password reset race condition
- **Severity:** High | **Area:** Cloudflare Backend | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/compat-worker/src/accounts/email-auth.mjs:258-295,315-340,439-443](../../apps/compat-worker/src/accounts/email-auth.mjs#L258-L295) (`start`, `resetPassword`, `finishRemoval`)
  - [apps/compat-worker/src/accounts/credentials.mjs:59-67](../../apps/compat-worker/src/accounts/credentials.mjs#L59-L67) (`remove`, `replacePassword`)
- **Evidence:** While async `"account-deletion"` is pending/retrying, `start()` and `resetPassword()` do not check `"account-deletion"`. Completing a reset rotates `salt` in `credentials_v1`, causing `credentials.remove(job.username, job.emailId, job.salt)` to match 0 rows and return `false`—which `finishRemoval()` ignores before clearing `"account-deletion"`.
- **Impact:** A user can defeat an administrator's account deletion and retain access.
- **Recommended Fix:** Reject `start()`, `resetPassword()`, and `login()` when `"account-deletion"` exists in DO storage; verify `credentials.remove(...)` succeeds (or delete by `username + email_id` once deletion is committed) before deleting `"account-deletion"`.
- **Acceptance Criteria:** Password reset and login fail immediately once deletion begins; `finishRemoval()` never clears `"account-deletion"` while the `credentials_v1` row still exists.
- **Recommended Tests:** Add a test in `tests/compatibility/email-auth.test.mjs` simulating a pending deletion job interleaved with `reset-code` and `reset-password`, asserting deletion still completes and login fails.
- **Verified Status:** Confirmed by code inspection.

### H-03
- **Title:** Confirmed PostgreSQL AB-BA deadlocks & exclusive locks on read-only family `view`
- **Severity:** High | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/api/src/household.ts:89-100,129-132,238-243](../../apps/api/src/household.ts#L89-L100)
  - [apps/api/src/household-access.ts:58-66](../../apps/api/src/household-access.ts#L58-L66)
  - [apps/api/src/admin-accounts.ts:68-80](../../apps/api/src/admin-accounts.ts#L68-L80), [apps/api/src/account-deletion.ts:21-43](../../apps/api/src/account-deletion.ts#L21-L43)
  - [apps/api/src/family.ts:57-88](../../apps/api/src/family.ts#L57-L88)
- **Evidence:** `household.ts` locks `families FOR UPDATE` → `accounts FOR UPDATE`, while `admin-accounts`/`account-deletion` locks `accounts FOR UPDATE` → `families`. `family.ts:grant` locks `family_members FOR SHARE` → `water_grants`, while `delete-group`/`account-deletion` deletes `water_grants` → `family_members`. Read-only `action: "view"` locks `families FOR UPDATE` and `accounts, care_state FOR UPDATE`.
- **Impact:** Concurrent operations trigger `40P01 deadlock_detected` (returned as silent `503 unavailable`), and read-only family polling stalls the owner's own writes.
- **Recommended Fix:** Enforce canonical lock order (`accounts` → `care_state` → `families` → `family_members` → `water_grants` → `family_invites`) across all transactions, and downgrade `action: "view"` to `FOR SHARE` / snapshot read without `FOR UPDATE` on `accounts`/`care_state`.
- **Acceptance Criteria:** Zero `40P01` errors under concurrent loops of `household` (`accept`, `view`, `delete-group`), `family` (`grant`), and `admin-accounts` (`DELETE`); `view` does not block concurrent `/api/v2/care` writes.
- **Recommended Tests:** Concurrency Vitest integration test running parallel `household` + `family.grant` + `account-deletion` transactions against a real PostgreSQL test DB.
- **Verified Status:** Confirmed by code inspection.

### H-04
- **Title:** `GET /api/v2/families` leaks raw internal `accounts.id` & bypasses audit log and `sync_generation=2` check
- **Severity:** High | **Area:** VPS Backend | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/api/src/family.ts:8-17,103-113](../../apps/api/src/family.ts#L8-L17) (`home`, `water`)
  - [apps/api/src/runtime.ts:42](../../apps/api/src/runtime.ts#L42)
- **Evidence:** `GET /api/v2/families` returns `'id', m.person` (raw 64-hex `accounts.id`) instead of opaque `public_id` (used by `/api/v2/household`). `POST /api/v2/families` (`action: "water"`) reads water totals without inserting an `access_audit` row or checking `sync_generation = 2`.
- **Impact:** Defeats `family_members.public_id` opacity and allows unaudited access to shared water totals.
- **Recommended Fix:** Either retire `/api/v2/families` (migrating `/journal/` to `/api/v2/household`) or project `public_id`, check `sync_generation = 2`, and write an `access_audit` row on `water` reads.
- **Acceptance Criteria:** No family/household API response returns another user's raw `accounts.id`; every delegated read writes an `access_audit` record and enforces `sync_generation = 2`.
- **Recommended Tests:** Security test in `tests/security/family.test.ts` asserting `/api/v2/families` either returns `404`/`410` (if retired) or never exposes another member's `accounts.id` and creates an `access_audit` row on `water` read.
- **Verified Status:** Confirmed by code inspection.

### H-05
- **Title:** Unbounded outbound invitation email bombing via group delete-and-recreate bypass
- **Severity:** High | **Area:** VPS Backend | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/api/src/household.ts:210-214,237-245](../../apps/api/src/household.ts#L210-L214) (`invite`, `delete-group`)
  - [apps/api/src/household-routes.ts:50-66](../../apps/api/src/household-routes.ts#L50-L66)
- **Evidence:** The 20/day invite cap queries `family_invites WHERE family=$1`. `delete-group` deletes those rows and frees the 40-group cap. With 100 `POST /api/v2/household` requests/15m allowed per owner, looping `create` → `invite` (×20) → `delete-group` sends ~8,500 emails/day.
- **Impact:** Third-party email bombing, Resend quota exhaustion, and domain reputation damage.
- **Recommended Fix:** Store per-actor daily invite counts and per-recipient cooldowns independently of `family_invites` (surviving `delete-group`), and reject inviting addresses already in the group.
- **Acceptance Criteria:** Deleting and recreating a group does not reset the actor's daily invitation quota or the recipient cooldown.
- **Recommended Tests:** Integration test creating a group, sending invites to cap, deleting the group, creating a new group, and asserting the next invite returns `429`.
- **Verified Status:** Confirmed by code inspection.

### H-06
- **Title:** Unlimited username enumeration & scrypt CPU DoS on `/api/v2/identity/{register,verify}`
- **Severity:** High | **Area:** VPS Backend | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/api/src/identity-routes.ts:30-63](../../apps/api/src/identity-routes.ts#L30-L63)
  - [apps/api/src/identity.ts:118-201](../../apps/api/src/identity.ts#L118-L201) (`finish`)
- **Evidence:** `/confirm-email`, `/register`, and `/verify` have no rate limiting. `finish()` runs `scrypt(N=16384, r=8, p=5)` *before* checking missing `username` (line 156) or `username_taken` (lines 160–180). `Conflict("username_taken")` rolls back the transaction without incrementing `attempts`.
- **Impact:** A single valid disposable-email registration grant allows unlimited username enumeration and parallel `scrypt` CPU amplification.
- **Recommended Fix:** Rate-limit `/confirm-email`, `/register`, and `/verify`; validate `username` presence and availability *before* `scrypt`; increment/cap registration attempts outside the rolled-back insert transaction.
- **Acceptance Criteria:** Reusing one registration grant with taken usernames is rejected after a small bounded attempt count (`429`/`400`) and does not execute `scrypt` for invalid/taken usernames.
- **Recommended Tests:** Integration test in `tests/integration/identity.test.ts` probing multiple taken usernames with a single grant and verifying throttling/attempt exhaustion.
- **Verified Status:** Confirmed by code inspection.

### H-07
- **Title:** Optional `PUBLIC_ORIGIN` breaks TLS writes & enables Host-header phishing in invite emails
- **Severity:** High | **Area:** VPS Backend | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/api/src/adapters/node.ts:25,39-43](../../apps/api/src/adapters/node.ts#L25)
  - [apps/api/src/app.ts:72-76](../../apps/api/src/app.ts#L72-L76)
  - [apps/api/src/household-routes.ts:52-55](../../apps/api/src/household-routes.ts#L52-L55)
- **Evidence:** When `PUBLIC_ORIGIN` is unset, `app.ts:74` trusts `new URL(c.req.url).origin` (plain `http://<Host-header>`). Behind HTTPS proxy, `https://domain !== http://domain` breaks every mutation (`403`). If unvalidated `Host` reaches Node, `Host: evil.test` + `Origin: http://evil.test` passes CSRF and injects `http://evil.test/medication/#family-invite=...` into official invite emails.
- **Impact:** Complete VPS write outage or phishing links sent from Medora's verified email domain.
- **Recommended Fix:** Require `PUBLIC_ORIGIN` at startup in `adapters/node.ts` (must be `https://` unless explicit local dev mode); always build invitation links from validated `PUBLIC_ORIGIN`.
- **Acceptance Criteria:** Node server refuses to start without valid `PUBLIC_ORIGIN`; forged `Host` headers cannot pass Origin checks or alter invitation email URLs.
- **Recommended Tests:** Unit/integration test asserting forged `Host` + matching `Origin` returns `403` and invite email links always use `PUBLIC_ORIGIN`.
- **Verified Status:** Confirmed by code inspection.

### H-08
- **Title:** `reminders.tick()` 5s full table scan & 12-device batch starvation causing missed medication reminders
- **Severity:** High | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/api/src/reminders.ts:132-171](../../apps/api/src/reminders.ts#L132-L171) (`tick`)
  - [migrations/server/013_portable_reminders.sql:7](../../migrations/server/013_portable_reminders.sql#L7)
  - [packages/server-shared/src/reminders/device.mjs:15](../../packages/server-shared/src/reminders/device.mjs#L15) (`sendWindow = 5 * 60_000`)
- **Evidence:** The `WHERE wake <= $1 OR (values->'state'->'link'->>'owner' IS NOT NULL AND EXISTS (...))` predicate defeats the partial index `reminder_due`, forcing a full sequential scan every 5 seconds. Each tick processes `LIMIT 12` (2 concurrent) = max 60 devices per 5-minute `sendWindow` on Worker 1-min cron. Dead/revoked devices are never pruned.
- **Impact:** Missed peak-hour medication push notifications and escalating PostgreSQL CPU/I/O.
- **Recommended Fix:** Add indexed `linked_owner`/`linked_revision` columns (or expression index), split query into two indexed `UNION` branches, drain due reminders in a bounded loop with higher concurrency, and prune revoked/gone devices after retention.
- **Acceptance Criteria:** `EXPLAIN` shows index scans (no sequential scan on `reminder_devices`) for both due alarms and dirty linked accounts; 200 simultaneous due reminders are dispatched within the 5-minute `sendWindow` against a fast synthetic push endpoint.
- **Recommended Tests:** Integration benchmark test inserting 200 due devices and asserting all 200 are sent inside one tick loop/window without starving.
- **Verified Status:** Confirmed by code inspection.

### H-09
- **Title:** Permanent backup quota leakage on failed uploads & redundant 16 MiB S3 re-writes
- **Severity:** High | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/api/src/backups.ts:24-31](../../apps/api/src/backups.ts#L24-L31)
  - [apps/api/src/repository.ts:59-99](../../apps/api/src/repository.ts#L59-L99) (`reserveBackup`, `finishBackup`)
- **Evidence:** `reserveBackup` inserts `ready=false` and counts it against the 32-file / 128 MiB quota. Failed uploads leave `ready=false` forever with no cleanup job and no `DELETE /api/v2/backups/:id`. Re-uploading an already-`ready` digest re-writes and re-reads up to 16 MiB to/from S3 while locking `accounts`.
- **Impact:** Transient S3 failures permanently consume user backup quota.
- **Recommended Fix:** Short-circuit in `reserveBackup` when `ready = true`; add periodic cleanup of stale `ready=false` reservations older than 15 minutes (enqueueing any orphan S3 key to `backup_cleanup`).
- **Acceptance Criteria:** Failed backup upload rows older than TTL are removed and their quota freed; re-uploading an already-ready digest returns `200` without S3 `PUT`/`GET`.
- **Recommended Tests:** Integration test simulating S3 `PUT` failure followed by cleanup tick, verifying quota is restored; duplicate upload test asserting zero extra S3 `PUT` calls.
- **Verified Status:** Confirmed by code inspection.

### H-10
- **Title:** Unbounded `reminder-devices` array & unbatched `updateReminders()` enables DO alarm subrequest DoS
- **Severity:** High | **Area:** Cloudflare Backend | **Classification:** Security Vulnerability
- **Locations:** [apps/compat-worker/src/accounts/email-auth.mjs:612-621,640-666](../../apps/compat-worker/src/accounts/email-auth.mjs#L612-L621) (`registerReminderDevice`, `updateReminders`)
- **Evidence:** No upper bound exists on `"reminder-devices"`. `updateReminders()` iterates over every device in one DO alarm invocation, hitting Cloudflare's 1,000-subrequest cap when >1,000 valid subscriptions are linked, retrying infinitely every 30s.
- **Impact:** Single-account alarm retry loop blocking legitimate reminder updates and burning DO invocations.
- **Recommended Fix:** Enforce a per-account device cap (e.g., 16–32 devices) and paginate `updateReminders()` across alarms.
- **Acceptance Criteria:** Attempting to link beyond the device cap fails deterministically or prunes oldest inactive device; `updateReminders()` bounds RPCs per alarm invocation.
- **Recommended Tests:** Compatibility test enrolling `cap + 1` synthetic devices for one account and verifying bounded array length and successful alarm update.
- **Verified Status:** Confirmed by code inspection.

### H-11
- **Title:** `MEDSRV01` PBKDF2 600k > Workers 100k cap & `keyFingerprint` omits split auth keys
- **Severity:** High | **Area:** Cloudflare Backend | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/compat-worker/src/operations/migration.mjs:3,211,224](../../apps/compat-worker/src/operations/migration.mjs#L3) → [packages/domain/src/crypto/backup.js:15](../../packages/domain/src/crypto/backup.js#L15)
  - [apps/compat-worker/src/operations/backup-validation.mjs:17-22](../../apps/compat-worker/src/operations/backup-validation.mjs#L17-L22) vs [apps/compat-worker/src/accounts/keys.mjs:11-40](../../apps/compat-worker/src/accounts/keys.mjs#L11-L40)
- **Evidence:** Legacy `/api/migration/{backup,verify,restore}` uses WebCrypto PBKDF2 at 600,000 iterations (exceeding Cloudflare Workers' 100,000-iteration production ceiling) and unpaginated DO RPCs. `fingerprint(env)` omits `EMAIL_ACCOUNT_ID_KEY`, `EMAIL_SESSION_KEY`, and `EMAIL_CODE_KEY`.
- **Impact:** Single-shot migration fails in production Workers; split-key mismatches silently pass `validateFingerprint()` and corrupt identity derivation.
- **Recommended Fix:** Retire `/api/migration/{backup,verify,restore}` in favor of `/api/migration/parts/*`, and include `identityKey(env)`, `sessionKey(env)`, and `codeKey(env)` in a versioned `fingerprint(env)`.
- **Acceptance Criteria:** Restoring a `/api/migration/parts/*` archive onto an env with a changed `EMAIL_ACCOUNT_ID_KEY`, `EMAIL_SESSION_KEY`, or `EMAIL_CODE_KEY` fails with `incompatible_backup`.
- **Recommended Tests:** Compatibility test altering each split key independently and asserting `validateFingerprint()` rejects restoration.
- **Verified Status:** Confirmed by code inspection; Workers 100k PBKDF2 ceiling **not** executed on hosted Cloudflare.

### H-12
- **Title:** `fencedObject` triggers infinite 60-second DO alarm storm when fenced
- **Severity:** High | **Area:** Cloudflare Backend | **Classification:** Confirmed Defect
- **Locations:** [apps/compat-worker/src/http/write-fence.mjs:21-22](../../apps/compat-worker/src/http/write-fence.mjs#L21-L22) (`fencedObject`)
- **Evidence:** Every fenced DO `alarm()` unconditionally executes `this.ctx.storage.setAlarm(Date.now() + 60_000)` with no backoff or ceiling.
- **Impact:** Every account/device DO with a scheduled alarm wakes up 1,440×/day indefinitely while fenced, driving runaway DO billing.
- **Recommended Fix:** Apply exponential backoff capped at a long interval (e.g., 1–6 hours) or preserve the original alarm timestamp without re-arming every minute.
- **Acceptance Criteria:** Repeated fenced alarm wakeups back off exponentially up to the configured cap.
- **Recommended Tests:** Compatibility unit test invoking `fencedObject` `alarm()` repeatedly and verifying increasing reschedule intervals.
- **Verified Status:** Confirmed by code inspection.

### H-13
- **Title:** Missing production VPS TLS reverse proxy, hardened Compose, & `apply.mjs` executed inside Dockerfile `CMD`
- **Severity:** High | **Area:** Infrastructure (VPS / Docker) | **Classification:** Potential Risk
- **Locations:**
  - [infrastructure/docker/Dockerfile:30-33](../../infrastructure/docker/Dockerfile#L30-L33)
  - [infrastructure/docker/Caddyfile:1-29](../../infrastructure/docker/Caddyfile#L1-L29)
  - [compose.yaml:1-93](../../compose.yaml#L1-L93)
  - [apps/api/src/adapters/node.ts:24,44-47](../../apps/api/src/adapters/node.ts#L24), [apps/api/src/objects.ts:86-92](../../apps/api/src/objects.ts#L86-L92)
- **Evidence:** `Dockerfile:33` runs `node scripts/migration/apply.mjs && exec node dist/server.mjs` at every container boot (violating least-privilege runtime DB role, causing multi-replica DDL contention, `sh` as PID 1). `Caddyfile:1` is plaintext `:8080` (browsers reject `Secure` `__Host-` cookies on non-loopback HTTP). `compose.yaml` is dev-only (`medora-local`, `medora@example.test`, `mailpit`, `compatibility-fixture`, missing `RESEND_API_KEY`/`MEDORA_CURRENT_PASSWORD_KEY`, no container hardening/log rotation/healthchecks). `node.ts:24` calls `storage.initialize()` (`CreateBucket`), crashing with bucket-scoped IAM creds.
- **Impact:** Cannot safely deploy to a VPS without production scaffolding; shipping dev configs breaks cookies and scoped credentials.
- **Recommended Fix:** Remove `apply.mjs` from `Dockerfile` `CMD` (run as one-shot job with migration role); add hardened `compose.prod.yaml` + `Caddyfile.prod` (auto-HTTPS, HSTS, no Mailpit/compat fixture, `read_only`, `cap_drop: [ALL]`, log rotation, healthchecks); make `storage.initialize()` dev-only; provide DB role-grant SQL and encrypted off-host backup cron.
- **Acceptance Criteria:** `api` starts with a non-DDL DB role and bucket-scoped S3 credentials without crashing; `compose.prod.yaml` passes `docker compose config`; TLS/HSTS serves `Secure` `__Host-medora_v2` cookies cleanly.
- **Recommended Tests:** Smoke test booting `api` image against a PostgreSQL DB with a restricted non-DDL runtime role and a read/write-only (no `CreateBucket`) S3 policy.
- **Verified Status:** Confirmed by code inspection.

### H-14
- **Title:** `apps/web/static.headers` ignored on Cloudflare & Caddy; security headers and cache rules drift across runtimes
- **Severity:** High | **Area:** Infrastructure / Security Headers | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/web/static.headers:1-16](../../apps/web/static.headers#L1-L16), [apps/web/vite.config.ts:91-95](../../apps/web/vite.config.ts#L91-L95)
  - [apps/web/product-assets/public/_headers:1-23](../../apps/web/product-assets/public/_headers#L1-L23)
  - [infrastructure/docker/Caddyfile:11-26](../../infrastructure/docker/Caddyfile#L11-L26)
  - [apps/api/src/app.ts:69](../../apps/api/src/app.ts#L69), [apps/compat-worker/src/worker.mjs:34,53](../../apps/compat-worker/src/worker.mjs#L34)
- **Evidence:** `vite build` writes `dist/journal/_headers`, ignored by both Cloudflare Static Assets (reads root `/_headers` only) and Caddy. Root `_headers` omits `X-Frame-Options: DENY`, `HSTS`, `Permissions-Policy`, and `form-action 'self'`. `Caddyfile` omits `HSTS`, `Permissions-Policy`, and `form-action 'self'`. Hono `secureHeaders()` sends `X-Frame-Options: SAMEORIGIN` (conflicts with `DENY`). `compat-worker` omits `Referrer-Policy`, `X-Frame-Options`, `HSTS`, and `Permissions-Policy`. Both static configs apply `no-cache`/`no-store` to `/medication/*` (defeating immutable caching on hashed bundles) and miss `/medication/index.html` for promotion media CSP.
- **Impact:** Stale `/journal/` SWs on Cloudflare, inconsistent clickjacking/HSTS/CSP posture, and wasted bandwidth on hashed bundles.
- **Recommended Fix:** Consolidate all `/journal/*` rules into root `_headers`, remove dead `static.headers` emission, standardize `X-Frame-Options: DENY`, `HSTS`, `Permissions-Policy`, and `form-action 'self'` across all layers, and mark `/medication/bundles/*` `immutable`.
- **Acceptance Criteria:** Automated parity test confirms identical security header sets on both Cloudflare/Miniflare and Caddy+Node for `/`, `/medication/`, `/medication/index.html`, `/medication/bundles/*`, `/journal/`, `/journal/sw.js`, `/api/*`, and `/api/v2/*`.
- **Recommended Tests:** Add a header-parity check in `tests/migration/` or `scripts/verification/` asserting exact required headers across both runtimes.
- **Verified Status:** Confirmed by code inspection.

### H-15
- **Title:** Cloudflare Wrangler name collision, `workers_dev: true`, missing portable rate limits, & unpinned CI/CD deploy gate
- **Severity:** High | **Area:** Infrastructure / CI/CD (Cloudflare) | **Classification:** Potential Risk
- **Locations:**
  - [wrangler.production.jsonc:3,7](../../wrangler.production.jsonc#L3)
  - [apps/compat-worker/wrangler.jsonc:3,11](../../apps/compat-worker/wrangler.jsonc#L3), [apps/compat-worker/package.json:12](../../apps/compat-worker/package.json#L12)
  - [infrastructure/cloudflare/portable.local.json:1-28](../../infrastructure/cloudflare/portable.local.json#L1-L28), [infrastructure/cloudflare/staging.mjs:33-56](../../infrastructure/cloudflare/staging.mjs#L33-L56)
  - [apps/api/src/adapters/worker.ts:15](../../apps/api/src/adapters/worker.ts#L15), [apps/api/src/adapters/writer-settings.ts:5](../../apps/api/src/adapters/writer-settings.ts#L5)
  - [.github/workflows/deploy-web.yml:1-78](../../.github/workflows/deploy-web.yml#L1-L78), [rebuild.yml:10-12,83](../../.github/workflows/rebuild.yml#L10-L12), [web.yml:16,24](../../.github/workflows/web.yml#L16)
- **Evidence:** `wrangler.production.jsonc` keeps `workers_dev: true` with no `routes` block. `apps/compat-worker/wrangler.jsonc` duplicates production `"name": "medora"` with legacy `./public` assets. Portable Worker config defines zero `ratelimits`. Hosted Hyperdrive support for startup GUC `-c medora.source_fenced=true` is unverified. All GH Actions use mutable `@v4` tags; `deploy-web.yml` lacks `environment: production`; `web.yml` omits `persist-credentials: false`; `pnpm audit` flags diverge (`--prod` vs all deps).
- **Impact:** Accidental production overwrite via `compat-worker` deploy, exposed secondary `*.workers.dev` origin, unthrottled portable Worker, and supply-chain/approval governance gaps.
- **Recommended Fix:** Set `workers_dev: false` + explicit `routes` in `wrangler.production.jsonc`; rename `apps/compat-worker/wrangler.jsonc` and guard/remove its `deploy` script; add `ratelimits` to portable config; pin Actions to 40-char SHAs, add `environment: production` to `deploy-web.yml`, add `persist-credentials: false` to `web.yml`, and align `pnpm audit` flags.
- **Acceptance Criteria:** `apps/compat-worker/wrangler.jsonc` cannot target `medora`; `deploy-web.yml` requires `production` environment approval; all Actions are SHA-pinned; portable config includes edge rate limits.
- **Recommended Tests:** Extend `tests/migration/staging-config.test.ts` to assert `workers_dev: false` in production and no duplicate worker name across Wrangler configs.
- **Verified Status:** Confirmed by config inspection; hosted Hyperdrive GUC behavior remains unverified.

### H-16
- **Title:** `MEDORA_MAINTENANCE=true` ignored across VPS HTTP routes & background jobs
- **Severity:** High | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Locations:**
  - [compose.yaml:47](../../compose.yaml#L47), [apps/api/src/release-notifications.ts:39](../../apps/api/src/release-notifications.ts#L39)
  - Missing in: [apps/api/src/app.ts:68-105](../../apps/api/src/app.ts#L68-L105), [apps/api/src/runtime.ts:59-72](../../apps/api/src/runtime.ts#L59-L72)
  - Contrast: [apps/compat-worker/src/worker.mjs:40,68-72](../../apps/compat-worker/src/worker.mjs#L40)
- **Evidence:** `MEDORA_MAINTENANCE` is only read in `release-notifications.ts:39`. Setting `MEDORA_MAINTENANCE=true` on VPS leaves all HTTP writes, `identity.drain()`, `reminders.tick()`, and `operations.maintenance()` active.
- **Impact:** Operators cannot quiesce the VPS backend during backups or incident response; breaks parity with Cloudflare.
- **Recommended Fix:** Add a global middleware in `app.ts` returning `503 { error: "maintenance" }` (`Retry-After: 60`) when `MEDORA_MAINTENANCE === "true"` (keeping `/api/v2/health` documented/open if desired), and skip mutating jobs in `runtime.ts:tick()`.
- **Acceptance Criteria:** When `MEDORA_MAINTENANCE=true`, all `/api/v2/*` routes (except health if exempted) return `503 maintenance` and `tick()` performs zero writes/sends.
- **Recommended Tests:** Vitest integration test setting `MEDORA_MAINTENANCE: "true"` and asserting `503` on writes and no-op `tick()`.
- **Verified Status:** Confirmed by code inspection.

### H-17
- **Title:** Broken admin promotion media URLs & legacy username setup under VPS (`/api/v2`) mode
- **Severity:** High | **Area:** Frontend (Dual-Backend) | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/web/tools/admin/admin.js:19,67-68,403-405](../../apps/web/tools/admin/admin.js#L19)
  - [apps/web/src/product/accountTransport.ts:96-106](../../apps/web/src/product/accountTransport.ts#L96-L106)
  - [apps/web/src/product/AccountDialog.tsx:215-227](../../apps/web/src/product/AccountDialog.tsx#L215-L227)
- **Evidence:** `admin.js` hardcodes `const promotionPath = "/api/admin/promotion"` for `<img>`/`<video>` `src` and Media Library `<a href>` (bypassing `accountTransport`). `accountTransport.ts:97` runs `String(data.grant).split(".")` when `#legacy-setup` submits `"register"` without `grant`, sending `{ challenge: "undefined", grant: undefined }` to `/api/v2/identity/register`.
- **Impact:** Broken campaign media previews/downloads in `/admin/` on VPS; guaranteed failure for legacy email-only users setting up credentials on `/api/v2`.
- **Recommended Fix:** Resolve admin media URLs via `productPath("/api/admin/promotion/media/")`; guard `!data.grant` in `accountTransport.ts` and either implement a v2 setup endpoint or hide `#legacy-setup` when v2 prohibits passwordless sessions.
- **Acceptance Criteria:** In `postgres` mode, `/admin/` renders uploaded media previews and download links from `/api/v2/admin/promotion/media/<id>`; `#legacy-setup` never sends `"undefined"` to `/api/v2/identity/register`.
- **Recommended Tests:** Playwright test against `/api/v2` fixture verifying admin media preview/library links resolve to `/api/v2/admin/promotion/media/...`; unit test for `accountTransport` missing-grant guard.
- **Verified Status:** Confirmed by code inspection.

### H-18
- **Title:** Unvalidated URL protocol sinks in promotion rendering (vanilla DOM XSS sink in `/admin/preview/`)
- **Severity:** High | **Area:** Frontend (Security) | **Classification:** Security Vulnerability
- **Locations:**
  - [apps/web/product-assets/public/medication/features/promotions/presentation.js:10](../../apps/web/product-assets/public/medication/features/promotions/presentation.js#L10)
  - [apps/web/product-assets/public/medication/features/promotions/creative.js:5,26](../../apps/web/product-assets/public/medication/features/promotions/creative.js#L5)
  - [apps/web/src/product/Promotions.tsx:73,84,91,133](../../apps/web/src/product/Promotions.tsx#L73)
- **Evidence:** Server-returned `promotion.url` and `mediaUrl` are assigned directly to `href`/`src` without validating `https:` or same-origin `/api/(?:v2/)?promotion/media/` paths (unlike `admin.js:41-48`).
- **Impact:** In vanilla DOM `/admin/preview/` (without React 19's `javascript:` href blocker), a tampered promotion payload introduces a DOM XSS vector (currently mitigated only by CSP).
- **Recommended Fix:** Add a shared `safePromotionUrl()` helper allowing only `https:` (without credentials) for `url` and `https:` or same-origin `/api/(?:v2/)?promotion/media/` for `mediaUrl`; apply in all three files.
- **Acceptance Criteria:** `javascript:`, `data:`, `http:`, and credentialed URLs are stripped/rejected in `presentation.js`, `creative.js`, and `Promotions.tsx`.
- **Recommended Tests:** Unit test asserting `safePromotionUrl()` rejects `javascript:alert(1)`, `data:text/html,...`, and `http://example.com` while accepting `https://medorapp.ir` and `/api/v2/promotion/media/<id>`.
- **Verified Status:** Confirmed by code inspection.

### H-19
- **Title:** Zero React Error Boundaries, `SyncConflictReview` blank-table bug, `CycleTools` permanent print-hide trap, & `/journal/` startup crash
- **Severity:** High | **Area:** Frontend (Reliability / UX) | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/web/src/product/renderer.ts:6-10](../../apps/web/src/product/renderer.ts#L6-L10), [apps/web/src/product/insights/Insights.tsx:168-185](../../apps/web/src/product/insights/Insights.tsx#L168-L185)
  - [apps/web/src/product/AccountSync.tsx:235-242](../../apps/web/src/product/AccountSync.tsx#L235-L242), [apps/web/src/product/SyncConflicts.tsx:338-346](../../apps/web/src/product/SyncConflicts.tsx#L338-L346)
  - [apps/web/src/product/cycle/CycleTools.tsx:182-216,300-301](../../apps/web/src/product/cycle/CycleTools.tsx#L182-L216), [apps/web/product-assets/ui/styles/cycle.css:183](../../apps/web/product-assets/ui/styles/cycle.css#L183)
  - [apps/web/src/journal/App.tsx:19-29,45-88,127-139](../../apps/web/src/journal/App.tsx#L19-L29), [apps/web/sw.template.js:10-21](../../apps/web/sw.template.js#L10-L21)
- **Evidence:** (1) No `ErrorBoundary` anywhere in product or `/journal/`. (2) `<SyncConflictReview>` lacks a `key` prop; paging conflict #1 to `start=16` makes conflict #2 (≤16 rows) render an empty diff table with hidden pagination. (3) `CycleTools.tsx` sets `body[data-cycle-print]` (`display: none !important`) and relies solely on `{ once: true }` `afterprint`, with no unmount cleanup, and hardcodes `dir="rtl" lang="fa"`. (4) `journal/App.tsx` accesses `localStorage`/`sessionStorage` without `try/catch`, hardcodes `/api/v2/*`, polls every 15s when `document.hidden`, and `sw.template.js` lacks `skipWaiting`/update prompt.
- **Impact:** Blank UI on runtime/chunk errors, blind sync conflict resolution, locked hidden app on iOS PWA after printing, and uncaught `SecurityError` crash in `/journal/`.
- **Recommended Fix:** Wrap `paintFeature` and `<Suspense>` trees in `ErrorBoundary`; pass a stable conflict `key` to `<SyncConflictReview>`; add `matchMedia("print")`, focus, and unmount cleanups + dynamic locale/dir in `CycleTools.tsx`; guard storage access, add writer check, visibility-aware polling, and SW update flow in `/journal/`.
- **Acceptance Criteria:** Simulated render error shows fallback UI without killing sibling roots; sequential conflicts reset pagination to page 1; unmounting/canceling print restores app visibility; `/journal/` boots when storage throws.
- **Recommended Tests:** Component tests for `ErrorBoundary` fallback, `SyncConflictReview` paging reset, `CycleTools` unmount cleanup, and `/journal/` restricted-storage boot.
- **Verified Status:** Confirmed by code inspection.

### H-20
- **Title:** Migration script error swallowing, non-transactional `importObjects`, & major test/lint blind spots
- **Severity:** High | **Area:** Migration / Testing / Static Analysis | **Classification:** Confirmed Defect
- **Locations:**
  - [scripts/migration/object-archive.mjs:209-263](../../scripts/migration/object-archive.mjs#L209-L263) (`importObjects`), [scripts/migration/objects.mjs:87-95](../../scripts/migration/objects.mjs#L87-L95)
  - [scripts/migration/postgres-handoff.mjs:187-200,244,430-435](../../scripts/migration/postgres-handoff.mjs#L187-L200), [scripts/migration/apply.mjs:41-43](../../scripts/migration/apply.mjs#L41-L43)
  - [tests/security/access.test.ts:10](../../tests/security/access.test.ts#L10), [tests/security/family.test.ts:8](../../tests/security/family.test.ts#L8), [tests/integration/api.test.ts:11](../../tests/integration/api.test.ts#L11)
  - [eslint.config.js:1-9](../../eslint.config.js#L1-L9), [tsconfig.json:22-31](../../tsconfig.json#L22-L31), [apps/compat-worker/jsconfig.json:11-20](../../apps/compat-worker/jsconfig.json#L11-L20)
- **Evidence:** `importObjects()` inserts row-by-row with no transaction; `postgres-handoff.mjs` spawns `pg_dump`/`pg_restore` with `stdio: "ignore"` and logs only `error.code ?? error.name`; bare `ROLLBACK` in catch blocks masks primary errors; S3 copy retry fails on non-empty target bucket. `pnpm test` silently skips all security and DB integration tests without `MEDORA_TEST_DATABASE_URL`. Zero v2 Vitest tests cover login brute-force `429`, OTP exhaustion, backup quota race, `reminders.ts`, `promotions.ts`, `operations.ts`, `admin-accounts.ts`, or `objects.ts`. Zero component tests exist for `apps/web/src/product/**`. All `.js`/`.mjs` files are unlinted; `eslint.config.js` omits `react-hooks` and type-checked rules; `compat-worker/jsconfig.json` covers only 8 files.
- **Impact:** Blind migration failures and high risk of undetected regressions in security, concurrency, React hooks, and JS/MJS backend code.
- **Recommended Fix:** Wrap `importObjects` in a transaction, capture sanitized `pg_dump`/`pg_restore` stderr, guard `ROLLBACK` calls; add `MEDORA_REQUIRE_DB=1` fail-closed test mode; add v2 security/concurrency Vitest suites and primary product component tests; expand ESLint to `.mjs`/`.js` + `react-hooks` + type-checked rules.
- **Acceptance Criteria:** `CI=true pnpm test` fails if `MEDORA_TEST_DATABASE_URL` is unset; `importObjects` leaves zero partial rows on injected mid-batch failure; ESLint checks `.mjs`/`.js` and `react-hooks`.
- **Recommended Tests:** Fault-injection test for `importObjects` rollback; CI verification with `MEDORA_REQUIRE_DB=1`.
- **Verified Status:** Confirmed by code inspection and local `pnpm test` run (6 files / 9 tests skipped).

---

## Medium-Severity Findings

### M-01
- **Title:** `accountTransport.ts` double round-trips, `productPath` frozen bypass, & sticky `503` cache
- **Severity:** Medium | **Area:** Frontend / Shared | **Classification:** Confirmed Defect
- **Locations:** [apps/web/src/product/accountTransport.ts:136-146,214-230,248-274](../../apps/web/src/product/accountTransport.ts#L136-L146)
- **Evidence & Impact:** `care()` and `/api/family` fetch `/api/v2/profile` before every request just for `profile.scope` (2× latency/Hyperdrive queries). `productPath()` falls back to legacy `/api/...` when `writer === "frozen"`. `selection` resets on `503` only for `/profile` and `/care`. `PUT /api/account/care` echoes synthetic `input.records` instead of server state. Family query forwarding keeps only `?inbox=1`.
- **Recommended Fix:** Cache `profile.scope` in memory (invalidate on auth change/`401`/`409`), reset `selection = undefined` on any `503`, reject on `frozen` in `productPath()`, forward full `URL.search` on `/api/family`.

### M-02
- **Title:** Uncaught `InvalidCare` in household delegated writes returns `503` instead of `400`/`413`
- **Severity:** Medium | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Locations:** [apps/api/src/household-access.ts:21,158-162](../../apps/api/src/household-access.ts#L21), [apps/api/src/household.ts:257-260](../../apps/api/src/household.ts#L257-L260), [apps/api/src/care.ts:144](../../apps/api/src/care.ts#L144)
- **Evidence & Impact:** `commitCare()` throws `InvalidCare` for validation/4 MiB size errors; `household.ts` only catches `Denied`, causing `app.onError` to return `503 unavailable` and trigger unnecessary retries.
- **Recommended Fix:** Split `CareTooLarge` vs `InvalidCare` in `care.ts` and map them to `413`/`400` in `household.ts`.

### M-03
- **Title:** Shutdown races (`node.ts`), missing `pool.on("error")` (`worker.ts`), & unguarded `ROLLBACK` across 10 transaction blocks
- **Severity:** Medium | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Locations:** [apps/api/src/adapters/node.ts:26-47](../../apps/api/src/adapters/node.ts#L26-L47), [apps/api/src/adapters/worker.ts:12-18,41-48](../../apps/api/src/adapters/worker.ts#L12-L18); manual txns in `identity.ts:24-37`, `care.ts:188-200`, `household.ts:250-264`, `family.ts:54-101`, `operations.ts:52-70`, `promotion-storage.ts:39-54`, `reminder-storage.ts:58-90`, `release-notifications.ts:40-61`, `account-deletion.ts:88-112`, `admin-accounts.ts:123-131`
- **Evidence & Impact:** `node.ts` misses `SIGINT`, ends `pool` without awaiting in-flight `tick()`, discards `pool.end()` rejections, and turns `PORT=""` into `0`. `worker.ts` lacks `pool.on("error")`. All 10 manual txns run unguarded `ROLLBACK` + `c.release()` (risking poisoned `25P02` connections).
- **Recommended Fix:** Extract shared `withTransaction(pool, fn)` calling `c.release(rollbackErr)` on rollback failure; trap `SIGINT`+`SIGTERM` with `tick()` drain & bounded shutdown timeout; add `pool.on("error")` in `worker.ts`.

### M-04
- **Title:** Silent disabling of `/api/v2/admin/accounts` without `EMAIL_SESSION_KEY` & fresh-VPS `productWriter() === "legacy"` default
- **Severity:** Medium | **Area:** VPS Backend | **Classification:** Potential Risk
- **Locations:** [apps/api/src/runtime.ts:53,60](../../apps/api/src/runtime.ts#L53), [apps/api/src/admin-accounts.ts:22](../../apps/api/src/admin-accounts.ts#L22), [apps/api/src/repository.ts:27-41](../../apps/api/src/repository.ts#L27-L41), [migrations/server/020_infrastructure_handoff.sql:5,13](../../migrations/server/020_infrastructure_handoff.sql#L5)
- **Evidence & Impact:** Fresh standalone VPS installs silently return `404` for `/api/v2/admin/accounts` if legacy `EMAIL_SESSION_KEY` is unset, and default to `productWriter() === "legacy"` (disabling reminders, release status, and `operations.maintenance()` while still allowing core writes).
- **Recommended Fix:** Add dedicated `MEDORA_ADMIN_TAG_KEY` (with startup warning if unset) and automate `infrastructure_handoff.phase = 'active'` for standalone VPS bootstrap.

### M-05
- **Title:** Unbounded PostgreSQL table growth, missing indexes, & singleton `lock_writer()` MultiXact contention
- **Severity:** Medium | **Area:** VPS Backend (DB) | **Classification:** Potential Risk
- **Locations:** [apps/api/src/identity.ts:204-207](../../apps/api/src/identity.ts#L204-L207), [migrations/server/020_infrastructure_handoff.sql:15-26](../../migrations/server/020_infrastructure_handoff.sql#L15-L26), [apps/api/src/admin-accounts.ts:31](../../apps/api/src/admin-accounts.ts#L31), [apps/api/src/account-deletion.ts:20-48](../../apps/api/src/account-deletion.ts#L20-L48)
- **Evidence & Impact:** `login_attempts` is never pruned when mail is unconfigured. `sessions`, `legacy_session_access`, `family_operations`, `family_invites`, `access_audit`, `reminder_devices`, and unready `backups` have no pruning job. Missing indexes on `mail_outbox(available_at) WHERE sent_at IS NULL`, `login_attempts(expires_at)`, `accounts(username COLLATE "C")`, `challenges(email)`, `families(creator)`, `water_grants(viewer)`, and `reminder_devices` linked owner. Every write takes `FOR SHARE` on two singleton rows (`infrastructure_handoff`, `writer_transition`).
- **Recommended Fix:** Add a new migration with the missing indexes, centralize expired-row cleanup in `operations.maintenance()`, and evaluate exempting ephemeral counter/attempt tables from singleton `FOR SHARE` locking.

### M-06
- **Title:** `removeBackupObjects` poison-pill batch rollback & 16 MiB `GET` instead of `HEAD`
- **Severity:** Medium | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Locations:** [apps/api/src/account-deletion.ts:82-113](../../apps/api/src/account-deletion.ts#L82-L113), [apps/api/src/objects.ts:2-6,97-106](../../apps/api/src/objects.ts#L2-L6)
- **Evidence & Impact:** One failing S3 object rolls back all 8 `backup_cleanup` rows every 5s forever, starving cleanup for all other deleted accounts. Line 100 calls `storage.get(key)` (reading up to 16 MiB) solely to check object existence.
- **Recommended Fix:** Process/commit cleanup items individually with backoff, and add a `HEAD`-based `exists(key)` method to `ObjectStorage`.

### M-07
- **Title:** Zero error logging on unhandled `503` exceptions & background job failures (`apps/api`)
- **Severity:** Medium | **Area:** VPS Backend | **Classification:** Optional Improvement
- **Locations:** [apps/api/src/app.ts:93-105](../../apps/api/src/app.ts#L93-L105), [apps/api/src/runtime.ts:68-71](../../apps/api/src/runtime.ts#L68-L71), [apps/api/src/adapters/node.ts:32-33](../../apps/api/src/adapters/node.ts#L32-L33)
- **Evidence & Impact:** `app.onError` swallows all exceptions with zero logging; `runtime.ts:70` logs only the job name with no error code.
- **Recommended Fix:** Emit structured, PII/secret-free error summaries (route, status, error name, SQLSTATE `code`, job name).

### M-08
- **Title:** Cloudflare 4Hz deletion alarm spin, `scryptSync` inside DO lock, & missing admin `recentSession`
- **Severity:** Medium | **Area:** Cloudflare Backend | **Classification:** Confirmed Defect
- **Locations:** [apps/compat-worker/src/accounts/email-auth.mjs:119-122,359-384,735-758](../../apps/compat-worker/src/accounts/email-auth.mjs#L735-L758), [apps/compat-worker/src/accounts/auth-crypto.mjs:21-24](../../apps/compat-worker/src/accounts/auth-crypto.mjs#L21-L24), [apps/compat-worker/src/operations/routes.mjs:63-106](../../apps/compat-worker/src/operations/routes.mjs#L63-L106), [packages/server-shared/src/promotions/http.mjs:149-258](../../packages/server-shared/src/promotions/http.mjs#L149-L258)
- **Evidence & Impact:** Unmigrated accounts in deletion backoff spin alarms at 4Hz (`+250ms` vs `+30s`). `scryptSync(p=5)` blocks DO `blockConcurrencyWhile` (twice on key upgrade) and unknown usernames skip scrypt (timing differential if >250ms). Sensitive admin routes (`export`, `PUT /operations`, `/admin/promotion*`) accept 30-day sessions without `recentSession` (10m) and `export` mutates audit on `GET`.
- **Recommended Fix:** Guard `legacy` schedule with `!deletion`; run async `scrypt` outside DO lock (plus dummy scrypt for unknown users); enforce `recentSession` on export and admin config writes.

### M-09
- **Title:** Cloudflare export 1,000-subrequest ceiling & uncached 8 MiB public media OOM risk
- **Severity:** Medium | **Area:** Cloudflare Backend | **Classification:** Potential Risk
- **Locations:** [packages/server-shared/src/operations/export.mjs:32-47](../../packages/server-shared/src/operations/export.mjs#L32-L47), [packages/server-shared/src/promotions/http.mjs:163-179](../../packages/server-shared/src/promotions/http.mjs#L163-L179), [packages/server-shared/src/promotions/campaigns.mjs:232-251](../../packages/server-shared/src/promotions/campaigns.mjs#L232-L251)
- **Evidence & Impact:** 96 KiB DO RPC reads exceed 1,000 subrequests on a 96 MiB media library. Uncached 8 MiB public media buffers in both DO and Worker RAM (128 MiB limit), and `chunks.get(key)` lacks a null check.
- **Recommended Fix:** Use 1–2 MiB export chunks + `Buffer.from(...).toString("base64")`; cache public media in `caches.default` (or stream via `ReadableStream`) and null-check missing chunks.

### M-10
- **Title:** Unpruned `Operations` `reminder:<id>` index, release broadcast lease race, & `family/routes.mjs` `TypeError`
- **Severity:** Medium | **Area:** Cloudflare Backend | **Classification:** Confirmed Defect
- **Locations:** [apps/compat-worker/src/operations/routes.mjs:119,149-186](../../apps/compat-worker/src/operations/routes.mjs#L119), [apps/compat-worker/src/family/routes.mjs:48,56,80,83,87](../../apps/compat-worker/src/family/routes.mjs#L48)
- **Evidence & Impact:** Dead/revoked devices stay in `Operations` forever. The 65s release lease lacks a `claimId` token. Five `idPattern.test(...)` calls omit `typeof === "string"`, throwing `TypeError` (`503`) on crafted JSON objects.
- **Recommended Fix:** Add `unregisterReminder(id)` on revoke/`410`/deletion; verify random `claimId` in `release-batch`; use a `typeof === "string"` `isUuid()` helper everywhere.

### M-11
- **Title:** Frontend font/UTF-8 bundle bloat, eager dual-language precache, & dead legacy modules in `dist/`
- **Severity:** Medium | **Area:** Frontend | **Classification:** Optional Improvement
- **Locations:** [apps/web/product-assets/public/style.css:1-6](../../apps/web/product-assets/public/style.css#L1-L6), [apps/web/product-assets/ui/styles/cycle.css:184](../../apps/web/product-assets/ui/styles/cycle.css#L184), [packages/web-build/compile.mjs:98-114,169-191](../../packages/web-build/compile.mjs#L98-L114), [apps/web/product-assets/public/medication/shared/i18n/locale.js:1](../../apps/web/product-assets/public/medication/shared/i18n/locale.js#L1), [apps/web/scripts/product.mjs:36-49](../../apps/web/scripts/product.mjs#L36-L49), [apps/web/product-assets/public/medication/shared/storage.js:107,209](../../apps/web/product-assets/public/medication/shared/storage.js#L107)
- **Evidence & Impact:** 236 KB `.ttf` loaded alongside 109 KB `.woff2`; missing `charset: "utf8"` in esbuild doubles Persian/English i18n JS sizes (`messages-fa.js` 153.3 KB, `english.js` 60.3 KB); `locale.js` eagerly loads `messagesFa` in English; SW precaches all 50 files (~1.2 MB+); `/journal/` ships a 499 KB bundle + duplicate font; `product.mjs` copies 47 dead `replacedModules` into `dist/`; `dist/design/` is 18 MB of 22 MB; `storage.js` opens/closes IndexedDB on every call.
- **Recommended Fix:** Switch to `.woff2`, set `charset: "utf8"`, lazy-load `messages-fa.js`, trim SW precache, exclude `replacedModules` from `dist/`, reuse a singleton IndexedDB connection, and gate `/design/` separately.

### M-12
- **Title:** Nested React roots, missing effect deps, silent dropped taps in `careMutation`, & admin `JSON.parse` crash
- **Severity:** Medium | **Area:** Frontend | **Classification:** Confirmed Defect
- **Locations:** [apps/web/src/product/insights/Insights.tsx:114-186](../../apps/web/src/product/insights/Insights.tsx#L114-L186), [apps/web/src/product/insights/Reports.tsx:177-195](../../apps/web/src/product/insights/Reports.tsx#L177-L195), [apps/web/src/product/navigation.ts:401-410,442-467](../../apps/web/src/product/navigation.ts#L442-L467), [apps/web/src/product/settings/SettingsDialog.tsx:373-388](../../apps/web/src/product/settings/SettingsDialog.tsx#L373-L388), [apps/web/src/product/medication/MedicineEditor.tsx:105-111](../../apps/web/src/product/medication/MedicineEditor.tsx#L105-L111), [apps/web/src/product/Today.tsx:275-298](../../apps/web/src/product/Today.tsx#L275-L298), [apps/web/src/product/careMutation.ts:29](../../apps/web/src/product/careMutation.ts#L29), [apps/web/tools/admin/operations.js:108](../../apps/web/tools/admin/operations.js#L108)
- **Evidence & Impact:** `Reports.tsx` leaves stale `WaterChart` root/portals when switching to zero-water periods; `#cycle-tools-react` is never cleared on `changeContext()`; missing effect dependency arrays churn listeners on keystrokes and 60fps swipes; `careMutation.ts` drops rapid concurrent taps; `admin/operations.js:108` unguarded `JSON.parse` aborts rendering all support tickets if one row is invalid or already parsed.
- **Recommended Fix:** Render `WaterChart` directly inside `Reports`; clear `#cycle-tools-react` on context switch; add proper effect deps; serialize `careMutation.ts` via FIFO queue; guard `JSON.parse` per ticket.

### M-13
- **Title:** `private-care.js` raw recovery key reuse (no HKDF) & `/pilot/` unaware of `/api/v2`
- **Severity:** Medium | **Area:** Frontend / Tools | **Classification:** Potential Risk
- **Locations:** [apps/web/product-assets/public/medication/features/sync/private-care.js:29-41](../../apps/web/product-assets/public/medication/features/sync/private-care.js#L29-L41), [apps/web/tools/pilot.js:66,123,156,178](../../apps/web/tools/pilot.js#L66)
- **Evidence & Impact:** One raw 32-byte key is reused directly for `SHA-256`, `HMAC-SHA256`, and `AES-256-GCM` without HKDF domain separation. `/pilot/` hardcodes `/api/config`, `/api/test`, `/api/status` (no v2 equivalents).
- **Recommended Fix:** Introduce HKDF-SHA256 subkey derivation in a versioned `privacyVersion: 2` envelope; deprecate `/pilot/` in favor of in-app notification testing or mark legacy-only.

### M-14
- **Title:** OpenAPI/env/deployment doc drift, unpinned Docker images, root Caddy, & `restore-compose.sh` `pause`
- **Severity:** Medium | **Area:** Docs / Infrastructure | **Classification:** Confirmed Defect
- **Locations:** [apps/api/src/openapi.ts:34-239](../../apps/api/src/openapi.ts#L34-L239), [.env.example:1-19](../../.env.example#L1-L19), [docs/DEPLOYMENT.md:11-28,63](../../docs/DEPLOYMENT.md#L11-L28), [CHANGELOG.md:1-32](../../CHANGELOG.md#L1-L32), [infrastructure/docker/Dockerfile:1,26,38,47](../../infrastructure/docker/Dockerfile#L1), [scripts/verification/restore-compose.sh:54-79](../../scripts/verification/restore-compose.sh#L54-L79), [scripts/verification/visual-parity.mjs:29,262](../../scripts/verification/visual-parity.mjs#L29)
- **Evidence & Impact:** `openapi.ts` omits 10+ live v2 route groups; `.env.example` omits ~20 runtime env vars; `docs/DEPLOYMENT.md:11-28` fails with `ENOENT` on missing `dist/source-copy.json`; `CHANGELOG.md` stops at Nov 9 `0.5.0-preview`; Dockerfile lacks SHA-256 digests and runs Caddy as root; `restore-compose.sh` uses `docker compose pause` and leaks volumes; `visual-parity.mjs` breaks on shallow clones.
- **Recommended Fix:** Update `openapi.ts`, `.env.example`, `docs/DEPLOYMENT.md`, and `CHANGELOG.md`; pin Docker digests, run Caddy non-root, and switch `restore-compose.sh` to graceful `stop` + cleanup flag.

---

## Low-Severity & Informational Findings

### L-01
- **Title:** `s3Storage` XML/`+` key decoding & non-`us-east-1` AWS bucket creation XML
- **Severity:** Low | **Area:** VPS Backend | **Classification:** Confirmed Defect
- **Location:** [apps/api/src/objects.ts:58-60,90](../../apps/api/src/objects.ts#L58-L60)
- **Detail & Fix:** Unescape XML entities (`&amp;` etc.) and convert `+` to `%20` before `decodeURIComponent()` in `listKeys()`; emit `<CreateBucketConfiguration>` outside `us-east-1` (or disable auto-create in prod).

### L-02
- **Title:** Minor auth, family `days:"keep"`, export audit, rate-limit fail-open, & CLI usage edge cases
- **Severity:** Low | **Area:** Both Backends / Scripts | **Classification:** Confirmed Defect
- **Locations:**
  - [apps/api/src/operations.ts:32,38](../../apps/api/src/operations.ts#L32): `ADMIN_EMAIL=""` → use `|| undefined`.
  - [apps/compat-worker/src/family/routes.mjs:299-302](../../apps/compat-worker/src/family/routes.mjs#L299-L302): `days: "keep"` preserves already-expired grant timestamps → filter `expires > Date.now()`.
  - [apps/compat-worker/src/operations/backup-parts.mjs:156](../../apps/compat-worker/src/operations/backup-parts.mjs#L156): Backup writes `archive_exported` audit before `operations` stage exports → move after `end` or skip under maintenance.
  - [apps/compat-worker/src/operations/routes.mjs:37,328-336](../../apps/compat-worker/src/operations/routes.mjs#L37) & [promotions/routes.mjs:18](../../apps/compat-worker/src/promotions/routes.mjs#L18): Fail-open when `PROMOTION_EVENT_LIMIT` missing; global 2,000-ticket cap DoS.
  - [apps/compat-worker/src/worker.mjs:93-103,120](../../apps/compat-worker/src/worker.mjs#L93-L103) & [packages/server-shared/src/promotions/http.mjs:145,181-190](../../packages/server-shared/src/promotions/http.mjs#L145): Missing `nosniff` on several compat routes; missing `media_uploaded` audit; unhandled `waitUntil`; `/api/test` skips `validSubscriptionKey`; unknown `/api/*` returns `503` before `404` when VAPID unset.
  - [scripts/migration/migrate-care.mjs:15](../../scripts/migration/migrate-care.mjs#L15) & [scripts/migration/objects.mjs:10,88](../../scripts/migration/objects.mjs#L10): Stale CLI path & overloaded positional argument.

### L-03
- **Title:** Frontend accessibility, i18n, & Service Worker polish
- **Severity:** Low | **Area:** Frontend | **Classification:** Optional Improvement
- **Locations:** [apps/web/product-assets/public/sw.js:34-38](../../apps/web/product-assets/public/sw.js#L34-L38) (wrap `existing.navigate(path)` in `try/catch`), [apps/web/tools/admin/admin.js:379,404](../../apps/web/tools/admin/admin.js#L379) & [operations.js:16-17,64,143](../../apps/web/tools/admin/operations.js#L16) (6 missing English translations), [apps/web/src/journal/App.tsx:155](../../apps/web/src/journal/App.tsx#L155) (`<nav aria-label>`), and 6 `window.confirm()` calls (`AccountSync.tsx:184,206`, `backupOperations.ts:106`, `BackupPanel.tsx:290`, `waterController.tsx:203`, `MedicineEditor.tsx:102`).

### Informational Items
- **I-01:** Dead SQL table `password_attempts` in [apps/compat-worker/src/accounts/schema.mjs:10](../../apps/compat-worker/src/accounts/schema.mjs#L10).
- **I-02:** Dead `saved.linkRejected` branch on compat path in [packages/server-shared/src/reminders/routes.mjs:139](../../packages/server-shared/src/reminders/routes.mjs#L139) (active on VPS `reminders.ts:122`).
- **I-03:** Redundant `Credentials` RPC in `GET /api/auth/session` ([apps/compat-worker/src/accounts/email-auth.mjs:145-146](../../apps/compat-worker/src/accounts/email-auth.mjs#L145-L146)).
- **I-04:** Divergent `clean()` helpers (`operations/routes.mjs:11` allows control chars vs `server-shared/family/care.mjs:10` rejects `\p{Cc}`).
- **I-05:** Verbatim duplication between `apps/web/product-assets/public/medication` and `apps/compat-worker/public/medication`.
