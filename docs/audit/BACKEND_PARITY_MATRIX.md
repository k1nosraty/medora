# Backend Parity Matrix (Cloudflare vs. VPS)

Side-by-side comparison of externally observable behavior, security controls, infrastructure dependencies, and migration blockers between:
- **Cloudflare Backend:** `apps/compat-worker` (`/api/*`)
- **VPS / Portable Backend:** `apps/api` (`/api/v2/*`)

All issues are tracked centrally in [ISSUE_REGISTER.md](ISSUE_REGISTER.md) and referenced by ID only.

---

## 1. Feature & API Route Parity

| Capability | Cloudflare (`apps/compat-worker`) | VPS (`apps/api`) | Parity Status & Issue Refs |
| --- | --- | --- | --- |
| **Health, Writer & OpenAPI** | None (`404`) | `GET /api/v2/{health,product-writer,openapi.json}` | VPS-only (`openapi.ts` incomplete: `M-14`) |
| **Auth: Session / Register / Verify / Reset / Logout** | `/api/auth/{session,register-code,confirm-email,register,login,logout,reset-code,reset-password}` (30d TTL, `SameSite=Lax`) | `/api/v2/session` (`GET`/`POST`/`DELETE`), `/api/v2/profile`, `/api/v2/identity/{challenges,confirm-email,register,verify}` (24h TTL, `SameSite=Strict`) | **Divergent:** TTL/SameSite differ; `#legacy-setup` broken on v2 (`H-17`); email/username normalization differs; rate-limit/scrypt DoS on VPS (`C-02`, `H-06`) |
| **Legacy Session Continuity** | Native `__Host-medora_session` | `legacy_session_access` when `MEDORA_LEGACY_WRITES_FENCED=true` + `EMAIL_SESSION_KEY` | Parity for cutover; `admin-accounts` coupled to `EMAIL_SESSION_KEY` (`M-04`) |
| **Care Sync (Document / Deltas)** | `GET`/`PUT`/`PATCH /api/account/care` (ETag) | `GET`/`POST /api/v2/care` (ETag + `X-Medora-Owner` + receipt) | Functional via `accountTransport.ts`; 2× round-trips & echo-check gap (`M-01`) |
| **Incremental Water Feed** | None (`404`) | `GET`/`POST /api/v2/changes` | VPS-only (`/journal/` cannot sync on CF legacy: `H-19`) |
| **Encrypted Cloud Backups** | None (device-local only) | `GET`/`POST /api/v2/backups`, `GET /api/v2/backups/:id` (S3/R2) | VPS-only; pool lock (`C-03`), quota leak (`H-09`), cleanup poison pill (`M-06`) |
| **Household / Family Care** | `GET`/`POST /api/family` (13 actions, opaque `public_id`) | `GET`/`POST /api/v2/household` (13 actions) **+** `GET`/`POST /api/v2/families` (5 actions) | **Divergent:** Both share `cycleLocalOnly` bypass (`H-01`); VPS `/families` leaks `accounts.id` (`H-04`); deadlocks (`H-03`); `InvalidCare`→503 (`M-02`); CF `days:"keep"` bug (`L-02`) & `TypeError` (`M-10`) |
| **Reminders & Web Push** | `/api/config`, `/api/reminders{,/enroll,/test}` (per-device DO alarms) | `/api/v2/config`, `/api/v2/reminders{,/enroll,/test}` (PG 5s poll, `LIMIT 12`) | **Divergent:** VPS gated on `productWriter() === "postgres"` (`M-04`); VPS seq scan & starvation (`H-08`); CF unbounded devices (`H-10`) |
| **Diagnostic Push Pilot** | `POST /api/{test,status}` (`PILOT_ACCESS_CODE`) | None (`404`) | Missing on VPS (`M-13`) |
| **Promotions & Media (8 MiB, Range)** | `/api/promotion*`, `/api/admin/promotion*` (DO KV chunks) | `/api/v2/promotion*`, `/api/v2/admin/promotion*` (PG `promotion_values`) | Shared `http.mjs`; broken `/admin/` media URLs on VPS (`H-17`); VPS advisory lock (`C-03`); CF OOM risk (`M-09`); DOM XSS sink (`H-18`) |
| **Operations, Support & Export** | `/api/operations*`, `/api/support`, `/api/admin/operations*` | `/api/v2/operations*`, `/api/v2/support`, `/api/v2/admin/operations*` (`+HEAD` on export) | Shared export format; neither enforces `recentSession` on export/config (`M-08`); CF 1k-subrequest ceiling (`M-09`); ticket cap DoS (`L-02`) |
| **Admin Account Management** | `GET`/`PATCH`/`DELETE /api/admin/accounts` (multi-step DO job) | `GET`/`PATCH`/`DELETE /api/v2/admin/accounts` (ACID PG erase + async `backup_cleanup`) | CF deletion/reset race (`H-02`) & 4Hz spin (`M-08`); VPS silent disable without `EMAIL_SESSION_KEY` (`M-04`) |
| **Release Push Broadcasts** | `GET /api/operations/release` + `Operations.alarm()` | `GET /api/v2/operations/release` + `release.tick()` | Both implemented; CF unpruned device index & lease race (`M-10`) |
| **Maintenance Mode** | `MEDORA_MAINTENANCE=true` blocks `/api/*` (`503`) except `/api/migration/*` + pauses jobs | Only pauses release notifications | **Major gap:** VPS ignores `MEDORA_MAINTENANCE` (`H-16`) |
| **Migration & Backup API** | `/api/migration/{backup,verify,restore}` & `/api/migration/parts/*` | CLI scripts (`postgres-handoff.mjs`, `apply.mjs`, `objects.mjs`) | CF blocked by `C-01`, `H-11`; cutover blocked by `C-04`, `H-20` |

