// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  doseId,
  doseTime,
} from "../../packages/domain/src/browser/care-index.js";
import { dayNumber } from "../../apps/web/product-assets/public/medication/shared/ui/dates.js";
import {
  deleteSchedule,
  recordDose,
  type MedicationCare,
} from "../../apps/web/src/product/medication/model";
import {
  deleteRoutine,
  type RoutineCare,
  type RoutinePlan,
} from "../../apps/web/src/product/routines/model";

const day = dayNumber("2026-11-18");

function makeMedicineState() {
  const plan = {
    id: "med-a",
    name: "Alpha",
    unit: "tablet",
    revision: 1,
    stock: 10000,
    threshold: 1000,
    phases: [
      {
        start: day - 5,
        end: null,
        interval: 1,
        mask: 127,
        slots: [{ minute: 480, amount: 1000 }],
      },
    ],
  };
  const other = { ...plan, id: "med-b", name: "Beta" };
  const state: MedicationCare & {
    scheduleHistory?: { medicines?: { plan?: { id?: string }; until?: number }[] };
  } = {
    medicines: { [plan.id]: plan, [other.id]: other },
    doses: {},
    scheduleHistory: {
      medicines: [
        { plan: { ...plan }, until: day - 1 },
        { plan: { ...other }, until: day - 1 },
      ],
    },
  };
  const doseA = {
    medicineId: "med-a",
    day: day - 1,
    minute: 480,
    planned: 1000,
  };
  const doseB = {
    medicineId: "med-b",
    day: day - 1,
    minute: 480,
    planned: 1000,
  };
  recordDose(state, doseA, "taken", 1000, day, doseTime(day - 1, 485));
  recordDose(state, doseB, "taken", 1000, day, doseTime(day - 1, 485));
  return { state, plan, doseAKey: doseId(plan, day - 1, 480), doseBKey: doseId(other, day - 1, 480) };
}

function makeRoutineState() {
  const planA: RoutinePlan = {
    id: "routine-a",
    name: "Walk",
    category: "movement",
    color: "green",
    mode: "done",
    start: day - 5,
    mask: 127,
    interval: 1,
    minute: 480,
    reminder: false,
    paused: false,
    revision: 1,
  };
  const planB: RoutinePlan = { ...planA, id: "routine-b", name: "Stretch" };
  const state: RoutineCare & {
    scheduleHistory?: { routines?: { plan?: { id?: string }; until?: number }[] };
  } = {
    routines: { [planA.id]: planA, [planB.id]: planB },
    routineLogs: {
      [day - 2]: {
        "routine-a": { name: "Walk", category: "movement", color: "green", mode: "done", minute: 480, done: true },
      },
      [day - 1]: {
        "routine-a": { name: "Walk", category: "movement", color: "green", mode: "done", minute: 480, done: true },
        "routine-b": { name: "Stretch", category: "movement", color: "green", mode: "done", minute: 480, done: true },
      },
    },
    scheduleHistory: {
      routines: [
        { plan: { id: "routine-a" }, until: day - 1 },
        { plan: { id: "routine-b" }, until: day - 1 },
      ],
    },
  };
  return { state, planA };
}

describe("optional delete-history purge", () => {
  it("preserves past medication doses and records scheduleHistory by default", () => {
    const { state, doseAKey } = makeMedicineState();
    deleteSchedule(state, "med-a", doseTime(day, 600));
    expect(state.medicines["med-a"]).toBeUndefined();
    expect(state.doses[doseAKey]).toBeDefined();
    expect(
      state.scheduleHistory?.medicines?.some((entry) => entry.plan?.id === "med-a"),
    ).toBe(true);
  });

  it("purges all doses and scheduleHistory entries for a medicine when includeHistory is true", () => {
    const { state, doseAKey, doseBKey } = makeMedicineState();
    deleteSchedule(state, "med-a", doseTime(day, 600), true);
    expect(state.medicines["med-a"]).toBeUndefined();
    expect(state.doses[doseAKey]).toBeUndefined();
    expect(state.doses[doseBKey]).toBeDefined();
    expect(
      state.scheduleHistory?.medicines?.map((entry) => entry.plan?.id),
    ).toEqual(["med-b"]);
  });

  it("preserves routineLogs and records scheduleHistory by default", () => {
    const { state, planA } = makeRoutineState();
    deleteRoutine(state, planA);
    expect(state.routines?.["routine-a"]).toBeUndefined();
    expect(state.routineLogs?.[day - 2]?.["routine-a"]).toBeDefined();
    expect(
      state.scheduleHistory?.routines?.some((entry) => entry.plan?.id === "routine-a"),
    ).toBe(true);
  });

  it("purges routineLogs (dropping empty day keys) and scheduleHistory when includeHistory is true", () => {
    const { state, planA } = makeRoutineState();
    deleteRoutine(state, planA, true);
    expect(state.routines?.["routine-a"]).toBeUndefined();
    expect(state.routineLogs?.[day - 2]).toBeUndefined();
    expect(state.routineLogs?.[day - 1]?.["routine-a"]).toBeUndefined();
    expect(state.routineLogs?.[day - 1]?.["routine-b"]).toBeDefined();
    expect(
      state.scheduleHistory?.routines?.map((entry) => entry.plan?.id),
    ).toEqual(["routine-b"]);
  });
});
