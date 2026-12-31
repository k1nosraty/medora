import { createElement } from "react";
import { installDayNavigation } from "./dayNavigation";
import { installRoutes, type Screen } from "./routes";
import { paintFeature } from "./renderer";
import { PeriodBar } from "./shared/PeriodBar";
import {
  defaultCalendar,
  listSeparator,
  t,
} from "../../product-assets/public/medication/shared/i18n/locale.js";
import type { installInsights } from "./insights/Insights";
import { applyDisplay } from "../../product-assets/public/medication/styles/display.js";
import type { installSettingsDialog } from "./settings/SettingsDialog";
import type { BackupOperations } from "./backups/backupOperations";
import { installAppointments } from "./appointments/Appointments";
import { installWater } from "./water/waterController";
import { calendarFormat } from "../../product-assets/public/medication/shared/ui/calendar-format.js";
import { isoDay as iso } from "@medora/domain/browser/care-index";
import { cycleIsEnabled } from "@medora/domain/browser/profile";
import { familyPlacementOf } from "@medora/domain/browser/family";
import { sleepIsEnabled } from "@medora/domain/browser/sleep";
import { healthIsEnabled } from "@medora/domain/browser/health";
import { installSleep } from "./sleep/sleepController";
import type { installHealth } from "./health/healthController";
import { healthSummaryText } from "./health/summary";
import { renderCycleToday, renderCycleDaily } from "./cycle/CycleDaily";
import { installCycle } from "./cycle/PeriodEditor";
import { installCycleDayEditor } from "./cycle/DayEditor";
import { refreshArtwork } from "../../product-assets/public/medication/design/three-dimensional.js";

import type { createCareIndex } from "@medora/domain/browser/care-index";
import type { installDeletion } from "./DeleteConfirmation";
import type { RenderDose } from "./medication/Medication";
import type { installRoutines } from "./routines/Routines";
import type { CareState, FamilyView } from "./productState";
import { clearFeature } from "./renderer";
import { renderStory } from "./TodayStory";
import { renderTodayShortcuts } from "./TodayShortcuts";
import { renderQuickDialog } from "./QuickDialog";
import type { EntryKind } from "./entryActions";

function $<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id)! as T;
}

const titles: Record<Screen, string> = {
  today: t("ui.today"),
  medications: t("ui.medicines"),
  appointments: t("ui.visits"),
  routines: t("ui.routines"),
  insights: t("ui.reports-calendar"),
  water: t("ui.water"),
  cycle: t("ui.cycle"),
  sleep: t("ui.sleep"),
  health: t("ui.health"),
};

type Entry = (kind: EntryKind, control?: HTMLElement) => void;
type Index = ReturnType<typeof createCareIndex>;
interface Options {
  getState(): CareState | undefined;
  getFamilyView(): FamilyView | null;
  getPersonalState(): CareState | undefined;
  selectedDay(): number;
  openDate(): void;
  today(): number;
  render(): void;
  mutate(
    change: (state: CareState) => void,
    success: string,
    scheduleChanged?: boolean,
    day?: number,
  ): Promise<boolean>;
  requestDeletion: ReturnType<typeof installDeletion>;
  renderDose: RenderDose;
  disposeDoseCards(list: HTMLElement): void;
  closeMedicationContext(): void;
  backup: BackupOperations;
  renderRoutine: ReturnType<typeof installRoutines>["card"];
  refreshFields(container: HTMLElement): void;
}

