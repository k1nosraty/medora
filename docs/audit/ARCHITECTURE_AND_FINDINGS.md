# Architecture Assessment & Cross-Cutting Synthesis

This document summarizes the system architecture, strengths to preserve, and cross-cutting risk patterns. Every actionable issue is tracked once in [ISSUE_REGISTER.md](ISSUE_REGISTER.md) and referenced here by ID only.

---

## System Topology

```mermaid
flowchart TB
    subgraph Clients["Browser Applications (apps/web/dist - 22 MB)"]
        MED["/medication/ Primary Product\n(esbuild hybrid: imperative DOM + 30+ React 19 roots)"]
        JRN["/journal/ Experimental SPA\n(Vite: React 19 + Router + Query + Dexie)"]
        ADM["/admin/ & /admin/preview/\n(Unbundled vanilla ES modules)"]
        TLS["/pilot/ & /design/\n(Legacy diagnostics & 18 MB design gallery)"]
    end

    MED -->|"accountTransport.ts\nprobes /api/v2/product-writer"| NEG{Writer Mode}
    ADM -->|"accountTransport.ts\n(media URL bug: H-17)"| NEG
    JRN -->|"Hardcoded /api/v2/*"| V2
    TLS -->|"/pilot/ hardcoded /api/*"| CF

    NEG -->|"legacy"| CF
    NEG -->|"postgres"| V2

    subgraph CF["Cloudflare Backend (apps/compat-worker)"]
        CFW["worker.mjs (/api/*)\n+ CF Rate Limits\n+ Cron (*/5 * * * *)"]
        DOS["7 SQLite Durable Objects\nCredentials, EmailAccount, Families,\nMedicationReminders, Operations,\nPromotions, PushPilot"]
        CFW --> DOS
    end

    subgraph V2["VPS / Portable Backend (apps/api)"]
        HONO["Hono App (app.ts, /api/v2/*)\n+ createRuntime() + 5s tick()"]
        NODE["adapters/node.ts\n(Node HTTP + Caddy + pg.Pool max=8)"]
        WORK["adapters/worker.ts\n(Workerd + Hyperdrive + R2)"]
        PG[("PostgreSQL 17\n(20 SQL migrations)")]
        OBJ[("S3 / VersityGW / R2\n(Encrypted backups)")]
        HONO --- NODE
        HONO --- WORK
        NODE --> PG
        WORK --> PG
        NODE --> OBJ
        WORK --> OBJ
    end
```

---

## Backend Architectural Comparison

| Dimension | Cloudflare (`apps/compat-worker`) | VPS / Portable (`apps/api`) | Related Issues |
| --- | --- | --- | --- |
| **Runtime** | Cloudflare Workers JS (`worker.mjs`), manual URL router | Node 24 / Workerd TypeScript, Hono v4 (`app.ts`) | — |
| **Persistence** | 7 SQLite/KV Durable Objects (no cross-DO ACID txns) | Single PostgreSQL 17 DB (`medora` schema, 20 checksummed migrations) | `H-02`, `H-03`, `M-05` |
| **Object / Media Storage** | Promotion media in `Promotions` DO KV (128 KiB chunks); no cloud backup store | Promotion media in PG `promotion_values`; encrypted backups in S3/R2 | `C-03`, `H-09`, `M-06`, `M-09`, `L-01` |
| **Auth & Sessions** | `__Host-medora_session`, 30d TTL, `SameSite=Lax`, HMAC + DO hash | `__Host-medora_v2`, 24h TTL, `SameSite=Strict`, opaque 256-bit + PG hash | `H-02`, `H-07`, `M-04`, `M-08` |
| **Rate Limiting** | Native CF `ratelimits` (per-IP) + DO `password_sources` | PG `login_attempts` with global buckets (no per-IP limiting) | `C-02`, `H-05`, `H-06`, `H-10`, `L-02` |
| **Background Jobs & Push** | Per-device DO `alarm()` + Cron (`*/5 * * * *`); singleton `PushPilot` VAPID cache | Single-process `setInterval(5000)` (or Worker cron); `LIMIT 12` PG poll; direct `portablePush` | `H-08`, `H-10`, `H-12`, `M-08`, `M-10` |
| **Maintenance & Fencing** | Full HTTP `503` gate (except `/api/migration/*`) + pauses crons/push | `MEDORA_MAINTENANCE` only pauses release notifications; DB triggers gate writes | `C-04`, `H-12`, `H-16`, `M-04` |
| **Cloudflare Independence** | Tightly coupled to `cloudflare:workers`, DOs, alarms, CF Rate Limits, `caches.default`, `_headers` | **100% independent** in `apps/api/src/` core (zero `cloudflare:*` imports outside `adapters/worker.ts`) | `H-13`, `H-15` |

