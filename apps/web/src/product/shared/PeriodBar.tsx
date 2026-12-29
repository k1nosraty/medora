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
  navDisabled = false,
  isToday = true,
  resetLabel,
  className = "",
  toggleId,
  mode,
  modeOptions,
  onShift,
  onPickDay,
  onOpenDate,
  onResetToday,
  onModeChange,
}: {
  pickerId?: string | undefined;
  pickerRef?: RefObject<HTMLDivElement | null> | undefined;
  label: string;
  anchorDay: number;
  maxDay: number;
  canGoNext: boolean;
  navDisabled?: boolean | undefined;
  isToday?: boolean | undefined;
  resetLabel?: string | undefined;
  className?: string | undefined;
  toggleId?: string | undefined;
  mode: T;
  modeOptions: readonly SegmentedOption<T>[];
  onShift(dir: -1 | 1): void;
  onPickDay?: ((day: number) => void) | undefined;
  onOpenDate?: (() => void) | undefined;
  onResetToday?: (() => void) | undefined;
  onModeChange(mode: T): void;
}) {
  return (
    <div className={"sh-period-bar" + (className ? " " + className : "")}>
      <SegmentedControl
        id={toggleId}
        className="sh-period-toggle"
        options={modeOptions}
        value={mode}
        onChange={onModeChange}
      />
      <div
        className={"sh-period-nav" + (navDisabled ? " is-disabled" : "")}
        aria-disabled={navDisabled || undefined}
      >
        <button
          type="button"
          className="sh-period-arrow"
          aria-label={t("ui.previous-chart-period")}
          disabled={navDisabled}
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
                disabled={navDisabled}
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
              disabled={navDisabled}
            />
          </div>
        ) : onOpenDate ? (
          <button
            type="button"
            className="sh-period-picker sh-period-open-btn"
            aria-label={`${label}, ${t("ui.date")}`}
            disabled={navDisabled}
            onClick={onOpenDate}
          >
            <span className="sh-period-label">{label}</span>
          </button>
        ) : (
          <div className="sh-period-picker">
            <span className="sh-period-label">{label}</span>
          </div>
        )}
        {onResetToday && !isToday && (
          <button
            type="button"
            className="sh-period-reset"
            aria-label={resetLabel ?? t("ui.today-return-label")}
            disabled={navDisabled}
            onClick={onResetToday}
          >
            {resetLabel ?? t("ui.today")}
          </button>
        )}
        <button
          type="button"
          className="sh-period-arrow"
          aria-label={t("ui.next-chart-period")}
          disabled={navDisabled || !canGoNext}
          onClick={() => onShift(1)}
        >
          ›
        </button>
      </div>
    </div>
  );
}
