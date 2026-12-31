import { doseTime, type createCareIndex } from "@medora/domain/browser/care-index";
import {
  computeBmi,
  healthIsEnabled,
  healthSeries,
} from "@medora/domain/browser/health";
import { cycleIsEnabled } from "@medora/domain/browser/profile";
import { routineComplete } from "@medora/domain/browser/routine-plan";
import {
  sleepDay,
  sleepIsEnabled,
  sleepMinutes,
} from "@medora/domain/browser/sleep";
import type { HealthKind, HealthRecord } from "../health/model";
import type { CareState, FamilyView } from "../productState";

export type ClinicalSectionId =
  | "doses"
  | "health"
  | "sleep"
  | "cycle"
  | "visits"
  | "water"
  | "routines";

export interface ClinicalSectionMeta {
  id: ClinicalSectionId;
  order: number;
  hasData: boolean;
}

export interface MedicineReportRow {
  id: string;
  name: string;
  unit?: string | undefined;
  icon?: string | undefined;
  color: string;
  taken: number;
  skipped: number;
  unrecorded: number;
  total: number;
  ratio: number;
  skippedDays: number[];
  missedDays: number[];
}

export interface RoutineReportRow {
  id: string;
  name: string;
  category?: string | undefined;
  color?: string | undefined;
  completed: number;
  partial: number;
  unrecorded: number;
  total: number;
  ratio: number;
}

export interface VitalPoint {
  id: string;
  day: number;
  time: string;
  value: number;
  secondary?: number | undefined;
  pulse?: number | undefined;
  context?: string | undefined;
  note?: string | undefined;
}

export interface VitalKindSummary {
  kind: HealthKind;
  count: number;
  latest: VitalPoint | null;
  avg: number | null;
  min: number | null;
  max: number | null;
  avgSecondary?: number | null | undefined;
  minSecondary?: number | null | undefined;
  maxSecondary?: number | null | undefined;
  points: VitalPoint[];
}

export interface ClinicalVitalsSummary {
  weight: VitalKindSummary;
  bp: VitalKindSummary;
  glucose: VitalKindSummary;
  temp: VitalKindSummary;
  bmi: ReturnType<typeof computeBmi>;
  recent: (VitalPoint & { kind: HealthKind })[];
  hasData: boolean;
}

export interface SleepDailyPoint {
  day: number;
  mainMinutes: number;
  napMinutes: number;
  totalMinutes: number;
}

export interface ClinicalSleepSummary {
  goalMinutes: number;
  nights: number;
  totalMinutes: number;
  avgMinutes: number | null;
  minMinutes: number | null;
  maxMinutes: number | null;
  shortNights: number;
  napCount: number;
  napMinutes: number;
  daily: SleepDailyPoint[];
  hasData: boolean;
}

export interface CycleSymptomStat {
  key: string;
  days: number;
  maxSeverity: number;
}

export interface CycleMedicineStat {
  id: string;
  name: string;
  taken: number;
}

export interface CycleSpanRow {
  start: number;
  end: number | null;
  lengthDays: number | null;
  periodDays: number;
  flow?: string | undefined;
  note?: string | undefined;
  symptoms: CycleSymptomStat[];
  medicines: CycleMedicineStat[];
}

export interface ClinicalCycleSummary {
  totalDays: number;
  cycles: CycleSpanRow[];
  avgLength: number | null;
  minLength: number | null;
  maxLength: number | null;
  latestStart: number | null;
  symptoms: CycleSymptomStat[];
  medicines: CycleMedicineStat[];
  hasData: boolean;
}

export type VisitReportStatus =
  | "attended"
  | "cancelled"
  | "upcoming"
  | "unrecorded";

export interface VisitReportRow {
  id: string;
  name: string;
  category?: string | undefined;
  categoryName?: string | undefined;
  day: number;
  time?: string | undefined;
  place?: string | undefined;
  note?: string | undefined;
  status: VisitReportStatus;
}

export interface ClinicalWaterSummary {
  goal: number;
  totalMl: number;
  daysLogged: number;
  daysTotal: number;
  daysAtGoal: number;
  avgMl: number;
  daily: { day: number; amount: number }[];
  hasData: boolean;
}

