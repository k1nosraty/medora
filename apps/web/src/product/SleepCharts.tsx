import { useState } from "react";
import {
  localDigits,
  t,
} from "../../product-assets/public/medication/shared/i18n/locale.js";
import { sleepDuration } from "../../product-assets/public/medication/features/sleep/presentation.js";

export interface SleepCandle {
  id: string;
  day: number;
  startMs: number;
  endMs: number;
  zone: string;
  kind?: "main" | "nap";
  durationMin: number;
  startLabel: string;
  endLabel: string;
  dayLabel: string;
}

function localClockMinutes(ms: number, zone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: zone,
  }).formatToParts(ms);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

function isNapSession(candle: SleepCandle) {
  if (candle.kind === "nap") return true;
  const s = localClockMinutes(candle.startMs, candle.zone);
  return s >= 660 && s <= 1140 && candle.durationMin < 240; // 11:00..19:00 and < 4h
}

/**
 * Midnight-centered offset (minutes relative to 00:00) for week/month candle chart.
 * Evening hours (e.g. 22:00) become negative (-120); morning (07:00) positive (+420).
 */
function candleOffsetBounds(candle: SleepCandle) {
  const s = localClockMinutes(candle.startMs, candle.zone);
  const e = localClockMinutes(candle.endMs, candle.zone);
  const startOff = s >= 1140 ? s - 1440 : s; // >= 19:00 treated as evening before midnight
  let endOff = e >= 1140 && startOff < 0 && e > s ? e - 1440 : e;
  if (endOff <= startOff) endOff = startOff + candle.durationMin;
  return { startOff, endOff };
}

function localDayStartMs(day: number, zone: string) {
  const probe = day * 86_400_000 + 12 * 3_600_000;
  const parts = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: zone,
  }).formatToParts(probe);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return probe - (h * 60 + m) * 60_000;
}

