import { describe, expect, it } from "vitest";
import { computeMedicationStreak } from "../../apps/web/src/product/medication/streak";

describe("computeMedicationStreak", () => {
  it("counts consecutive days ending today when all due doses are taken", () => {
    const byDay: Record<number, { status?: string }[]> = {
      10: [{ status: "taken" }],
      9: [{ status: "taken" }, { status: "taken" }],
      8: [{ status: "taken" }],
      7: [{ status: "skipped" }],
    };
    const result = computeMedicationStreak((d) => byDay[d] ?? [], 10);
    expect(result).toEqual({ streak: 3, allTakenToday: true, hasDueToday: true });
  });

  it("preserves prior streak when today still has pending doses", () => {
    const byDay: Record<number, { status?: string }[]> = {
      10: [{}],
      9: [{ status: "taken" }],
      8: [{ status: "taken" }],
      7: [{}],
    };
    const result = computeMedicationStreak((d) => byDay[d] ?? [], 10);
    expect(result).toEqual({ streak: 2, allTakenToday: false, hasDueToday: true });
  });

  it("handles rest days with no scheduled doses without breaking the streak", () => {
    const byDay: Record<number, { status?: string }[]> = {
      10: [{ status: "taken" }],
      9: [],
      8: [{ status: "taken" }],
    };
    const result = computeMedicationStreak((d) => byDay[d] ?? [], 10);
    expect(result.streak).toBe(2);
  });
});