export interface ClinicalReportModel {
  first: number;
  last: number;
  daysCount: number;
  adherence: number | null;
  doses: {
    taken: number;
    skipped: number;
    unrecorded: number;
    total: number;
    medicines: MedicineReportRow[];
  };
  routines: {
    completed: number;
    partial: number;
    unrecorded: number;
    total: number;
    items: RoutineReportRow[];
  };
  visits: {
    attended: number;
    cancelled: number;
    upcoming: number;
    unrecorded: number;
    total: number;
    items: VisitReportRow[];
  };
  vitals: ClinicalVitalsSummary | null;
  sleep: ClinicalSleepSummary | null;
  cycle: ClinicalCycleSummary | null;
  water: ClinicalWaterSummary | null;
  /** Declarative section registry ordered by clinical priority. */
  sections: ClinicalSectionMeta[];
}

const SHORT_SLEEP_MINUTES = 360;
const roundTo = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

function summarizeVitals(
  records: Record<string, HealthRecord>,
  kind: HealthKind,
  first: number,
  last: number,
): VitalKindSummary {
  const decimals = kind === "weight" ? 2 : kind === "temp" ? 1 : 0;
  const raw = healthSeries(records, kind, first, last) as {
    id: string;
    day: number;
    time: string;
    value: number;
    secondary?: number;
    row: HealthRecord;
  }[];
  const points: VitalPoint[] = raw.map((item) => ({
    id: item.id,
    day: item.day,
    time: item.time,
    value: roundTo(item.value, decimals),
    secondary:
      item.secondary !== undefined ? Math.round(item.secondary) : undefined,
    pulse: item.row.pulse,
    context: item.row.context,
    note: item.row.note || (item.row as HealthRecord & { sharedNote?: string }).sharedNote,
  }));
  if (!points.length) {
    return {
      kind,
      count: 0,
      latest: null,
      avg: null,
      min: null,
      max: null,
      points,
    };
  }
  const values = points.map((p) => p.value);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const result: VitalKindSummary = {
    kind,
    count: points.length,
    latest: points[points.length - 1] ?? null,
    avg: roundTo(sum / values.length, decimals),
    min: Math.min(...values),
    max: Math.max(...values),
    points,
  };
  if (kind === "bp") {
    const secs = points
      .map((p) => p.secondary)
      .filter((v): v is number => v !== undefined);
    if (secs.length) {
      result.avgSecondary = Math.round(
        secs.reduce((acc, v) => acc + v, 0) / secs.length,
      );
      result.minSecondary = Math.min(...secs);
      result.maxSecondary = Math.max(...secs);
    }
  }
  return result;
}

/** Collapse sorted day numbers into contiguous [start, end] ranges. */
export function collapseDayRanges(days: number[]): [number, number][] {
  const unique = [...new Set(days)].sort((a, b) => a - b);
  const ranges: [number, number][] = [];
  for (const d of unique) {
    const last = ranges[ranges.length - 1];
    if (last && d === last[1] + 1) {
      last[1] = d;
    } else {
      ranges.push([d, d]);
    }
  }
  return ranges;
}

