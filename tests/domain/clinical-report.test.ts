import { describe, expect, it } from "vitest";
import { createCareIndex } from "../../packages/domain/src/browser/care-index.js";
import { sharedCare } from "../../packages/domain/src/browser/family.js";
import {
  buildClinicalReportModel,
  collapseDayRanges,
} from "../../apps/web/src/product/insights/clinicalReportModel";
import type { CareState, FamilyView } from "../../apps/web/src/product/productState";

const DAY_MS = 86_400_000;
const stubEngine = {
  medicationSlots: (_phases: unknown, day: number) =>
    day === 20002 ? [{ minuteOfDay: 480, amount: 1 }] : [],
};

describe("buildClinicalReportModel", () => {
  it("computes 2-decimal weight summary, sleep min/max, cycle lengths, and missed medicine days", () => {
    const state = {
      medicines: {
        m1: { id: "m1", name: "Aspirin", unit: "mg", color: "blue", phases: [] },
      },
      doses: {
        "m1:20000:480": { medicineId: "m1", day: 20000, minute: 480, status: "taken", planned: 1, name: "Aspirin" },
        "m1:20001:480": { medicineId: "m1", day: 20001, minute: 480, status: "skipped", planned: 1, name: "Aspirin" },
        "m1:20002:480": { medicineId: "m1", day: 20002, minute: 480, planned: 1, name: "Aspirin" },
      },
      visits: {
        v1: { id: "v1", name: "Dr. Ali", day: 20001, time: "10:00", completed: true },
      },
      routines: {},
      routineLogs: {},
      water: [{ id: "w1", day: 20000, time: "09:00", amount: 2000 }],
      waterGoal: 2000,
      sleepEnabled: true,
      sleepGoal: 480,
      sleepRecords: {
        s1: { start: 20000 * DAY_MS, end: 20000 * DAY_MS + 300 * 60_000, kind: "main", zone: "UTC" },
        s2: { start: 20001 * DAY_MS, end: 20001 * DAY_MS + 480 * 60_000, kind: "main", zone: "UTC" },
        s3: { start: 20001 * DAY_MS + 600 * 60_000, end: 20001 * DAY_MS + 645 * 60_000, kind: "nap", zone: "UTC" },
      },
      healthEnabled: true,
      personalProfile: { heightCm: 170 },
      healthRecords: {
        h1: { id: "h1", kind: "weight", day: 20000, time: "08:00", weightKg: 70.25 },
        h2: { id: "h2", kind: "weight", day: 20002, time: "08:00", weightKg: 69.75 },
      },
      cycleEnabled: true,
      gender: "female",
      cycleRecords: {
        19972: { end: 19976, flow: "medium" },
        20000: { end: 20004, flow: "heavy" },
      },
      cycleDays: {
        20000: { symptoms: { cramps: 3, headache: 1 } },
        20001: { symptoms: { cramps: 2 } },
      },
    } as unknown as CareState;

    const index = createCareIndex(state, stubEngine);
    const model = buildClinicalReportModel({
      first: 20000,
      last: 20004,
      state,
      view: null,
      index,
      now: 20005 * DAY_MS,
    });

    expect(model.doses.medicines).toHaveLength(1);
    expect(collapseDayRanges([22, 23, 24, 28, 30, 31, 30])).toEqual([
      [22, 24],
      [28, 28],
      [30, 31],
    ]);
    expect(model.doses.medicines[0]?.taken).toBe(1);
    expect(model.doses.medicines[0]?.skippedDays).toEqual([20001]);
    expect(model.doses.medicines[0]?.missedDays).toEqual([20002]);

    expect(model.vitals?.weight.min).toBe(69.75);
    expect(model.vitals?.weight.max).toBe(70.25);
    expect(model.vitals?.weight.avg).toBe(70);

    expect(model.sleep?.nights).toBe(2);
    expect(model.sleep?.shortNights).toBe(1);
    expect(model.sleep?.napCount).toBe(1);
    expect(model.sleep?.napMinutes).toBe(45);

    expect(model.cycle?.cycles).toHaveLength(1);
    expect(model.cycle?.avgLength).toBe(28);
    expect(model.cycle?.symptoms).toEqual([
      { key: "cramps", days: 2, maxSeverity: 3 },
      { key: "headache", days: 1, maxSeverity: 1 },
    ]);
    expect(model.cycle?.medicines).toEqual([
      { id: "m1", name: "Aspirin", taken: 1 },
    ]);
    expect(model.water?.daysAtGoal).toBe(1);
    expect(model.visits.items).toHaveLength(1);
    expect(model.visits.items[0]?.status).toBe("attended");
  });

  it("hides health section from FamilyView without health scope and exposes it when granted", () => {
    const records = {
      medicines: {},
      doses: {},
      visits: {},
      routines: {},
      routineLogs: {},
      water: [],
      settings: { healthEnabled: true, healthProfile: { bloodGroup: "O+" } },
      healthRecords: {
        h1: { id: "h1", kind: "weight", day: 20000, time: "08:00", weightKg: 65.5 },
      },
    };
    const withoutHealth = sharedCare(records, ["profile", "medicines"]);
    expect("healthRecords" in withoutHealth).toBe(false);

    const withHealth = sharedCare(records, ["profile", "health"]);
    expect(withHealth.healthEnabled).toBe(true);
    expect(withHealth.healthRecords?.h1?.weightKg).toBe(65.5);

    const restrictedView = {
      has: (scope: string) => scope === "doses",
      timeOf: () => undefined,
    } as unknown as FamilyView;
    const state = {
      medicines: {},
      doses: {},
      visits: {},
      routines: {},
      routineLogs: {},
      water: [],
      healthEnabled: true,
      healthRecords: records.healthRecords,
    } as unknown as CareState;
    const model = buildClinicalReportModel({
      first: 20000,
      last: 20001,
      state,
      view: restrictedView,
      index: createCareIndex(state, stubEngine),
    });
    expect(model.vitals).toBeNull();
  });
});
