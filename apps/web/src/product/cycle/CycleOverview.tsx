import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, PlanArtwork } from "../PlanCard";
import { HistoryList, HistoryRow, type HistoryBadge } from "../shared/HistoryRow";
import { MoreMenu } from "../shared/MoreMenu";
import { SegmentedControl } from "../shared/SegmentedControl";
import { PeriodBar } from "../shared/PeriodBar";
import { weekStart } from "../shared/dateRange";
import { clearFeature, paintFeature } from "../renderer";
import { describeCycleDay, type CycleDayLabel } from "./cycleLabels";
import { cycleEstimate, cyclePatterns } from "@medora/domain/browser/cycle";
import {
  language,
  localDigits,
  locale,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";

interface Entry {
  day: number;
  end?: number | null;
  flow?: keyof typeof flowLabels | "";
  note?: string;
  sharedNote?: string;
  recordedBy?: string;
}
type Records = Record<string, Omit<Entry, "day">>;
type Metric = "interval" | "duration";
type Point = { day: number; value: number };
interface FamilyView {
  canView: (screen: "insights") => boolean;
  authorName: (entry: Entry) => string;
  canRecord(kind: "cycle"): boolean;
}
interface OverviewOptions {
  today: () => number;
  getDates: () => {
    shortDate: (day: number) => string;
    dayNumber: (day: number) => string;
    formatDay: (day: number, full?: boolean) => string;
    year: (day: number) => string;
  };
  getFamilyView: () => FamilyView | null;
  openCalendar: (day: number) => void;
  edit: (day: number, options?: { end: boolean }) => void;
  add(): void;
  logDay(day?: number): void;
  remove: (day: number) => void;
}

function $<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id)! as T;
}

const dayCount = (value: number) =>
  value === 1
    ? t("ui.cycle-one-day")
    : t("ui.cycle-day-count", localDigits(value));
const flowLabels = {
  light: "ui.cycle-flow-light",
  medium: "ui.cycle-flow-medium",
  heavy: "ui.cycle-flow-heavy",
};

export function installCycleOverview(options: OverviewOptions) {
  const host = $("cycle-overview-react");
  return {
    render(
      records: Records,
      cycleDays: Record<string, CycleDayLabel> = {},
    ) {
      paintFeature(
        host,
        <CycleOverview {...options} records={records} cycleDays={cycleDays} />,
      );
    },
    reset() {
      clearFeature(host);
      $("cycle-calendar").hidden =
        $("cycle-records").hidden =
        $("cycle-trend").hidden =
          true;
    },
  };
}

