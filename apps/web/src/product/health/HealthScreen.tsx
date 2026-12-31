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
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import { PlanArtwork } from "../PlanCard";
import type { CareState } from "../productState";
import { monthBounds, weekStart } from "../shared/dateRange";
import { EmptyState } from "../shared/EmptyState";
import { PeriodBar } from "../shared/PeriodBar";
import { SegmentedControl } from "../shared/SegmentedControl";
import { BmiGauge } from "./BmiGauge";
import {
  formatNumber,
  metricUnit,
  type HealthPoint as Point,
  type PeriodMode,
} from "./format";
import { OneUiChart } from "./HealthChart";
import { HealthHistory } from "./HealthHistory";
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
  const decimals =
    metric === "glucose" || metric === "bp" ? 0 : metric === "weight" ? 2 : 1;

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
          ? `${formatNumber(latestWeight.weightKg, 2)} ${t("ui.health-unit-kg")}`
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
      <section className="health-banner program-banner-surface program-health">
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
        <SegmentedControl
          className="sh-segmented"
          options={metricTabs.map((item) => ({
            value: item,
            label: t(`ui.health-metric-${item}`),
          }))}
          value={metric}
          onChange={selectMetric}
        />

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

        <PeriodBar
          pickerId="health-period-day"
          pickerRef={periodPickerRef}
          label={periodLabel}
          anchorDay={anchorDay}
          maxDay={today}
          canGoNext={canGoNext}
          isToday={anchorDay >= today}
          mode={mode}
          modeOptions={periodModes.map((item) => ({
            value: item,
            label: t(`ui.health-period-${item}`),
          }))}
          onShift={shiftPeriod}
          onResetToday={() => {
            setAnchorDay(today);
            setSelectedId(null);
          }}
          onPickDay={(next) => {
            setAnchorDay(next);
            setSelectedId(null);
          }}
          onModeChange={(item) => {
            setMode(item);
            setAnchorDay(today);
            setSelectedId(null);
          }}
        />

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
              <div className="health-bmi-empty">
                <EmptyState className="health-empty" message={t("ui.health-bmi-needs-data")} />
                <p className="quiet health-empty">{t("ui.health-bmi-hint")}</p>
              </div>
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

      <HealthHistory
        records={filteredHistory}
        formatDay={formatDay}
        onAdd={() => onAdd(metric)}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </div>
  );
}
