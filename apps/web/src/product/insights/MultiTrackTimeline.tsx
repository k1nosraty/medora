import { useMemo, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  doseTime,
  type createCareIndex,
} from "@medora/domain/browser/care-index";
import { cycleIsEnabled } from "@medora/domain/browser/profile";
import {
  healthIsEnabled,
  healthSeries,
} from "@medora/domain/browser/health";
import { routineComplete } from "@medora/domain/browser/routine-plan";
import { sleepDay, sleepIsEnabled, sleepMinutes } from "@medora/domain/browser/sleep";
import {
  localDigits,
  locale,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { sleepDuration } from "../../../product-assets/public/medication/features/sleep/presentation.js";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import type { CareState, FamilyView } from "../productState";
import type { HealthKind, HealthRecord } from "../health/model";

export type TimelineTrackId =
  | "doses"
  | "sleep"
  | "cycle"
  | "health"
  | "water"
  | "routines";

export interface MultiTrackTimelineProps {
  first: number;
  last: number;
  state: CareState;
  view: FamilyView | null;
  index: ReturnType<typeof createCareIndex>;
  dates: ReturnType<typeof calendarFormat>;
}

interface DayBucket {
  start: number;
  end: number;
  days: number[];
}

interface DoseBucket {
  taken: number;
  skipped: number;
  unrecorded: number;
  total: number;
  ratio: number;
  status: "none" | "done" | "partial" | "missed";
}

interface SleepBucket {
  totalMinutes: number;
  loggedDays: number;
  avgMinutes: number;
  ratio: number;
}

type FlowLevel = "light" | "medium" | "heavy";

interface CycleBucket {
  inPeriod: boolean;
  periodDay: number | null;
  flow: FlowLevel | null;
  spotting: boolean;
  hasSymptoms: boolean;
}

interface HealthPointSummary {
  kind: HealthKind;
  value: number;
  secondary?: number;
  row: HealthRecord;
}

interface HealthBucket {
  count: number;
  latestByKind: Partial<Record<HealthKind, HealthPointSummary>>;
  normalized: number | null;
}

interface WaterBucket {
  totalMl: number;
  loggedDays: number;
  avgMl: number;
  ratio: number;
}

interface RoutineBucket {
  completed: number;
  partial: number;
  unrecorded: number;
  total: number;
  ratio: number;
  status: "none" | "done" | "partial" | "missed";
}

interface TrackDefinition {
  id: TimelineTrackId;
  labelKey: string;
  hasData: boolean;
}

const TRACK_ORDER: readonly TimelineTrackId[] = [
  "doses",
  "sleep",
  "cycle",
  "health",
  "water",
  "routines",
];

const TRACK_LABELS: Record<TimelineTrackId, string> = {
  doses: "ui.report-track-medicine",
  sleep: "ui.report-track-sleep",
  cycle: "ui.report-track-cycle",
  health: "ui.report-track-health",
  water: "ui.report-track-water",
  routines: "ui.report-track-routine",
};

const FLOW_WEIGHT: Record<FlowLevel, number> = {
  light: 1,
  medium: 2,
  heavy: 3,
};

const HEALTH_KINDS: readonly HealthKind[] = ["weight", "bp", "glucose", "temp"];
const DEFAULT_ACTIVE_TRACKS = 3;
const MAX_DAILY_COLUMNS = 35;
const MAX_WEEKLY_DAYS = 120;
const SLEEP_SCALE_MINUTES = 600; // 10h scale ceiling for bar height

const numberFormat = new Intl.NumberFormat(locale);
const formatNumber = (value: number) => numberFormat.format(value);

function buildBuckets(
  start: number,
  end: number,
  dates: ReturnType<typeof calendarFormat>,
): { buckets: DayBucket[]; granularity: "day" | "week" | "month" } {
  const totalDays = Math.max(1, end - start + 1);
  if (totalDays > MAX_WEEKLY_DAYS) {
    const buckets: DayBucket[] = [];
    let cursor = start;
    while (cursor <= end) {
      const mStart = dates.monthStart(cursor);
      let nextMonth = dates.monthStart(mStart + 32);
      if (nextMonth <= mStart) nextMonth = mStart + 31;
      const bucketEnd = Math.min(end, nextMonth - 1);
      const days: number[] = [];
      for (let d = cursor; d <= bucketEnd; d++) days.push(d);
      buckets.push({ start: cursor, end: bucketEnd, days });
      cursor = bucketEnd + 1;
    }
    return { buckets, granularity: "month" };
  }
  const size = totalDays <= MAX_DAILY_COLUMNS ? 1 : 7;
  const buckets: DayBucket[] = [];
  for (let day = start; day <= end; day += size) {
    const bucketEnd = Math.min(end, day + size - 1);
    const days: number[] = [];
    for (let current = day; current <= bucketEnd; current++) {
      days.push(current);
    }
    buckets.push({ start: day, end: bucketEnd, days });
  }
  return { buckets, granularity: size === 1 ? "day" : "week" };
}

function isFlowLevel(value: string | undefined): value is FlowLevel {
  return value === "light" || value === "medium" || value === "heavy";
}

function formatHealthSummary(entry: HealthPointSummary): string {
  if (entry.kind === "weight") {
    return `${formatNumber(Math.round(entry.value * 100) / 100)} ${t("ui.health-unit-kg")}`;
  }
  if (entry.kind === "bp") {
    return localDigits(
      `${Math.round(entry.value)}/${Math.round(entry.secondary ?? 0)}`,
    );
  }
  if (entry.kind === "glucose") {
    return formatNumber(Math.round(entry.value));
  }
  return `${formatNumber(Math.round(entry.value * 10) / 10)}°`;
}

function shouldShowAxisTick(
  idx: number,
  total: number,
  isSelected: boolean,
): boolean {
  if (isSelected || idx === 0 || idx === total - 1) return true;
  if (total <= 7) return true;
  const step = Math.max(2, Math.ceil(total / 6));
  return idx % step === 0 && total - 1 - idx >= Math.floor(step / 2);
}

export function MultiTrackTimeline({
  first,
  last,
  state,
  view,
  index,
  dates,
}: MultiTrackTimelineProps) {
  const start = Math.min(first, last);
  const end = Math.max(first, last);
  const waterGoal = state.waterGoal ?? 2000;
  const timeOf = view?.timeOf ?? doseTime;
  const now = Date.now();
  const hasScope = (scope: string) => view?.has(scope) !== false;

  const data = useMemo(() => {
    const { buckets, granularity } = buildBuckets(start, end, dates);

    const canDoses = hasScope("doses");
    const canSleep = hasScope("sleep") && sleepIsEnabled(state);
    const canCycle = hasScope("cycle") && cycleIsEnabled(state);
    const canHealth = hasScope("health") && healthIsEnabled(state);
    const canWater = hasScope("water");
    const canRoutines = hasScope("routines");

    // Pre-index sleep minutes per day (main + naps)
    const sleepByDay = new Map<number, number>();
    if (canSleep) {
      for (const row of Object.values(state.sleepRecords ?? {})) {
        if (row.end === null) continue;
        const day = sleepDay(row);
        if (day < start || day > end) continue;
        sleepByDay.set(day, (sleepByDay.get(day) ?? 0) + sleepMinutes(row));
      }
    }

    // Pre-index cycle period spans & flow per day
    const periodSpanByDay = new Map<number, { start: number; flow: FlowLevel | null }>();
    if (canCycle) {
      for (const [key, record] of Object.entries(state.cycleRecords ?? {})) {
        const periodStart = Number(key);
        const periodEnd = Math.min(record.end ?? periodStart, end);
        const flow = isFlowLevel(record.flow) ? record.flow : null;
        for (let day = Math.max(periodStart, start); day <= periodEnd; day++) {
          periodSpanByDay.set(day, { start: periodStart, flow });
        }
      }
    }

    // Pre-index health points per day by kind
    const healthByDay = new Map<number, Partial<Record<HealthKind, HealthPointSummary>>>();
    const healthCounts: Record<HealthKind, number> = {
      weight: 0,
      bp: 0,
      glucose: 0,
      temp: 0,
    };
    if (canHealth) {
      const records = state.healthRecords ?? {};
      for (const kind of HEALTH_KINDS) {
        const points = healthSeries(records, kind, start, end);
        healthCounts[kind] = points.length;
        for (const pt of points) {
          const dayMap = healthByDay.get(pt.day) ?? {};
          dayMap[kind] = {
            kind,
            value: pt.value,
            secondary: pt.secondary,
            row: pt.row as HealthRecord,
          };
          healthByDay.set(pt.day, dayMap);
        }
      }
    }

    // Choose primary health kind for sparkline dot position normalization
    let primaryHealthKind: HealthKind | null = null;
    let bestHealthCount = 0;
    for (const kind of HEALTH_KINDS) {
      const count = healthCounts[kind] ?? 0;
      if (count > bestHealthCount) {
        bestHealthCount = count;
        primaryHealthKind = kind;
      }
    }

    const doseBuckets: DoseBucket[] = [];
    const sleepBuckets: SleepBucket[] = [];
    const cycleBuckets: CycleBucket[] = [];
    const healthBuckets: HealthBucket[] = [];
    const waterBuckets: WaterBucket[] = [];
    const routineBuckets: RoutineBucket[] = [];

    let hasDoseData = false;
    let hasSleepData = false;
    let hasCycleData = false;
    let hasHealthData = false;
    let hasWaterData = false;
    let hasRoutineData = false;

    const today = view?.today ?? Math.floor(now / 86_400_000);

    for (const bucket of buckets) {
      // Doses
      let taken = 0;
      let skipped = 0;
      let unrecorded = 0;
      if (canDoses) {
        for (const day of bucket.days) {
          for (const dose of index.dosesOn(day)) {
            if (dose.status === "taken") taken++;
            else if (dose.status === "skipped") skipped++;
            else {
              const due =
                dose.status === "snoozed" && dose.snoozeUntil
                  ? dose.snoozeUntil
                  : timeOf(day, dose.minute);
              if (due === undefined || due <= now) unrecorded++;
            }
          }
        }
      }
      const doseTotal = taken + skipped + unrecorded;
      if (doseTotal > 0) hasDoseData = true;
      const doseRatio = doseTotal ? taken / doseTotal : 0;
      doseBuckets.push({
        taken,
        skipped,
        unrecorded,
        total: doseTotal,
        ratio: doseRatio,
        status:
          doseTotal === 0
            ? "none"
            : taken === doseTotal
              ? "done"
              : taken === 0
                ? "missed"
                : "partial",
      });

      // Sleep
      let totalMinutes = 0;
      let sleepLoggedDays = 0;
      if (canSleep) {
        for (const day of bucket.days) {
          const mins = sleepByDay.get(day);
          if (mins !== undefined && mins > 0) {
            totalMinutes += mins;
            sleepLoggedDays++;
          }
        }
      }
      if (sleepLoggedDays > 0) hasSleepData = true;
      const avgMinutes = sleepLoggedDays
        ? Math.round(totalMinutes / sleepLoggedDays)
        : 0;
      sleepBuckets.push({
        totalMinutes,
        loggedDays: sleepLoggedDays,
        avgMinutes,
        ratio: avgMinutes
          ? Math.min(1, Math.max(0.12, avgMinutes / SLEEP_SCALE_MINUTES))
          : 0,
      });

      // Cycle
      let inPeriod = false;
      let periodDay: number | null = null;
      let flow: FlowLevel | null = null;
      let spotting = false;
      let hasSymptoms = false;
      if (canCycle) {
        for (const day of bucket.days) {
          const dayRecord = state.cycleDays?.[day];
          const span = periodSpanByDay.get(day);
          if (dayRecord?.symptoms && Object.keys(dayRecord.symptoms).length > 0) {
            hasSymptoms = true;
            hasCycleData = true;
          }
          if (dayRecord?.flow === "spotting") {
            spotting = true;
            hasCycleData = true;
          } else if (dayRecord?.flow === "none") {
            continue;
          } else if (isFlowLevel(dayRecord?.flow)) {
            inPeriod = true;
            hasCycleData = true;
            if (!flow || FLOW_WEIGHT[dayRecord.flow] > FLOW_WEIGHT[flow]) {
              flow = dayRecord.flow;
            }
            if (span) periodDay = day - span.start + 1;
          } else if (span) {
            inPeriod = true;
            hasCycleData = true;
            const spanFlow = span.flow ?? "medium";
            if (!flow || FLOW_WEIGHT[spanFlow] > FLOW_WEIGHT[flow]) {
              flow = spanFlow;
            }
            periodDay = day - span.start + 1;
          }
        }
      }
      cycleBuckets.push({ inPeriod, periodDay, flow, spotting, hasSymptoms });

      // Health
      const latestByKind: Partial<Record<HealthKind, HealthPointSummary>> = {};
      if (canHealth) {
        for (const day of bucket.days) {
          const dayEntries = healthByDay.get(day);
          if (!dayEntries) continue;
          for (const kind of HEALTH_KINDS) {
            const entry = dayEntries[kind];
            if (entry) latestByKind[kind] = entry;
          }
        }
      }
      const healthCount = Object.keys(latestByKind).length;
      if (healthCount > 0) hasHealthData = true;
      healthBuckets.push({ count: healthCount, latestByKind, normalized: null });

      // Water
      let totalMl = 0;
      let waterLoggedDays = 0;
      if (canWater) {
        for (const day of bucket.days) {
          const ml = index.waterTotal(day);
          if (ml > 0) {
            totalMl += ml;
            waterLoggedDays++;
          }
        }
      }
      if (waterLoggedDays > 0) hasWaterData = true;
      const avgMl = waterLoggedDays ? Math.round(totalMl / waterLoggedDays) : 0;
      waterBuckets.push({
        totalMl,
        loggedDays: waterLoggedDays,
        avgMl,
        ratio:
          waterLoggedDays && waterGoal > 0
            ? Math.min(1, Math.max(0.08, avgMl / waterGoal))
            : 0,
      });

      // Routines
      let completed = 0;
      let partial = 0;
      let routineUnrecorded = 0;
      if (canRoutines) {
        for (const day of bucket.days) {
          const logs = state.routineLogs?.[day] ?? {};
          for (const entry of index.calendarRoutinesOn(day)) {
            if (routineComplete(entry)) completed++;
            else if (Object.hasOwn(logs, entry.id)) partial++;
            else if (
              day < today ||
              (entry.minute != null && (timeOf(day, entry.minute) ?? 0) <= now)
            ) {
              routineUnrecorded++;
            }
          }
        }
      }
      const routineTotal = completed + partial + routineUnrecorded;
      if (routineTotal > 0) hasRoutineData = true;
      const routineRatio = routineTotal ? completed / routineTotal : 0;
      routineBuckets.push({
        completed,
        partial,
        unrecorded: routineUnrecorded,
        total: routineTotal,
        ratio: routineRatio,
        status:
          routineTotal === 0
            ? "none"
            : completed === routineTotal
              ? "done"
              : completed === 0 && partial === 0
                ? "missed"
                : "partial",
      });
    }

    // Normalize vertical marker position for primary health series
    if (primaryHealthKind) {
      const vals = healthBuckets
        .map((b) => b.latestByKind[primaryHealthKind!]?.value)
        .filter((v): v is number => v !== undefined);
      if (vals.length > 0) {
        const minVal = Math.min(...vals);
        const maxVal = Math.max(...vals);
        const span = maxVal - minVal;
        for (const b of healthBuckets) {
          const v = b.latestByKind[primaryHealthKind]?.value;
          if (v !== undefined) {
            b.normalized = span > 0 ? (v - minVal) / span : 0.5;
          }
        }
      }
    }

    const availableTracks: TrackDefinition[] = [];
    const dataFlags: Record<TimelineTrackId, boolean> = {
      doses: hasDoseData,
      sleep: hasSleepData,
      cycle: hasCycleData,
      health: hasHealthData,
      water: hasWaterData,
      routines: hasRoutineData,
    };
    const enabledFlags: Record<TimelineTrackId, boolean> = {
      doses: canDoses,
      sleep: canSleep,
      cycle: canCycle,
      health: canHealth,
      water: canWater,
      routines: canRoutines,
    };

    for (const id of TRACK_ORDER) {
      if (enabledFlags[id]) {
        availableTracks.push({
          id,
          labelKey: TRACK_LABELS[id],
          hasData: dataFlags[id],
        });
      }
    }

    return {
      buckets,
      granularity,
      availableTracks,
      hasAnyData: availableTracks.some((track) => track.hasData),
      doseBuckets,
      sleepBuckets,
      cycleBuckets,
      healthBuckets,
      waterBuckets,
      routineBuckets,
    };
  }, [start, end, state, view, index, waterGoal, dates]);

  const [selectedTracks, setSelectedTracks] = useState<TimelineTrackId[] | null>(
    null,
  );
  const [selectedCol, setSelectedCol] = useState<number | null>(null);

  const defaultTracks = useMemo(
    () =>
      data.availableTracks
        .filter((track) => track.hasData)
        .slice(0, DEFAULT_ACTIVE_TRACKS)
        .map((track) => track.id),
    [data.availableTracks],
  );

  const activeTrackIds = useMemo(() => {
    const availableSet = new Set(data.availableTracks.map((tr) => tr.id));
    if (selectedTracks === null) return defaultTracks;
    return selectedTracks.filter((id) => availableSet.has(id));
  }, [data.availableTracks, selectedTracks, defaultTracks]);

  const toggleTrack = (id: TimelineTrackId) => {
    setSelectedTracks((prev) => {
      const base = prev === null ? defaultTracks : prev;
      if (base.includes(id)) {
        return base.filter((item) => item !== id);
      }
      return TRACK_ORDER.filter((trackId) => trackId === id || base.includes(trackId));
    });
  };

  // Pick last column with data in any active track as default selected column
  const defaultCol = useMemo(() => {
    for (let i = data.buckets.length - 1; i >= 0; i--) {
      const hasAtCol = activeTrackIds.some((trackId) => {
        if (trackId === "doses") return (data.doseBuckets[i]?.total ?? 0) > 0;
        if (trackId === "sleep") return (data.sleepBuckets[i]?.loggedDays ?? 0) > 0;
        if (trackId === "cycle") {
          const c = data.cycleBuckets[i];
          return Boolean(c && (c.inPeriod || c.spotting || c.hasSymptoms));
        }
        if (trackId === "health") return (data.healthBuckets[i]?.count ?? 0) > 0;
        if (trackId === "water") return (data.waterBuckets[i]?.loggedDays ?? 0) > 0;
        return (data.routineBuckets[i]?.total ?? 0) > 0;
      });
      if (hasAtCol) return i;
    }
    return Math.max(0, data.buckets.length - 1);
  }, [data, activeTrackIds]);

  const activeCol =
    selectedCol !== null && selectedCol >= 0 && selectedCol < data.buckets.length
      ? selectedCol
      : defaultCol;

  if (!data.availableTracks.length || !data.hasAnyData) {
    return (
      <section
        className="report-compare"
        aria-labelledby="report-compare-title"
        data-empty="true"
      >
        <div className="report-compare-header">
          <h2 id="report-compare-title">{t("ui.report-compare-title")}</h2>
          <p className="report-compare-subtitle">
            {t("ui.report-compare-subtitle")}
          </p>
        </div>
        <p className="report-compare-empty">{t("ui.report-compare-empty")}</p>
      </section>
    );
  }

  const handleAxisKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const dir = document.documentElement.dir === "rtl" ? -1 : 1;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = idx + dir;
    else if (event.key === "ArrowLeft") next = idx - dir;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = data.buckets.length - 1;
    if (next === null) return;
    event.preventDefault();
    const clamped = Math.max(0, Math.min(data.buckets.length - 1, next));
    setSelectedCol(clamped);
    const group = event.currentTarget.closest(".report-compare-axis-cells");
    const target = group?.querySelector<HTMLButtonElement>(
      `[data-col-index="${clamped}"]`,
    );
    target?.focus();
  };

  const formatBucketRange = (bucket: DayBucket) =>
    bucket.start === bucket.end
      ? dates.formatDay(bucket.start)
      : t(
          "ui.from-value-to-value",
          dates.formatDay(bucket.start),
          dates.formatDay(bucket.end),
        );

  const formatBucketTick = (bucket: DayBucket) =>
    data.granularity === "month"
      ? dates.shortMonth(bucket.start)
      : dates.shortDate(bucket.start);

  const activeBucket = data.buckets[activeCol];

  const getInspectorValue = (trackId: TimelineTrackId, col: number): string => {
    if (trackId === "doses") {
      const b = data.doseBuckets[col];
      if (!b || b.total === 0) return t("ui.sleep-no-record");
      return t("ui.value-of-value", formatNumber(b.taken), formatNumber(b.total));
    }
    if (trackId === "sleep") {
      const b = data.sleepBuckets[col];
      if (!b || b.loggedDays === 0) return t("ui.sleep-no-record");
      return sleepDuration(b.avgMinutes);
    }
    if (trackId === "cycle") {
      const b = data.cycleBuckets[col];
      if (!b || (!b.inPeriod && !b.spotting && !b.hasSymptoms)) {
        return t("ui.sleep-no-record");
      }
      const parts: string[] = [];
      if (b.inPeriod) {
        const flowText = b.flow ? t(`ui.cycle-flow-${b.flow}`) : "";
        if (b.periodDay !== null && flowText) {
          parts.push(`${formatNumber(b.periodDay)} (${flowText})`);
        } else if (flowText) {
          parts.push(flowText);
        } else if (b.periodDay !== null) {
          parts.push(formatNumber(b.periodDay));
        }
      } else if (b.spotting) {
        parts.push("•");
      }
      if (b.hasSymptoms) {
        parts.push("◆");
      }
      return parts.join(" · ") || t("ui.sleep-no-record");
    }
    if (trackId === "health") {
      const b = data.healthBuckets[col];
      if (!b || b.count === 0) return t("ui.sleep-no-record");
      return HEALTH_KINDS.map((kind) => {
        const entry = b.latestByKind[kind];
        if (!entry) return null;
        return `${t(`ui.health-kind-${kind}`)}: ${formatHealthSummary(entry)}`;
      })
        .filter(Boolean)
        .join(" · ");
    }
    if (trackId === "water") {
      const b = data.waterBuckets[col];
      if (!b || b.loggedDays === 0) return t("ui.sleep-no-record");
      return `${formatNumber(b.avgMl)} ${t("ui.ml")}`;
    }
    const b = data.routineBuckets[col];
    if (!b || b.total === 0) return t("ui.sleep-no-record");
    return t("ui.value-of-value", formatNumber(b.completed), formatNumber(b.total));
  };

  const gridStyle = {
    "--compare-cols": String(data.buckets.length),
  } as CSSProperties;

  return (
    <section
      className="report-compare"
      aria-labelledby="report-compare-title"
    >
      <div className="report-compare-header">
        <h2 id="report-compare-title">{t("ui.report-compare-title")}</h2>
        <p className="report-compare-subtitle">
          {t("ui.report-compare-subtitle")}
        </p>
      </div>

      <div
        className="report-compare-chips"
        role="group"
        aria-label={t("ui.report-compare-title")}
      >
        {data.availableTracks.map((track) => {
          const isActive = activeTrackIds.includes(track.id);
          return (
            <button
              key={track.id}
              type="button"
              className="report-compare-chip"
              data-track={track.id}
              data-has-data={track.hasData ? "true" : "false"}
              aria-pressed={isActive}
              onClick={() => toggleTrack(track.id)}
            >
              <span className="report-compare-chip-dot" aria-hidden="true" />
              <span>{t(track.labelKey)}</span>
            </button>
          );
        })}
      </div>

      {activeTrackIds.length > 0 && (
        <>
          <div className="report-compare-grid" style={gridStyle}>
            {activeTrackIds.map((trackId) => (
              <div
                key={trackId}
                className="report-compare-track"
                data-track={trackId}
              >
                <div className="report-compare-track-label">
                  {t(TRACK_LABELS[trackId])}
                </div>
                <div className="report-compare-row">
                  {data.buckets.map((bucket, colIdx) => {
                    const isSelected = colIdx === activeCol;
                    const selectProps = {
                      onClick: () => setSelectedCol(colIdx),
                      "data-track": trackId,
                      "data-col-index": colIdx,
                      "data-selected": isSelected ? "true" : undefined,
                      "aria-hidden": true as const,
                    };

                    if (trackId === "doses") {
                      const b = data.doseBuckets[colIdx]!;
                      return (
                        <div
                          key={bucket.start}
                          className="report-compare-cell"
                          data-state={b.status}
                          {...selectProps}
                        >
                          <span className="report-compare-mark" />
                        </div>
                      );
                    }

                    if (trackId === "sleep") {
                      const b = data.sleepBuckets[colIdx]!;
                      return (
                        <div
                          key={bucket.start}
                          className="report-compare-cell"
                          data-state={b.loggedDays > 0 ? "data" : "none"}
                          {...selectProps}
                        >
                          {b.loggedDays > 0 && (
                            <span
                              className="report-compare-bar"
                              style={{ height: `${Math.round(b.ratio * 100)}%` }}
                            />
                          )}
                        </div>
                      );
                    }

                    if (trackId === "cycle") {
                      const b = data.cycleBuckets[colIdx]!;
                      const stateAttr = b.inPeriod
                        ? "period"
                        : b.spotting
                          ? "spotting"
                          : "none";
                      return (
                        <div
                          key={bucket.start}
                          className="report-compare-cell"
                          data-state={stateAttr}
                          data-flow={b.flow ?? undefined}
                          data-has-symptom={b.hasSymptoms ? "true" : undefined}
                          {...selectProps}
                        >
                          {(b.inPeriod || b.spotting) && (
                            <span className="report-compare-mark" />
                          )}
                          {b.hasSymptoms && (
                            <span className="report-compare-symptom" />
                          )}
                        </div>
                      );
                    }

                    if (trackId === "health") {
                      const b = data.healthBuckets[colIdx]!;
                      const bottomPct =
                        b.normalized !== null
                          ? Math.round(18 + b.normalized * 64)
                          : 50;
                      return (
                        <div
                          key={bucket.start}
                          className="report-compare-cell"
                          data-state={b.count > 0 ? "data" : "none"}
                          {...selectProps}
                        >
                          {b.count > 0 && (
                            <span
                              className="report-compare-dot"
                              style={{ bottom: `${bottomPct}%` }}
                            />
                          )}
                        </div>
                      );
                    }

                    if (trackId === "water") {
                      const b = data.waterBuckets[colIdx]!;
                      return (
                        <div
                          key={bucket.start}
                          className="report-compare-cell"
                          data-state={
                            b.loggedDays === 0
                              ? "none"
                              : b.avgMl >= waterGoal
                                ? "done"
                                : "partial"
                          }
                          {...selectProps}
                        >
                          {b.loggedDays > 0 && (
                            <span
                              className="report-compare-bar"
                              style={{ height: `${Math.round(b.ratio * 100)}%` }}
                            />
                          )}
                        </div>
                      );
                    }

                    const b = data.routineBuckets[colIdx]!;
                    return (
                      <div
                        key={bucket.start}
                        className="report-compare-cell"
                        data-state={b.status}
                        {...selectProps}
                      >
                        {b.total > 0 && (
                          <span
                            className="report-compare-bar"
                            style={{
                              height: `${Math.round(
                                Math.max(0.2, b.ratio) * 100,
                              )}%`,
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="report-compare-axis">
              <div className="report-compare-axis-spacer" aria-hidden="true" />
              <div
                className="report-compare-axis-cells"
                role="group"
                aria-label={t("ui.select-chart-date")}
              >
                {data.buckets.map((bucket, colIdx) => {
                  const isSelected = colIdx === activeCol;
                  const showTick = shouldShowAxisTick(
                    colIdx,
                    data.buckets.length,
                    isSelected,
                  );
                  return (
                    <button
                      key={bucket.start}
                      type="button"
                      className="report-compare-axis-btn"
                      data-col-index={colIdx}
                      data-selected={isSelected ? "true" : undefined}
                      data-tick={showTick ? "true" : undefined}
                      aria-pressed={isSelected}
                      aria-label={
                        showTick
                          ? `${formatBucketTick(bucket)}, ${formatBucketRange(bucket)}`
                          : formatBucketRange(bucket)
                      }
                      onClick={() => setSelectedCol(colIdx)}
                      onKeyDown={(event) => handleAxisKeyDown(event, colIdx)}
                    >
                      {showTick ? (
                        <span className="report-compare-axis-label">
                          {formatBucketTick(bucket)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {activeBucket && (
            <div className="report-compare-inspector" aria-live="polite">
              <p className="report-compare-inspector-date">
                {formatBucketRange(activeBucket)}
              </p>
              <dl className="report-compare-inspector-list">
                {activeTrackIds.map((trackId) => (
                  <div
                    key={trackId}
                    className="report-compare-inspector-item"
                    data-track={trackId}
                  >
                    <dt className="report-compare-inspector-label">
                      {t(TRACK_LABELS[trackId])}
                    </dt>
                    <dd className="report-compare-inspector-value">
                      {getInspectorValue(trackId, activeCol)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </>
      )}
    </section>
  );
}
