# Medora Reports & Clinical Insights Redesign Plan

> **Branch:** `fix/audit-remediation`  
> **Scope:** Redesign the **گزارش (Insights / Reports)** tab from a cluttered list of repetitive cards into a cohesive, calm, Apple-Health-grade personal & clinical health summary — usable both by the individual and by doctors/caregivers (including via **Care Groups** and clean **Print / PDF**).

---

## Core Product Decisions

1. **Tab Order & Default View (`Insights.tsx`)**
   - **Tab 1 (Default):** `گزارش‌ها` (`reports`) — users tapping **گزارش** in the bottom dock land directly on their Reports, not a monthly calendar.
   - **Tab 2:** `تقویم` (`calendar`) — preserved in full for month-by-month date lookup and past/future agenda browsing.

2. **Single-Metric Charts vs. Combined Insights**
   - **Deep single-metric charts** belong inside each module's own screen (`دارو`, `آب`, `خواب`, `سلامتی`, `چرخه`).
   - **The Reports tab** focuses on:
     1. **Flexible Date Range Bar** (`۷ روز` · `۳۰ روز` · `۳ ماه` · `سال` · `بازه دلخواه از تاریخ تا تاریخ`) + **گزارش پزشک (Print / PDF)** button.
     2. **Unified Executive Overview (`ReportsOverview`)** — replaces 7 repetitive bloated cards with one cohesive summary + compact, scannable Bento tiles for all active modules (tapping any tile jumps directly into that module's screen; empty modules collapse quietly at the bottom).
     3. **Synchronized Multi-Track Overlay Timeline (`MultiTrackTimeline`)** — lets the user or doctor toggle any combination of tracks (**دارو، خواب، چرخه، سلامتی، آب، روتین**) and inspect them stacked on the **exact same horizontal date axis** to spot real correlations (e.g., cycle days vs. sleep drop vs. missed doses or BP changes).
     4. **Care Groups Permission Compliance** — every metric and track strictly respects `FamilyView.has(scope)` (`doses`, `routines`, `visits`, `water`, `sleep`, `cycle`, `health`).
     5. **Print-Friendly Doctor Report (`@media print`)** — clean white-paper layout hiding dock, header buttons, tab controls, and empty modules, presenting the selected date range cleanly for print/PDF.

---

## Hard Technical & Design Constraints

- **Design Language:** Match Medora's signature glassy `160deg` soft tinted cards (`--program-fill`, `--program-ink`, `--glass-glint`, `--glass-rim`, `--glass-shadow`), 3D icons (`PlanArtwork` / `sleep.webp`), tabular numerals, full **Light Mode & Dark Mode** (both `[data-theme="dark"]` and `@media (prefers-color-scheme: dark)`), and **RTL (Persian) + LTR (English)** parity.
- **Zero Persian Hamzas:** Never use `\u0654` (`ٔ`) in `messages-fa.js` (write plain `ه`, e.g. `بازه`, `خلاصه`, `منطقه`).
- **Exact i18n Parity:** Every new `ui.*` key MUST be added to **both** `apps/web/product-assets/public/medication/shared/i18n/messages-fa.js` and `messages-en.js` with matching placeholders.
- **Test & Selector Compatibility:** Preserve existing stable DOM IDs and hooks used by Playwright tests where applicable (`#insights-header`, `#reports-panel`, `#calendar-panel`, `[data-insight="reports"]`, `[data-insight="calendar"]`, `#report-range`, `[data-report-range="week"|"month"|"year"]`, `#report-dates`, `#report-water-value`, `#report-chart`, `.report-chart-controls`, `#report-dose-breakdown`, `#report-routine-breakdown`, `#report-visit-breakdown`, `#report-sleep-card`, `#report-cycle-card`, etc.) and update any test whose assumption changed intentionally (e.g., default tab is now `reports`).
- **No Commits/Pushes by Subagents:** Leave final verification and commit/deploy control to the coordinator & user.

---

## Task Breakdown (Assigned to Gemini Helium Agents)

### Task 1 — Period Controls, Custom Date Range, Default Tab & Unified Overview (`ReportsOverview.tsx` + `Insights.tsx` + i18n)
- **Owner:** Helium Agent 1 (`Reports Overview & Range Architect`)
- **Files owned (exclusive):**
  - `apps/web/src/product/insights/Insights.tsx`
  - `apps/web/src/product/insights/ReportsOverview.tsx` *(new)*
  - `apps/web/product-assets/public/medication/shared/i18n/messages-fa.js`
  - `apps/web/product-assets/public/medication/shared/i18n/messages-en.js`
- **Detailed requirements:**
  1. In `Insights.tsx`:
     - Make `reports` the first option in `InsightTabs` and default `section = "reports"`.
     - Extend period state to support `"week" | "month" | "quarter" | "year" | "custom"`, plus `customStart` and `customEnd` day numbers (defaulting to last 30 days when switching to `"custom"`).
     - Compute `first` and `last` accurately for all 5 modes (`week`, `month`, `quarter` = last 90 days, `year`, `custom` clamped to `first <= last`), passing `customStart`, `customEnd`, and `onCustomRangeChange(start, end)` down to `<Reports />` (keep existing `<Reports />` props backwards-compatible until Task 3 wires them).
  2. Create `ReportsOverview.tsx`:
     - Exports `ReportsOverview` component accepting the already-computed metrics for the selected `[first, last]` range (`doses`, `routines`, `visits`, `water`, `sleep`, `health`, `cycle`, `view`, `dates`, `first`, `last`).
     - Renders:
       - A refined **Executive Summary Header** with a clean circular SVG progress ring for overall adherence (doses + routines, falling back to water goal attainment) + crisp period summary text.
       - A **2-column Bento grid** of sleek, scannable module tiles for all permitted modules with data (each tile shows: 3D icon, module title, **1 hero value**, concise 1-line subtitle/status, optional slim progress bar, and full-card click button `data-destination="..."` to jump into that module's screen).
       - A quiet, compact **Empty Modules strip** (`data-empty="true"`) at the bottom for permitted modules that have zero entries in the selected range, so they never bloat the page.
  3. Add all needed `ui.*` keys to both `messages-fa.js` and `messages-en.js` (exact parity, zero Persian hamzas):
     - `ui.report-overview`, `ui.report-adherence`, `ui.doctor-report-print`, `ui.report-quarter`, `ui.report-custom-range`, `ui.report-from-date`, `ui.report-to-date`, `ui.report-compare-title`, `ui.report-compare-subtitle`, `ui.report-compare-empty`, `ui.report-no-data-modules`, `ui.report-track-medicine`, `ui.report-track-sleep`, `ui.report-track-cycle`, `ui.report-track-health`, `ui.report-track-water`, `ui.report-track-routine`.

---

### Task 2 — Synchronized Multi-Track Overlay Timeline (`MultiTrackTimeline.tsx`)
- **Owner:** Helium Agent 2 (`Multi-Track Timeline Builder`)
- **Files owned (exclusive):**
  - `apps/web/src/product/insights/MultiTrackTimeline.tsx` *(new)*
- **Detailed requirements:**
  1. Build a self-contained, zero-dependency, accessible React + SVG/CSS component `MultiTrackTimeline` that receives `{ first, last, state, view, index, dates }`.
  2. **Permission-aware Track List** (respecting `view?.has(...)` and enabled flags `sleepIsEnabled`, `cycleIsEnabled`, `healthIsEnabled`):
     - **Medicine (`doses`)**: per-day adherence status (all taken / partial / missed / none scheduled).
     - **Sleep (`sleep`)**: per-day total sleep duration bar (scaled against 8–10h).
     - **Cycle (`cycle`)**: period days highlighted by flow (`light` / `medium` / `heavy`) + logged symptom indicator dot.
     - **Health (`health`)**: latest daily vitals points (weight / BP / glucose / temp) plotted as clean markers/sparkline along the same days.
     - **Water (`water`)**: per-day intake ratio vs `waterGoal`.
     - **Routines (`routines`)**: per-day completion ratio.
  3. **Interactive Track Toggle Chips:**
     - Users/doctors can toggle any subset of available tracks on/off (`aria-pressed`), defaulting to up to 3 active tracks that actually have data in `[first, last]`.
  4. **Shared Synchronized Date Axis & Day Inspector:**
     - All enabled tracks render on the **exact same column grid / horizontal timeline** (bucketing cleanly by day up to ~35 days, or by week/compressed columns when the range is > 35 days so mobile and desktop stay crisp and never overflow horizontally!).
     - Clicking/tapping or focusing any date column highlights that vertical column across **all** tracks simultaneously and displays a concise **Day Summary Strip** directly underneath showing the exact values for every active track on that date (e.g., *"۱۵ آذر — دارو: ۲ از ۲ · خواب: ۷ ساعت و ۲۰ دقیقه · آب: ۱٬۷۵۰ میلی‌لیتر · چرخه: روز ۲ (متوسط)"*).
  5. **Graceful Empty State:** If no track has data in `[first, last]`, render a calm, compact empty hint.

---

### Task 3 — Integration, Cohesive Design System (`reports.css`), Doctor Print View & Verification
- **Owner:** Helium Agent 3 (`Reports Design System & Verification Engineer`)
- **Runs after:** Task 1 & Task 2 complete.
- **Files owned:**
  - `apps/web/src/product/insights/Reports.tsx`
  - `apps/web/product-assets/ui/styles/reports.css`
  - `apps/web/product-assets/ui/styles/responsive.css`
  - `tests/browser/frontend.spec.mjs` & `tests/browser/react-product.spec.mjs` (only if needed for new default tab / layout)
- **Detailed requirements:**
  1. Integrate the new period/custom-range bar (with `هفته / ماه / ۳ ماه / سال / دلخواه` + native/localized date pickers when `custom` is active + `گزارش پزشک` print button), `<ReportsOverview />`, `<MultiTrackTimeline />`, and a clean collapsible/secondary water trend section (keeping all existing test IDs intact so zero regressions occur).
  2. Author a genuinely polished, calm, cohesive `reports.css` (Light + Dark mode, RTL + LTR, 320px mobile to 1440px desktop):
     - Glassy `160deg` cards matching Medora's Today aesthetic.
     - Crisp typography, generous breathing room, refined Bento proportions, zero overlapping art/text.
     - Crisp `@media print` Doctor Visit Report layout (clean white paper, high-contrast ink, hides dock/tabs/buttons/empty tiles, displays period range, overview, active tracks, and medications/vitals cleanly).
  3. Run full verification:
     - `pnpm typecheck`
     - `pnpm lint` (0 warnings)
     - `pnpm --filter @medora/web build`
     - Relevant Playwright browser tests (`react-product.spec.mjs`, `frontend.spec.mjs` insights/calendar tests, `screen-matrix.spec.mjs`).
