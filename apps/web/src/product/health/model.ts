import {
  bloodGroups,
  glucoseContexts,
  healthCardMetrics,
  healthKinds,
} from "@medora/domain/browser/health";

export type HealthKind = (typeof healthKinds)[number];
export type HealthCardMetric = (typeof healthCardMetrics)[number];
export type GlucoseContext = (typeof glucoseContexts)[number];
export type BloodGroup = (typeof bloodGroups)[number];
export type HealthMetric = HealthKind | "bmi";

export interface HealthProfile {
  bloodGroup?: BloodGroup;
  cardMetric?: HealthCardMetric;
  allergies?: string;
  conditions?: string;
}

export interface HealthRecord {
  id: string;
  kind: HealthKind;
  day: number;
  time: string;
  note?: string;
  weightKg?: number;
  systolic?: number;
  diastolic?: number;
  pulse?: number;
  glucoseMgDl?: number;
  context?: GlucoseContext;
  tempC?: number;
}
