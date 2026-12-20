# Medora Technical Audit Package

**Audit Date:** 20 December 2026  
**Scope:** Full-stack read-only technical, security, performance, architecture, backend-parity, migration, testing, CI/CD, and documentation audit of the Medora repository.  
**Deployment Status:** **NOT READY** (release gates remain open, including reconciliation against a complete authorized production snapshot).

> **How to use this package:** All actionable findings live **once** in the central [ISSUE_REGISTER.md](ISSUE_REGISTER.md). The companion documents cross-reference findings by ID (`C-xx`, `H-xx`, `M-xx`, `L-xx`, `I-xx`) instead of duplicating descriptions.

---

## Package Contents

| Document | Purpose |
| --- | --- |
| [README.md](README.md) | Executive summary, overall verdict, local verification performed, and package index |
| [ISSUE_REGISTER.md](ISSUE_REGISTER.md) | **Single source of truth** for all 46 findings (exact file/line locations, classification, severity, impact, concrete fix, acceptance criteria, and recommended tests for Critical/High issues) |
| [ARCHITECTURE_AND_FINDINGS.md](ARCHITECTURE_AND_FINDINGS.md) | System topology, architectural comparison, strengths to preserve, and cross-cutting risk synthesis referencing Issue Register IDs |
| [BACKEND_PARITY_MATRIX.md](BACKEND_PARITY_MATRIX.md) | Complete side-by-side HTTP route, auth, rate-limit, storage, job, header, and infrastructure parity matrix between Cloudflare (`apps/compat-worker`) and VPS (`apps/api`) |
| [REMEDIATION_ROADMAP.md](REMEDIATION_ROADMAP.md) | Phased implementation order, dependency graph, owner decisions required, and phase exit gates |
| [COVERAGE_CHECKLIST.md](COVERAGE_CHECKLIST.md) | Detailed checklist of inspected directories, modules, and execution flows vs. items that remain unverified |

---

## Executive Summary

Medora is a **security-conscious, offline-first healthcare PWA** (medications, appointments, routines, water, sleep, cycle tracking, and delegated family care) currently operating across two distinct backend implementations:

1. **Cloudflare Backend (`apps/compat-worker`):** Incumbent production Worker backed by 7 SQLite/KV Durable Object classes, DO alarms, Cloudflare Rate Limits, and static assets at `/api/*`.
2. **VPS / Portable Backend (`apps/api`):** Modern TypeScript Hono service backed by PostgreSQL 17 (20 checksummed SQL migrations) and S3/R2 object storage, exposing `/api/v2/*` via thin adapters (`adapters/node.ts` for VPS and `adapters/worker.ts` for Hyperdrive + R2).

### Overall Findings Breakdown

| Severity | Count | Summary Focus |
| --- | ---: | --- |
| **Critical** | 4 | Migration backup validation blocker (`C-01`), VPS global DoS & scrypt exhaustion (`C-02`), VPS 8-conn pool exhaustion (`C-03`), missing production CF→PG acquisition path & transition trigger deadlock (`C-04`) |
| **High** | 20 | Cross-backend `cycleLocalOnly` privacy bypass (`H-01`), CF deletion/reset race (`H-02`), PG AB-BA deadlocks (`H-03`), `/api/v2/families` ID leak (`H-04`), invite mail bombing (`H-05`), identity enum/CPU DoS (`H-06`), optional `PUBLIC_ORIGIN` (`H-07`), reminder seq scan & starvation (`H-08`), backup quota leaks (`H-09`), CF `reminder-devices` DoS (`H-10`), `MEDSRV01` PBKDF2 cap & split-key fingerprint (`H-11`), fenced DO alarm storm (`H-12`), missing VPS prod Docker/TLS ops (`H-13`), dead `static.headers` & header drift (`H-14`), wrangler collision & CI/CD gates (`H-15`), `MEDORA_MAINTENANCE` gap (`H-16`), broken admin media & legacy setup on v2 (`H-17`), promotion URL protocol sink (`H-18`), missing Error Boundaries / conflict diff / print trap / Journal startup (`H-19`), migration script error swallowing & test/lint blind spots (`H-20`) |
| **Medium** | 14 | `accountTransport` double round-trips & sticky 503 (`M-01`), `InvalidCare`→503 (`M-02`), shutdown races & poisoned pool connections (`M-03`), silent `admin-accounts` disable & `legacy` default (`M-04`), unbounded DB growth & missing indexes (`M-05`), `removeBackupObjects` poison pill (`M-06`), missing 503/job logs (`M-07`), CF 4Hz spin / `scryptSync` lock / admin `recentSession` (`M-08`), CF export subrequests & 8 MiB uncached media (`M-09`), CF `Operations` dead devices / lease race / `TypeError` (`M-10`), font/UTF-8 bundle bloat & dead legacy modules (`M-11`), nested React roots / missing deps / dropped taps / admin `JSON.parse` (`M-12`), `private-care.js` key reuse & `/pilot/` legacy coupling (`M-13`), OpenAPI/docs/env drift & Docker image hygiene (`M-14`) |
| **Low** | 3 | `s3Storage` XML/region edge cases (`L-01`), minor auth/family/backup/migration-CLI edge cases (`L-02`), frontend a11y/i18n/SW polish (`L-03`) |
| **Informational** | 5 | Dead `password_attempts` table (`I-01`), dead `saved.linkRejected` branch on CF (`I-02`), redundant `Credentials` RPC in session check (`I-03`), divergent `clean()` helpers (`I-04`), verbatim asset duplication (`I-05`) |

