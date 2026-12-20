# Audit Coverage Checklist

Records exactly what was inspected, what was locally executed, and what remains unverified as of **20 December 2026**. Items marked **Unverified** were not tested or could not be exercised in a read-only local environment.

---

## 1. Directories & Modules Inspected (Static Code Inspection)

### Cloudflare Backend & Shared Server Code
- [x] `apps/compat-worker/src/worker.mjs` (routing, maintenance/fence gates, cron, `PushPilot` DO)
- [x] `apps/compat-worker/src/accounts/` (`auth-crypto.mjs`, `credentials.mjs`, `email-auth.mjs`, `keys.mjs`, `schema.mjs`)
- [x] `apps/compat-worker/src/family/` (`archive.mjs`, `routes.mjs`)
- [x] `apps/compat-worker/src/http/write-fence.mjs`
- [x] `apps/compat-worker/src/operations/` (`audit.mjs`, `backup-parts-format.mjs`, `backup-parts.mjs`, `backup-validation.mjs`, `migration.mjs`, `routes.mjs`)
- [x] `apps/compat-worker/src/promotions/routes.mjs`
- [x] `apps/compat-worker/src/reminders/medication-reminders.mjs`
- [x] `apps/compat-worker/src/sync/routes.mjs`
- [x] `packages/server-shared/src/**` (accounts, family, http/validation, operations/export, promotions, reminders)
- [x] `wrangler.production.jsonc`, `wrangler.staging.jsonc`, `apps/compat-worker/wrangler.jsonc`, `infrastructure/cloudflare/*`

### VPS / Portable Backend & Database Schema
- [x] `apps/api/src/` (`app.ts`, `runtime.ts`, `adapters/{node,worker,writer-settings}.ts`, `auth.ts`, `legacy-session.ts`, `password.ts`, `identity.ts`, `identity-routes.ts`, `care.ts`, `care-routes.ts`, `family.ts`, `family-routes.ts`, `household.ts`, `household-access.ts`, `household-routes.ts`, `backups.ts`, `objects.ts`, `operations.ts`, `operations-routes.ts`, `promotions.ts`, `promotion-storage.ts`, `reminders.ts`, `reminder-storage.ts`, `release-notifications.ts`, `account-deletion.ts`, `admin-accounts.ts`, `admin-export.ts`, `mail.ts`, `repository.ts`, `settings.ts`, `openapi.ts`)
- [x] `migrations/server/001_care.sql` through `020_infrastructure_handoff.sql`
- [x] `packages/contracts/src/index.ts`

### Frontend & Standalone Browser Tools
- [x] `apps/web/src/product/**` (`accountTransport.ts`, `bootstrap.ts`, `startup.ts`, `product.ts`, `routes.ts`, `navigation.ts`, `careMutation.ts`, `renderer.ts`, `AccountDialog.tsx`, `AccountSync.tsx`, `SyncConflicts.tsx`, `Promotions.tsx`, `Today.tsx`, `cycle/CycleTools.tsx`, `insights/{Insights,Reports,Calendar}.tsx`, `medication/*`, `settings/SettingsDialog.tsx`, `backups/*`, `family/*`)
- [x] `apps/web/src/journal/**` (`App.tsx`, `services/*`, `storage/*`)
- [x] `apps/web/tools/admin/` (`admin.js`, `operations.js`, `preview.js`, `index.html`) & `apps/web/tools/pilot.js`
- [x] `apps/web/product-assets/public/` (`_headers`, `sw.js`, `style.css`, `medication/features/promotions/*`, `medication/features/sync/private-care.js`, `medication/shared/i18n/locale.js`, `medication/shared/storage.js`)
- [x] `apps/web/product-assets/ui/styles/cycle.css`, `apps/web/static.headers`, `apps/web/sw.template.js`, `apps/web/vite.config.ts`, `apps/web/scripts/product.mjs`
- [x] `packages/web-build/compile.mjs`, `packages/web-build/product-ownership.mjs`, `packages/domain/src/crypto/backup.js`, `packages/domain/src/browser/{family,reminder-schedule}.js`
- [ ] Exhaustive line-by-line review of all static artwork/translation asset files (`.webp`, `.png`, `.woff2`, generated `apps/compat-worker/public/medication/bundles/*`) — only asset sizes, duplication, and encoding bloat were checked.