---

## 2. Security Headers Parity Matrix

See `H-14` in [ISSUE_REGISTER.md](ISSUE_REGISTER.md).

| Header | `Caddyfile` (VPS Static) | Root `_headers` (CF Static) | `static.headers` (`dist/journal/_headers` — **IGNORED**) | `apps/api/src/app.ts` (`/api/v2/*`) | `worker.mjs` (`/api/*`) |
| --- | --- | --- | --- | --- | --- |
| `Strict-Transport-Security` | Missing (no TLS) | Missing | Missing | `max-age=15552000; includeSubDomains` | Missing |
| `Content-Security-Policy` | `default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'` (+ `https:` img/media on exact `/medication/`, `/admin/`, `/admin/preview/`) | Same as Caddyfile | Stricter + `form-action 'self'` (never applied) | Missing | Missing |
| `X-Frame-Options` | `DENY` | Missing | `DENY` (never applied) | `SAMEORIGIN` (conflicts) | Missing |
| `X-Content-Type-Options` | `nosniff` | `nosniff` | `nosniff` | `nosniff` | Partial (`L-02`) |
| `Referrer-Policy` | `no-referrer` | `no-referrer` | `no-referrer` | `no-referrer` | Missing |
| `Permissions-Policy` | Missing | Missing | Missing | Missing | Missing |
| `Cache-Control` | `no-cache` on `/sw.js`, `/medication/*`, `/journal/`; `immutable` on `/journal/assets/*` | `no-cache` on `/sw.js`; `no-store` on `/medication/*`; **missing** on `/journal/*` | `no-cache` on `/`, `/sw.js`; `immutable` on `/assets/*` (never applied) | `private, no-store` | `no-store` |
| `X-Robots-Tag` | `noindex` on `/design/*`, `/admin/preview/` | `noindex` on `/design/*`, `/admin/preview/` | Missing | N/A | N/A |

---

## 3. Infrastructure Dependencies & Cloudflare-to-VPS Migration Blockers

| Dependency | Used By | VPS Replacement | Migration Blocker? |
| --- | --- | --- | --- |
| `cloudflare:workers` Durable Objects & SQLite/KV | `apps/compat-worker` only | PostgreSQL 17 (`apps/api`) | Yes — live DO acquisition path missing (`C-04`), reminder validation bug (`C-01`) |
| Durable Object Alarms | `apps/compat-worker` only | Node `setInterval` (`adapters/node.ts`) + indexed PG polling | Yes — fenced alarm storm (`H-12`), VPS reminder starvation (`H-08`) |
| Cloudflare `ratelimits` + `CF-Connecting-IP` | `apps/compat-worker` only | Reverse-proxy (Caddy/WAF) + per-IP app limiter | Yes — VPS global DoS vectors (`C-02`), portable config missing limits (`H-15`) |
| `caches.default` | `apps/compat-worker` only | Reverse proxy cache / HTTP `Cache-Control` | Medium — uncached 8 MiB media (`M-09`) |
| Cloudflare Assets `_headers` / `_redirects` | Cloudflare deployments | Production `Caddyfile.prod` | Yes — header drift & missing TLS (`H-13`, `H-14`) |
| Hyperdrive + R2 Bindings | `apps/api/src/adapters/worker.ts` only | Direct/pooled `pg` + S3-compatible storage | Verify `-c medora.source_fenced=true` on hosted Hyperdrive (`H-15`) |
| Session Cookie TTL / `SameSite` | Both (divergent) | Owner decision required | Yes — UX regression on cutover (`30d Lax` vs `24h Strict`) |
