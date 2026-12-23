import {
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { formatNumber, healthyWeightRange } from "./format";

export function BmiGauge({
  bmi,
  heightCm,
}: {
  bmi: { value: number; rounded: string; category: string };
  heightCm?: number | undefined;
}) {
  const clamped = Math.max(15, Math.min(35, bmi.value));
  const percent = ((clamped - 15) / 20) * 100;
  const ideal = healthyWeightRange(heightCm);
  return (
    <div className="sh-bmi">
      <div className="sh-bmi-head">
        <span>{t("ui.health-bmi-current")}</span>
        <strong>
          {localDigits(bmi.rounded)}{" "}
          <em className={`sh-badge is-${bmi.category}`}>
            {t(`ui.health-bmi-${bmi.category}`)}
          </em>
        </strong>
      </div>
      <div className="sh-bmi-track" aria-hidden="true">
        <span className="bmi-under" />
        <span className="bmi-normal" />
        <span className="bmi-over" />
        <span className="bmi-obese" />
        <span
          className="sh-bmi-pin"
          style={{ insetInlineStart: `${percent.toFixed(1)}%` }}
        />
      </div>
      <div className="sh-bmi-ticks" aria-hidden="true">
        <span>{localDigits("15")}</span>
        <span>{localDigits("18.5")}</span>
        <span>{localDigits("25")}</span>
        <span>{localDigits("30")}</span>
        <span>{localDigits("35")}</span>
      </div>
      {ideal && (
        <p className="sh-ideal-note">
          {t(
            "ui.health-ideal-weight-range",
            formatNumber(ideal.min),
            formatNumber(ideal.max),
          )}
        </p>
      )}
    </div>
  );
}
