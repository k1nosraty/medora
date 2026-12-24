import {
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { smoothPath, timeMinutes } from "../shared/chart";
import { EmptyState } from "../shared/EmptyState";
import {
  formatNumber,
  metricUnit,
  type HealthPoint,
  type PeriodMode,
} from "./format";
import type { HealthKind } from "./model";

export function OneUiChart({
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
  points: HealthPoint[];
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
        <EmptyState message={t("ui.health-empty-range")} />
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
  const tsOf = (point: HealthPoint) => point.day * 1440 + timeMinutes(point.time);
  const xAt = (point: HealthPoint) =>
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
            const label = `${formatDay(point.day)} · ${localDigits(point.time)} · ${localDigits(`${Math.round(point.value)}/${Math.round(point.secondary ?? point.value)}`)} ${t("ui.health-unit-mmhg")}`;
            return (
              <g
                key={point.id}
                className="sh-hit"
                role="button"
                tabIndex={0}
                aria-label={label}
                onClick={() => onSelect(point.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(point.id);
                  }
                }}
              >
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
              const ctx = metric === "glucose" ? point.row.context : undefined;
              const ctxClass = ctx ? ` ctx-${ctx}` : "";
              const r = isSel ? 5 : 3.8;
              const ctxText = ctx ? ` · ${t(`ui.health-context-${ctx}`)}` : "";
              const label = `${formatDay(point.day)} · ${localDigits(point.time)} · ${formatNumber(point.value, decimals)} ${metricUnit(metric)}${ctxText}`;
              return (
                <g
                  key={point.id}
                  className="sh-hit"
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  onClick={() => onSelect(point.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(point.id);
                    }
                  }}
                >
                  <circle cx={cx} cy={cy} r="14" fill="transparent" />
                  {isSel && (
                    <circle cx={cx} cy={cy} r="8" className={`sh-halo${ctxClass}`} />
                  )}
                  {ctx === "after_meal" ? (
                    <polygon
                      points={`${cx},${cy - r - 1} ${cx + r + 1},${cy} ${cx},${cy + r + 1} ${cx - r - 1},${cy}`}
                      className={`sh-dot${ctxClass}${isSel ? " is-active" : ""}`}
                    />
                  ) : ctx === "random" ? (
                    <rect
                      x={cx - r}
                      y={cy - r}
                      width={r * 2}
                      height={r * 2}
                      rx="1.2"
                      className={`sh-dot${ctxClass}${isSel ? " is-active" : ""}`}
                    />
                  ) : (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      className={`sh-dot${ctxClass}${isSel ? " is-active" : ""}`}
                    />
                  )}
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