---

## Frontend Hybrid Architecture

1. **Primary Product (`/medication/`):** Built with `esbuild` (`apps/web/scripts/product.mjs` + `packages/web-build/compile.mjs`), combining imperative HTML templates (`shell.html`) with 30+ independent (and nested) React 19 roots rendered synchronously via `flushSync` (`renderer.ts`). Key risks: `H-17`, `H-18`, `H-19`, `M-01`, `M-11`, `M-12`, `M-13`.
2. **Experimental Journal (`/journal/`):** Standalone Vite SPA (React 19 + React Router `HashRouter` + TanStack Query + Dexie) hardcoded to `/api/v2/*`. Key risks: `H-14`, `H-19`, `M-11`, `L-03`.
3. **Standalone Admin Panel (`/admin/`, `/admin/preview/`):** Unbundled vanilla ES modules importing runtime helpers from `/medication/` and `accountTransport.ts`. Key risks: `H-17`, `H-18`, `M-12`, `L-03`.
4. **Standalone Tools (`/pilot/`, `/design/`):** Legacy push diagnostic (`/pilot/`, hardcoded `/api/*`) and design gallery (`/design/`, 18 MB of 22 MB `dist/`). Key risks: `M-11`, `M-13`.

---

## Cross-Cutting Risk Themes

- **Security:** Cryptographic primitives and injection/XSS hygiene are strong, but availability and privacy gaps exist in unauthenticated rate limiting/DoS (`C-02`, `C-03`, `H-05`, `H-06`, `H-10`), privacy/access controls (`H-01`, `H-02`, `H-04`, `H-07`, `H-18`), and drifting security headers (`H-14`).
- **Concurrency & Scalability:** VPS suffers from external I/O inside DB transactions (`C-03`), AB-BA deadlocks (`H-03`), sequential reminder scans with a 12-device cap (`H-08`), unguarded `ROLLBACK` (`M-03`), and missing indexes/pruning (`M-05`). Cloudflare faces DO alarm storms when fenced (`H-12`), 4Hz deletion backoff spin (`M-08`), and 1,000-subrequest/128 MiB ceilings (`H-10`, `M-09`).
- **Dual-Backend Drift & Complexity:** Maintaining 4 frontends, 2 backends, dual family APIs (`/families` vs `/household`), and 3 header configs has already caused concrete parity defects (`H-04`, `H-14`, `H-16`, `H-17`, `M-01`, `M-04`, `I-04`, `I-05`).
- **Migration & Release Governance:** Live Cloudflare→VPS cutover is blocked by reminder validation (`C-01`), missing production DO acquisition + transition state-machine deadlock (`C-04`), split-key fingerprinting + PBKDF2 cap (`H-11`), missing VPS prod scaffolding (`H-13`), Wrangler/CI risks (`H-15`), and migration error swallowing (`H-20`).

---

## Strengths to Preserve

1. **Zero Runtime Cloudflare Coupling in `apps/api` and `packages/*`:** `createRuntime()` cleanly composes identical Hono routes, SQL transactions, and job logic across Node and Workerd.
2. **Strong Injection & DOM-XSS Hygiene:** Parameterized SQL throughout; zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `dangerouslySetInnerHTML`, `document.write`, `eval`, `new Function`, or `postMessage` calls across all 4 browser apps.
3. **Strong SSRF & Push Controls:** Strict HTTPS allowlist for Apple/Google/Mozilla push endpoints with P-256 verification (`packages/server-shared/src/http/validation.mjs`); `redirect: "manual"` and 10s timeouts on outbound push (`push.mjs`) and mail (`mail.ts`).
4. **Strong Backup & Outbox Cryptography:** PBKDF2-SHA-256 (600k iterations), AES-256-GCM with 36-byte AAD header authentication, 16 MiB cap, and buffer zeroing (`packages/domain/src/crypto/backup.js`). Verification mail outbox rows are AES-GCM encrypted and wiped on send.
5. **Checksummed, Advisory-Locked Migration Runner:** `scripts/migration/apply.mjs` verifies ordered SHA-256 checksums across all 20 migrations under `pg_advisory_xact_lock` (just move out of container `CMD` per `H-13`).
6. **Atomic Operation Receipts & Unknown-Field Preservation:** Deterministic operation-ID receipts + revision CAS protect offline retries and preserve unknown legacy record fields.
7. **Domain & Multi-Engine Verification Base:** Solid unit tests for scheduling/stock/timezone/backups and Chromium+WebKit visual-parity harnesses (to be complemented by DB-mandatory CI and v2 security/component suites per `H-20`).