### Infrastructure, CI/CD, Migration, Tests & Documentation
- [x] `compose.yaml`, `infrastructure/docker/Dockerfile`, `infrastructure/docker/Caddyfile`, `.env.example`
- [x] `.github/workflows/{deploy-web,rebuild,web}.yml`
- [x] `scripts/migration/**` (`apply.mjs`, `backup-recovery.mjs`, `migrate-care.mjs`, `migrate-care-v1.mjs`, `object-archive.mjs`, `objects.mjs`, `postgres-handoff.mjs`, `project.mjs`, `writer-transition.mjs`, and related helpers)
- [x] `scripts/verification/{restore-compose.sh,visual-parity.mjs,artifacts.mjs,runtime.mjs}`
- [x] Test configuration & coverage audit: `vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `tsconfig.json`, `apps/compat-worker/jsconfig.json`, `tests/{domain,component,integration,security,migration,compatibility,browser,e2e,product}/`
- [x] `README.md`, `CHANGELOG.md`, `docs/{ARCHITECTURE,AUDIT,CLOUDFLARE_DEPLOYMENT,DEPLOYMENT,FEATURE_PARITY,FRONTEND_PORT,SECURITY,VPS_DEPLOYMENT}.md`
- [ ] `docs/design/*`, `docs/DATA_INVENTORY.md`, `docs/DATA_PRESERVATION.md`, `docs/MIGRATION.md`, `docs/OPERATIONS.md`, `docs/PERFORMANCE.md`, `docs/REBUILD_VERIFICATION.md`, `docs/REPOSITORY.md`, `docs/ROADMAP.md`, `docs/ROLLBACK.md`, `docs/STAGING-VALIDATION.md` — referenced for context only, not exhaustively line-audited.

---

## 2. Key Execution Flows Traced End-to-End

- [x] Dual-backend writer negotiation (`accountTransport.ts` → `/api/v2/product-writer` vs `/api/auth/session`)
- [x] Auth: registration, email confirmation, password reset, login, logout, session cookies, and legacy session continuity
- [x] Admin account listing, session revocation, and deletion (including CF async race vs PG ACID erase + `backup_cleanup`)
- [x] Care sync (ETag, delta/snapshot, `X-Medora-Owner`, `InvalidCare`, `private-care.js`)
- [x] Household/family invitations, group deletion, directional grants, and delegated care recording (`cycleLocalOnly`)
- [x] Backup reservation, S3 upload/verification, quota accounting, and deletion cleanup
- [x] Reminder enrollment, care-revision linking, scheduled push dispatch (CF DO alarms vs VPS 5s poll)
- [x] Promotions & media serving, event counting, admin previews, and URL rendering
- [x] Maintenance mode (`MEDORA_MAINTENANCE`) and write-fencing (`MEDORA_LEGACY_WRITES_FENCED`, `lock_writer()`)
- [x] Migration export/validation (`backup-parts.mjs`, `backup-validation.mjs`, `migration.mjs`) and PostgreSQL handoff (`postgres-handoff.mjs`)
- [x] Static security headers & Service Worker caching across Cloudflare, Caddy, Hono, and `compat-worker`

---

## 3. Verification Executed Locally vs. Unverified

### Executed (Read-Only, 20 December 2026)
- [x] `pnpm typecheck` — **PASS**
- [x] `pnpm lint` — **PASS** (TS/TSX scope only)
- [x] `pnpm test` — **PASS** (11 files / 24 tests passed; **6 files / 9 tests skipped** due to unset `MEDORA_TEST_DATABASE_URL`)
- [x] `pnpm --filter @medora/compat-worker run typecheck` — **PASS** (8-file `jsconfig.json` scope)
- [x] `pnpm --filter @medora/compat-worker run test:care` — **PASS** (13/13)
- [x] `pnpm --filter @medora/compat-worker run test:alarms` — **PASS**
- [x] `git status --short` — confirmed no application source/config files modified

### Unverified (Not Executed in This Audit)
- [ ] PostgreSQL-dependent Vitest suites (`tests/security/{access,family}.test.ts`, `tests/integration/{api,identity,release-notifications}.test.ts`, `tests/migration/archive.test.ts`)
- [ ] `pnpm test:compat` full Node test suite (`tests/compatibility/*.test.mjs`)
- [ ] `pnpm test:e2e`, `pnpm test:product`, `pnpm test:incumbent` (Playwright Chromium + WebKit)
- [ ] `scripts/verification/rehearse.mjs`, `postgres-handoff.mjs`, `source-reconciliation.mjs`, `restore-compose.sh`, `visual-parity.mjs`, `frontend-independence.mjs`, `safari-insights.mjs`
- [ ] Hosted Cloudflare production/staging Workers, Durable Objects, Hyperdrive (`-c medora.source_fenced=true` GUC support & CPU/query limits), R2, and PBKDF2 100k ceiling
- [ ] Live VPS Docker Compose deployment, TLS/HTTPS termination, and least-privilege DB/S3 role enforcement
- [ ] Real email delivery (Resend) and real Web Push delivery (iOS Home Screen PWA / Android / Desktop browsers)
- [ ] Reconciliation against a complete authorized production data snapshot
