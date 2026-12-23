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
