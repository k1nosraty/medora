# Prioritized Remediation Roadmap

Implementation plan ordered by risk, severity, and technical dependency. Every ID links directly to [ISSUE_REGISTER.md](ISSUE_REGISTER.md). **Deployment status remains NOT READY** until all Phase 0–2 gates and live snapshot reconciliation are complete.

---

## Dependency Graph

```mermaid
flowchart LR
    C01["C-01\nvalidateReminders"] --> C04["C-04\nProd CF->PG Path &\nTransition Fix"]
    H11["H-11\nSplit-key Fingerprint\n& Retire MEDSRV01"] --> C04
    H12["H-12\nFenced Alarm Backoff"] --> C04
    H20A["H-20 (Migration)\nAtomic importObjects &\nStderr Logging"] --> C04

    C02["C-02\nPer-IP Rate Limit\n& Scrypt Cap"] --> H06["H-06\nIdentity Register/Verify\nLimits & Reorder"]
    C02 --> H05["H-05\nActor/Recipient\nInvite Quota"]
    H07["H-07\nRequired PUBLIC_ORIGIN"] --> H13["H-13\nProd Compose, TLS Caddy,\nOut-of-Band Migrate"]
    C03["C-03\nPool Timeouts & No I/O\nin DB Transactions"] --> M03["M-03\nwithTransaction() &\nGraceful Shutdown"]
    H08["H-08\nReminder Indexes &\nBatch Drain"] --> M05["M-05\nMissing Indexes &\nPeriodic Pruning"]
    H14["H-14\nUnified Security Headers\n& Immutable Caching"] --> H13
```

---

## Phase 0 — Immediate Hotfixes (Active Incumbent & Shared Privacy)
*Goal: Remove active security/privacy risks on Cloudflare and unblock migration snapshots without waiting for VPS launch.*

1. **`H-01`** — Fix `cycleLocalOnly` bypass & date oracle in `packages/server-shared/src/family/care.mjs` (protects **both** backends immediately).
2. **`C-01`** — Add `sleepBed`, `sleepWake`, `cycle` to `validateReminders()` allowlist in `apps/compat-worker/src/operations/backup-validation.mjs`.
3. **`H-02`** — Block password reset/login during pending `"account-deletion"` and assert `credentials.remove()` result in `apps/compat-worker`.
4. **`H-10`** — Cap per-account `reminder-devices` and paginate `updateReminders()` in `apps/compat-worker`.
5. **`H-15`** — Set `workers_dev: false` + explicit `routes` in `wrangler.production.jsonc`; rename `apps/compat-worker/wrangler.jsonc` to stop accidental production overwrite; add SHA pinning, `environment: production`, and `persist-credentials: false` to GitHub workflows.
6. **`H-18`** — Add shared `safePromotionUrl()` validator across `presentation.js`, `creative.js`, and `Promotions.tsx`.

**Exit Gate:** Unit/compat tests green for `H-01`, `C-01`, `H-02`, `H-10`, `H-18`; `staging-config.test.ts` enforces no worker-name collision.

---

## Phase 1 — VPS Security, Concurrency & Reliability Blockers
*Goal: Make `apps/api` safe, deadlock-free, and resilient under concurrent traffic before any VPS exposure.*

1. **`C-02`** — Replace global rate-limit buckets with per-IP + scoped per-account throttling; bound concurrent `scrypt`.
2. **`C-03`** — Move S3/mail/push HTTP I/O outside DB transactions; replace global promotion advisory lock with atomic SQL counter upserts; configure `pg.Pool` size and timeouts.
3. **`H-03`** — Standardize canonical lock ordering across `household`, `family`, and `account-deletion`; downgrade read-only `action: "view"` locks.
4. **`H-04`** — Retire `/api/v2/families` (or project opaque `public_id`, check `sync_generation = 2`, and write `access_audit` logs). *Requires Decision #2.*
5. **`H-05`** & **`H-06`** — Move invite quotas outside `family_invites`; rate-limit and reorder `/identity/{confirm-email,register,verify}` checks before `scrypt`. *(Depends on `C-02`.)*
6. **`H-07`** & **`H-16`** — Require validated `PUBLIC_ORIGIN` at startup; enforce `MEDORA_MAINTENANCE=true` across `app.ts` and `runtime.ts`.
7. **`H-08`** & **`H-09`** — Index and split `reminders.tick()` query with bounded batch drain; short-circuit duplicate ready backups and prune stale `ready=false` reservations.
8. **`M-02`**, **`M-03`**, **`M-06`**, **`M-07`** — Extract `withTransaction()`, fix `SIGINT`/drain shutdown and `pool.on("error")`, split `CareTooLarge` vs `InvalidCare`, fix `removeBackupObjects` poison pill + `HEAD` check, and add structured PII-free error logging.

**Exit Gate:** Mandatory PostgreSQL Vitest suite (`MEDORA_REQUIRE_DB=1`) passes concurrency, deadlock, rate-limit, delayed-S3/mail pool-isolation, and 200-device reminder-drain tests.

---

## Phase 2 — Production Infrastructure, Headers, Dual-Backend Frontend & Cutover Path
*Goal: Enable safe standalone VPS deployment and unblock Cloudflare→VPS migration.*

