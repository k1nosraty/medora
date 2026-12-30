import { listSeparator, locale } from "../i18n/locale.js";
import { dayMs } from "../../domain/wall-clock.js";

export function calendarFormat(calendar) {
  const format = options => new Intl.DateTimeFormat(locale + "-u-ca-" + calendar, { ...options, timeZone: "UTC" });
  const weekday = format({ weekday: "long" });
  const shortDate = format({ day: "numeric", month: "short" });
  const shortMonth = format({ month: "short" });
  const month = format({ month: "long", year: "numeric" });
  const dayNumber = format({ day: "numeric" });
  const fullDate = format({ dateStyle: "long" });
  const dayIndex = new Intl.DateTimeFormat("en-u-ca-" + calendar + "-nu-latn", { day: "numeric", timeZone: "UTC" });
  const year = format({ year: "numeric" });

  const stripEra = text => (locale === "en-US" ? text.replace(/\s+AP$/u, "") : text);

  function formatMonth(day) {
    const date = day * dayMs;
    if (locale === "en-US") return stripEra(month.format(date));
    const parts = month.formatToParts(date);
    return [
      parts.find(part => part.type === "month").value,
      parts.find(part => part.type === "year").value
    ].join(" ");
  }

  function formatDay(day, includeWeekday = false) {
    const date = day * dayMs;
    const label = locale === "en-US" ? stripEra(fullDate.format(date)) : dayNumber.format(date) + " " + formatMonth(day);
    return includeWeekday ? weekday.format(date) + listSeparator + label : label;
  }

  function monthStart(day) {
    return day - Number(dayIndex.formatToParts(day * dayMs).find(part => part.type === "day").value) + 1;
  }

  function yearStart(day) {
    const label = year.format(day * dayMs);
    let start = monthStart(day);
    while (year.format((start - 1) * dayMs) === label) start = monthStart(start - 1);
    return start;
  }

  return {
    formatDay, yearStart,
    monthStart,
    month: formatMonth,
    dayNumber: day => dayNumber.format(day * dayMs),
    weekday: day => weekday.format(day * dayMs),
    shortDate: day => shortDate.format(day * dayMs),
    shortMonth: day => shortMonth.format(day * dayMs),
    year: day => stripEra(year.format(day * dayMs))
  };
}
