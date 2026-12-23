import { isoDay } from "@medora/domain/browser/care-index";
import type { LocalVisit } from "./model";

const defaultAlarmOffsets = [1440, 60];

function escapeIcsText(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("\r\n", "\\n")
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\n")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,");
}

function formatUtcTimestamp(ms: number) {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function formatTrigger(minutes: number) {
  const safe = Math.max(1, Math.round(minutes));
  if (safe % 1440 === 0) return `-P${safe / 1440}D`;
  return `-PT${safe}M`;
}

export function buildVisitIcs(
  local: LocalVisit,
  durationMinutes = 30,
  nowMs = Date.now(),
): string {
  const { visit, instant } = local;
  const end = instant + durationMinutes * 60_000;
  const note = visit.note || visit.notes || visit.sharedNote;
  const contact = visit.contact || visit.sharedContact;
  const description = [note, contact].filter(Boolean).join("\n");
  const offsets = visit.remindersOff
    ? []
    : [...new Set((visit.offsets?.length ? visit.offsets : defaultAlarmOffsets)
        .filter((n) => Number.isFinite(n) && n > 0))]
        .sort((a, b) => b - a);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Medora//Appointments//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(visit.id)}@medora`,
    `DTSTAMP:${formatUtcTimestamp(nowMs)}`,
    `DTSTART:${formatUtcTimestamp(instant)}`,
    `DTEND:${formatUtcTimestamp(end)}`,
    `SUMMARY:${escapeIcsText(visit.name)}`,
  ];
  if (visit.place) lines.push(`LOCATION:${escapeIcsText(visit.place)}`);
  if (description) lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  for (const offset of offsets) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(visit.name)}`,
      `TRIGGER:${formatTrigger(offset)}`,
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function downloadVisitIcs(local: LocalVisit) {
  const content = buildVisitIcs(local);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `medora-appointment-${isoDay(local.day)}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