1. **`H-14`** — Consolidate `/journal/*` rules into root `_headers`, remove dead `static.headers`, standardize `X-Frame-Options: DENY`, `HSTS`, `Permissions-Policy`, `form-action 'self'`, and immutable `/medication/bundles/*` caching across Caddy, Cloudflare, Hono, and compat-worker.
2. **`H-13`** & **`M-04`** — Remove `apply.mjs` from `Dockerfile` `CMD`; create hardened `compose.prod.yaml` + TLS `Caddyfile.prod` + DB role-grant SQL + off-host backup cron; make `storage.initialize()` dev-only; add `MEDORA_ADMIN_TAG_KEY` and automate `infrastructure_handoff.phase = 'active'` on fresh VPS bootstrap. *(Depends on `H-07`, `H-14`.)*
3. **`H-11`** & **`H-12`** — Include split auth keys in versioned `keyFingerprint`, retire `MEDSRV01` single-shot migration, and add exponential backoff to `fencedObject` alarms.
4. **`C-04`** & **`H-20` (migration)** — Build authorized production CF→PG importer, resolve `008_transition_state.sql` vs `postgres-handoff.mjs` deadlock, wrap `importObjects` in a transaction, capture `pg_dump`/`pg_restore` stderr, and guard `ROLLBACK` calls. *(Depends on `C-01`, `H-11`, `H-12`.)*
5. **`H-17`** & **`H-19`** — Fix `admin.js` media `productPath()`, guard `#legacy-setup` missing grant in `accountTransport.ts`, add `ErrorBoundary` around `paintFeature`/`<Suspense>`, fix `SyncConflictReview` `key`, fix `CycleTools` print cleanup/locale, and guard `/journal/` storage access + writer check + polling + SW update flow.
6. **Session Cookie Parity Decision** — Align `__Host-medora_v2` `Max-Age`/`SameSite` or document UX impact. *(Requires Decision #1.)*

**Exit Gate:** Full isolated `MEDSRV02` import → PG #1 → `postgres-handoff.mjs` → PG #2 drill passes; VPS staging boots with least-privilege DB/S3 roles under HTTPS; header-parity check passes on both runtimes.

---

## Phase 3 — Performance, Observability, QA & Documentation
*Goal: Improve mobile performance, operational visibility, and long-term regression protection.*

1. **`M-01`** — Cache `profile.scope` in `accountTransport.ts`, reset `selection` on any `503`, reject `frozen` in `productPath()`, and forward full `URL.search` on `/api/family`.
2. **`M-05`** — Apply missing DB indexes migration and centralize periodic expired-row pruning independent of mail config. *(Follows `H-08`.)*
3. **`M-08`**, **`M-09`**, **`M-10`** — Fix CF 4Hz deletion spin, move `scrypt` outside DO lock, enforce `recentSession` on export/config writes, increase export chunk size to 1–2 MiB, cache/stream 8 MiB public media, prune `Operations` dead devices + add `claimId`, and fix `isUuid()` string guard.
4. **`M-11`** & **`M-12`** — Switch to `.woff2`, set `charset: "utf8"` in `compile.mjs`, lazy-load `messages-fa.js`, trim SW precache, exclude dead `replacedModules` from `dist/`, reuse singleton IndexedDB connection, fix `Reports` stale `WaterChart`, add missing effect deps, FIFO-queue `careMutation.ts`, and guard `admin/operations.js` `JSON.parse`.
5. **`H-20` (QA/lint)** — Add `MEDORA_REQUIRE_DB=1` fail-closed mode in CI, add primary `/medication/` React component tests, expand ESLint to `.mjs`/`.js` + `react-hooks` + type-checked rules, and expand `compat-worker/jsconfig.json`.
6. **`M-14`** — Update `openapi.ts`, `.env.example`, `docs/DEPLOYMENT.md`, and `CHANGELOG.md`; pin Docker digests; run Caddy non-root; fix `restore-compose.sh` `pause`/volume leaks.

---

## Phase 4 — Optional Cleanups & Long-Term Refinements
- **`M-13`:** HKDF-SHA256 subkey separation in `private-care.js` (`privacyVersion: 2`); retire or isolate legacy `/pilot/`. *(Requires Decision #2.)*
- **`L-01`**, **`L-02`**, **`L-03`:** `s3Storage` XML/`+` & region XML fixes, minor auth/family/audit/CLI fixes, `sw.js` `navigate()` `try/catch`, 6 missing Admin EN strings, Journal `<nav aria-label>`, replace 6 `window.confirm()` calls.
- **`I-01`–`I-05`:** Remove dead `password_attempts` table, dead compat branch, redundant session RPC, unify `clean()`, and eliminate `product-assets` ↔ `compat-worker/public` duplication.

---

## Open Owner Decisions Required Before Remediation

1. **Session Cookie Parity:** Align VPS `__Host-medora_v2` to Cloudflare's `30d SameSite=Lax`, or keep `24h SameSite=Strict`?
2. **Legacy `/api/v2/families` & `/pilot/` Disposition:** Retire `/api/v2/families` once `/journal/` moves to `/api/v2/household`, and deprecate `/pilot/` in favor of the in-app `/medication/` push test?
3. **Production CF→PG Acquisition Path (`C-04`):** Build a PostgreSQL importer from paginated `MEDSRV02` (`/api/migration/parts/*`) after `C-01` and `H-11`, or pursue an alternate Cloudflare-authorized export?
4. **Execution Priority:** Start immediately with Phase 0 (Cloudflare + shared `H-01`) before Phase 1 (VPS), or run both in parallel?
