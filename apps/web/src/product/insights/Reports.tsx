import { useLayoutEffect, useMemo, useRef } from "react";
import { SegmentedControl } from "../shared/SegmentedControl";
import {
  localDigits,
  locale,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { cycleIsEnabled } from "@medora/domain/browser/profile";
import { cycleTotals } from "@medora/domain/browser/cycle";
import {
  sleepIsEnabled,
  sleepReport,
} from "@medora/domain/browser/sleep";
import {
  computeBmi,
  healthIsEnabled,
  healthSeries,
  latestOfKind,
} from "@medora/domain/browser/health";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import { today } from "../../../product-assets/public/medication/shared/ui/dates.js";
import { doseTime, type createCareIndex } from "@medora/domain/browser/care-index";
import { routineComplete } from "@medora/domain/browser/routine-plan";
import { MedicineArt, medicineColor } from "../medication/MedicineArt";
import { RoutineArtwork } from "../routines/RoutineEditor";
import type { CareState, FamilyView } from "../productState";
import {
  ReportsOverview,
  type OverviewHealthMetric,
  type ReportPeriod,
} from "./ReportsOverview";
import { MultiTrackTimeline } from "./MultiTrackTimeline";

export type Period = ReportPeriod;

const DAY_MS = 86_400_000;

function dayToIsoDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

function isoDateToDay(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

type StatsRow = [
  label: string,
  value: string,
  tone?: "done" | "partial" | "bmi-under" | "bmi-normal" | "bmi-over" | "bmi-obese",
];

const numbers = new Intl.NumberFormat(locale);
const percent = new Intl.NumberFormat(locale, {
  style: "percent",
  maximumFractionDigits: 0,
});
const number = (value: number) => numbers.format(value);
const ratioText = (value: number) => percent.format(Math.max(0, Math.min(1, value)));

interface ReportProps {
  first: number;
  last: number;
  period: ReportPeriod;
  change(period: ReportPeriod): void;
  customStart?: number;
  customEnd?: number;
  onCustomRangeChange?(start: number, end: number): void;
  refreshFields?: ((container: HTMLElement) => void) | undefined;
  dates: ReturnType<typeof calendarFormat>;
  state: CareState;
  view: FamilyView | null;
  index: ReturnType<typeof createCareIndex>;
}

export function Reports({
  first,
  last,
  period,
  change,
  customStart,
  customEnd,
  onCustomRangeChange,
  refreshFields,
  dates,
  state,
  view,
  index,
}: ReportProps) {
  const goal = state.waterGoal ?? 2000;
  const range = Array.from({ length: Math.max(1, last - first + 1) }, (_, i) =>
    index.waterTotal(first + i),
  );
  const waterDays = range.filter(Boolean).length;
  const total = range.reduce((sum, item) => sum + item, 0);
  const daysAtGoal = range.filter((amount) => amount >= goal).length;

  const dose = index.doseTotals(first, last);
  const routine = index.routineTotals(first, last);
  const visits = index.visitTotals(first, last);

  const sleepEnabled = sleepIsEnabled(state);
  const nights = sleepEnabled ? sleepReport(state.sleepRecords, first, last) : null;

  const healthEnabled = !view && healthIsEnabled(state);
  const healthRows: StatsRow[] = [];
  let hasHealthInRange = false;
  if (healthEnabled) {
    const records = state.healthRecords ?? {};
    const weightPts = healthSeries(records, "weight", first, last);
    const bpPts = healthSeries(records, "bp", first, last);
    const glucosePts = healthSeries(records, "glucose", first, last);
    const tempPts = healthSeries(records, "temp", first, last);
    hasHealthInRange =
      weightPts.length > 0 ||
      bpPts.length > 0 ||
      glucosePts.length > 0 ||
      tempPts.length > 0;
    if (weightPts.length) {
      const latestW = weightPts[weightPts.length - 1]!.value;
      healthRows.push([
        t("ui.health-kind-weight"),
        `${number(Math.round(latestW * 100) / 100)} ${t("ui.health-unit-kg")}`,
      ]);
      const bmi = computeBmi(latestW, state.personalProfile?.heightCm);
      if (bmi) {
        healthRows.push([
          t("ui.health-metric-bmi"),
          localDigits(bmi.rounded),
          `bmi-${bmi.category}` as NonNullable<StatsRow[2]>,
        ]);
      }
    }
    if (bpPts.length) {
      const lastBp = bpPts[bpPts.length - 1]!;
      healthRows.push([
        t("ui.health-kind-bp"),
        localDigits(`${Math.round(lastBp.value)}/${Math.round(lastBp.secondary ?? 0)}`),
      ]);
    }
    if (glucosePts.length) {
      const lastG = glucosePts[glucosePts.length - 1]!;
      const ctx = lastG.row.context
        ? ` ${t(`ui.health-context-${lastG.row.context}`)}`
        : "";
      healthRows.push([
        t("ui.health-kind-glucose"),
        `${number(Math.round(lastG.value))}${ctx}`,
      ]);
    }
    if (tempPts.length) {
      healthRows.push([
        t("ui.health-kind-temp"),
        number(Math.round(tempPts[tempPts.length - 1]!.value * 10) / 10),
      ]);
    }
    if (!healthRows.length) {
      const anyLatest = latestOfKind(records, "weight");
      if (anyLatest?.weightKg !== undefined) {
        healthRows.push([
          t("ui.health-kind-weight"),
          `${number(Math.round(anyLatest.weightKg * 100) / 100)} ${t("ui.health-unit-kg")}`,
        ]);
      }
    }
  }

  const healthMetric: OverviewHealthMetric | null = healthEnabled
    ? {
        count: healthRows.length,
        summary: healthRows.length
          ? healthRows.map(([label, val]) => `${label}: ${val}`).join(" · ")
          : t("ui.health-card-empty-report"),
        label: healthRows[0]?.[0],
        value: healthRows[0]?.[1],
        tone: healthRows[0]?.[2],
      }
    : null;

  const cycleEnabled = cycleIsEnabled(state);
  const cycles = cycleEnabled
    ? cycleTotals(state.cycleRecords, first, last, state.cycleDays)
    : null;

  const has = (scope: string) => view?.has(scope) !== false;

  const todayDay = view?.today ?? today();
  const includesToday = first <= todayDay && last >= todayDay;

  const activeTimelineCategories = [
    has("doses") && dose.taken + dose.skipped + dose.unrecorded > 0,
    has("routines") && routine.completed + routine.partial + routine.unrecorded > 0,
    has("water") && waterDays > 0,
    has("sleep") && nights !== null && nights.average !== null && nights.nights.size > 0,
    healthEnabled && hasHealthInRange,
    has("cycle") && cycles !== null && (cycles.days > 0 || cycles.starts > 0),
  ].filter(Boolean).length;

  const planSummaries = useMemo(() => {
    const start = Math.min(first, last);
    const end = Math.max(first, last);
    const now = Date.now();
    const timeOf = view?.timeOf ?? doseTime;
    const medMap = new Map<
      string,
      { id: string; name: string; icon?: string | undefined; color: string; taken: number; total: number }
    >();
    const routineMap = new Map<
      string,
      { id: string; name: string; category?: string | undefined; color?: string | undefined; completed: number; total: number }
    >();

    if (has("doses")) {
      for (let d = start; d <= end; d++) {
        for (const item of index.dosesOn(d)) {
          const isRecorded = item.status === "taken" || item.status === "skipped";
          const due =
            item.status === "snoozed" && item.snoozeUntil
              ? item.snoozeUntil
              : timeOf(d, item.minute);
          if (!isRecorded && due !== undefined && due > now) continue;
          const id = item.medicineId;
          const med = state.medicines[id];
          const name = item.name || med?.name || "";
          if (!name) continue;
          const entry = medMap.get(id) ?? {
            id,
            name,
            icon: med?.icon,
            color: medicineColor(med?.color),
            taken: 0,
            total: 0,
          };
          entry.total += 1;
          if (item.status === "taken") entry.taken += 1;
          medMap.set(id, entry);
        }
      }
    }

    if (has("routines")) {
      for (let d = start; d <= end; d++) {
        for (const item of index.routinesOn(d)) {
          const id = item.id;
          const name = item.name;
          if (!id || !name) continue;
          const entry = routineMap.get(id) ?? {
            id,
            name,
            category: item.category,
            color: item.color,
            completed: 0,
            total: 0,
          };
          entry.total += 1;
          if (routineComplete(item)) entry.completed += 1;
          routineMap.set(id, entry);
        }
      }
    }

    return {
      medicines: [...medMap.values()].sort((a, b) => b.total - a.total),
      routines: [...routineMap.values()].sort((a, b) => b.total - a.total),
    };
  }, [first, last, state.medicines, view, index]);

  const labels: [ReportPeriod, string][] = [
    ["week", "ui.week"],
    ["month", "ui.month"],
    ["quarter", "ui.report-quarter"],
    ["year", "ui.year"],
    ["custom", "ui.report-custom-range"],
  ];

  const effectiveStart = customStart ?? first;
  const effectiveEnd = customEnd ?? last;
  const customRangeRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (period === "custom" && customRangeRef.current) {
      refreshFields?.(customRangeRef.current);
    }
  }, [period, effectiveStart, effectiveEnd, dates, refreshFields]);

  return (
    <div className="reports-shell">
      <div className="report-period glass-toolbar">
        <div className="report-period-row">
          <SegmentedControl
            id="report-range"
            mode="group"
            className="segmented"
            ariaLabel={t("ui.report-period")}
            options={labels.map(([key, label]) => ({
              value: key,
              label: t(label),
              dataAttrs: { "data-report-range": key },
            }))}
            value={period}
            onChange={change}
          />
        </div>

        {period === "custom" && (
          <div ref={customRangeRef} className="report-custom-range">
            <div className="picker-control report-custom-field" data-picker-host="">
              <label>
                <span>{t("ui.report-from-date")}</span>
                <input
                  type="date"
                  id="report-from-date"
                  hidden
                  value={dayToIsoDate(effectiveStart)}
                  max={dayToIsoDate(effectiveEnd)}
                  onChange={(event) => {
                    const next = isoDateToDay(event.target.value);
                    if (next !== null && onCustomRangeChange) {
                      onCustomRangeChange(next, effectiveEnd);
                    }
                  }}
                />
              </label>
              <button type="button" className="secondary picker-field" />
            </div>
            <div className="picker-control report-custom-field" data-picker-host="">
              <label>
                <span>{t("ui.report-to-date")}</span>
                <input
                  type="date"
                  id="report-to-date"
                  hidden
                  value={dayToIsoDate(effectiveEnd)}
                  min={dayToIsoDate(effectiveStart)}
                  onChange={(event) => {
                    const next = isoDateToDay(event.target.value);
                    if (next !== null && onCustomRangeChange) {
                      onCustomRangeChange(effectiveStart, next);
                    }
                  }}
                />
              </label>
              <button type="button" className="secondary picker-field" />
            </div>
          </div>
        )}

        <p id="report-dates" className="quiet reports-range-label">
          {t(
            "ui.from-value-to-value",
            dates.formatDay(first),
            dates.formatDay(last),
          )}
          {includesToday ? ` · ${t("ui.range-to-today")}` : null}
        </p>
      </div>

      <ReportsOverview
        first={first}
        last={last}
        dates={dates}
        view={view}
        doses={dose}
        routines={routine}
        visits={visits}
        water={{
          total,
          daysLogged: waterDays,
          daysTotal: range.length,
          daysAtGoal,
          goal,
        }}
        sleep={
          nights
            ? { average: nights.average, nights: nights.nights.size }
            : null
        }
        health={healthMetric}
        cycle={
          cycles
            ? {
                starts: cycles.starts,
                days: cycles.days,
                latestStart: cycles.latestStart,
              }
            : null
        }
      />

      {activeTimelineCategories >= 2 && (
        <MultiTrackTimeline
          first={first}
          last={last}
          state={state}
          view={view}
          index={index}
          dates={dates}
        />
      )}

      {(planSummaries.medicines.length > 0 || planSummaries.routines.length > 0) && (
        <section
          id="report-plans-summary"
          className="feature report-plans"
          aria-labelledby="report-plans-title"
        >
          <h2 id="report-plans-title">{t("ui.report-plans-summary")}</h2>
          {planSummaries.medicines.length > 0 && (
            <div className="report-plans-group">
              <h3>{t("ui.report-track-medicine")}</h3>
              <ul className="report-plans-list">
                {planSummaries.medicines.map((med) => {
                  const ratio = med.total ? med.taken / med.total : 0;
                  return (
                    <li
                      key={med.id}
                      className="report-plan-row"
                      data-kind="medicine"
                      data-color={med.color}
                    >
                      <span className="report-plan-art" aria-hidden="true">
                        <MedicineArt shape={med.icon} color={med.color} />
                      </span>
                      <div className="report-plan-body">
                        <div className="report-plan-head">
                          <strong dir="auto">{med.name}</strong>
                          <span className="report-plan-metric">
                            {t("ui.value-of-value", number(med.taken), number(med.total))}
                            {" · "}
                            <strong>{ratioText(ratio)}</strong>
                          </span>
                        </div>
                        <progress
                          className="report-progress report-plan-progress"
                          max={1}
                          value={ratio}
                          aria-label={med.name}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {planSummaries.routines.length > 0 && (
            <div className="report-plans-group">
              <h3>{t("ui.report-track-routine")}</h3>
              <ul className="report-plans-list">
                {planSummaries.routines.map((rt) => {
                  const ratio = rt.total ? rt.completed / rt.total : 0;
                  return (
                    <li
                      key={rt.id}
                      className="report-plan-row"
                      data-kind="routine"
                      data-color={rt.color}
                    >
                      <span className="report-plan-art" aria-hidden="true">
                        <RoutineArtwork category={rt.category ?? "custom"} color={rt.color} />
                      </span>
                      <div className="report-plan-body">
                        <div className="report-plan-head">
                          <strong dir="auto">{rt.name}</strong>
                          <span className="report-plan-metric">
                            {t("ui.value-of-value", number(rt.completed), number(rt.total))}
                            {" · "}
                            <strong>{ratioText(ratio)}</strong>
                          </span>
                        </div>
                        <progress
                          className="report-progress report-plan-progress"
                          max={1}
                          value={ratio}
                          aria-label={rt.name}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
