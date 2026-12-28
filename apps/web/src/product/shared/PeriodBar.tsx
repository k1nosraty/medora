import { type RefObject } from "react";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { isoDay as iso } from "@medora/domain/browser/care-index";
import { dayNumber } from "../../../product-assets/public/medication/shared/ui/dates.js";
import { SegmentedControl, type SegmentedOption } from "./SegmentedControl";

export function PeriodBar<T extends string>({
  pickerId,
  pickerRef,
  label,
  anchorDay,
  maxDay,
  canGoNext,
  mode,
  modeOptions,
  onShift,
  onPickDay,
  onOpenDate,
  onModeChange,
}: {
  pickerId?: string | undefined;
  pickerRef?: RefObject<HTMLDivElement | null> | undefined;
  label: string;
  anchorDay: number;
  maxDay: number;
  canGoNext: boolean;
  mode: T;
  modeOptions: readonly SegmentedOption<T>[];
  onShift(dir: -1 | 1): void;
  onPickDay?: ((day: number) => void) | undefined;
  onOpenDate?: (() => void) | undefined;
  onModeChange(mode: T): void;
}) {
  return (
    <div className="sh-period-bar">
      <div className="sh-period-nav">
        <button
          type="button"
          className="sh-period-arrow"
          aria-label={t("ui.previous-chart-period")}
          onClick={() => onShift(-1)}
        >
          ‹
        </button>
        {onPickDay && pickerId ? (
          <div ref={pickerRef} className="sh-period-picker" data-picker-host="">
            <label className="sh-period-label-wrap">
              <span className="sh-period-label">{label}</span>
              <input
                id={pickerId}
                type="date"
                className="sh-date-input"
                max={iso(maxDay)}
                value={iso(anchorDay)}
                aria-label={t("ui.date")}
                hidden
                onChange={(event) => {
                  const val = event.currentTarget.value;
                  if (!val) return;
                  onPickDay(Math.min(maxDay, dayNumber(val)));
                }}
              />
            </label>
            <button
              type="button"
              className="picker-field sh-period-trigger"
              aria-label={t("ui.date")}
            />
          </div>
        ) : onOpenDate ? (
          <button
            type="button"
            className="sh-period-picker sh-period-open-btn"
            aria-label={t("ui.date")}
            onClick={onOpenDate}
          >
            <span className="sh-period-label">{label}</span>
          </button>
        ) : (
          <div className="sh-period-picker">
            <span className="sh-period-label">{label}</span>
          </div>
        )}
        <button
          type="button"
          className="sh-period-arrow"
          aria-label={t("ui.next-chart-period")}
          disabled={!canGoNext}
          onClick={() => onShift(1)}
        >
          ›
        </button>
      </div>
      <SegmentedControl
        className="sh-period-toggle"
        options={modeOptions}
        value={mode}
        onChange={onModeChange}
      />
    </div>
  );
}