export function installNavigation({
  getState,
  getFamilyView,
  getPersonalState,
  selectedDay,
  openDate,
  today,
  render,
  mutate,
  requestDeletion,
  renderDose,
  disposeDoseCards,
  closeMedicationContext,
  backup,
  renderRoutine,
  refreshFields,
}: Options) {
  let screen: Screen = "today";
  let calendar: string = defaultCalendar;
  let dates = calendarFormat(calendar);
  const actionDay = () =>
    screen === "insights" ? insights.actionDay() : selectedDay();

  const formatDay = (day: number, includeWeekday?: boolean) =>
    dates.formatDay(day, includeWeekday);
  const monthStart = (day: number) => dates.monthStart(day);

  const days = installDayNavigation({
    root: $("app"),
    getDates: () => dates,
    render,
    selectedDay,
    today,
    openDate,
    onDayChange(destination) {
      if (destination === "appointments") setVisitFilter("day");
    },
  });
  let settingsLoader: Promise<ReturnType<typeof installSettingsDialog>> | undefined;
  let settingsOpen: ReturnType<typeof installSettingsDialog> | undefined;
  type SettingsSection = Parameters<ReturnType<typeof installSettingsDialog>>[1];
  const settings = (focusNotifications = false, section?: SettingsSection) => {
    if (settingsOpen) {
      settingsOpen(focusNotifications, section);
      return;
    }
    settingsLoader ??= import("./settings/SettingsDialog")
      .then(({ installSettingsDialog }) => {
        settingsOpen = installSettingsDialog({
          backup,
          getState: getPersonalState,
          mutate,
          refreshFields,
        });
        return settingsOpen;
      })
      .catch((error: unknown) => {
        settingsLoader = undefined;
        throw error;
      });
    void settingsLoader.then((open) => open(focusNotifications, section));
  };
  const water = installWater({
    selectedDay,
    today,
    actionDay,
    getFamilyView,
    mutate,
    refreshFields,
    openDate,
    formatDay,
    formatShortDate: (day) => dates.shortDate(day),
  });
  const appointments = installAppointments({
    getState,
    getFamilyView,
    today,
    selectedDate: () => {
      if (
        screen === "insights" ||
        ((screen === "today" || screen === "appointments") &&
          selectedDay() !== today()) ||
        (screen === "appointments" && appointments.isDayFiltered())
      )
        return actionDay();
    },
    render,
    mutate,
    requestDeletion,
    refreshFields,
    formatDay,
    formatDayNumber: (day: number) => dates.dayNumber(day),
    formatShortMonth: (day: number) => dates.shortMonth(day),
  });
  let insightsInstance: ReturnType<typeof installInsights> | undefined;
  let insightsLoader: Promise<ReturnType<typeof installInsights>> | undefined;
  function loadInsights() {
    if (insightsInstance) return Promise.resolve(insightsInstance);
    insightsLoader ??= import("./insights/Insights")
      .then(({ installInsights }) => {
        insightsInstance = installInsights({
          root: document.querySelector<HTMLElement>('[data-screen="insights"]')!,
          today,
          getFamilyView,
          getDates: () => dates,
          refreshFields,
          render,
          renderDose,
          renderRoutine,
          visitCard: appointments.visitCard,
          openWaterHistory: () => show("water"),
          openWater: () => entry?.("water"),
          openSleep: (day: number) => sleep.open(undefined, undefined, day),
          openSleepHistory: (day: number) => {
            show("sleep");
            sleep.focusDay(day);
          },
          cycleOpenDay: (day: number) => cycleDaily.open(day),
          openCycleHistory: showCycleHistory,
        });
        $("reports-panel")?.addEventListener("click", (event) => {
          if (
            !(event.target instanceof Element) ||
            !event.target.closest("#report-sleep-card .report-card-open")
          )
            return;
          queueMicrotask(() => {
            if (screen === "sleep") sleep.focusDay(undefined);
          });
        });
        return insightsInstance;
      })
      .catch((error: unknown) => {
        insightsLoader = undefined;
        throw error;
      });
    return insightsLoader;
  }
  const insights = {
    actionDay: () => (insightsInstance ? insightsInstance.actionDay() : selectedDay()),
    stop: () => insightsInstance?.stop(),
    reset: () => insightsInstance?.reset(),
    openCalendar: (day: number) => {
      if (insightsInstance) {
        insightsInstance.openCalendar(day);
        return;
      }
      void loadInsights().then((inst) => {
        inst.openCalendar(day);
        if (screen === "insights") render();
      });
    },
    paint: (state: CareState, index: Index) => {
      if (insightsInstance) {
        insightsInstance.paint(state, index);
        return;
      }
      void loadInsights().then(() => {
        if (screen === "insights") render();
      });
    },
  };
  const cycle = installCycle({
    getState,
    getFamilyView,
    getDates: () => dates,
    mutate,
    today,
    requestDeletion,
    refreshFields,
    openCalendar(day: number) {
      insights.openCalendar(day);
      show("insights");
    },
    add: () => entry?.("cycle"),
    logDay: (day?: number) => cycleDaily.open(day ?? Math.min(actionDay(), today())),
  });
  const sleep = installSleep({
    getState,
    getFamilyView,
    getDates: () => dates,
    mutate,
    today,
    actionDay,
    requestDeletion,
    refreshFields,
    render,
  });
  let healthInstance: ReturnType<typeof installHealth> | undefined;
  let healthLoader: Promise<ReturnType<typeof installHealth>> | undefined;
  function loadHealth() {
    if (healthInstance) return Promise.resolve(healthInstance);
    healthLoader ??= import("./health/healthController")
      .then(({ installHealth }) => {
        healthInstance = installHealth({
          today,
          getDates: () => dates,
          mutate,
          requestDeletion,
          formatDay,
          refreshFields,
          openHealthSettings: () => settings(false, "health-settings"),
        });
        return healthInstance;
      })
      .catch((error: unknown) => {
        healthLoader = undefined;
        throw error;
      });
    return healthLoader;
  }
  const health = {
    summaryText: healthSummaryText,
    renderPanel: (state: CareState) => {
      if (healthInstance) {
        healthInstance.renderPanel(state);
        return;
      }
      void loadHealth().then(() => {
        if (screen === "health") render();
      });
    },
    openEntry: (
      kind: "weight" | "height" | "bp" | "glucose" | "temp" = "weight",
    ) => {
      if (healthInstance) {
        healthInstance.openEntry(
          kind,
          undefined,
          getState()?.personalProfile?.heightCm,
        );
        return;
      }
      void loadHealth().then((inst) => {
        inst.openEntry(kind, undefined, getState()?.personalProfile?.heightCm);
      });
    },
  };
  const canUseCycle = () =>
    !getFamilyView() && Boolean(getState() && cycleIsEnabled(getState()));
  let cycleToolsInstalled = false;
  const openCycleEditor = installCycleDayEditor({
    getState,
    today,
    formatDay,
    refreshFields,
    mutate,
    requestDeletion,
    canOpen: canUseCycle,
  });
  const cycleDaily = {
    open: (day = actionDay()) => openCycleEditor(day),
    close: () => $<HTMLDialogElement>("cycle-day-dialog").close(),
  };
  let entry: Entry | undefined;
  const { show } = installRoutes({
    root: $("app"),
    titles,
    openSettings: settings,
    canOpen: (destination) =>
      (getFamilyView()?.canView(destination) ?? true) &&
      (destination !== "cycle" || cycleIsEnabled(getState())) &&
      (destination !== "sleep" || sleepIsEnabled(getState())) &&
      (destination !== "health" || (!getFamilyView() && healthIsEnabled(getState()))),
    activate(destination, previous, mode) {
      days.activate(destination, mode, actionDay());
      if (previous === "insights" && destination !== previous) insights.stop();
      screen = destination;
      $("today-story").hidden = screen !== "today";
      if (screen !== "today") $("header-date").textContent = "";
      document.querySelector<HTMLElement>(".app-bar .brand-mark")!.hidden =
        !$("screen-back").hidden;
      render();
    },
  });
  function showCycleHistory() {
    if (show("cycle") && !$("cycle-records").hidden) {
      $("cycle-records")?.getAttribute("data-skip");
      $("cycle-history-title")?.focus({ preventScroll: true });
    }
  }

  function renderTodayHeader(
    day: number,
    summary: string,
    note?: string | null,
  ) {
    const view = getFamilyView();
    const title = view
      ? t(day === today() ? "امروزِ {0}" : "برنامهٔ {0}", view.firstName)
      : day === today()
        ? t("ui.today-with-medora")
        : t("ui.schedule-for-this-day");
    const label = formatDay(day, true);
    renderStory(
      $("today-story"),
      iso(day),
      dates.weekday(day) + listSeparator + dates.shortDate(day),
      label,
      title,
      summary,
      note,
    );
    $("header-date").textContent = label;
  }

  function renderScreen(state: CareState, day: number, index: Index) {
    const view = getFamilyView();
    const preferences = getPersonalState() ?? state;
    const familyPlacement = familyPlacementOf(preferences.familyPlacement);
    const familyContext = $("family-context");
    const familyHost =
      view && screen === "insights"
        ? $("insights-header")
        : !view && screen === "today" && familyPlacement === "bottom"
          ? $("today-family-bottom")
          : $("app");
    if (familyContext.parentElement !== familyHost) {
      if (familyHost === $("app")) $("today-story").before(familyContext);
      else familyHost.prepend(familyContext);
    }
    familyContext.hidden =
      !view && (screen !== "today" || familyPlacement === "hidden");
    const preferredCalendar = preferences.calendar ?? defaultCalendar;
    if (calendar !== preferredCalendar) {
      calendar = preferredCalendar;
      dates = calendarFormat(calendar);
    }
    const previousFinish = document.body.dataset.finish;
    applyDisplay(preferences, { finish: "glass" });
    if (previousFinish !== document.body.dataset.finish)
      refreshArtwork(document.body.dataset.finish);
    const cycleEnabled = cycleIsEnabled(state);
    const sleepEnabled = sleepIsEnabled(state) && (!view || view.has("sleep"));
    const healthEnabled = !view && healthIsEnabled(state);
    const cycleShortcut =
      cycleEnabled &&
      (view ? view.canView("cycle") : !state.cycleOptions?.hideToday);
    const sleepCompact = preferences.sleepCardSize === "compact";
    const cycleCompact = preferences.cycleCardSize === "compact";
    document.querySelector<HTMLElement>(
      '.dock [data-destination="insights"]',
    )!.hidden = Boolean(view && !view.canView("insights"));
    for (const [id, kind] of [
      ["add", "medicine"],
      ["visit-add", "visit"],
      ["routine-add", "routine"],
    ] as const) {
      $(id).hidden = Boolean(view && !view.canAdd(kind));
    }
    renderQuickDialog({
      view,
      day: actionDay(),
      today: today(),
      cycle: cycleEnabled,
      sleep: sleepEnabled,
      health: healthEnabled,
      select: (kind, control) => entry?.(kind, control),
    });
    for (const label of document.querySelectorAll<HTMLElement>(
      "[data-family-scope]",
    )) {
      label.hidden = Boolean(
        view && !view.canView(label.dataset.familyScope ?? ""),
      );
    }
    $("plans-title").textContent = t(view ? "ui.medicines" : "ui.my-medicines");
    $("visits-title").textContent = t(view ? "ui.visits" : "ui.my-visits");
    $("routine-banner-title").textContent = t(
      view ? "روتین‌ها" : "روتین‌های من",
    );
    if (!sleepEnabled && screen === "sleep") {
      show("today");
      return;
    }
    if (!healthEnabled && screen === "health") {
      show("today");
      return;
    }
    if (!cycleEnabled) {
      $<HTMLDialogElement>("cycle-dialog").close();
      cycleDaily.close();
      cycle.reset();
      if (screen === "cycle") {
        show("today");
        return;
      }
    }
    days.paint(day);
    const goal = state.waterGoal ?? 2000;
    if (screen === "today" || screen === "water") {
      const total = index.waterTotal(day);
      const progress = Math.min(1, total / goal);
      if (screen === "today") {
        const visits: { visit: { cancelled?: boolean } }[] =
          index.visitsOn(day);
        renderTodayShortcuts({
          state,
          view,
          cycleShortcut,
          cycleEnabled,
          cycleCompact,
          sleepEnabled,
          sleepCompact,
          healthEnabled,
          healthSummary: healthEnabled ? health.summaryText(state) : undefined,
          counts: {
            medications: index.dosesOn(day).length,
            appointments: visits.filter((item) => !item.visit.cancelled).length,
            routines: index.routinesOn(day).length,
          },
          formatDay: dates.formatDay,
          show: (destination) => {
            show(destination);
          },
          openNotifications: () => settings(true),
        });
        sleep.paintToday(state, day, sleepEnabled, sleepCompact, () => {
          if (show("sleep")) sleep.focusDay(day);
        });
        renderCycleToday({
          state,
          day,
          today: today(),
          dates,
          personal: canUseCycle(),
          visible: cycleShortcut,
          compact: cycleCompact,
          mutate,
          open: cycleDaily.open,
          editCycle: cycle.open,
          showHistory: showCycleHistory,
          canUse: canUseCycle,
          getActionDay: actionDay,
          getToday: today,
        });
        water.renderTodayWater(state, day, total, goal, progress, {
          open: (control) => entry?.("water", control),
          logFamily: (control) => entry?.("water", control),
          history: () => {
            show("water");
          },
          openReminderSettings: () => settings(false, "water-settings"),
        });
      } else water.renderWater(day, index, total, goal, progress);
    } else if (screen === "health") {
      health.renderPanel(state);
    } else if (screen === "cycle") {
      if (canUseCycle() && !cycleToolsInstalled) {
        cycleToolsInstalled = true;
        void import("./cycle/CycleTools")
          .then(({ installCycleTools }) => {
            if (!cycleToolsInstalled || !canUseCycle()) return;
            installCycleTools($("cycle-tools-react"), $("cycle-print-view"), {
              getState,
              canUse: canUseCycle,
              today,
              refreshFields,
              mutate,
            });
          })
          .catch(() => {
            cycleToolsInstalled = false;
          });
      }
      renderCycleDaily({
        state,
        today: today(),
        dates,
        personal: canUseCycle(),
        mutate,
        open: cycleDaily.open,
        index,
        openSettings: () => settings(false, "cycle-settings"),
      });
      cycle.render(state);
    } else if (screen === "sleep") sleep.draw(state);
    else if (screen === "appointments") appointments.renderVisits(index, day);
    else if (screen === "insights") insights.paint(state, index);

    if (screen === "medications") {
      const medHead = document.querySelector<HTMLElement>(
        '[data-screen="medications"] .care-section-head',
      );
      if (medHead) {
        const medHost = medHead.querySelector<HTMLElement>(
          '[data-day-host="medications"]',
        );
        const medTitle = document.getElementById("med-day-title");
        if (medHost) medHost.hidden = true;
        if (medTitle) medTitle.hidden = true;
        let barHost = document.getElementById("med-period-bar");
        if (!barHost) {
          barHost = document.createElement("div");
          barHost.id = "med-period-bar";
          medHead.append(barHost);
        }
        const label =
          day === today() ? t("ui.today") : dates.formatDay(day);
        paintFeature(
          barHost,
          createElement(PeriodBar<"day">, {
            label,
            anchorDay: day,
            maxDay: day + 365,
            canGoNext: true,
            isToday: day === today(),
            mode: "day",
            modeOptions: [{ value: "day", label: t("ui.daily-doses") }],
            onShift: (dir) => days.chooseDay(day + dir),
            onOpenDate: openDate,
            onResetToday: () => days.chooseDay(today()),
            onModeChange: () => {},
          }),
        );
      }
    } else if (screen === "appointments") {
      const visitDatesHost = document.getElementById("visit-dates");
      if (visitDatesHost) visitDatesHost.hidden = true;
      paintVisitFilters(
        day === today() ? t("ui.today") : t("ui.this-day"),
      );
    }
  }

  const visitFiltersHost = document.getElementById("visit-filters")!;
  visitFiltersHost.removeAttribute("id");
  visitFiltersHost.className = "program-visit";
  const visitHead = visitFiltersHost.closest<HTMLElement>(".care-section-head");
  if (visitHead) visitHead.className = "visit-period-bar-host program-visit";
  let visitFilter: "day" | "all" | "upcoming" | "past" = "all";
  function paintVisitFilters(dayLabel = t("ui.today")) {
    const day = selectedDay();
    const dateLabel = day === today() ? t("ui.today") : dates.formatDay(day);
    paintFeature(
      visitFiltersHost,
      createElement(PeriodBar<"day" | "all" | "upcoming" | "past">, {
        toggleId: "visit-filters",
        label: dateLabel,
        anchorDay: day,
        maxDay: day + 365,
        canGoNext: true,
        navDisabled: visitFilter !== "day",
        isToday: day === today(),
        mode: visitFilter,
        modeOptions: [
          { value: "day", label: dayLabel, dataAttrs: { "data-visit-filter": "day" } },
          { value: "all", label: t("ui.all"), dataAttrs: { "data-visit-filter": "all" } },
          { value: "upcoming", label: t("ui.upcoming"), dataAttrs: { "data-visit-filter": "upcoming" } },
          { value: "past", label: t("ui.past-and-cancelled"), dataAttrs: { "data-visit-filter": "past" } },
        ],
        onShift: (dir) => {
          setVisitFilter("day");
          days.chooseDay(day + dir);
        },
        onOpenDate: () => {
          setVisitFilter("day");
          openDate();
        },
        onResetToday: () => {
          setVisitFilter("day");
          days.chooseDay(today());
        },
        onModeChange: (next) => {
          setVisitFilter(next);
          render();
        },
      }),
    );
  }
  function setVisitFilter(value: string | undefined) {
    if (value === "day" || value === "all" || value === "upcoming" || value === "past")
      visitFilter = value;
    appointments.setFilter(visitFilter);
    paintVisitFilters(
      selectedDay() === today() ? t("ui.today") : t("ui.this-day"),
    );
  }
  paintVisitFilters();
  function changeContext() {
    clearFeature($("today-timeline-react"));
    clearFeature($("cycle-tracking"));
    clearFeature($("cycle-preparation-react"));
    clearFeature($("cycle-tools-react"));
    cycleToolsInstalled = false;
    days.reset();
    insights.reset();
    cycle.reset();
    cycleDaily.close();
    sleep.reset();
    setVisitFilter("all");
    for (const panel of $("app").querySelectorAll("[data-screen]")) {
      for (const list of panel.querySelectorAll<HTMLElement>(
        "[data-context-list]",
      )) {
        disposeDoseCards(list);
        clearFeature(list);
      }
      for (const search of panel.querySelectorAll<HTMLInputElement>(
        'input[type="search"]',
      ))
        search.value = "";
    }
    closeMedicationContext();
    appointments.close();
    show("today", false, { mode: "replace" });
  }
  return {
    changeContext,
    setEntryAction: (action: Entry) => {
      entry = action;
    },
    openVisit: appointments.openVisit,
    openWater: water.openWater,
    addWater: water.addWater,
    openCycle: cycle.open,
    openCycleDay: cycleDaily.open,
    openSleep: sleep.open,
    openHealth: () => health.openEntry("weight"),
    dayVisits: appointments.dayVisits,
    renderScreen,
    openSettings: settings,
    renderTodayHeader,
    monthStart,
    chooseDay: days.chooseDay,
    show,
    actionDay,
    screen: () => screen,
    formatDay,
    formatMonth: (day: number) => dates.month(day),
    formatYear: (day: number) => dates.year(day),
    yearStart: (day: number) => dates.yearStart(day),
    formatShortMonth: (day: number) => dates.shortMonth(day),
    formatDayNumber: (day: number) => dates.dayNumber(day),
    dateLimit: () => (screen === "water" ? today() : Infinity),
  };
}
