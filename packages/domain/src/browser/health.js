import { boundedText } from "./care-contract.js";

export const healthKinds = ["weight", "bp", "glucose", "temp"];
export const healthCardMetrics = ["weight", "bmi", "height", "bloodGroup", "bp", "glucose", "temp"];
export const glucoseContexts = ["fasting", "after_meal", "random"];
export const bloodGroups = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const finite = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const day = value => integer(value, -719162, 2932896);
const clock = value => typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const optional = (value, check) => value === undefined || check(value);

/** Defaults to enabled so users can access Health right away unless turned off in Settings. */
export const healthIsEnabled = state => state?.healthEnabled !== false;

export function validHealthProfile(value) {
  if (!object(value)) return false;
  return Object.entries(value).every(([key, item]) => {
    if (key === "bloodGroup") return typeof item === "string" && bloodGroups.includes(item);
    if (key === "cardMetric") return typeof item === "string" && healthCardMetrics.includes(item);
    if (key === "allergies" || key === "conditions") return boundedText(item, 300);
    return false;
  });
}

export function validHealthRecord(row, id) {
  if (!object(row) || row.id !== id || !healthKinds.includes(row.kind)) return false;
  if (!day(row.day) || !clock(row.time) || !optional(row.note, value => boundedText(value, 240))) return false;
  if (row.kind === "weight") return finite(row.weightKg, 2, 400);
  if (row.kind === "bp") {
    return integer(row.systolic, 50, 260) &&
      integer(row.diastolic, 30, 180) &&
      row.diastolic < row.systolic &&
      optional(row.pulse, value => integer(value, 30, 240));
  }
  if (row.kind === "glucose") {
    return finite(row.glucoseMgDl, 20, 650) &&
      optional(row.context, value => glucoseContexts.includes(value));
  }
  if (row.kind === "temp") return finite(row.tempC, 32, 44);
  return false;
}

export function computeBmi(weightKg, heightCm) {
  if (!finite(weightKg, 2, 400) || !finite(heightCm, 30, 300)) return null;
  const meters = heightCm / 100;
  const value = weightKg / (meters * meters);
  if (!Number.isFinite(value)) return null;
  const category = value < 18.5 ? "under" : value < 25 ? "normal" : value < 30 ? "over" : "obese";
  return { value, rounded: (Math.round(value * 10) / 10).toFixed(1), category };
}

export function sortHealthRecords(records) {
  return Object.values(records ?? {}).sort((a, b) =>
    b.day - a.day || b.time.localeCompare(a.time) || b.id.localeCompare(a.id),
  );
}

export function latestOfKind(records, kind) {
  return sortHealthRecords(records).find(row => row.kind === kind) ?? null;
}

function numericValue(row, metric, heightCm) {
  if (metric === "weight") return row.kind === "weight" ? row.weightKg : null;
  if (metric === "bmi") return row.kind === "weight" ? computeBmi(row.weightKg, heightCm)?.value ?? null : null;
  if (metric === "bp") return row.kind === "bp" ? row.systolic : null;
  if (metric === "glucose") return row.kind === "glucose" ? row.glucoseMgDl : null;
  if (metric === "temp") return row.kind === "temp" ? row.tempC : null;
  return null;
}

export function healthSeries(records, metric, fromDay, toDay, heightCm) {
  const kind = metric === "bmi" ? "weight" : metric;
  const rows = sortHealthRecords(records)
    .filter(row => row.kind === kind && row.day >= fromDay && row.day <= toDay)
    .reverse();
  const points = [];
  for (const row of rows) {
    const value = numericValue(row, metric, heightCm);
    if (value === null) continue;
    points.push({
      id: row.id,
      day: row.day,
      time: row.time,
      value,
      secondary: row.kind === "bp" ? row.diastolic : undefined,
      row,
    });
  }
  return points;
}

export function summarizeHealthSeries(points) {
  if (!points.length) return { count: 0, latest: null, avg: null, min: null, max: null, delta: null };
  const values = points.map(point => point.value);
  const sum = values.reduce((acc, value) => acc + value, 0);
  const latest = points[points.length - 1].value;
  const first = points[0].value;
  return {
    count: points.length,
    latest,
    avg: sum / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    delta: points.length >= 2 ? latest - first : null,
  };
}