function CycleOverview({
  today,
  getDates,
  getFamilyView,
  openCalendar,
  edit,
  add,
  logDay,
  remove,
  records,
  cycleDays,
}: OverviewOptions & {
  records: Records;
  cycleDays: Record<string, CycleDayLabel>;
}) {
  const now = today();
  const [selection, setSelection] = useState<number>();
  const [selectedDay, setSelectedDay] = useState<number>(now);
  const [trendRange, setTrendRange] = useState<"1m" | "3m" | "1y">("3m");
  const [trendEnd, setTrendEnd] = useState<number>(() => today());
  const [historyTab, setHistoryTab] = useState<"periods" | "daily">("periods");
  const previousWeek = useRef<HTMLButtonElement>(null);
  const nextWeek = useRef<HTMLButtonElement>(null);
  const reactivate = useRef(false);
  const view = getFamilyView();
  const dates = getDates();
  const entries = Object.entries(records)
    .map(([day, record]) => ({ ...record, day: Number(day) }))
    .sort((a, b) => b.day - a.day);
  const dailyDays = Object.keys(cycleDays)
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => b - a);
  const latest = entries[0];
  const hasAnyHistory = Boolean(latest) || dailyDays.length > 0;
  const first = weekStart(
    Math.min(entries.at(-1)?.day ?? now, dailyDays.at(-1) ?? now),
    language,
  );
  const forecast = cycleEstimate(records);
  const current = forecast && forecast.last >= now ? forecast : null;
  const last = weekStart(
    Math.max(now, latest?.day ?? now, forecast?.last ?? now),
    language,
  );
  const week = Math.max(
    first,
    Math.min(last, selection ?? weekStart(now, language)),
  );
  const series: Record<Metric, Point[]> = {
    interval: entries
      .slice(0, -1)
      .map(({ day }, index) => ({ day, value: day - entries[index + 1]!.day })),
    duration: entries.flatMap(({ day, end }) =>
      end == null ? [] : [{ day, value: end - day + 1 }],
    ),
  };
  const metrics = (["interval", "duration"] as const).filter(
    (metric) => series[metric].length >= 1,
  );
  const { logged, total, summaries } = (() => {
    if (view) return { logged: 0, total: 0, summaries: [] as string[] };
    const { logged, total, symptoms, spotting, longest } = cyclePatterns(
      records,
      cycleDays,
    );
    const list = symptoms.map(([key, count]) =>
      t(
        "ui.cycle-days-symptoms-by-period",
        t(`ui.cycle-${key}`),
        localDigits(count),
        localDigits(logged),
      ),
    );
    if (longest) list.push(t("ui.cycle-longest", localDigits(longest)));
    if (spotting)
      list.push(t("ui.cycle-spotting-total", localDigits(spotting)));
    return { logged, total, summaries: list };
  })();

  function showRecord(day: number) {
    setHistoryTab("periods");
    const card = $("cycle-entry-" + day);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "center" });
  }

  useLayoutEffect(() => {
    if (!reactivate.current) return;
    reactivate.current = false;
    if (previousWeek.current?.disabled) nextWeek.current?.focus();
    else if (nextWeek.current?.disabled) previousWeek.current?.focus();
  }, [week]);

  function shift(days: number) {
    reactivate.current = true;
    const nextWeekStart = Math.max(first, Math.min(last, week + days));
    setSelection(nextWeekStart);
    if (
      (selectedDay < nextWeekStart || selectedDay > nextWeekStart + 6) &&
      nextWeekStart <= now
    ) {
      setSelectedDay(Math.min(now, nextWeekStart + 6));
    }
  }
  const days = Array.from({ length: 7 }, (_, offset): WeekCell => {
    const day = week + offset;
    const entry = entries.find(
      (item) => item.day <= day && day <= (item.end ?? item.day),
    );
    const mark = entry
      ? "recorded"
      : forecast && day >= now && day >= forecast.first && day <= forecast.last
        ? "forecast"
        : "";
    const label = dates.formatDay(day, true);
    return {
      day,
      mark,
      date: dates.dayNumber(day),
      current: day === now,
      hasLog: Boolean(cycleDays[day]),
      selected: day === selectedDay,
      label: mark
        ? label +
          " · " +
          t(
            mark === "recorded"
              ? "ui.logged-cycle"
              : "ui.estimated-cycle-start",
          )
        : label,
      choose: day <= now ? () => setSelectedDay(day) : undefined,
    };
  });
  const selectedDayLog = cycleDays[selectedDay];
  const selectedDayLabels = selectedDayLog
    ? describeCycleDay(selectedDayLog)
    : [];
  const spanDays = trendRange === "1m" ? 30 : trendRange === "3m" ? 90 : 365;
  const clampedTrendEnd = Math.min(now, trendEnd);
  const trendStart = clampedTrendEnd - spanDays;
  const trendRangeLabel = t(
    "ui.cycle-date-range",
    dates.shortDate(trendStart),
    dates.shortDate(clampedTrendEnd),
  );
  function makeBars(key: Metric): TrendBar[] {
    const list = series[key]
      .filter((point) => point.day >= trendStart && point.day <= clampedTrendEnd)
      .reverse();
    const maxVal = Math.max(...list.map((point) => point.value), 1);
    return list.map(({ day, value }) => ({
      key: `cycle-bar-${key}-${day}`,
      label: dates.formatDay(day) + " · " + dayCount(value),
      amount: dayCount(value),
      value,
      date: dates.shortDate(day),
      height: `${(100 * value) / maxVal}%`,
      choose: () => showRecord(day),
    }));
  }
  const intervalBars = makeBars("interval");
  const durationBars = makeBars("duration");
  const range =
    current &&
    (current.first === current.last
      ? t("ui.estimated-cycle-date", dates.formatDay(current.last))
      : t(
          "ui.estimated-value-to-value",
          dates.year(current.first) === dates.year(current.last)
            ? dates.shortDate(current.first)
            : dates.formatDay(current.first),
          dates.formatDay(current.last),
        ));
  useLayoutEffect(() => {
    const banner = $("cycle-banner");
    banner.classList.add("day-card");
    banner.dataset.cardKind = "cycle";
    banner.dataset.featured = "";
    $("cycle-calendar").hidden = $("cycle-records").hidden = !hasAnyHistory;
    $("cycle-trend").hidden =
      !metrics.length && (Boolean(view) || summaries.length === 0);
  }, [hasAnyHistory, metrics.length, view, summaries.length]);
  const missingEnd = latest && latest.end == null;
  const rows = entries.map((entry): HistoryRow => {
    const { day, end, flow, note, sharedNote, recordedBy } = entry;
    const date =
      end == null || end === day
        ? dates.formatDay(day)
        : t(
            "ui.cycle-date-range",
            dates.year(day) === dates.year(end)
              ? dates.shortDate(day)
              : dates.formatDay(day),
            dates.formatDay(end),
          );
    return {
      id: "cycle-entry-" + day,
      date,
      duration:
        end == null ? t("ui.cycle-end-missing") : dayCount(end - day + 1),
      flow: flow && t("ui.cycle-flow-level", t(flowLabels[flow])),
      note: note || sharedNote,
      author:
        view && recordedBy
          ? t("ui.recorded-by-value", view.authorName(entry))
          : undefined,
      actions: view
        ? undefined
        : { edit: () => edit(day), remove: () => remove(day) },
    };
  });
  return (
    <>
      {createPortal(
        <>
          <div className="day-card-art" aria-hidden="true">
            <PlanArtwork id="cycle" />
          </div>
          <div className="day-card-content">
            <small className="day-card-kind">{t("ui.cycle")}</small>
            <h2 id="cycle-banner-title" className="day-card-title">
              {t(current ? "ui.next-cycle-start" : "ui.menstrual-cycle")}
            </h2>
            <div className="day-card-details">
              <p id="cycle-latest">
                {latest &&
                  t("ui.cycle-last-start", dates.formatDay(latest.day))}
              </p>
              <p id="cycle-forecast" aria-live="polite">
                {current ? (
                  <>
                    <strong className="cycle-estimate-range">{range}</strong>
                    <span className="cycle-estimate-context">
                      {t(
                        "ui.cycle-estimate-samples",
                        localDigits(current.samples),
                      )}
                    </span>
                    {current.uncertain && (
                      <span className="cycle-estimate-context">
                        {t("ui.cycle-estimate-uncertain")}
                      </span>
                    )}
                  </>
                ) : (
                  t(
                    !latest
                      ? "ui.no-cycles-logged-yet"
                      : !forecast
                        ? "ui.an-estimate-appears-after-you-log-three-start-dates"
                        : "ui.log-a-new-start-date-to-update-the-estimate",
                  )
                )}
              </p>
              <p id="cycle-end-status" hidden={!missingEnd}>
                {t("ui.cycle-end-missing")}
              </p>
            </div>
          </div>
          <div className="day-card-actions">
            <button
              id="cycle-add"
              className="primary-action"
              type="button"
              hidden={view?.canRecord("cycle") === false}
              onClick={(event) => {
                event.stopPropagation();
                add();
              }}
            >
              {t(latest ? "ui.log-period-start" : "ui.cycle-first-start")}
            </button>
            <button
              id="cycle-log-end"
              className="secondary"
              type="button"
              hidden={!missingEnd || Boolean(view)}
              onClick={() => {
                if (!view && latest) edit(latest.day, { end: true });
              }}
            >
              {t("ui.cycle-log-end")}
            </button>
            <button
              id="cycle-log-symptoms"
              className="secondary"
              type="button"
              data-cycle-log=""
              hidden={Boolean(view)}
              onClick={() => logDay()}
            >
              {t("ui.cycle-day-log")}
            </button>
          </div>
        </>,
        $("cycle-banner"),
      )}
      {createPortal(
        <>
          <div className="cycle-panel-heading">
            <h2 id="cycle-calendar-title">{t("ui.calendar")}</h2>
            <button
              id="cycle-full-calendar"
              className="text-button"
              type="button"
              hidden={view?.canView("insights") === false}
              onClick={() =>
                openCalendar(weekStart(now, language) === week ? now : week)
              }
            >
              {t("ui.cycle-full-calendar")}
            </button>
          </div>
          <div className="cycle-week-heading">
            <button
              id="cycle-previous-week"
              data-date-arrow="previous"
              className="icon-button"
              type="button"
              aria-label={t("ui.cycle-previous-week")}
              ref={previousWeek}
              disabled={week === first}
              onClick={() => shift(-7)}
            >
              <Icon name="expand" />
            </button>
            <p id="cycle-week-label" aria-live="polite">
              {hasAnyHistory &&
                t(
                  "ui.cycle-date-range",
                  dates.shortDate(week),
                  dates.shortDate(week + 6),
                )}
            </p>
            <button
              id="cycle-next-week"
              data-date-arrow="next"
              className="icon-button"
              type="button"
              aria-label={t("ui.cycle-next-week")}
              ref={nextWeek}
              disabled={week === last}
              onClick={() => shift(7)}
            >
              <Icon name="expand" />
            </button>
          </div>
          <div id="cycle-days" className="cycle-days">
            {hasAnyHistory && <CycleWeek days={days} />}
          </div>
          {hasAnyHistory && (
            <div className="cycle-selected-day">
              <div className="cycle-selected-day-info">
                <strong>{dates.formatDay(selectedDay, true)}</strong>
                {selectedDayLabels.length > 0 ? (
                  <div className="cycle-selected-day-chips">
                    {selectedDayLabels.map((label) => (
                      <span key={label} className="cycle-selected-chip">
                        {label}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="quiet">{t("ui.sleep-no-record")}</p>
                )}
              </div>
              {!view && selectedDay <= now && (
                <button
                  type="button"
                  className="secondary cycle-selected-day-action"
                  onClick={() => logDay(selectedDay)}
                >
                  {t(selectedDayLog ? "ui.edit" : "ui.cycle-day-log")}
                </button>
              )}
            </div>
          )}
          <ul className="cycle-calendar-key">
            <li>
              <span data-cycle-mark="recorded" aria-hidden="true" />
              {t("ui.logged-cycle")}
            </li>
            <li>
              <span data-cycle-mark="forecast" aria-hidden="true" />
              {t("ui.estimated-cycle-start")}
            </li>
          </ul>
        </>,
        $("cycle-calendar"),
      )}
      {createPortal(
        <>
          <div className="cycle-trend-head">
            <h2 id="cycle-trend-title">{t("ui.cycle-recent-trend")}</h2>
            {metrics.length > 0 && (
              <PeriodBar<"1m" | "3m" | "1y">
                label={trendRangeLabel}
                anchorDay={clampedTrendEnd}
                maxDay={now}
                canGoNext={clampedTrendEnd < now}
                isToday={clampedTrendEnd >= now}
                resetLabel={
                  locale.startsWith("fa")
                    ? trendRange === "1m"
                      ? "ماه اخیر"
                      : trendRange === "3m"
                        ? "۳ ماه اخیر"
                        : "سال اخیر"
                    : trendRange === "1m"
                      ? "Last month"
                      : trendRange === "3m"
                        ? "Last 3 months"
                        : "Last year"
                }
                mode={trendRange}
                modeOptions={[
                  { value: "1m", label: t("ui.sleep-month") },
                  { value: "3m", label: t("ui.report-quarter") },
                  { value: "1y", label: t("ui.year") },
                ]}
                onOpenDate={() => openCalendar(clampedTrendEnd)}
                onShift={(dir) =>
                  setTrendEnd((prev) => Math.min(now, prev + dir * spanDays))
                }
                onResetToday={() => setTrendEnd(now)}
                onModeChange={(next) => {
                  setTrendRange(next);
                  setTrendEnd(now);
                }}
              />
            )}
          </div>
          {metrics.length > 0 &&
            (intervalBars.length > 0 || durationBars.length > 0 ? (
              <div className="cycle-trend-stack">
                {intervalBars.length > 0 && (
                  <div className="cycle-trend-section">
                    <span className="cycle-trend-label">
                      {t("ui.cycle-start-interval")}
                    </span>
                    <CycleTrend bars={intervalBars} />
                  </div>
                )}
                {durationBars.length > 0 && (
                  <div className="cycle-trend-section">
                    <span className="cycle-trend-label">
                      {t("ui.cycle-period-duration")}
                    </span>
                    <CycleTrend bars={durationBars} />
                  </div>
                )}
              </div>
            ) : (
              <p className="quiet">{t("ui.no-cycle-records-in-this-period")}</p>
            ))}
          {!view && summaries.length > 0 && (
            <div className="cycle-trend-patterns">
              {total > 0 && (
                <p id="cycle-patterns" className="quiet">
                  {t(
                    "ui.cycle-trend-coverage",
                    localDigits(logged),
                    localDigits(total),
                  )}
                </p>
              )}
              <ul id="cycle-pattern-list" className="cycle-pattern-chips">
                {summaries.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </>,
        $("cycle-trend"),
      )}
      {createPortal(
        <>
          <div className="cycle-records-head">
            <h2 id="cycle-history-title" tabIndex={-1}>
              {t("ui.cycle-history")}
            </h2>
            {!view && (
              <SegmentedControl
                mode="group"
                className="cycle-metrics"
                ariaLabel={t("ui.cycle-history")}
                value={historyTab}
                options={[
                  { value: "periods", label: t("ui.cycle") },
                  { value: "daily", label: t("ui.cycle-daily-records") },
                ]}
                onChange={(next) => setHistoryTab(next)}
              />
            )}
          </div>
          {view || historyTab === "periods" ? (
            <div id="cycle-history">
              {rows.length > 0 ? (
                <CycleHistory rows={rows} />
              ) : (
                <p className="quiet">{t("ui.no-cycles-logged-yet")}</p>
              )}
            </div>
          ) : (
            <div id="cycle-daily-records">
              {dailyDays.length > 0 ? (
                <HistoryList
                  items={dailyDays}
                  keyOf={(day) => String(day)}
                  renderItem={(day) => {
                    const row = cycleDays[day]!;
                    const badges: HistoryBadge[] = describeCycleDay(row)
                      .slice(0, 4)
                      .map((label) => ({ label, tone: "accent" }));
                    return (
                      <HistoryRow
                        title={dates.formatDay(day, true)}
                        badges={badges.length ? badges : undefined}
                        stackBadges
                        note={row.note || undefined}
                        trailing={
                          <MoreMenu
                            items={[
                              {
                                label: t("ui.edit"),
                                onSelect: () => logDay(day),
                              },
                            ]}
                          />
                        }
                      />
                    );
                  }}
                />
              ) : (
                <p className="quiet">{t("ui.cycle-history-empty")}</p>
              )}
            </div>
          )}
        </>,
        $("cycle-records"),
      )}
    </>
  );
}

interface WeekCell {
  day: number;
  mark: string;
  date: string;
  current: boolean;
  hasLog: boolean;
  selected: boolean;
  label: string;
  choose: (() => void) | undefined;
}

function CycleWeek({ days }: { days: WeekCell[] }) {
  return days.map(
    ({ day, mark, date, current, hasLog, selected, label, choose }) => {
      const attributes = {
        "data-focus-key": "cycle-day-" + day,
        "data-cycle-mark": mark || undefined,
        "data-has-log": hasLog ? "" : undefined,
        "data-selected": selected ? "" : undefined,
        "aria-current": current ? ("date" as const) : undefined,
        "aria-label": label,
      };
      return choose ? (
        <button
          key={day}
          {...attributes}
          type="button"
          className="secondary"
          aria-pressed={selected}
          onClick={choose}
        >
          {date}
        </button>
      ) : (
        <span key={day} {...attributes} role="img">
          {date}
        </span>
      );
    },
  );
}

interface TrendBar {
  key: string;
  label: string;
  amount: string;
  value: number;
  date: string;
  height: string;
  choose: () => void;
}

function CycleTrend({ bars }: { bars: TrendBar[] }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const parsed = bars;
  const rawMax = Math.max(...parsed.map((b) => b.value), 1);
  const maxVal = rawMax <= 10 ? Math.ceil(rawMax) : Math.ceil(rawMax / 5) * 5;
  const avgVal =
    parsed.length > 0
      ? Math.round(parsed.reduce((s, b) => s + b.value, 0) / parsed.length)
      : 0;
  const active = parsed.find((b) => b.key === selectedKey) ?? null;

  const width = 340;
  const height = 132;
  const padStart = 36;
  const padEnd = 10;
  const padTop = 18;
  const padBot = 8;
  const plotW = width - padStart - padEnd;
  const plotH = height - padTop - padBot;
  const yOf = (v: number) => padTop + plotH - (v / maxVal) * plotH;
  const stepW = plotW / Math.max(1, parsed.length);
  const barW = Math.max(10, Math.min(28, stepW * 0.56));

  return (
    <div id="cycle-bars" className="cycle-trend-inner" aria-live="polite">
      {active && (
        <div className="cycle-readout">
          <span>{active.date}</span>
          <strong>{active.amount}</strong>
        </div>
      )}
      <div className="cycle-chart-block">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="cycle-svg"
          role="img"
          aria-label={t("ui.cycle-recent-trend")}
        >
          {[0, Math.round(maxVal / 2), maxVal].map((tick) => {
            const y = yOf(tick);
            return (
              <g key={tick}>
                <line
                  x1={padStart}
                  y1={y}
                  x2={width - padEnd}
                  y2={y}
                  className="cycle-grid"
                />
                <text
                  x={padStart - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="cycle-axis"
                >
                  {localDigits(String(tick))}
                </text>
              </g>
            );
          })}
          {avgVal > 0 && parsed.length > 1 && (
            <line
              x1={padStart}
              y1={yOf(avgVal)}
              x2={width - padEnd}
              y2={yOf(avgVal)}
              className="cycle-avg-line"
            />
          )}
          {parsed.map((b, idx) => {
            const x = padStart + idx * stepW + (stepW - barW) / 2;
            const h = Math.max(8, plotH - (yOf(b.value) - padTop));
            const y = padTop + plotH - h;
            const isActive = b.key === selectedKey;
            return (
              <g
                key={b.key}
                className="cycle-hit"
                onClick={() => {
                  setSelectedKey(isActive ? null : b.key);
                  b.choose();
                }}
              >
                <rect
                  x={padStart + idx * stepW}
                  y={padTop}
                  width={stepW}
                  height={plotH}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={Math.min(7, barW / 2)}
                  className={`cycle-svg-bar${isActive ? " is-active" : ""}`}
                />
                <text
                  x={x + barW / 2}
                  y={Math.max(10, y - 4)}
                  textAnchor="middle"
                  className="cycle-bar-val"
                >
                  {b.amount}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="cycle-x-axis">
          {parsed.map((b) => (
            <span key={b.key}>{b.date}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

interface HistoryRow {
  id: string;
  date: string;
  duration: string;
  flow: string | undefined;
  note: string | undefined;
  author: string | undefined;
  actions: { edit: () => void; remove: () => void } | undefined;
}

function CycleHistory({ rows }: { rows: HistoryRow[] }) {
  return (
    <HistoryList
      items={rows}
      keyOf={(r) => r.id}
      renderItem={({ id, date, duration, flow, note, author, actions }) => {
        const badges: HistoryBadge[] = [{ label: duration, tone: "accent" }];
        if (flow) badges.push({ label: flow, tone: "info" });
        return (
          <HistoryRow
            title={date}
            badges={badges}
            meta={author}
            note={note}
            dataFocusScope={id}
            actions={
              actions
                ? {
                    editLabel: t("ui.edit"),
                    removeLabel: t("ui.delete"),
                    edit: actions.edit,
                    remove: actions.remove,
                  }
                : null
            }
          />
        );
      }}
    />
  );
}
