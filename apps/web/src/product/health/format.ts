import {
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import type { HealthKind, HealthRecord } from "./model";

export type PeriodMode = "day" | "week" | "month";

export interface HealthPoint {
  id: string;
  day: number;
  time: string;
  value: number;
  secondary?: number | undefined;
  row: HealthRecord;
}

export function formatNumber(value: number, decimals = 1) {
  const rounded =
    decimals === 0
      ? String(Math.round(value))
      : value.toFixed(decimals).replace(/\.?0+$/, "");
  return localDigits(rounded);
}

export function healthyWeightRange(heightCm?: number) {
  if (!heightCm || heightCm < 30 || heightCm > 300) return null;
  const meters = heightCm / 100;
  const sq = meters * meters;
  return { min: 18.5 * sq, max: 24.9 * sq };
}

export function formatValue(row: HealthRecord) {
  if (row.kind === "weight" && row.weightKg !== undefined) {
    return `${formatNumber(row.weightKg, 2)} ${t("ui.health-unit-kg")}`;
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

export function metricUnit(metric: HealthKind) {
  if (metric === "weight") return t("ui.health-unit-kg");
  if (metric === "bp") return t("ui.health-unit-mmhg");
  if (metric === "glucose") return t("ui.health-unit-mgdl");
  return "°C";
}
