import { useLayoutEffect, useMemo, useRef } from "react";
import { SegmentedControl } from "../shared/SegmentedControl";
import { PlanArtwork } from "../PlanCard";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import { today } from "../../../product-assets/public/medication/shared/ui/dates.js";
import type { createCareIndex } from "@medora/domain/browser/care-index";
import type { CareState, FamilyView } from "../productState";
import { buildClinicalReportModel } from "./clinicalReportModel";
import { ReportClinicalSections } from "./ReportClinicalSections";
import { DoctorPrintView } from "./DoctorPrintView";
import { MultiTrackTimeline } from "./MultiTrackTimeline";
import type { ReportPeriod } from "./ReportsOverview";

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
  const clinicalModel = useMemo(
    () => buildClinicalReportModel({ first, last, state, view, index }),
    [first, last, state, view, index],
  );
  const activeTimelineCategories = clinicalModel.sections.filter(
    (s) => s.id !== "visits" && s.hasData,
  ).length;
  const hasAnyClinicalData = clinicalModel.sections.some((s) => s.hasData);

  const todayDay = view?.today ?? today();
  const includesToday = first <= todayDay && last >= todayDay;
  const canQuickLog =
    !view ||
    view.canAdd("medicine") ||
    view.canAdd("visit") ||
    view.canAdd("routine") ||
    view.canRecord("water", view.today) ||
    view.canRecord("cycle", view.today);
  const patientLabel =
    [state.personalProfile?.firstName, state.personalProfile?.lastName]
      .filter(Boolean)
      .join(" ") || undefined;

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

      {!hasAnyClinicalData ? (
        <section
          id="reports-overview"
          className="reports-overview"
          aria-label={t("ui.report-overview")}
        >
          <div className="reports-empty-state">
            <PlanArtwork id="control-calendar" className="reports-empty-art" />
            <h3>{t("ui.reports-empty-title")}</h3>
            <p>{t("ui.reports-empty-body")}</p>
            {canQuickLog && (
              <button
                type="button"
                className="primary-action reports-empty-cta"
                onClick={() => {
                  document.getElementById("open-quick")?.click();
                }}
              >
                {t("ui.reports-empty-cta")}
              </button>
            )}
          </div>
        </section>
      ) : (
        <div id="reports-overview" className="reports-overview">
          <ReportClinicalSections
            model={clinicalModel}
            dates={dates}
            isCareGroup={Boolean(view)}
            patientLabel={patientLabel}
          />
        </div>
      )}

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

      <DoctorPrintView model={clinicalModel} state={state} dates={dates} />
    </div>
  );
}
