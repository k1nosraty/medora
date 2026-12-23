import { useEffect, useRef, useState } from "react";
import {
  computeBmi,
  healthSeries,
  latestOfKind,
  sortHealthRecords,
  summarizeHealthSeries,
} from "@medora/domain/browser/health";
import {
  language,
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { isoDay as iso } from "@medora/domain/browser/care-index";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import { dayNumber } from "../../../product-assets/public/medication/shared/ui/dates.js";
import { PlanArtwork } from "../PlanCard";
import type { CareState } from "../productState";
import { monthBounds, weekStart } from "../shared/dateRange";
import { BmiGauge } from "./BmiGauge";
import {
  formatNumber,
  formatValue,
  metricUnit,
  type HealthPoint as Point,
  type PeriodMode,
} from "./format";
import { OneUiChart } from "./HealthChart";
import type { HealthEntryTab } from "./HealthForm";
import type { HealthKind, HealthRecord } from "./model";

const metricTabs: HealthKind[] = ["weight", "bp", "glucose", "temp"];
const periodModes = ["day", "week", "month"] as const;

export function HealthScreen({
  state,
  today,
  dates,
  formatDay,
  refreshFields,
  onAdd,
  onEdit,
  onDelete,
  onOpenSettings,
}: {
  state: CareState;
  today: number;
  dates: ReturnType<typeof calendarFormat>;
  formatDay(day: number): string;
  refreshFields(container: HTMLElement): void;
  onAdd(kind: HealthEntryTab): void;
  onEdit(record: HealthRecord): void;
  onDelete(record: HealthRecord): void;
  onOpenSettings(): void;
}) {
  const [metric, setMetric] = useState<HealthKind>("weight");
  const [mode, setMode] = useState<PeriodMode>("month");
  const [anchorDay, setAnchorDay] = useState<number>(today);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const periodPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (periodPickerRef.current) refreshFields(periodPickerRef.current);
  }, [anchorDay, refreshFields]);

  const heightCm = state.personalProfile?.heightCm;
  const profile = state.healthProfile ?? {};
  const records = state.healthRecords ?? {};

  const month = monthBounds(anchorDay, dates);
  const wStart = weekStart(anchorDay, language);
  const fromDay = mode === "day" ? anchorDay : mode === "week" ? wStart : month.start;
  const toDay = mode === "day" ? anchorDay : mode === "week" ? wStart + 6 : month.end;
  const periodLabel =
    mode === "day"
      ? formatDay(anchorDay)
      : mode === "week"
        ? `${dates.shortDate(fromDay)} — ${dates.shortDate(toDay)}`
        : month.label;

  const canGoNext = toDay < today;
  const shiftPeriod = (dir: -1 | 1) => {
    let next = anchorDay;
    if (mode === "day") next = anchorDay + dir;
    else if (mode === "week") next = anchorDay + dir * 7;
    else next = dir < 0 ? month.start - 1 : month.end + 1;
    if (next > today) next = today;
    if (next !== anchorDay) {
      setAnchorDay(next);
      setSelectedId(null);
    }
  };

  const points = healthSeries(records, metric, fromDay, toDay, heightCm) as Point[];
  const summary = summarizeHealthSeries(points);
  const allSorted = sortHealthRecords(records);

  const latestWeight = latestOfKind(records, "weight") as HealthRecord | null;
  const latestBp = latestOfKind(records, "bp") as HealthRecord | null;
  const latestGlucose = latestOfKind(records, "glucose") as HealthRecord | null;
  const latestTemp = latestOfKind(records, "temp") as HealthRecord | null;
  const latestBmi =
    latestWeight?.weightKg !== undefined && heightCm !== undefined
      ? computeBmi(latestWeight.weightKg, heightCm)
      : null;

  const bpPulseValues =
    metric === "bp"
      ? points
          .map((p) => p.row.pulse)
          .filter((v): v is number => v !== undefined)
      : [];
  const avgPulse = bpPulseValues.length
    ? bpPulseValues.reduce((acc, v) => acc + v, 0) / bpPulseValues.length
    : null;

  const filteredHistory = allSorted.filter(
    (row) => row.kind === metric && row.day >= fromDay && row.day <= toDay,
  );
  const decimals = metric === "glucose" || metric === "bp" ? 0 : 1;

  const heroValue =
    metric === "bp"
      ? points.length && points[points.length - 1]!.secondary !== undefined
        ? localDigits(
            `${Math.round(points[points.length - 1]!.value)}/${Math.round(points[points.length - 1]!.secondary!)}`,
          )
        : "—"
      : summary.latest !== null
        ? formatNumber(summary.latest, decimals)
        : "—";

  const snapshotCards: {
    key: string;
    art: string;
    label: string;
    value: string;
    sub: string;
    actionLabel: string;
    selected: boolean;
    isEdit?: boolean;
    onSelect(): void;
    onAction(): void;
  }[] = [
    {
      key: "weight",
      art: "health-weight",
      label: t("ui.health-kind-weight"),
      value:
        latestWeight?.weightKg !== undefined
          ? `${formatNumber(latestWeight.weightKg)} ${t("ui.health-unit-kg")}`
          : "—",
      sub: latestWeight ? formatDay(latestWeight.day) : t("ui.health-not-set"),
      actionLabel: `${t("ui.health-add-entry")} ${t("ui.health-kind-weight")}`,
      selected: metric === "weight",
      onSelect: () => selectMetric("weight"),
      onAction: () => onAdd("weight"),
    },
    {
      key: "height",
      art: "health-height",
      label: t("ui.health-kind-height"),
      value: heightCm ? `${formatNumber(heightCm)} cm` : "—",
      sub: heightCm ? t("ui.edit") : t("ui.health-not-set"),
      actionLabel: `${t("ui.edit")} ${t("ui.health-kind-height")}`,
      selected: false,
      isEdit: true,
      onSelect: () => onAdd("height"),
      onAction: () => onAdd("height"),
    },
    {
      key: "bloodGroup",
      art: "health-blood",
      label: t("ui.health-blood-group"),
      value: profile.bloodGroup || "—",
      sub: profile.bloodGroup ? t("ui.edit") : t("ui.health-not-set"),
      actionLabel: `${t("ui.edit")} ${t("ui.health-blood-group")}`,
      selected: false,
      isEdit: true,
      onSelect: onOpenSettings,
      onAction: onOpenSettings,
    },
    {
      key: "bp",
      art: "health-main",
      label: t("ui.health-kind-bp"),
      value:
        latestBp?.systolic !== undefined && latestBp?.diastolic !== undefined
          ? localDigits(`${latestBp.systolic}/${latestBp.diastolic}`)
          : "—",
      sub: latestBp ? formatDay(latestBp.day) : t("ui.health-not-set"),
      actionLabel: `${t("ui.health-add-entry")} ${t("ui.health-kind-bp")}`,
      selected: metric === "bp",
      onSelect: () => selectMetric("bp"),
      onAction: () => onAdd("bp"),
    },
    {
      key: "glucose",
      art: "health-glucose",
      label: t("ui.health-kind-glucose"),
      value:
        latestGlucose?.glucoseMgDl !== undefined
          ? `${formatNumber(latestGlucose.glucoseMgDl, 0)} mg/dL`
          : "—",
      sub: latestGlucose ? formatDay(latestGlucose.day) : t("ui.health-not-set"),
      actionLabel: `${t("ui.health-add-entry")} ${t("ui.health-kind-glucose")}`,
      selected: metric === "glucose",
      onSelect: () => selectMetric("glucose"),
      onAction: () => onAdd("glucose"),
    },
    {
      key: "temp",
      art: "health-temp",
      label: t("ui.health-kind-temp"),
      value:
        latestTemp?.tempC !== undefined
          ? `${formatNumber(latestTemp.tempC)} °C`
          : "—",
      sub: latestTemp ? formatDay(latestTemp.day) : t("ui.health-not-set"),
      actionLabel: `${t("ui.health-add-entry")} ${t("ui.health-kind-temp")}`,
      selected: metric === "temp",
      onSelect: () => selectMetric("temp"),
      onAction: () => onAdd("temp"),
    },
  ];

  const selectMetric = (next: HealthKind) => {
    setMetric(next);
    setSelectedId(null);
  };

  return (
    <div className="health-screen">
      <section className="health-banner program-health">
        <div className="health-banner-top">
          <div className="health-banner-copy">
            <h2>{t("ui.health")}</h2>
            <p className="health-kicker">{t("ui.health-optional-hint")}</p>
            <button
              type="button"
              className="secondary plan-panel-add"
              onClick={() => onAdd(metric)}
            >
              <svg aria-hidden="true">
                <use href="#i-plus" />
              </svg>
              {t("ui.health-add-entry")}
            </button>
          </div>
          <PlanArtwork id="health-main" className="health-banner-art" />
        </div>

        <div className="health-snapshot-grid is-six" aria-label={t("ui.health")}>
          {snapshotCards.map((card) => (
            <div
              key={card.key}
              className={`health-snap-card${card.selected ? " is-selected" : ""}`}
            >
              <PlanArtwork id={card.art} className="health-snap-bg-art" />
              <button
                type="button"
                className="health-snap-main"
                onClick={card.onSelect}
              >
                <span className="health-snap-label">{card.label}</span>
                <strong className="health-snap-value">{card.value}</strong>
                <small className="health-snap-sub">{card.sub}</small>
              </button>
              <button
                type="button"
                className="health-snap-add"
                aria-label={card.actionLabel}
                onClick={card.onAction}
              >
                <svg aria-hidden="true">
                  <use href={card.isEdit ? "#i-edit" : "#i-plus"} />
                </svg>
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="sh-report-card">
        <div className="sh-segmented" role="tablist">
          {metricTabs.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              className={metric === item ? "is-active" : ""}
              aria-selected={metric === item}
              onClick={() => selectMetric(item)}
            >
              {t(`ui.health-metric-${item}`)}
            </button>
          ))}
        </div>

        <div className="sh-hero-row">
          <div className="sh-hero-value">
            <strong>{heroValue}</strong>
            <span>{metricUnit(metric)}</span>
          </div>
          {metric === "weight" && latestBmi ? (
            <span className={`sh-badge is-${latestBmi.category}`}>
              BMI {localDigits(latestBmi.rounded)} · {t(`ui.health-bmi-${latestBmi.category}`)}
            </span>
          ) : summary.delta !== null && metric !== "bp" ? (
            <span className="sh-badge is-delta">
              {summary.delta > 0 ? "+" : ""}
              {formatNumber(summary.delta, decimals)}
            </span>
          ) : null}
        </div>

        <div className="sh-period-bar">
          <div className="sh-period-nav">
            <button
              type="button"
              className="sh-period-arrow"
              aria-label={t("ui.previous-chart-period")}
              onClick={() => shiftPeriod(-1)}
            >
              ‹
            </button>
            <div ref={periodPickerRef} className="sh-period-picker" data-picker-host="">
              <label className="sh-period-label-wrap">
                <span className="sh-period-label">{periodLabel}</span>
                <input
                  id="health-period-day"
                  type="date"
                  className="sh-date-input"
                  max={iso(today)}
                  value={iso(anchorDay)}
                  aria-label={t("ui.date")}
                  hidden
                  onChange={(event) => {
                    const val = event.currentTarget.value;
                    if (!val) return;
                    const next = Math.min(today, dayNumber(val));
                    setAnchorDay(next);
                    setSelectedId(null);
                  }}
                />
              </label>
              <button
                type="button"
                className="picker-field sh-period-trigger"
                aria-label={t("ui.date")}
              />
            </div>
            <button
              type="button"
              className="sh-period-arrow"
              aria-label={t("ui.next-chart-period")}
              disabled={!canGoNext}
              onClick={() => shiftPeriod(1)}
            >
              ›
            </button>
          </div>
          <div className="sh-period-toggle" role="tablist">
            {periodModes.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                className={mode === item ? "is-active" : ""}
                aria-selected={mode === item}
                onClick={() => {
                  setMode(item);
                  setAnchorDay(today);
                  setSelectedId(null);
                }}
              >
                {t(`ui.health-period-${item}`)}
              </button>
            ))}
          </div>
        </div>

        <OneUiChart
          points={points}
          metric={metric}
          decimals={decimals}
          fromDay={fromDay}
          toDay={toDay}
          mode={mode}
          formatDay={formatDay}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />

        {metric === "weight" && (
          <>
            <div className="sh-divider" />
            {latestBmi ? (
              <BmiGauge bmi={latestBmi} heightCm={heightCm} />
            ) : (
              <p className="quiet health-empty">{t("ui.health-bmi-needs-data")}</p>
            )}
          </>
        )}

        <div className="sh-divider" />

        <dl className="sh-summary-row">
          <div>
            <dt>{t("ui.health-stat-avg")}</dt>
            <dd>{summary.avg !== null ? formatNumber(summary.avg, decimals) : "—"}</dd>
          </div>
          <div>
            <dt>{t("ui.health-stat-range")}</dt>
            <dd>
              {summary.min !== null && summary.max !== null
                ? `${formatNumber(summary.min, decimals)}–${formatNumber(summary.max, decimals)}`
                : "—"}
            </dd>
          </div>
          <div>
            <dt>
              {metric === "bp" && avgPulse !== null
                ? t("ui.health-avg-pulse")
                : t("ui.health-stat-change")}
            </dt>
            <dd>
              {metric === "bp" && avgPulse !== null
                ? `${formatNumber(avgPulse, 0)} bpm`
                : summary.delta !== null
                  ? `${summary.delta > 0 ? "+" : ""}${formatNumber(summary.delta, decimals)}`
                  : "—"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="sh-card">
        <header className="sh-card-head">
          <h3>{t("ui.health-history-title")}</h3>
          <button
            type="button"
            className="text-button"
            onClick={() => onAdd(metric)}
          >
            {t("ui.health-add-entry")}
          </button>
        </header>
        {filteredHistory.length === 0 ? (
          <p className="quiet health-empty">{t("ui.health-empty-history")}</p>
        ) : (
          <ul className="health-history">
            {filteredHistory.map((row) => (
              <li key={row.id} className="sh-history-row">
                <div className="health-row-main">
                  <strong>{formatValue(row)}</strong>
                  <small>
                    {formatDay(row.day)} · {localDigits(row.time)}
                  </small>
                  {row.note && <p className="health-row-note">{row.note}</p>}
                </div>
                <div className="health-row-actions">
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => onEdit(row)}
                  >
                    {t("ui.edit")}
                  </button>
                  <button
                    type="button"
                    className="text-button danger-text"
                    onClick={() => onDelete(row)}
                  >
                    {t("ui.delete")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
