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
import type { HealthEntryTab } from "./HealthForm";
import type { HealthKind, HealthRecord } from "./model";

const metricTabs: HealthKind[] = ["weight", "bp", "glucose", "temp"];
const periodModes = ["day", "week", "month"] as const;
type PeriodMode = (typeof periodModes)[number];

function weekStart(day: number) {
  // JS day 0=Sun..6=Sat; epoch day 0 (1970-01-01) was Thursday (4)
  const dow = (((day + 4) % 7) + 7) % 7;
  const startDow = language === "fa" ? 6 : 0; // Saturday in FA, Sunday in EN
  return day - ((dow - startDow + 7) % 7);
}

function monthBounds(day: number, dates: ReturnType<typeof calendarFormat>) {
  const start = dates.monthStart(day);
  const label = dates.month(start);
  let end = start;
  while (dates.month(end + 1) === label) end += 1;
  return { start, end, label };
}

interface Point {
  id: string;
  day: number;
  time: string;
  value: number;
  secondary?: number | undefined;
  row: HealthRecord;
}

function formatNumber(value: number, decimals = 1) {
  const rounded =
    decimals === 0
      ? String(Math.round(value))
      : value.toFixed(decimals).replace(/\.0$/, "");
  return localDigits(rounded);
}

function healthyWeightRange(heightCm?: number) {
  if (!heightCm || heightCm < 30 || heightCm > 300) return null;
  const meters = heightCm / 100;
  const sq = meters * meters;
  return { min: 18.5 * sq, max: 24.9 * sq };
}

