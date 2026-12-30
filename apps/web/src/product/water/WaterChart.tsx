import { clearFeature } from "../renderer";

export function clearWaterChart() {
  const chart = document.getElementById("report-chart")!;
  clearFeature(chart);
  delete chart.dataset.chartKey;
}
