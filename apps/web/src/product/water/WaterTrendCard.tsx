import { useMemo, useState } from "react";
import { isoDay } from "@medora/domain/browser/care-index";
import { PeriodBar } from "../shared/PeriodBar";
import {
  localDigits,
  locale,
  t,
  weekIndex,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import type { WaterEntry } from "./WaterEntries";

type Period = "day" | "week" | "month";

interface Props {
  selectedDay: number;
  today: number;
  goal: number;
  index: {
    waterOn(day: number): Iterable<WaterEntry>;
    waterTotal(day: number): number;
  };
  formatShortDate(day: number): string;
  formatDay(day: number): string;
  onOpenDate?: (() => void) | undefined;
}

const fmt = new Intl.NumberFormat(locale).format;
const isFa = locale.startsWith("fa");

export function WaterTrendCard({
  selectedDay,
  today,
  goal,
  index,
  formatShortDate,
  formatDay,
  onOpenDate,
}: Props) {
  const [period, setPeriod] = useState<Period>("week");
  const [offset, setOffset] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const range = useMemo(() => {
    const anchor = selectedDay;
    if (period === "day") {
      const d = anchor + offset;
      return { first: d, last: d, days: [d] };
    }
    if (period === "week") {
      const start = anchor - weekIndex(anchor) + offset * 7;
      return {
        first: start,
        last: start + 6,
        days: Array.from({ length: 7 }, (_, i) => start + i),
      };
    }
    const last = anchor + offset * 30;
    const first = last - 29;
    return {
      first,
      last,
      days: Array.from({ length: 30 }, (_, i) => first + i),
    };
  }, [period, offset, selectedDay]);

  // Day view: hourly buckets (0..23); Week/Month: daily totals
  const bars = useMemo(() => {
    if (period === "day") {
      const buckets = Array.from({ length: 24 }, () => 0);
      for (const entry of index.waterOn(range.first)) {
        const h = Number((entry.time ?? "").split(":")[0]);
        if (Number.isInteger(h) && h >= 0 && h < 24) {
          buckets[h] = (buckets[h] ?? 0) + entry.amount;
        }
      }
      return buckets.map((value, hour) => ({
        key: `h-${hour}`,
        day: range.first,
        value,
        label: `${localDigits(String(hour).padStart(2, "0"))}:00`,
      }));
    }
    return range.days.map((day) => ({
      key: `d-${day}`,
      day,
      value: index.waterTotal(day),
      label: formatDay(day),
    }));
  }, [period, range, index, formatDay]);

  const totalSum = bars.reduce((sum, b) => sum + b.value, 0);
  const nonZeroDays =
    period === "day" ? (totalSum > 0 ? 1 : 0) : bars.filter((b) => b.value > 0).length;
  const average = nonZeroDays > 0 ? Math.round(totalSum / nonZeroDays) : 0;

  const refMax = period === "day" ? Math.max(500, ...bars.map((b) => b.value)) : Math.max(goal, ...bars.map((b) => b.value), 500);
  const scaleMax = Math.ceil(refMax / 250) * 250;

  const width = 340;
  const height = 138;
  const padStart = 42;
  const padEnd = 10;
  const padTop = 12;
  const padBot = 8;
  const plotW = width - padStart - padEnd;
  const plotH = height - padTop - padBot;

  const yOf = (val: number) => padTop + plotH - (val / scaleMax) * plotH;
  const stepW = plotW / bars.length;
  const barW = Math.max(4, Math.min(24, stepW * 0.62));

  const activeBar =
    activeIndex !== null && bars[activeIndex] ? bars[activeIndex] : null;

  const canGoNext = range.last < today;
  const rangeLabel =
    period === "day"
      ? formatDay(range.first)
      : `${formatShortDate(range.first)} — ${formatShortDate(range.last)}`;

  return (
    <div className="water-trend-inner">
      <div className="water-trend-head">
        <h2>{isFa ? "روند آب" : "Water trend"}</h2>
      </div>

      <PeriodBar
        label={rangeLabel}
        anchorDay={range.last}
        maxDay={today}
        canGoNext={canGoNext}
        isToday={!canGoNext && offset === 0}
        mode={period}
        modeOptions={[
          { value: "day", label: t("ui.health-period-day") },
          { value: "week", label: t("ui.sleep-week") },
          { value: "month", label: t("ui.sleep-month") },
        ]}
        onOpenDate={onOpenDate}
        onResetToday={() => {
          setOffset(0);
          setActiveIndex(null);
          if (period === "day") {
            const reset = document.getElementById("today-reset") as HTMLButtonElement | null;
            reset?.click();
          }
        }}
        onShift={(dir) => {
          setActiveIndex(null);
          if (period === "day") {
            const arrow = document.querySelector<HTMLButtonElement>(
              `[data-day-host="water"] [data-date-arrow="${dir < 0 ? "previous" : "next"}"]`,
            );
            if (arrow) {
              setOffset(0);
              arrow.click();
              return;
            }
          }
          setOffset((o) => o + dir);
        }}
        onModeChange={(next) => {
          setPeriod(next);
          setOffset(0);
          setActiveIndex(null);
        }}
      />

      <p className="water-trend-summary">
        {period === "day"
          ? isFa
            ? `مجموع: ${fmt(totalSum)} میلی‌لیتر · هدف: ${fmt(goal)} میلی‌لیتر`
            : `Total: ${fmt(totalSum)} ml · Goal: ${fmt(goal)} ml`
          : nonZeroDays > 0
            ? isFa
              ? `میانگین: ${fmt(average)} میلی‌لیتر در ${fmt(nonZeroDays)} روز · هدف: ${fmt(goal)}`
              : `Avg: ${fmt(average)} ml across ${fmt(nonZeroDays)} days · Goal: ${fmt(goal)}`
            : t("ui.no-water-logged-for-this-day")}
      </p>

      {activeBar && (
        <div className="water-readout">
          <span>{activeBar.label}</span>
          <strong>
            {fmt(activeBar.value)} {t("ui.ml")}
          </strong>
        </div>
      )}

      <div className="water-chart-block">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="water-svg"
          role="img"
          aria-label={isFa ? "نمودار مصرف آب" : "Water intake chart"}
        >
          {[0, Math.round(scaleMax / 2), scaleMax].map((tick) => {
            const y = yOf(tick);
            return (
              <g key={tick}>
                <line
                  x1={padStart}
                  y1={y}
                  x2={width - padEnd}
                  y2={y}
                  className="water-grid"
                />
                <text
                  x={padStart - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="water-axis"
                >
                  {fmt(tick)}
                </text>
              </g>
            );
          })}
          {period !== "day" && goal <= scaleMax && (
            <line
              x1={padStart}
              y1={yOf(goal)}
              x2={width - padEnd}
              y2={yOf(goal)}
              className="water-goal-line"
            />
          )}
          {bars.map((bar, idx) => {
            const x = padStart + idx * stepW + (stepW - barW) / 2;
            const isZero = bar.value <= 0;
            const h = isZero ? 3 : Math.max(4, plotH - (yOf(bar.value) - padTop));
            const y = padTop + plotH - h;
            const isActive = activeIndex === idx;
            return (
              <g
                key={bar.key}
                className="water-hit"
                onClick={() => {
                  setActiveIndex(isActive ? null : idx);
                  if (period !== "day" && bar.day !== selectedDay) {
                    const input = document.getElementById("day") as HTMLInputElement | null;
                    if (input) {
                      input.value = isoDay(bar.day);
                      input.dispatchEvent(new Event("change", { bubbles: true }));
                    }
                  }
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
                  rx={Math.min(6, barW / 2)}
                  className={`water-bar${isZero ? " is-empty" : ""}${isActive ? " is-active" : ""}`}
                />
              </g>
            );
          })}
        </svg>
        <div className="water-x-axis">
          <span>
            {period === "day" ? localDigits("00:00") : formatShortDate(range.first)}
          </span>
          <span>
            {period === "day" ? localDigits("23:00") : formatShortDate(range.last)}
          </span>
        </div>
      </div>
    </div>
  );
}
