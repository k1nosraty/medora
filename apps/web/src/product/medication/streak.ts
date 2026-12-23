export interface StreakDose {
  status?: string | undefined;
}

export interface StreakSummary {
  streak: number;
  allTakenToday: boolean;
  hasDueToday: boolean;
}

export function computeMedicationStreak(
  dosesOn: (day: number) => StreakDose[],
  today: number,
  maxDays = 30,
): StreakSummary {
  const todayDoses = dosesOn(today);
  const hasDueToday = todayDoses.length > 0;
  const allTakenToday =
    hasDueToday && todayDoses.every((dose) => dose.status === "taken");

  let streak = 0;
  const start = allTakenToday ? today : today - 1;
  for (let offset = 0; offset < maxDays; offset++) {
    const doses = dosesOn(start - offset);
    if (!doses.length) continue;
    if (doses.every((dose) => dose.status === "taken")) streak++;
    else break;
  }
  return { streak, allTakenToday, hasDueToday };
}
