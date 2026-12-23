# Feature Backlog

Planned product features to build incrementally after the audit/cleanup phase, ordered from smallest/lowest-risk (zero server load) to larger additions.

> Release gates remain tracked separately in [ROADMAP.md](ROADMAP.md). Deployment status stays **NOT READY** while any release gate is open.

| # | Status | Feature | Server Load | Notes |
| --- | --- | --- | --- | --- |
| 1 | Done | **Add appointment to phone calendar (`.ics` + `VALARM`)** | None | Export `.ics` directly on-device from each appointment card with `VALARM` reminders (e.g., 1 day before and 1 hour before), supported natively on both iOS (Apple Calendar) and Android (Google Calendar). Browsers/PWAs cannot set native OS Clock Alarms directly. |
| 2 | Done | **Medicine timing / interaction note on cards** | None | Clear user-authored note (e.g., "۲ ساعت بعد از غذا" / "همراه با این دارو مصرف نشود") displayed prominently on medication cards. |
| 3 | Done | **Gentle daily streak / short insight on Today** | None | Calm, non-pressuring one-line note on the Today screen (e.g., consecutive days with all due medications logged on time). |
| 4 | Pending | **Batch action for due morning medications** | None | One-tap action (with confirmation) to mark multiple medications scheduled for the same period (e.g., morning) as taken together. |
| 5 | Pending | **Global in-app search** | None | Simple client-side search across medications, appointments, routines, and past notes. |
| 6 | Pending | **Printable full-care doctor report (PDF / print)** | None | Clean visit summary covering active medications, adherence rate, average sleep & water intake, and user-selected notes (extending the existing cycle visit report approach). |
| 7 | Pending | **Bedtime wind-down reminder (30 min before)** | Low (push only if enabled) | Optional gentle reminder 30 minutes before the user's usual bedtime, wired into the existing sleep reminder schedule. |
| 8 | Done | **Optional basic health measurements** | None (local-first) | Optional logs for weight, height/BMI, blood pressure, blood glucose, temperature, blood group, allergies, and conditions with teal accent, Settings toggle, 3D icons, calendar-based period charts, and Insights summary card. |

## Modularity, Clean Code & SOLID Refactor Backlog

Incremental refactoring tasks discovered during the architecture audit, ordered from lowest-risk/highest-leverage to larger structural splits. Every task should keep existing behavior unchanged and pass `pnpm --filter @medora/web build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:compat`, and `pnpm test:product --project=chromium`.

| ID | Status | Priority | Task | Scope / Files | Notes |
| --- | --- | --- | --- | --- | --- |
| M1 | Done | High | **Decouple shared banner button & glass surface CSS tokens** | `apps/web/product-assets/ui/styles/shared-controls.css`, `interaction.css`, `theme.css`, `health.css`, `apps/web/product-assets/public/medication/styles/routines.css` | Moved `.plan-panel-add` layout and glass finish out of ancestor-coupled `.plan-panel-banner .plan-panel-add` into standalone rules in `shared-controls.css` / `interaction.css`, removed the copy from `health.css`, and added shared `--glass-card-blur`, `--glass-card-fill`, and `--glass-card-fill-strong` tokens in `theme.css`. |
| M2 | Done | High | **Extract shared chart & calendar-range helpers** | `apps/web/src/product/shared/chart.ts`, `apps/web/src/product/shared/dateRange.ts`, `tests/domain/chart-helpers.test.ts` | Deduplicated `smoothPath` and `timeMinutes` across `HealthScreen.tsx` and `SleepCharts.tsx`, extracted `weekStart` and `monthBounds` into `dateRange.ts`, and added 5 unit tests in `tests/domain/chart-helpers.test.ts`. |
| M3 | Done | High | **Split `HealthScreen.tsx` by responsibility** | `apps/web/src/product/health/HealthScreen.tsx`, `format.ts`, `BmiGauge.tsx`, `HealthChart.tsx` | Reduced `HealthScreen.tsx` from 813 lines to ~485 lines by extracting `format.ts`, `BmiGauge.tsx`, and `HealthChart.tsx`. Splitting `health.css` into smaller partials can follow if it keeps growing. |
| M4 | Pending | Medium | **Remove leftover `matte-3d` assets from `compat-worker`** | `apps/compat-worker/public/design/matte-3d`, `apps/compat-worker/public/medication/design/three-dimensional.js` | Audit found `apps/compat-worker/public/medication/design/three-dimensional.js:13` still references `/design/matte-3d/`. Align that runtime file together with **M5** before deleting the directory. |
| M5 | Pending | High | **Eliminate manual duplication between `apps/web/product-assets/public/` and `apps/compat-worker/public/`** | `messages-{fa,en}.js` (~1116–1196 lines each), `base.css` (~545–597 lines), `routines.css` (233 lines), `admin.js` (502 lines), `service.js` (580 lines), `optical-glass/*.webp`, `icon-{192,512}.png` | Establish one Single Source of Truth for shared i18n messages, base styles, service worker, admin assets, and artwork. Sync or generate the `compat-worker` copy in the build pipeline (or import from a shared workspace package) and add a CI/test check so the two trees cannot drift silently (`health.js` and `health-*.webp` are already missing in `compat-worker`). |
| M6 | Pending | Medium | **Normalize feature folder structure in `apps/web/src/product/`** | `SleepCharts.tsx`, `Today.tsx`, `CycleOverview.tsx`, `AccountDialog.tsx`, `navigation.ts`, `product.ts` | Move loose feature files into consistent feature directories (`sleep/`, `today/`, `cycle/`, `account/`) matching `health/`, `medication/`, `appointments/`, `routines/`, `family/`, and `settings/`. Keep public exports/imports clean and avoid unnecessary wrapper files. |
| M7 | Pending | Medium | **Incrementally split remaining oversized UI modules (SRP)** | `FamilyDialog.tsx` (967), `MedicineEditor.tsx` (685), `Medication.tsx` (685), `FamilyViews.tsx` (664), `Today.tsx` (646), `CycleDaily.tsx` (596), `Reports.tsx` (591), `RoutineEditor.tsx` (576), `SettingsDialog.tsx` (571), `Preferences.tsx` (550), `MedicineSchedule.tsx` (533), `VisitEditor.tsx` (528), `Appointments.tsx` (502), `AccountDialog.tsx` (497) | Tackle one module per PR/commit, splitting by genuine job (state/controller hooks, form sections, list/card views, summary widgets) rather than arbitrary line count. Prioritize `FamilyDialog.tsx`, `MedicineEditor.tsx`/`Medication.tsx`, `Today.tsx`, and `Reports.tsx` first. |

### Suggested Execution Order
1. **M1** (lowest risk, fixes root cause of the Health glass button bug)
2. **M2** (small, pure helpers with unit tests)
3. **M3** (clean up Health while context is fresh)
4. **M4** (quick dead-asset cleanup)
5. **M5** (requires careful check of `compat-worker` deploy/test assumptions)
6. **M6** (folder consistency once imports are tidy)
7. **M7** (one large screen per focused step)
