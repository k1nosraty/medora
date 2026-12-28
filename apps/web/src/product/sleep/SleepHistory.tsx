import { type CSSProperties } from "react";
import { paintFeature } from "../renderer";
import { HistoryList, HistoryRow, type HistoryBadge, type Tone } from "../shared/HistoryRow";

interface Cell {
  day: number;
  label: string;
  number: string;
  selected: boolean;
  size: string;
  choose(): void;
}
export interface Night {
  id: string;
  title: string;
  durationText: string;
  durationMin: number | null;
  goalMin: number;
  kind: "main" | "nap" | "active";
  kindLabel: string;
  dateText: string;
  timesText: string;
  when: string;
  qualityKey: "" | "good" | "fair" | "poor";
  quality: string;
  note: string;
  actions: {
    editLabel: string;
    removeLabel: string;
    edit(): void;
    remove(): void;
  } | null;
}

const qualityTone = (key: Night["qualityKey"]): Tone | undefined =>
  key === "good" ? "ok" : key === "fair" ? "warn" : key === "poor" ? "danger" : undefined;

export function renderSleepChart(host: HTMLElement, cells: Cell[]) {
  paintFeature(
    host,
    cells.map((cell) => (
      <li key={cell.day}>
        <button
          type="button"
          className="secondary"
          aria-label={cell.label}
          data-focus-key={"sleep-chart-" + cell.day}
          aria-pressed={cell.selected}
          onClick={cell.choose}
        >
          <span
            aria-hidden="true"
            style={{ "--sleep-bar": cell.size } as CSSProperties}
          />
          {cell.number}
        </button>
      </li>
    )),
  );
}

export function renderSleepHistory(host: HTMLElement, entries: Night[]) {
  paintFeature(
    host,
    <HistoryList
      items={entries}
      keyOf={(n) => n.id}
      renderItem={(night) => {
        const badges: HistoryBadge[] = [];
        if (night.kind !== "main") badges.push({ label: night.kindLabel, tone: "accent" });
        const tone = qualityTone(night.qualityKey);
        if (night.quality && tone) badges.push({ label: night.quality, tone });
        const meterPercent =
          night.durationMin !== null && night.goalMin > 0
            ? Math.min(100, Math.round((night.durationMin / night.goalMin) * 100))
            : undefined;
        return (
          <HistoryRow
            title={night.durationText}
            stripTone={tone}
            badges={badges}
            meta={
              <>
                <span>{night.dateText}</span>
                <span aria-hidden="true">·</span>
                <span>{night.timesText}</span>
              </>
            }
            note={night.note || undefined}
            meterPercent={meterPercent}
            actions={night.actions}
          />
        );
      }}
    />,
  );
}