function formatOffsetClock(offsetMin: number) {
  const wrapped = ((Math.round(offsetMin) % 1440) + 1440) % 1440;
  const h = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const m = String(wrapped % 60).padStart(2, "0");
  return localDigits(`${h}:${m}`);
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

export function SleepCharts({
  candles,
  first,
  last,
  period,
  goalMin,
  formatDay,
}: {
  candles: SleepCandle[];
  first: number;
  last: number;
  period: "day" | "week" | "month";
  goalMin?: number | undefined;
  formatDay(day: number): string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!candles.length) {
    return <p className="quiet sleep-charts-empty">{t("ui.sleep-empty")}</p>;
  }

  const ordered = [...candles].sort((a, b) => a.startMs - b.startMs);
  const selected = ordered.find((c) => c.id === selectedId) ?? null;

  // --- DAY MODE: horizontal 00:00..24:00 timeline showing every sleep/nap segment cleanly ---
  if (period === "day") {
    const zone = ordered[0]!.zone;
    const dayStart = localDayStartMs(first, zone);
    const dayEnd = dayStart + 86_400_000;
    const segments = ordered
      .map((c) => {
        const s = Math.max(dayStart, c.startMs);
        const e = Math.min(dayEnd, c.endMs);
        if (e <= s) return null;
        return {
          c,
          leftPct: ((s - dayStart) / 86_400_000) * 100,
          widthPct: Math.max(1.5, ((e - s) / 86_400_000) * 100),
          nap: isNapSession(c),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return (
      <div className="sleep-charts">
        {selected && (
          <div className="sleep-readout">
            <span>{selected.dayLabel}</span>
            <strong>
              {sleepDuration(selected.durationMin)} · {selected.startLabel} — {selected.endLabel}
            </strong>
          </div>
        )}
        <div className="sleep-day-timeline" aria-label={formatDay(first)}>
          {segments.map(({ c, leftPct, widthPct, nap }) => (
            <button
              key={c.id}
              type="button"
              className={`sleep-day-seg${nap ? " is-nap" : ""}${c.id === selectedId ? " is-active" : ""}`}
              style={{
                insetInlineStart: `${leftPct.toFixed(1)}%`,
                inlineSize: `${widthPct.toFixed(1)}%`,
              }}
              aria-label={`${sleepDuration(c.durationMin)} · ${c.startLabel} — ${c.endLabel}`}
              onClick={() => setSelectedId(c.id === selectedId ? null : c.id)}
            />
          ))}
        </div>
        <div className="sleep-x-axis">
          <span>{localDigits("00:00")}</span>
          <span>{localDigits("06:00")}</span>
          <span>{localDigits("12:00")}</span>
          <span>{localDigits("18:00")}</span>
          <span>{localDigits("24:00")}</span>
        </div>
      </div>
    );
  }

  // --- WEEK / MONTH MODE ---
  const width = 340;
  const height = 166;
  const padStart = 40;
  const padEnd = 14;
  const padTop = 16;
  const padBottom = 12;
  const plotW = width - padStart - padEnd;
  const plotH = height - padTop - padBottom;
  const daySpan = Math.max(1, last - first);
  const xOfDay = (day: number) =>
    first === last
      ? padStart + plotW / 2
      : padStart + Math.max(0, Math.min(1, (day - first) / daySpan)) * plotW;

  // Chart 1: Aggregate TOTAL sleep hours per day (no zig-zag when multiple sessions exist on same day)
  const totalsByDay = new Map<number, number>();
  for (const c of ordered) {
    if (c.day >= first && c.day <= last) {
      totalsByDay.set(c.day, (totalsByDay.get(c.day) ?? 0) + c.durationMin);
    }
  }
  const dailySeries = [...totalsByDay.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([day, minutes]) => ({ day, minutes }));

  const maxHrs = Math.max(
    10,
    goalMin ? Math.ceil(goalMin / 60) + 1 : 0,
    dailySeries.length ? Math.ceil(Math.max(...dailySeries.map((d) => d.minutes)) / 60) : 8,
  );
  const yOfHrs = (hrs: number) => padTop + ((maxHrs - hrs) / maxHrs) * plotH;
  const lineCoords = dailySeries.map((d) => ({
    x: xOfDay(d.day),
    y: yOfHrs(d.minutes / 60),
  }));
  const curve = smoothPath(lineCoords);
  const area =
    lineCoords.length > 1
      ? `${curve} L${lineCoords[lineCoords.length - 1]!.x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${lineCoords[0]!.x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  // Chart 2: Midnight-centered candle chart with non-overlapping horizontal lanes per day
  const inRange = ordered.filter((c) => c.day >= first && c.day <= last);
  const bounds = inRange.map((c) => ({ c, nap: isNapSession(c), ...candleOffsetBounds(c) }));
  const byDay = new Map<number, typeof bounds>();
  for (const b of bounds) {
    const list = byDay.get(b.c.day) ?? [];
    list.push(b);
    byDay.set(b.c.day, list);
  }

  const minOff = bounds.length
    ? Math.min(-240, Math.floor(Math.min(...bounds.map((b) => b.startOff)) / 60) * 60)
    : -240;
  const maxOff = bounds.length
    ? Math.max(660, Math.ceil(Math.max(...bounds.map((b) => b.endOff)) / 60) * 60)
    : 660;
  const offSpan = Math.max(60, maxOff - minOff);
  const yOfOff = (off: number) => padTop + ((off - minOff) / offSpan) * plotH;

  const yTicks: number[] = [];
  for (let tick = Math.ceil(minOff / 240) * 240; tick <= maxOff; tick += 240) {
    yTicks.push(tick);
  }
  if (!yTicks.includes(0) && minOff < 0 && maxOff > 0) yTicks.push(0);
  yTicks.sort((a, b) => a - b);

  const baseBarW = daySpan <= 7 ? 11 : 6;

  return (
    <div className="sleep-charts">
      {selected && (
        <div className="sleep-readout">
          <span>{selected.dayLabel}</span>
          <strong>
            {sleepDuration(selected.durationMin)} · {selected.startLabel} — {selected.endLabel}
          </strong>
        </div>
      )}

      <div className="sleep-chart-block">
        <span className="sleep-chart-label">{t("ui.sleep-trend")}</span>
        <svg viewBox={`0 0 ${width} ${height}`} className="sleep-svg" role="img">
          <defs>
            <linearGradient id="sleep-area-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--category-sleep-bar)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--category-sleep-bar)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, Math.round(maxHrs / 2), maxHrs].map((hrs) => {
            const y = yOfHrs(hrs);
            return (
              <g key={hrs}>
                <line x1={padStart} y1={y} x2={width - padEnd} y2={y} className="sleep-grid" />
                <text x={padStart - 6} y={y + 3.5} textAnchor="end" className="sleep-axis">
                  {localDigits(hrs)}
                </text>
              </g>
            );
          })}
          {goalMin ? (
            <line
              x1={padStart}
              y1={yOfHrs(goalMin / 60)}
              x2={width - padEnd}
              y2={yOfHrs(goalMin / 60)}
              className="sleep-goal-line"
            />
          ) : null}
          {area && <path d={area} fill="url(#sleep-area-grad)" />}
          {curve && <path d={curve} className="sleep-line" />}
          {dailySeries.map((d, idx) => {
            const pt = lineCoords[idx]!;
            const firstCandle = byDay.get(d.day)?.[0]?.c;
            const isSel = firstCandle?.id === selectedId;
            return (
              <g
                key={d.day}
                className="sleep-hit"
                onClick={() =>
                  firstCandle && setSelectedId(isSel ? null : firstCandle.id)
                }
              >
                <circle cx={pt.x} cy={pt.y} r="12" fill="transparent" />
                {isSel && <circle cx={pt.x} cy={pt.y} r="7" className="sleep-dot-halo" />}
                <circle cx={pt.x} cy={pt.y} r={isSel ? 4.6 : 3.5} className={`sleep-dot${isSel ? " is-active" : ""}`} />
              </g>
            );
          })}
        </svg>
        <div className="sleep-x-axis">
          <span dir="auto">{formatDay(first)}</span>
          {first !== last && <span dir="auto">{formatDay(last)}</span>}
        </div>
      </div>

      <div className="sleep-chart-block">
        <span className="sleep-chart-label">
          {formatOffsetClock(minOff)} — {formatOffsetClock(0)} — {formatOffsetClock(maxOff)}
        </span>
        <svg viewBox={`0 0 ${width} ${height}`} className="sleep-svg" role="img">
          {yTicks.map((tick) => {
            const y = yOfOff(tick);
            const isMidnight = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padStart}
                  y1={y}
                  x2={width - padEnd}
                  y2={y}
                  className={isMidnight ? "sleep-midnight-line" : "sleep-grid"}
                />
                <text x={padStart - 6} y={y + 3.5} textAnchor="end" className="sleep-axis">
                  {formatOffsetClock(tick)}
                </text>
              </g>
            );
          })}
          {[...byDay.entries()].map(([day, list]) => {
            const count = list.length;
            const barW = count > 1 ? Math.max(4, Math.floor(baseBarW / count)) : baseBarW;
            const step = barW + 2;
            const baseX = xOfDay(day);
            return list.map(({ c, nap, startOff, endOff }, laneIdx) => {
              const cx = baseX + (laneIdx - (count - 1) / 2) * step;
              const yTop = yOfOff(startOff);
              const yBot = yOfOff(endOff);
              const isSel = c.id === selectedId;
              return (
                <g key={c.id} className="sleep-hit" onClick={() => setSelectedId(isSel ? null : c.id)}>
                  <rect x={cx - 8} y={padTop} width="16" height={plotH} fill="transparent" />
                  <rect
                    x={cx - barW / 2}
                    y={yTop}
                    width={barW}
                    height={Math.max(barW, yBot - yTop)}
                    rx={barW / 2}
                    className={`sleep-candle${nap ? " is-nap" : ""}${isSel ? " is-active" : ""}`}
                  />
                </g>
              );
            });
          })}
        </svg>
        <div className="sleep-x-axis">
          <span dir="auto">{formatDay(first)}</span>
          {first !== last && <span dir="auto">{formatDay(last)}</span>}
        </div>
      </div>
    </div>
  );
}
