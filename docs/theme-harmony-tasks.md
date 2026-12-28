# Medora Theme & Design Harmony Tasks

Baseline design reference: **Today screen** (`today`) and the **Glassmorphic Dock** (`#app-dock`, `.dock-pill`, `.dock-lens` in `apps/web/product-assets/ui/styles/shell.css`).

All tasks must preserve both **Light** and **Dark** modes (including `@media (prefers-color-scheme: dark)` and `[data-theme="dark"]`), RTL/LTR support, and accessibility contrast.

---

## Wave 1 (Foundation & Independent Fixes)

### TASK-01 `[P0]` — Glass Pill & Button Design System Foundation
- **Files:**
  - `apps/web/product-assets/ui/styles/theme.css`
  - `apps/web/product-assets/ui/styles/shared-controls.css`
- **Scope:**
  - Define reusable glassmorphic pill/segmented-control tokens and utility classes inspired by `.dock-pill` and `.dock-lens` (`border-radius: 999px`, translucent surface with `backdrop-filter`, top specular inset highlight, soft depth shadow, and floating glass lens for active tab).
  - Standardize Primary / Secondary / Ghost pill button tokens so screens share a unified button language.
  - Add light/dark tokens for Health chart & BMI colors (`--health-ctx-fasting`, `--health-ctx-meal`, `--health-ctx-random`, `--bmi-under`, `--bmi-normal`, `--bmi-over`, `--bmi-obese`) so `TASK-06` can consume them cleanly.

### TASK-07 `[P2]` — Remove Hardcoded Colors in Cycle & Family
- **Files:**
  - `apps/web/product-assets/ui/styles/cycle.css`
  - `apps/web/product-assets/ui/styles/family.css`
- **Scope:**
  - Replace hardcoded `#9c3857`, `#fff`, and `#ffe1e9` in `cycle.css` calendar recorded-day states with theme tokens (`--cycle-ink`, `--cycle-fill`, `color-mix(...)`).
  - Add dark-mode variants for `.family-avatar[data-tint="1"|"2"|"3"]` in `family.css`.

### TASK-08 `[P2]` — Fix Settings Dialog Bleed-Through & Medications Card Alignment
- **Files:**
  - `apps/web/product-assets/ui/styles/settings.css`
  - `apps/web/product-assets/ui/styles/programs.css`
- **Scope:**
  - Ensure `#settings-dialog` (or settings overlay) cleanly covers/masks the underlying screen so the Today screen's "افزودن اولین برنامه" button never bleeds through at the bottom.
  - Align the empty-state card in `medications` ("برنامه دارویی ثبت نشده است.") with the width and horizontal alignment of the cards above and below it.

---

## Wave 2 (Screen-by-Screen Harmony — Depends on TASK-01)

### TASK-02 `[P0]` — Fix Sleep Screen Dark Mode Contrast & Controls
- **Files:**
  - `apps/web/product-assets/ui/styles/sleep.css`
- **Scope:**
  - Remove hardcoded `--action: #81511f` on `.medora .sleep-actions .block-action` and use sleep category tokens so the primary CTA ("الان می‌خوابم") has crisp, accessible contrast in both Light and Dark mode.
  - Unify the `روز | هفته | ماه` period buttons into the glassmorphic pill segmented control style from `TASK-01`.
  - Harmonize the sleep date navigation bar with the standard pill date bar.

### TASK-03 `[P0]` — Unify Tabs & Segmented Controls with Glass Dock Style
- **Files:**
  - `apps/web/product-assets/ui/styles/appointments.css`
  - `apps/web/product-assets/public/medication/styles/routines.css`
  - `apps/web/product-assets/ui/styles/reports.css`
  - `apps/web/product-assets/ui/styles/health.css`
- **Scope:**
  - Update segmented controls / tab bars across `appointments`, `routines`, `insights` (`reports`), and `health` to share the glassmorphic pill track + glass active lens style inspired by `.dock-pill` / `.dock-lens`, tinted with each screen's category accent.

### TASK-04 `[P1]` — Fix Onboarding Dark Mode Logo, Top Gap & Hardcoded Colors
- **Files:**
  - `apps/web/product-assets/ui/styles/onboarding.css`
  - `apps/web/product-assets/public/medication/styles/base.css`
- **Scope:**
  - Ensure `.welcome-top .brand-mark` renders crisp white/light icon in Dark mode (not black on dark navy).
  - Eliminate the thin top-edge background strip peeking above the welcome cover.
  - Replace hardcoded `#ddf1e8` and `#9e6515` in `base.css` with theme tokens.

### TASK-05 `[P1]` — Harmonize Water Screen Progress Bar, Buttons & Header
- **Files:**
  - `apps/web/product-assets/ui/styles/water.css`
  - `apps/web/product-assets/public/medication/styles/base.css`
- **Scope:**
  - Replace hardcoded `#075e8a26` on `.water-progress` with `color-mix(in srgb, var(--water-ink) 18%, transparent)` so it's clearly visible in Dark mode.
  - Harmonize `+۱۵۰ / +۲۵۰ / +۵۰۰` and `مقدار دلخواه` buttons with the unified glass button language (remove harsh top white glare in Dark mode).
  - Align the Water screen header rhythm with the other category screens.

### TASK-06 `[P1]` — Fix Health Screen Hardcoded Colors, History Link & Date Bar
- **Files:**
  - `apps/web/product-assets/ui/styles/health.css`
- **Scope:**
  - Tint the "ثبت مورد" link in the History card with `var(--category-health-ink)` instead of `var(--action)` so it matches the teal Health theme.
  - Replace hardcoded hex colors for glucose/temp charts and BMI gauge with the Light/Dark theme tokens added in `TASK-01`.
  - Harmonize the Health date navigation bar with the standard pill date bar.
