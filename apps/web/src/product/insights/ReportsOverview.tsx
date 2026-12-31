import {
  locale,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { sleepDuration } from "../../../product-assets/public/medication/features/sleep/presentation.js";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import { PlanArtwork } from "../PlanCard";
import type { FamilyView } from "../productState";

export type ReportPeriod = "week" | "month" | "quarter" | "year" | "custom";

export interface OverviewDoseMetric {
  taken: number;
  skipped: number;
  unrecorded: number;
}

export interface OverviewRoutineMetric {
  completed: number;
  partial: number;
  unrecorded: number;
}

export interface OverviewVisitMetric {
  attended: number;
  unrecorded: number;
  upcoming: number;
  cancelled: number;
}

export interface OverviewWaterMetric {
  total: number;
  daysLogged: number;
  daysTotal: number;
  daysAtGoal: number;
  goal: number;
}

export interface OverviewSleepMetric {
  average: number | null;
  nights: number;
}

export interface OverviewHealthMetric {
  count: number;
  summary: string;
  label?: string | undefined;
  value?: string | undefined;
  tone?: string | undefined;
}

export interface OverviewCycleMetric {
  starts: number;
  days: number;
  latestStart: number | null;
}

export interface ReportsOverviewProps {
  first: number;
  last: number;
  dates: ReturnType<typeof calendarFormat>;
  view: FamilyView | null;
  doses: OverviewDoseMetric;
  routines: OverviewRoutineMetric;
  visits: OverviewVisitMetric;
  water: OverviewWaterMetric;
  sleep: OverviewSleepMetric | null;
  health: OverviewHealthMetric | null;
  cycle: OverviewCycleMetric | null;
}

interface OverviewTile {
  id: string;
  destination: string;
  className: string;
  title: string;
  art: string;
  imageSrc?: string | undefined;
  value?: string | undefined;
  unit?: string | undefined;
  subtitle: string;
  empty?: boolean | undefined;
  progress?: number | undefined;
  progressLabel?: string | undefined;
  tone?: string | undefined;
}

const numbers = new Intl.NumberFormat(locale);
const percent = new Intl.NumberFormat(locale, {
  style: "percent",
  maximumFractionDigits: 1,
});
const wholePercent = new Intl.NumberFormat(locale, {
  style: "percent",
  maximumFractionDigits: 0,
});
const formatNumber = (value: number) => numbers.format(value);
const formatRatio = (value: number) =>
  percent.format(Math.floor(value * 1000) / 1000);
const formatWholeRatio = (value: number) =>
  wholePercent.format(Math.max(0, Math.min(1, value)));

function TileArt({
  art,
  imageSrc,
}: {
  art: string;
  imageSrc?: string | undefined;
}) {
  if (imageSrc) {
    return (
      <img
        className="glass-object report-overview-art"
        src={imageSrc}
        width={256}
        height={256}
        alt=""
      />
    );
  }
  return <PlanArtwork id={art} className="report-overview-art category-art" />;
}

export function ReportsOverview({
  dates,
  view,
  doses,
  routines,
  visits,
  water,
  sleep,
  health,
  cycle,
}: ReportsOverviewProps) {
  const has = (scope: string) => view?.has(scope) !== false;

  const doseTotal = doses.taken + doses.skipped + doses.unrecorded;
  const doseRatio = doseTotal ? doses.taken / doseTotal : 0;

  const routineTotal = routines.completed + routines.partial + routines.unrecorded;
  const routineRatio = routineTotal ? routines.completed / routineTotal : 0;

  const visitTotal =
    visits.attended + visits.unrecorded + visits.upcoming + visits.cancelled;

  const waterAverage = water.daysLogged
    ? Math.round(water.total / water.daysLogged)
    : 0;
  const waterGoalRatio = water.daysTotal
    ? Math.min(1, water.daysAtGoal / water.daysTotal)
    : 0;

  // Overall adherence is doses + routines only. Without tracked doses or
  // routines there is nothing to adhere to, so the rate stays hidden instead
  // of showing a misleading 0% (or a water-only percentage with that label).
  const combinedTotal =
    (has("doses") ? doseTotal : 0) + (has("routines") ? routineTotal : 0);
  const combinedDone =
    (has("doses") ? doses.taken : 0) + (has("routines") ? routines.completed : 0);
  const adherence: number | null =
    combinedTotal > 0 ? combinedDone / combinedTotal : null;

  const tiles: OverviewTile[] = [];
  const emptyText = t("ui.report-empty-in-period");

  if (has("doses")) {
    tiles.push(
      doseTotal > 0
        ? {
            id: "doses",
            destination: "medications",
            className: "feature medicine report-overview-tile program-medicine",
            title: t("ui.report-track-medicine"),
            art: "bottle",
            value: formatRatio(doseRatio),
            subtitle: t(
              "ui.value-of-value-doses-taken",
              formatNumber(doses.taken),
              formatNumber(doseTotal),
            ),
            progress: doseRatio,
            progressLabel: t("ui.share-of-due-or-logged-doses-taken"),
            tone:
              doseRatio >= 0.8 ? "done" : doseRatio > 0 ? "partial" : undefined,
          }
        : {
            id: "doses",
            destination: "medications",
            className: "feature medicine report-overview-tile program-medicine",
            title: t("ui.report-track-medicine"),
            art: "bottle",
            subtitle: emptyText,
            empty: true,
          },
    );
  }

  if (has("routines")) {
    tiles.push(
      routineTotal > 0
        ? {
            id: "routines",
            destination: "routines",
            className: "feature report-overview-tile program-routine",
            title: t("ui.report-track-routine"),
            art: "routine-main",
            value: formatRatio(routineRatio),
            subtitle: t(
              "ui.value-of-value-routine-occurrences-completed",
              formatNumber(routines.completed),
              formatNumber(routineTotal),
            ),
            progress: routineRatio,
            progressLabel: t("ui.share-of-routines-completed"),
            tone:
              routineRatio >= 0.8
                ? "done"
                : routineRatio > 0
                  ? "partial"
                  : undefined,
          }
        : {
            id: "routines",
            destination: "routines",
            className: "feature report-overview-tile program-routine",
            title: t("ui.report-track-routine"),
            art: "routine-main",
            subtitle: emptyText,
            empty: true,
          },
    );
  }

  if (has("visits")) {
    tiles.push(
      visitTotal > 0
        ? {
            id: "visits",
            destination: "appointments",
            className: "feature visit report-overview-tile program-visit",
            title: t("ui.visits"),
            art: "visit-main",
            value: formatNumber(visits.attended),
            subtitle: t("ui.appointments-marked-attended"),
          }
        : {
            id: "visits",
            destination: "appointments",
            className: "feature visit report-overview-tile program-visit",
            title: t("ui.visits"),
            art: "visit-main",
            subtitle: emptyText,
            empty: true,
          },
    );
  }

  if (has("water")) {
    tiles.push(
      water.daysLogged > 0
        ? {
            id: "water",
            destination: "water",
            className: "feature water report-overview-tile program-water",
            title: t("ui.report-track-water"),
            art: "water",
            value: formatNumber(waterAverage),
            unit: t("ui.ml"),
            subtitle: t(
              "ui.value-of-value",
              formatNumber(water.daysLogged),
              formatNumber(water.daysTotal),
            ),
            progress: waterGoalRatio,
            progressLabel: t("ui.days-at-goal"),
            tone:
              waterGoalRatio >= 0.7
                ? "done"
                : waterGoalRatio > 0
                  ? "partial"
                  : undefined,
          }
        : {
            id: "water",
            destination: "water",
            className: "feature water report-overview-tile program-water",
            title: t("ui.report-track-water"),
            art: "water",
            subtitle: emptyText,
            empty: true,
          },
    );
  }

  if (has("sleep") && sleep !== null) {
    tiles.push(
      sleep.average !== null && sleep.nights > 0
        ? {
            id: "sleep",
            destination: "sleep",
            className: "feature report-overview-tile program-sleep",
            title: t("ui.report-track-sleep"),
            art: "sleep",
            imageSrc: "/medication/assets/illustrations/sleep.webp",
            value: sleepDuration(sleep.average),
            subtitle: t(
              "ui.sleep-average",
              sleepDuration(sleep.average),
              formatNumber(sleep.nights),
            ),
          }
        : {
            id: "sleep",
            destination: "sleep",
            className: "feature report-overview-tile program-sleep",
            title: t("ui.report-track-sleep"),
            art: "sleep",
            imageSrc: "/medication/assets/illustrations/sleep.webp",
            subtitle: emptyText,
            empty: true,
          },
    );
  }

  if (!view && has("health") && health !== null) {
    tiles.push(
      health.count > 0
        ? {
            id: "health",
            destination: "health",
            className: "feature health report-overview-tile program-health",
            title: t("ui.report-track-health"),
            art: "health-main",
            value: health.value ?? formatNumber(health.count),
            subtitle: health.label ?? health.summary,
            tone: health.tone,
          }
        : {
            id: "health",
            destination: "health",
            className: "feature health report-overview-tile program-health",
            title: t("ui.report-track-health"),
            art: "health-main",
            subtitle: emptyText,
            empty: true,
          },
    );
  }

  if (has("cycle") && cycle !== null) {
    tiles.push(
      cycle.days > 0
        ? {
            id: "cycle",
            destination: "cycle",
            className: "feature report-overview-tile program-cycle",
            title: t("ui.report-track-cycle"),
            art: "cycle",
            value: formatNumber(cycle.days),
            subtitle:
              cycle.latestStart !== null
                ? dates.formatDay(cycle.latestStart)
                : t("ui.period-days-logged"),
          }
        : {
            id: "cycle",
            destination: "cycle",
            className: "feature report-overview-tile program-cycle",
            title: t("ui.report-track-cycle"),
            art: "cycle",
            subtitle: emptyText,
            empty: true,
          },
    );
  }

  // Shared category order: medicine, water, sleep, appointments, routines,
  // health, cycle. Tiles without any logged data in the period are hidden
  // instead of repeating "no records in this period" cards.
  const tileOrder = [
    "doses",
    "water",
    "sleep",
    "visits",
    "routines",
    "health",
    "cycle",
  ];
  const activeTiles = tiles
    .filter((tile) => !tile.empty)
    .sort((a, b) => tileOrder.indexOf(a.id) - tileOrder.indexOf(b.id));

  const summaryHighlights: { id: string; label: string; value: string }[] = [];
  if (has("doses") && doseTotal > 0) {
    summaryHighlights.push({
      id: "doses",
      label: t("ui.report-track-medicine"),
      value: t(
        "ui.value-of-value",
        formatNumber(doses.taken),
        formatNumber(doseTotal),
      ),
    });
  }
  if (has("water") && water.daysLogged > 0) {
    summaryHighlights.push({
      id: "water",
      label: t("ui.report-track-water"),
      value: t("ui.value-ml", formatNumber(waterAverage)),
    });
  }
  if (has("sleep") && sleep !== null && sleep.average !== null && sleep.nights > 0) {
    summaryHighlights.push({
      id: "sleep",
      label: t("ui.report-track-sleep"),
      value: sleepDuration(sleep.average),
    });
  }
  if (has("visits") && visitTotal > 0) {
    summaryHighlights.push({
      id: "visits",
      label: t("ui.visits"),
      value: formatNumber(visits.attended),
    });
  }
  if (has("routines") && routineTotal > 0) {
    summaryHighlights.push({
      id: "routines",
      label: t("ui.report-track-routine"),
      value: t(
        "ui.value-of-value",
        formatNumber(routines.completed),
        formatNumber(routineTotal),
      ),
    });
  }
  if (!view && has("health") && health !== null && health.count > 0) {
    summaryHighlights.push({
      id: "health",
      label: health.label ?? t("ui.report-track-health"),
      value: health.value ?? formatNumber(health.count),
    });
  }
  if (has("cycle") && cycle !== null && cycle.days > 0) {
    summaryHighlights.push({
      id: "cycle",
      label: t("ui.report-track-cycle"),
      value: formatNumber(cycle.days),
    });
  }

  const canQuickLog =
    !view ||
    view.canAdd("medicine") ||
    view.canAdd("visit") ||
    view.canAdd("routine") ||
    view.canRecord("water", view.today) ||
    view.canRecord("cycle", view.today);

  return (
    <section
      id="reports-overview"
      className="reports-overview"
      aria-label={t("ui.report-overview")}
    >
      {activeTiles.length === 0 ? (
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
      ) : (
        <>
          {summaryHighlights.length > 0 && (
            <div className="reports-summary-strip">
              {summaryHighlights.slice(0, 3).map((item) => (
                <span key={item.id} className="reports-summary-item">
                  <span className="reports-summary-label">{item.label}</span>{" "}
                  <strong>{item.value}</strong>
                </span>
              ))}
            </div>
          )}

          {adherence !== null && (
            <div className="reports-adherence-bar">
              <div className="reports-adherence-row">
                <span>{t("ui.report-adherence")}</span>
                <strong>{formatWholeRatio(adherence)}</strong>
              </div>
              <progress
                className="report-progress reports-adherence-progress"
                max={1}
                value={adherence}
                aria-label={t("ui.report-adherence")}
              />
            </div>
          )}

          {activeTiles.length > 0 && (
            <div className="reports-overview-grid">
              {activeTiles.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  className={tile.className}
                  data-destination={tile.destination}
                  data-module={tile.id}
                  data-tone={tile.tone}
                >
                  <div className="report-overview-tile-head">
                    <TileArt art={tile.art} imageSrc={tile.imageSrc} />
                    <span className="report-overview-tile-title">{tile.title}</span>
                  </div>
                  <div className="report-overview-tile-body">
                    {tile.value ? (
                      <strong className="report-overview-tile-value">
                        {tile.value}
                        {tile.unit ? (
                          <span className="report-overview-tile-unit">
                            {" "}
                            {tile.unit}
                          </span>
                        ) : null}
                      </strong>
                    ) : null}
                    <span className="report-overview-tile-subtitle">
                      {tile.subtitle}
                    </span>
                  </div>
                  {tile.progress !== undefined && (
                    <progress
                      className="report-progress report-overview-tile-progress"
                      max={1}
                      value={tile.progress}
                      aria-label={tile.progressLabel}
                    />
                  )}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
