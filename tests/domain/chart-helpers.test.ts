import { describe, expect, it } from "vitest";
import { smoothPath, timeMinutes } from "../../apps/web/src/product/shared/chart";
import { monthBounds, weekStart } from "../../apps/web/src/product/shared/dateRange";

describe("shared chart & dateRange helpers", () => {
  it("smoothPath returns empty string for fewer than 2 points", () => {
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 10, y: 20 }])).toBe("");
  });

  it("smoothPath builds cubic bezier curve through consecutive points", () => {
    expect(
      smoothPath([
        { x: 0, y: 10 },
        { x: 20, y: 30 },
        { x: 40, y: 10 },
      ]),
    ).toBe("M0.0,10.0 C10.0,10.0 10.0,30.0 20.0,30.0 C30.0,30.0 30.0,10.0 40.0,10.0");
  });

  it("timeMinutes parses HH:MM strings safely", () => {
    expect(timeMinutes("00:00")).toBe(0);
    expect(timeMinutes("08:30")).toBe(510);
    expect(timeMinutes("23:59")).toBe(1439);
  });

  it("weekStart aligns to Saturday for fa and Sunday for en", () => {
    // Epoch day 0 = Thursday 1970-01-01
    expect(weekStart(0, "fa")).toBe(-5); // Saturday 1969-12-27
    expect(weekStart(2, "fa")).toBe(2); // Saturday 1970-01-03
    expect(weekStart(0, "en")).toBe(-4); // Sunday 1969-12-28
    expect(weekStart(3, "en")).toBe(3); // Sunday 1970-01-04
  });

  it("monthBounds walks until the formatted month label changes", () => {
    const fakeDates = {
      monthStart: () => 10,
      month: (day: number) => (day < 14 ? "M1" : "M2"),
    };
    expect(monthBounds(12, fakeDates)).toEqual({
      start: 10,
      end: 13,
      label: "M1",
    });
  });
});
