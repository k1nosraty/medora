const accents = [
  { id: "blue", label: "آبی" },
  { id: "teal", label: "فیروزه‌ای" },
  { id: "green", label: "سبز" },
  { id: "lilac", label: "یاسی" },
  { id: "coral", label: "مرجانی" },
  { id: "amber", label: "کهربایی" },
  { id: "berry", label: "اناری", requiresCycle: true }
];

export function availableAccents(cycleEnabled = false) {
  return accents.filter(accent => !accent.requiresCycle || cycleEnabled);
}


export function accentOf(value, cycleEnabled = false) {
  return availableAccents(cycleEnabled).find(accent => accent.id === value)?.id ?? "blue";
}

export function accentLabel(value) {
  return accents.find(accent => accent.id === value)?.label ?? accents[0].label;
}