function smoothPath(coords: { x: number; y: number }[]) {
  if (coords.length < 2) return "";
  let d = `M${coords[0]!.x.toFixed(1)},${coords[0]!.y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const mx = (prev.x + curr.x) / 2;
    d += ` C${mx.toFixed(1)},${prev.y.toFixed(1)} ${mx.toFixed(1)},${curr.y.toFixed(1)} ${curr.x.toFixed(1)},${curr.y.toFixed(1)}`;
  }
  return d;
}

function formatValue(row: HealthRecord) {
  if (row.kind === "weight" && row.weightKg !== undefined) {
    return `${formatNumber(row.weightKg)} ${t("ui.health-unit-kg")}`;
  }
  if (
    row.kind === "bp" &&
    row.systolic !== undefined &&
    row.diastolic !== undefined
  ) {
    const base = `${localDigits(`${row.systolic}/${row.diastolic}`)} ${t("ui.health-unit-mmhg")}`;
    return row.pulse ? `${base} · ${localDigits(row.pulse)} bpm` : base;
  }
  if (row.kind === "glucose" && row.glucoseMgDl !== undefined) {
    const ctx = row.context ? ` · ${t(`ui.health-context-${row.context}`)}` : "";
    return `${formatNumber(row.glucoseMgDl, 0)} ${t("ui.health-unit-mgdl")}${ctx}`;
  }
  if (row.kind === "temp" && row.tempC !== undefined) {
    return `${formatNumber(row.tempC)} °C`;
  }
  return "";
}

function metricUnit(metric: HealthKind) {
  if (metric === "weight") return t("ui.health-unit-kg");
  if (metric === "bp") return t("ui.health-unit-mmhg");
  if (metric === "glucose") return t("ui.health-unit-mgdl");
  return "°C";
}

function BmiGauge({
  bmi,
  heightCm,
}: {
  bmi: { value: number; rounded: string; category: string };
  heightCm?: number | undefined;
}) {
  const clamped = Math.max(15, Math.min(35, bmi.value));
  const percent = ((clamped - 15) / 20) * 100;
  const ideal = healthyWeightRange(heightCm);
  return (
    <div className="sh-bmi">
      <div className="sh-bmi-head">
        <span>{t("ui.health-bmi-current")}</span>
        <strong>
          {localDigits(bmi.rounded)}{" "}
          <em className={`sh-badge is-${bmi.category}`}>
            {t(`ui.health-bmi-${bmi.category}`)}
          </em>
        </strong>
      </div>
      <div className="sh-bmi-track" aria-hidden="true">
        <span className="bmi-under" />
        <span className="bmi-normal" />
        <span className="bmi-over" />
        <span className="bmi-obese" />
        <span
          className="sh-bmi-pin"
          style={{ insetInlineStart: `${percent.toFixed(1)}%` }}
        />
      </div>
      <div className="sh-bmi-ticks" aria-hidden="true">
        <span>{localDigits("15")}</span>
        <span>{localDigits("18.5")}</span>
        <span>{localDigits("25")}</span>
        <span>{localDigits("30")}</span>
        <span>{localDigits("35")}</span>
      </div>
      {ideal && (
        <p className="sh-ideal-note">
          {t(
            "ui.health-ideal-weight-range",
            formatNumber(ideal.min),
            formatNumber(ideal.max),
          )}
        </p>
      )}
    </div>
  );
}

function timeMinutes(time: string) {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
}

function OneUiChart({
  points,
  metric,
  decimals,
  fromDay,
  toDay,
  mode,
  formatDay,
  selectedId,
  onSelect,
}: {
  points: Point[];
  metric: HealthKind;
  decimals: number;
  fromDay: number;
  toDay: number;
  mode: PeriodMode;
  formatDay(day: number): string;
  selectedId: string | null;
  onSelect(id: string): void;
}) {
  if (points.length === 0) {
    return (
      <div className="sh-empty-chart">
        <p className="quiet">{t("ui.health-empty-range")}</p>
      </div>
    );
  }

  const width = 340;
  const height = 176;
  const padStart = 36;
  const padEnd = 16;
  const padTop = 18;
  const padBottom = 12;
  const plotW = width - padStart - padEnd;
  const plotH = height - padTop - padBottom;

  const allValues = points.flatMap((point) =>
    point.secondary !== undefined
      ? [point.value, point.secondary]
      : [point.value],
  );
  if (metric === "temp") allValues.push(37.5);
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const padVal = Math.max((rawMax - rawMin) * 0.2, decimals === 0 ? 5 : 0.5);
  const minV = rawMin - padVal;
  const maxV = rawMax + padVal;
  const span = maxV - minV || 1;

  const startTs = fromDay * 1440;
  const endTs = (toDay + 1) * 1440;
  const tsSpan = Math.max(1, endTs - startTs);
  const tsOf = (point: Point) => point.day * 1440 + timeMinutes(point.time);
  const xAt = (point: Point) =>
    padStart + Math.max(0, Math.min(1, (tsOf(point) - startTs) / tsSpan)) * plotW;
  const yAt = (value: number) => padTop + ((maxV - value) / span) * plotH;

  const activeIndex = Math.max(
    0,
    selectedId
      ? points.findIndex((p) => p.id === selectedId)
      : points.length - 1,
  );
  const activePoint = points[activeIndex]!;

  const coords = points.map((point) => ({
    x: xAt(point),
    y: yAt(point.value),
  }));
  const curve = smoothPath(coords);
  const area =
    coords.length > 1
      ? `${curve} L${coords[coords.length - 1]!.x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${coords[0]!.x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";
  const gradId = `sh-grad-${metric}`;

  const isCustomSelected = selectedId !== null;
  return (
    <div className="sh-chart-shell">
      {isCustomSelected && (
        <div className="sh-readout">
          <span className="sh-readout-date">
            {formatDay(activePoint.day)} · {localDigits(activePoint.time)}
          </span>
          <strong className="sh-readout-val">
            {metric === "bp" && activePoint.secondary !== undefined
              ? `${localDigits(`${Math.round(activePoint.value)}/${Math.round(activePoint.secondary)}`)} ${t("ui.health-unit-mmhg")}`
              : `${formatNumber(activePoint.value, decimals)} ${metricUnit(metric)}`}
          </strong>
        </div>
      )}

      <svg viewBox={`0 0 ${width} ${height}`} className="sh-svg" role="img">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--category-health-bar)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--category-health-bar)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[maxV, (minV + maxV) / 2, minV].map((val, idx) => {
          const y = yAt(val);
          return (
            <g key={idx}>
              <line x1={padStart} y1={y} x2={width - padEnd} y2={y} className="sh-grid" />
              <text x={padStart - 8} y={y + 3.5} textAnchor="end" className="sh-axis">
                {formatNumber(val, decimals)}
              </text>
            </g>
          );
        })}

        {metric === "temp" && (
          <line
            x1={padStart}
            y1={yAt(37.5)}
            x2={width - padEnd}
            y2={yAt(37.5)}
            className="sh-temp-ref"
          />
        )}

        <line
          x1={xAt(activePoint)}
          y1={padTop}
          x2={xAt(activePoint)}
          y2={padTop + plotH}
          className="sh-guide"
        />

        {metric === "bp" ? (
          points.map((point, index) => {
            const cx = xAt(point);
            const yTop = yAt(point.value);
            const yBot = yAt(point.secondary ?? point.value);
            const isSel = index === activeIndex;
            const barW = points.length <= 7 ? 12 : 8;
            return (
              <g key={point.id} className="sh-hit" onClick={() => onSelect(point.id)}>
                <rect x={cx - 12} y={padTop} width="24" height={plotH} fill="transparent" />
                <rect
                  x={cx - barW / 2}
                  y={yTop}
                  width={barW}
                  height={Math.max(barW, yBot - yTop)}
                  rx={barW / 2}
                  className={`sh-bp-capsule${isSel ? " is-active" : ""}`}
                />
              </g>
            );
          })
        ) : (
          <>
            {metric !== "glucose" && area && <path d={area} fill={`url(#${gradId})`} />}
            {metric !== "glucose" && curve && <path d={curve} className="sh-curve" />}
            {points.map((point, index) => {
              const cx = coords[index]!.x;
              const cy = coords[index]!.y;
              const isSel = index === activeIndex;
              const ctxClass =
                metric === "glucose" && point.row.context
                  ? ` ctx-${point.row.context}`
                  : "";
              return (
                <g key={point.id} className="sh-hit" onClick={() => onSelect(point.id)}>
                  <circle cx={cx} cy={cy} r="14" fill="transparent" />
                  {isSel && (
                    <circle cx={cx} cy={cy} r="8" className={`sh-halo${ctxClass}`} />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSel ? 5 : 3.8}
                    className={`sh-dot${ctxClass}${isSel ? " is-active" : ""}`}
                  />
                </g>
              );
            })}
          </>
        )}

      </svg>

      <div className="sh-x-axis">
        <span dir="auto">{mode === "day" ? localDigits("00:00") : formatDay(fromDay)}</span>
        <span dir="auto">{mode === "day" ? localDigits("24:00") : formatDay(toDay)}</span>
      </div>

      {metric === "glucose" && (
        <div className="sh-legend">
          <span className="legend-ctx ctx-fasting">{t("ui.health-context-fasting")}</span>
          <span className="legend-ctx ctx-after_meal">{t("ui.health-context-after_meal")}</span>
          <span className="legend-ctx ctx-random">{t("ui.health-context-random")}</span>
        </div>
      )}
    </div>
  );
}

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
  const wStart = weekStart(anchorDay);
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