---

## Final Technical Verdict

| Dimension | Rating | Verdict |
| --- | :---: | --- |
| Code Quality | 7.5 / 10 | Strong TypeScript core and zero-`innerHTML`/parameterized-SQL discipline; held back by unlinted `.mjs` trees and hybrid imperative/React glue |
| Architecture Quality | 7.0 / 10 | Clean portable `apps/api` core with zero `cloudflare:*` imports; complexity multiplied by 4 frontends, 2 backends, dual family APIs, and 30+ nested React roots |
| Security | 6.0 / 10 | Strong crypto, SSRF, and injection hygiene undermined by VPS global DoS vectors, cross-backend privacy bypass, CF deletion race, and header drift |
| Performance | 6.0 / 10 | Fast domain math, but VPS pool/reminder bottlenecks, 2× `accountTransport` round-trips, ~330 KB avoidable font/JS bloat, and CF export/media ceilings |
| Maintainability | 6.5 / 10 | Clean workspace layout and good internal docs, offset by verbatim asset duplication, dual family APIs, and unlinted JS/MJS code |
| Scalability | 5.5 / 10 | CF DOs scale per user/device except singletons & unbounded `reminder-devices`; VPS `max: 8` pool, 5s timer, and 12-device cap limit concurrency |
| Frontend Quality | 6.5 / 10 | Strong offline UX and visual parity coverage, but missing Error Boundaries, broken `/admin/` media & legacy setup on v2, conflict-diff bug, and print trap |
| Cloudflare Backend Quality | 7.0 / 10 | Mature incumbent with strong compat tests, but blocked for migration by `C-01`, `H-11`, `H-12` and exposed by `H-01`, `H-02`, `H-10`, `H-14`, `H-15` |
| VPS Backend Quality | 5.5 / 10 | Clean Cloudflare-independent foundation, but pre-production due to `C-02`, `C-03`, `H-03`–`H-09`, `H-13`, `H-16` |
| Migration Readiness | 3.5 / 10 | Good rehearsal tooling, but live production cutover is blocked by `C-01`, `C-04`, `H-11`, `H-12`, and `H-13` |
| **Overall Production Readiness** | **NOT READY** | **Cloudflare incumbent** requires targeted patches (`C-01`, `H-01`, `H-02`, `H-10`, `H-14`, `H-15`). **VPS deployment & CF→VPS cutover are NOT READY.** |

---

## Local Verification Executed & Limitations

The following read-only checks were actually executed during this audit (20 December 2026) with no source files modified:

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm typecheck` | **PASS** (exit 0) | TypeScript project check (`tsc --noEmit`) |
| `pnpm lint` | **PASS** (exit 0) | Lints `*.config.ts`, `apps/**/*.{ts,tsx}`, `packages/**/*.ts`, `tests/**/*.{ts,tsx}` only (see `H-20`) |
| `pnpm test` | **PASS with skips** | 11 passed / 6 skipped files (24 passed / 9 skipped tests); DB-backed suites skipped because `MEDORA_TEST_DATABASE_URL` was unset |
| `pnpm --filter @medora/compat-worker run typecheck` | **PASS** (exit 0) | Checks 8 files per `jsconfig.json` (see `H-20`) |
| `pnpm --filter @medora/compat-worker run test:care` | **PASS** (13/13) | Care scheduling, stock, timezone, backups, privacy rules |
| `pnpm --filter @medora/compat-worker run test:alarms` | **PASS** (exit 0) | Synthetic encrypted Web Push alarm checks for 7 categories |

### Explicitly Unverified Scope
- **No database mutations or live PostgreSQL tests** were executed (`tests/security/*`, `tests/integration/{api,identity,release-notifications}.test.ts`, `tests/migration/archive.test.ts` were skipped).
- **No Playwright E2E / browser / visual-parity runs** were re-executed during this audit.
- **No hosted Cloudflare bindings** (production Durable Objects, Workers Free/Paid CPU limits, hosted Hyperdrive custom GUC `-c medora.source_fenced=true`, production R2) were accessed or tested.
- **No external providers** (Resend, Apple/Google/Mozilla Web Push servers, real iOS Home Screen PWA / Android devices) were tested.
- **No production data snapshots** were inspected.

For full directory and flow coverage details, see [COVERAGE_CHECKLIST.md](COVERAGE_CHECKLIST.md).
