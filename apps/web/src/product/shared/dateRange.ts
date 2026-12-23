export interface MonthCalendar {
  monthStart(day: number): number;
  month(day: number): string;
}

/**
 * Returns the epoch day index at the start of the week containing `day`.
 * Uses Saturday (6) for Persian (`fa`) and Sunday (0) otherwise.
 */
export function weekStart(day: number, lang: string): number {
  // JS day 0=Sun..6=Sat; epoch day 0 (1970-01-01) was Thursday (4)
  const dow = (((day + 4) % 7) + 7) % 7;
  const startDow = lang === "fa" ? 6 : 0;
  return day - ((dow - startDow + 7) % 7);
}

export function monthBounds(day: number, dates: MonthCalendar) {
  const start = dates.monthStart(day);
  const label = dates.month(start);
  let end = start;
  while (dates.month(end + 1) === label) end += 1;
  return { start, end, label };
}
