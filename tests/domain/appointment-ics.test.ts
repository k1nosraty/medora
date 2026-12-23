import { describe, expect, it } from "vitest";
import { buildVisitIcs } from "../../apps/web/src/product/appointments/calendarExport";

const baseVisit = {
  id: "visit-123",
  day: 20808,
  time: "14:30",
  name: "Checkup, Dr. Rezaei; Clinic",
  place: "Health Clinic, Tehran",
  note: "Bring lab results\nFasting required",
  contact: "021-12345678",
};

const localVisit = (overrides = {}) => ({
  visit: { ...baseVisit, ...overrides },
  day: 20808,
  instant: Date.UTC(2026, 11, 21, 11, 0, 0),
  time: "14:30",
});

describe("buildVisitIcs", () => {
  it("exports valid RFC 5545 VEVENT with escaped fields and default VALARMs", () => {
    const ics = buildVisitIcs(localVisit(), 30, Date.UTC(2026, 11, 21, 8, 0, 0));
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("UID:visit-123@medora\r\n");
    expect(ics).toContain("DTSTAMP:20261221T080000Z\r\n");
    expect(ics).toContain("DTSTART:20261221T110000Z\r\n");
    expect(ics).toContain("DTEND:20261221T113000Z\r\n");
    expect(ics).toContain("SUMMARY:Checkup\\, Dr. Rezaei\\; Clinic\r\n");
    expect(ics).toContain("LOCATION:Health Clinic\\, Tehran\r\n");
    expect(ics).toContain(
      "DESCRIPTION:Bring lab results\\nFasting required\\n021-12345678\r\n",
    );
    expect(ics).toContain("TRIGGER:-P1D\r\n");
    expect(ics).toContain("TRIGGER:-PT60M\r\n");
  });

  it("uses custom appointment reminder offsets and sorts them descending", () => {
    const ics = buildVisitIcs(localVisit({ offsets: [30, 120, 30] }));
    const triggers = [...ics.matchAll(/TRIGGER:([^\r\n]+)/g)].map((m) => m[1]);
    expect(triggers).toEqual(["-PT120M", "-PT30M"]);
  });

  it("omits VALARM blocks when reminders are turned off", () => {
    const ics = buildVisitIcs(localVisit({ remindersOff: true }));
    expect(ics).not.toContain("BEGIN:VALARM");
  });
});
