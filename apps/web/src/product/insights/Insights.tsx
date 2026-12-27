import {
  weekIndex,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import type { createCareIndex } from "@medora/domain/browser/care-index";
import type { RenderDose } from "../medication/Medication";
import type { installAppointments } from "../appointments/Appointments";
import type { installRoutines } from "../routines/Routines";
import type { CareState, FamilyView } from "../productState";
import { clearMonthGrid } from "../MonthGrid";
import { Icon } from "../PlanCard";
import { clearFeature, disposeCards, paintFeature } from "../renderer";
import { CalendarShell, paintCalendar } from "./Calendar";
import { lazy, Suspense } from "react";
import { SegmentedControl } from "../shared/SegmentedControl";
import { clearWaterChart } from "../water/WaterChart";
import type { ReportPeriod } from "./ReportsOverview";

export type { ReportPeriod };

const Reports = lazy(async () => ({ default: (await import("./Reports")).Reports }));

type Section = "calendar" | "reports";
interface FeatureCalls {
  renderDose: RenderDose;
  renderRoutine: ReturnType<typeof installRoutines>["card"];
  visitCard: ReturnType<typeof installAppointments>["visitCard"];
  openWater(): void;
  openWaterHistory(): void;
  openSleep(day: number): void;
  openSleepHistory(day: number): void;
  cycleOpenDay(day: number): void;
  openCycleHistory(): void;
}
type Dates = ReturnType<typeof calendarFormat>;
type Index = ReturnType<typeof createCareIndex>;
export interface CalendarInput extends FeatureCalls {
  dates: Dates;
  index: Index;
  state: CareState;
  view: FamilyView | null;
  day: number;
  today: number;
  choose(day: number, focus?: boolean): void;
}
interface Options extends FeatureCalls {
  root: HTMLElement;
  today(): number;
  getFamilyView(): FamilyView | null;
  getDates(): Dates;
  refreshFields?(container: HTMLElement): void;
  render(): void;
}
function InsightTabs({
  section,
  choose,
}: {
  section: Section;
  choose(section: Section): void;
}) {
  return (
    <SegmentedControl
      mode="group"
      className="insights-tabs segmented glass-toolbar"
      ariaLabel={t("ui.calendar-and-reports")}
      value={section}
      onChange={choose}
      options={[
        {
          value: "reports",
          ariaControls: "reports-panel",
          dataAttrs: { "data-insight": "reports" },
          label: (
            <>
              <Icon name="reports" />
              {t("ui.reports-2")}
            </>
          ),
        },
        {
          value: "calendar",
          ariaControls: "calendar-panel",
          dataAttrs: { "data-insight": "calendar" },
          label: (
            <>
              <Icon name="calendar" />
              {t("ui.calendar")}
            </>
          ),
        },
      ]}
    />
  );
}
export function computeReportRange(
  period: ReportPeriod,
  todayDay: number,
  dates: Dates,
  customStart: number | null,
  customEnd: number | null,
): { first: number; last: number } {
  if (period === "custom") {
    const start = customStart ?? todayDay - 29;
    const end = customEnd ?? todayDay;
    return start <= end
      ? { first: start, last: end }
      : { first: end, last: start };
  }
  if (period === "week") {
    return { first: todayDay - weekIndex(todayDay), last: todayDay };
  }
  if (period === "quarter") {
    return { first: todayDay - 89, last: todayDay };
  }
  let first = dates.monthStart(todayDay);
  if (period === "year") {
    while (dates.year(first - 1) === dates.year(todayDay)) {
      first = dates.monthStart(first - 1);
    }
  }
  return { first, last: todayDay };
}

export function installInsights({
  root,
  today,
  getFamilyView,
  getDates,
  refreshFields,
  render,
  ...features
}: Options) {
  let section: Section = "reports";
  let selection = today();
  let period: ReportPeriod = "month";
  let customStart: number | null = null;
  let customEnd: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const get = (id: string) => root.querySelector<HTMLElement>("#" + id)!;
  function choose(day: number, focus = false) {
    selection = day;
    render();
    if (focus)
      get("calendar-days")
        .querySelector<HTMLElement>('[aria-pressed="true"]')
        ?.focus({ preventScroll: true });
  }
  function shift(delta: number) {
    const { monthStart } = getDates();
    const old = monthStart(selection);
    const start = monthStart(old + delta);
    choose(Math.min(monthStart(start + 32) - 1, start + selection - old));
  }
  paintFeature(
    root,
    <>
      <div id="insights-header">
        <div id="insights-tab-host" className="layout-contents" />
      </div>
      <CalendarShell
        hidden
        shift={shift}
        reset={() => choose(today(), true)}
      />
      <div id="reports-panel" />
    </>,
  );
  function select(next: Section) {
    section = next;
    get("calendar-panel").hidden = next !== "calendar";
    get("reports-panel").hidden = next !== "reports";
    paintFeature(
      get("insights-tab-host"),
      <InsightTabs
        section={section}
        choose={(value) => {
          select(value);
          render();
        }}
      />,
    );
  }
  select("reports");
  const stop = () => clearTimeout(timer);
  function setPeriod(next: ReportPeriod) {
    period = next;
    if (next === "custom" && (customStart === null || customEnd === null)) {
      const end = today();
      customStart = end - 29;
      customEnd = end;
    }
    render();
  }
  function setCustomRange(start: number, end: number) {
    if (start <= end) {
      customStart = start;
      customEnd = end;
    } else {
      customStart = end;
      customEnd = start;
    }
    period = "custom";
    render();
  }
  function paint(state: CareState, index: Index) {
    stop();
    const dates = getDates();
    const todayDay = today();
    const view = getFamilyView();
    if (section === "calendar") {
      paintCalendar({
        ...features,
        state,
        index,
        dates,
        day: selection,
        today: todayDay,
        view,
        choose,
      });
      return;
    }
    const { first, last } = computeReportRange(
      period,
      todayDay,
      dates,
      customStart,
      customEnd,
    );
    paintFeature(
      get("reports-panel"),
      <Suspense fallback={<p className="empty quiet" role="status">{t("ui.loading-medora")}</p>}>
        <Reports
          first={first}
          last={last}
          period={period}
          customStart={customStart ?? todayDay - 29}
          customEnd={customEnd ?? todayDay}
          onCustomRangeChange={setCustomRange}
          refreshFields={refreshFields}
          dates={dates}
          state={state}
          index={index}
          view={view}
          change={setPeriod}
        />
      </Suspense>,
    );
    timer = setTimeout(render, 60_000 - (Date.now() % 60_000));
  }
  function reset() {
    selection = today();
    clearMonthGrid(get("calendar-days"));
    if (get("report-chart")) clearWaterChart();
    clearFeature(get("reports-panel"));
    const agenda = get("calendar-entries");
    disposeCards(agenda);
    clearFeature(agenda);
  }
  return {
    paint,
    reset,
    stop,
    actionDay: () => (section === "calendar" ? selection : today()),
    openCalendar(day: number) {
      selection = day;
      select("calendar");
    },
  };
}
