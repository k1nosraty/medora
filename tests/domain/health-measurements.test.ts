import { describe, expect, it } from "vitest";
import {
  computeBmi,
  healthIsEnabled,
  healthSeries,
  summarizeHealthSeries,
  validHealthProfile,
  validHealthRecord,
} from "../../packages/domain/src/browser/health.js";
import {
  portable,
  validateCareRecords,
} from "../../packages/domain/src/browser/care-records.js";

describe("health measurements domain", () => {
  it("defaults healthEnabled to true and allows opting out", () => {
    expect(healthIsEnabled({})).toBe(true);
    expect(healthIsEnabled({ healthEnabled: true })).toBe(true);
    expect(healthIsEnabled({ healthEnabled: false })).toBe(false);
  });

  it("validates optional health profile fields", () => {
    expect(validHealthProfile({})).toBe(true);
    expect(
      validHealthProfile({
        bloodGroup: "O+",
        allergies: "Penicillin",
        conditions: "None",
      }),
    ).toBe(true);
    expect(validHealthProfile({ bloodGroup: "Z+" })).toBe(false);
  });

  it("validates each measurement kind independently", () => {
    expect(
      validHealthRecord(
        { id: "w1", kind: "weight", day: 100, time: "08:00", weightKg: 72.5 },
        "w1",
      ),
    ).toBe(true);
    expect(
      validHealthRecord(
        {
          id: "bp1",
          kind: "bp",
          day: 100,
          time: "09:15",
          systolic: 120,
          diastolic: 80,
          pulse: 70,
        },
        "bp1",
      ),
    ).toBe(true);
    expect(
      validHealthRecord(
        { id: "bp-bad", kind: "bp", day: 100, time: "09:15", systolic: 80, diastolic: 120 },
        "bp-bad",
      ),
    ).toBe(false);
    expect(
      validHealthRecord(
        {
          id: "g1",
          kind: "glucose",
          day: 100,
          time: "07:30",
          glucoseMgDl: 94,
          context: "fasting",
        },
        "g1",
      ),
    ).toBe(true);
    expect(
      validHealthRecord(
        { id: "t1", kind: "temp", day: 100, time: "20:00", tempC: 36.8 },
        "t1",
      ),
    ).toBe(true);
  });

  it("computes BMI and summarizes weight/BMI series", () => {
    const bmi = computeBmi(70, 175);
    expect(bmi?.rounded).toBe("22.9");
    expect(bmi?.category).toBe("normal");
    expect(computeBmi(70, undefined)).toBeNull();

    const records = {
      w1: { id: "w1", kind: "weight", day: 95, time: "08:00", weightKg: 72 },
      w2: { id: "w2", kind: "weight", day: 100, time: "08:00", weightKg: 70 },
    };
    const series = healthSeries(records, "weight", 90, 100, 175);
    expect(summarizeHealthSeries(series)).toEqual({
      count: 2,
      latest: 70,
      avg: 71,
      min: 70,
      max: 72,
      delta: -2,
    });
    const bmiSeries = healthSeries(records, "bmi", 90, 100, 175);
    expect(bmiSeries).toHaveLength(2);
    expect(bmiSeries[1]?.value).toBeCloseTo(22.857, 2);
  });

  it("round-trips health records and settings through portable validation", () => {
    const backup = portable({
      medicines: {},
      doses: {},
      water: [],
      visits: {},
      routines: {},
      routineLogs: {},
      healthEnabled: true,
      healthProfile: { bloodGroup: "A+" },
      healthRecords: {
        w1: { id: "w1", kind: "weight", day: 100, time: "08:00", weightKg: 68.4 },
      },
      accent: "teal",
    });
    const validated = validateCareRecords(backup) as Record<string, unknown>;
    expect(validated.accent).toBe("teal");
    expect(validated.healthEnabled).toBe(true);
    expect(validated.healthProfile).toEqual({ bloodGroup: "A+" });
    expect(validated.healthRecords).toEqual(backup.healthRecords);
  });
});