export function buildClinicalReportModel({
  first,
  last,
  state,
  view,
  index,
  now = Date.now(),
}: {
  first: number;
  last: number;
  state: CareState;
  view: FamilyView | null;
  index: ReturnType<typeof createCareIndex>;
  now?: number;
}): ClinicalReportModel {
  const start = Math.min(first, last);
  const end = Math.max(first, last);
  const daysCount = Math.max(1, end - start + 1);
  const has = (scope: string) => view?.has(scope) !== false;
  const timeOf = view?.timeOf ?? doseTime;

  // --- Doses & medicines ---
  const doseTotals = has("doses")
    ? index.doseTotals(start, end)
    : { taken: 0, skipped: 0, unrecorded: 0 };
  const medMap = new Map<string, MedicineReportRow>();
  if (has("doses")) {
    for (let d = start; d <= end; d++) {
      for (const item of index.dosesOn(d)) {
        const isRecorded =
          item.status === "taken" || item.status === "skipped";
        const due =
          item.status === "snoozed" && item.snoozeUntil
            ? item.snoozeUntil
            : timeOf(d, item.minute);
        if (!isRecorded && due !== undefined && due > now) continue;
        const id = item.medicineId;
        const med = state.medicines?.[id];
        const name = item.name || med?.name || "";
        if (!name) continue;
        let row = medMap.get(id);
        if (!row) {
          row = {
            id,
            name,
            unit: item.unit || med?.unit,
            icon: med?.icon,
            color: med?.color ?? "blue",
            taken: 0,
            skipped: 0,
            unrecorded: 0,
            total: 0,
            ratio: 0,
            skippedDays: [],
            missedDays: [],
          };
          medMap.set(id, row);
        }
        row.total += 1;
        if (item.status === "taken") {
          row.taken += 1;
        } else if (item.status === "skipped") {
          row.skipped += 1;
          if (!row.skippedDays.includes(d)) row.skippedDays.push(d);
        } else {
          row.unrecorded += 1;
          if (!row.missedDays.includes(d)) row.missedDays.push(d);
        }
      }
    }
  }
  const medicines = [...medMap.values()]
    .map((row) => ({ ...row, ratio: row.total ? row.taken / row.total : 0 }))
    .sort((a, b) => b.total - a.total);
  const doseTotal = doseTotals.taken + doseTotals.skipped + doseTotals.unrecorded;

  // --- Routines ---
  const routineTotals = has("routines")
    ? index.routineTotals(start, end)
    : { completed: 0, partial: 0, unrecorded: 0 };
  const routineMap = new Map<string, RoutineReportRow>();
  if (has("routines")) {
    for (let d = start; d <= end; d++) {
      for (const item of index.routinesOn(d)) {
        if (!item.id || !item.name) continue;
        let row = routineMap.get(item.id);
        if (!row) {
          row = {
            id: item.id,
            name: item.name,
            category: item.category,
            color: item.color,
            completed: 0,
            partial: 0,
            unrecorded: 0,
            total: 0,
            ratio: 0,
          };
          routineMap.set(item.id, row);
        }
        row.total += 1;
        if (routineComplete(item)) row.completed += 1;
        else if (item.checked?.length || item.amount) row.partial += 1;
        else row.unrecorded += 1;
      }
    }
  }
  const routineItems = [...routineMap.values()]
    .map((row) => ({
      ...row,
      ratio: row.total ? row.completed / row.total : 0,
    }))
    .sort((a, b) => b.total - a.total);
  const routineTotal =
    routineTotals.completed + routineTotals.partial + routineTotals.unrecorded;

  const combinedTotal =
    (has("doses") ? doseTotal : 0) + (has("routines") ? routineTotal : 0);
  const combinedDone =
    (has("doses") ? doseTotals.taken : 0) +
    (has("routines") ? routineTotals.completed : 0);
  const adherence = combinedTotal > 0 ? combinedDone / combinedTotal : null;

  // --- Visits ---
  const visitTotals = has("visits")
    ? index.visitTotals(start, end)
    : { attended: 0, unrecorded: 0, upcoming: 0, cancelled: 0 };
  const visitItems: VisitReportRow[] = [];
  if (has("visits")) {
    for (const entry of index.allVisits()) {
      if (entry.day < start || entry.day > end) continue;
      const { visit, day: d, instant } = entry;
      const status: VisitReportStatus = visit.cancelled
        ? "cancelled"
        : visit.completed
          ? "attended"
          : instant <= now
            ? "unrecorded"
            : "upcoming";
      visitItems.push({
        id: visit.id,
        name: visit.name,
        category: visit.category,
        categoryName: visit.categoryName,
        day: d,
        time: visit.time,
        place: visit.place,
        note: visit.sharedNote || visit.note,
        status,
      });
    }
    visitItems.sort((a, b) => b.day - a.day);
  }
  const visitTotal =
    visitTotals.attended +
    visitTotals.unrecorded +
    visitTotals.upcoming +
    visitTotals.cancelled;

  // --- Vitals (Health) ---
  let vitals: ClinicalVitalsSummary | null = null;
  if (has("health") && healthIsEnabled(state)) {
    const records = (state.healthRecords ?? {}) as Record<string, HealthRecord>;
    const weight = summarizeVitals(records, "weight", start, end);
    const bp = summarizeVitals(records, "bp", start, end);
    const glucose = summarizeVitals(records, "glucose", start, end);
    const temp = summarizeVitals(records, "temp", start, end);
    const bmi =
      weight.latest && state.personalProfile?.heightCm
        ? computeBmi(weight.latest.value, state.personalProfile.heightCm)
        : null;
    const recent = (
      [
        ...weight.points.map((p) => ({ ...p, kind: "weight" as const })),
        ...bp.points.map((p) => ({ ...p, kind: "bp" as const })),
        ...glucose.points.map((p) => ({ ...p, kind: "glucose" as const })),
        ...temp.points.map((p) => ({ ...p, kind: "temp" as const })),
      ] as (VitalPoint & { kind: HealthKind })[]
    )
      .sort((a, b) => b.day - a.day || b.time.localeCompare(a.time))
      .slice(0, 20);
    vitals = {
      weight,
      bp,
      glucose,
      temp,
      bmi,
      recent,
      hasData:
        weight.count > 0 ||
        bp.count > 0 ||
        glucose.count > 0 ||
        temp.count > 0,
    };
  }

  // --- Sleep ---
  let sleep: ClinicalSleepSummary | null = null;
  if (has("sleep") && sleepIsEnabled(state)) {
    const byDay = new Map<number, { main: number; nap: number }>();
    let napCount = 0;
    let napMinutes = 0;
    for (const row of Object.values(state.sleepRecords ?? {})) {
      if (row.end === null) continue;
      const day = sleepDay(row);
      if (day < start || day > end) continue;
      const mins = sleepMinutes(row);
      const entry = byDay.get(day) ?? { main: 0, nap: 0 };
      if (row.kind === "nap") {
        entry.nap += mins;
        napCount += 1;
        napMinutes += mins;
      } else {
        entry.main += mins;
      }
      byDay.set(day, entry);
    }
    const daily: SleepDailyPoint[] = [...byDay.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([day, val]) => ({
        day,
        mainMinutes: val.main,
        napMinutes: val.nap,
        totalMinutes: val.main + val.nap,
      }));
    const mainNights = daily.filter((d) => d.mainMinutes > 0);
    const totalMinutes = mainNights.reduce((acc, d) => acc + d.mainMinutes, 0);
    sleep = {
      goalMinutes: (state as CareState & { sleepGoal?: number }).sleepGoal ?? 480,
      nights: mainNights.length,
      totalMinutes,
      avgMinutes: mainNights.length
        ? Math.round(totalMinutes / mainNights.length)
        : null,
      minMinutes: mainNights.length
        ? Math.min(...mainNights.map((d) => d.mainMinutes))
        : null,
      maxMinutes: mainNights.length
        ? Math.max(...mainNights.map((d) => d.mainMinutes))
        : null,
      shortNights: mainNights.filter((d) => d.mainMinutes < SHORT_SLEEP_MINUTES)
        .length,
      napCount,
      napMinutes,
      daily,
      hasData: daily.length > 0,
    };
  }

  // --- Cycle ---
  let cycle: ClinicalCycleSummary | null = null;
  if (has("cycle") && cycleIsEnabled(state)) {
    const starts = Object.keys(state.cycleRecords ?? {})
      .map(Number)
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    const cycleDays =
      (
        state as CareState & {
          cycleDays?: Record<
            string,
            { flow?: string; symptoms?: Record<string, number>; note?: string }
          >;
        }
      ).cycleDays ?? {};
    const cycles: CycleSpanRow[] = [];
    const lengths: number[] = [];
    const aggSymptoms = new Map<string, CycleSymptomStat>();
    const aggMeds = new Map<string, CycleMedicineStat>();
    let totalDays = 0;
    for (let i = 0; i < starts.length; i++) {
      const s = starts[i]!;
      const rec = state.cycleRecords?.[s];
      const e = rec?.end ?? null;
      const inRange = (s >= start && s <= end) || (e !== null && e >= start && s <= end);
      if (!inRange) continue;
      const prevStart = i > 0 ? starts[i - 1]! : null;
      const lengthDays =
        prevStart !== null && s - prevStart >= 15 && s - prevStart <= 60
          ? s - prevStart
          : null;
      if (lengthDays !== null) lengths.push(lengthDays);
      const effectiveEnd = e ?? s;
      const overlapStart = Math.max(s, start);
      const overlapEnd = Math.min(effectiveEnd, end);
      if (overlapEnd >= overlapStart) totalDays += overlapEnd - overlapStart + 1;

      const rowSymptoms = new Map<string, CycleSymptomStat>();
      const rowMeds = new Map<string, CycleMedicineStat>();
      const noteParts: string[] = [];
      const baseNote = rec?.sharedNote || rec?.note;
      if (baseNote) noteParts.push(baseNote);

      for (let d = s; d <= effectiveEnd; d++) {
        const dayLog = cycleDays[String(d)];
        if (dayLog?.symptoms) {
          for (const [symKey, rawSev] of Object.entries(dayLog.symptoms)) {
            const sev = Number(rawSev) || 0;
            if (sev <= 0) continue;
            const prev = rowSymptoms.get(symKey);
            if (prev) {
              prev.days += 1;
              prev.maxSeverity = Math.max(prev.maxSeverity, sev);
            } else {
              rowSymptoms.set(symKey, { key: symKey, days: 1, maxSeverity: sev });
            }
            const aggPrev = aggSymptoms.get(symKey);
            if (aggPrev) {
              aggPrev.days += 1;
              aggPrev.maxSeverity = Math.max(aggPrev.maxSeverity, sev);
            } else {
              aggSymptoms.set(symKey, { key: symKey, days: 1, maxSeverity: sev });
            }
          }
        }
        if (dayLog?.note && !noteParts.includes(dayLog.note)) {
          noteParts.push(dayLog.note);
        }
        if (has("doses")) {
          for (const item of index.dosesOn(d)) {
            if (item.status !== "taken") continue;
            const medId = item.medicineId;
            const medName = item.name || state.medicines?.[medId]?.name || "";
            if (!medName) continue;
            const prevMed = rowMeds.get(medId);
            if (prevMed) prevMed.taken += 1;
            else rowMeds.set(medId, { id: medId, name: medName, taken: 1 });
            const aggMed = aggMeds.get(medId);
            if (aggMed) aggMed.taken += 1;
            else aggMeds.set(medId, { id: medId, name: medName, taken: 1 });
          }
        }
      }

      const sortedSymptoms = [...rowSymptoms.values()].sort(
        (a, b) => b.days - a.days || b.maxSeverity - a.maxSeverity,
      );
      const sortedMeds = [...rowMeds.values()].sort((a, b) => b.taken - a.taken);

      cycles.push({
        start: s,
        end: e,
        lengthDays,
        periodDays: effectiveEnd - s + 1,
        flow: rec?.flow,
        note: noteParts.length ? noteParts.join(" · ") : undefined,
        symptoms: sortedSymptoms,
        medicines: sortedMeds,
      });
    }
    cycles.sort((a, b) => b.start - a.start);
    cycle = {
      totalDays,
      cycles,
      avgLength: lengths.length
        ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length)
        : null,
      minLength: lengths.length ? Math.min(...lengths) : null,
      maxLength: lengths.length ? Math.max(...lengths) : null,
      latestStart: cycles[0]?.start ?? null,
      symptoms: [...aggSymptoms.values()].sort(
        (a, b) => b.days - a.days || b.maxSeverity - a.maxSeverity,
      ),
      medicines: [...aggMeds.values()].sort((a, b) => b.taken - a.taken),
      hasData: cycles.length > 0,
    };
  }

  // --- Water ---
  let water: ClinicalWaterSummary | null = null;
  if (has("water")) {
    const goal = state.waterGoal ?? 2000;
    const daily: { day: number; amount: number }[] = [];
    let totalMl = 0;
    let daysLogged = 0;
    let daysAtGoal = 0;
    for (let d = start; d <= end; d++) {
      const amount = index.waterTotal(d);
      daily.push({ day: d, amount });
      totalMl += amount;
      if (amount > 0) daysLogged += 1;
      if (amount >= goal) daysAtGoal += 1;
    }
    water = {
      goal,
      totalMl,
      daysLogged,
      daysTotal: daysCount,
      daysAtGoal,
      avgMl: daysLogged ? Math.round(totalMl / daysLogged) : 0,
      daily,
      hasData: daysLogged > 0,
    };
  }

  const sections: ClinicalSectionMeta[] = [
    { id: "doses", order: 1, hasData: doseTotal > 0 },
    { id: "health", order: 2, hasData: Boolean(vitals?.hasData) },
    { id: "sleep", order: 3, hasData: Boolean(sleep?.hasData) },
    { id: "cycle", order: 4, hasData: Boolean(cycle?.hasData) },
    { id: "visits", order: 5, hasData: visitTotal > 0 },
    { id: "water", order: 6, hasData: Boolean(water?.hasData) },
    { id: "routines", order: 7, hasData: routineTotal > 0 },
  ];

  return {
    first: start,
    last: end,
    daysCount,
    adherence,
    doses: { ...doseTotals, total: doseTotal, medicines },
    routines: { ...routineTotals, total: routineTotal, items: routineItems },
    visits: { ...visitTotals, total: visitTotal, items: visitItems },
    vitals,
    sleep,
    cycle,
    water,
    sections,
  };
}
