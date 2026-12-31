import { accentOf } from "./theme.js";
import { cycleIsEnabled, finishOf } from "../domain/profile.js";
const darkPreference = matchMedia("(prefers-color-scheme: dark)");
const themeColor = document.querySelector('meta[name="theme-color"]');

const lightThemeColors = {
  blue: "#f3f5fc",
  teal: "#f1f8f8",
  green: "#f2f8f5",
  lilac: "#f4f3fa",
  coral: "#fcf4f3",
  berry: "#faf2f7",
  amber: "#fbf6ef",
};

const darkThemeColors = {
  blue: "#141922",
  teal: "#131c1e",
  green: "#141c18",
  lilac: "#171724",
  coral: "#1f1717",
  berry: "#1e151c",
  amber: "#1d1a14",
};

export function updateThemeColor() {
  const { theme, accent } = document.body.dataset;
  const dark = theme === "dark" || (theme !== "light" && darkPreference.matches);
  const palette = dark ? darkThemeColors : lightThemeColors;
  if (themeColor) themeColor.content = palette[accent] ?? (dark ? "#151b20" : "#f4f3fa");
}

export function applyDisplay(state, { cycleEnabled = cycleIsEnabled(state), finish = finishOf(state.finish) } = {}) {
  document.body.dataset.theme = ["light", "dark"].includes(state.theme) ? state.theme : "system";
  document.body.dataset.accent = accentOf(state.accent, cycleEnabled);
  document.body.dataset.finish = finish;
  updateThemeColor();
}

darkPreference.addEventListener("change", updateThemeColor);
