import { computeBmi, latestOfKind } from "@medora/domain/browser/health";
import { localDigits, t } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import type { CareState } from "../productState";

export function healthSummaryText(state: CareState) {
  const selected = state.healthProfile?.cardMetric ?? "weight";
  if (selected === "height") {
    return state.personalProfile?.heightCm
      ? `${localDigits(state.personalProfile.heightCm)} cm`
      : t("ui.health-shortcut-empty");
  }
  if (selected === "bloodGroup") {
    return state.healthProfile?.bloodGroup || t("ui.health-shortcut-empty");
  }
  if (selected === "bmi") {
    const latestWeight = latestOfKind(state.healthRecords, "weight");
    const bmi = computeBmi(latestWeight?.weightKg, state.personalProfile?.heightCm);
    return bmi ? `BMI ${localDigits(bmi.rounded)}` : t("ui.health-shortcut-empty");
  }
  if (selected === "bp") {
    const latestBp = latestOfKind(state.healthRecords, "bp");
    return latestBp?.systolic !== undefined && latestBp?.diastolic !== undefined
      ? localDigits(`${latestBp.systolic}/${latestBp.diastolic}`)
      : t("ui.health-shortcut-empty");
  }
  if (selected === "glucose") {
    const latestGlucose = latestOfKind(state.healthRecords, "glucose");
    return latestGlucose?.glucoseMgDl !== undefined
      ? `${localDigits(latestGlucose.glucoseMgDl)} mg/dL`
      : t("ui.health-shortcut-empty");
  }
  if (selected === "temp") {
    const latestTemp = latestOfKind(state.healthRecords, "temp");
    return latestTemp?.tempC !== undefined
      ? `${localDigits(latestTemp.tempC)} °C`
      : t("ui.health-shortcut-empty");
  }
  const latestWeight = latestOfKind(state.healthRecords, "weight");
  if (latestWeight?.weightKg !== undefined) {
    return `${localDigits(latestWeight.weightKg)} ${t("ui.health-unit-kg")}`;
  }
  return t("ui.health-shortcut-empty");
}
