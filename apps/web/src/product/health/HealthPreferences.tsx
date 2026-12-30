import {
  bloodGroups,
  healthCardMetrics,
  healthIsEnabled,
  validHealthProfile,
} from "@medora/domain/browser/health";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import type { PanelProps } from "../settings/Preferences";
import type { BloodGroup, HealthCardMetric } from "../health/model";
import { SelectField } from "../shared/SelectField";

export function HealthPreferences({ state, save, reportError }: PanelProps) {
  const profile = state.healthProfile ?? {};
  return (
    <form
      id="health-settings-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const trigger = form.querySelector<HTMLButtonElement>('[type="submit"]');
        if (!trigger || trigger.disabled) return;
        const data = new FormData(form);
        const enabled = data.has("enabled");
        const bloodGroup = String(data.get("bloodGroup") ?? "").trim() as BloodGroup;
        const cardMetric = String(data.get("cardMetric") ?? "weight").trim() as HealthCardMetric;
        const allergies = String(data.get("allergies") ?? "").trim();
        const conditions = String(data.get("conditions") ?? "").trim();
        const heightRaw = String(data.get("heightCm") ?? "").trim();
        const heightCm = heightRaw ? Number(heightRaw) : undefined;
        if (heightCm !== undefined && (!Number.isFinite(heightCm) || heightCm < 30 || heightCm > 300)) {
          reportError(t("ui.health-invalid-value"));
          return;
        }
        const nextProfile = {
          ...(bloodGroup ? { bloodGroup } : {}),
          ...(cardMetric && cardMetric !== "weight" ? { cardMetric } : {}),
          ...(allergies ? { allergies } : {}),
          ...(conditions ? { conditions } : {}),
        };
        if (!validHealthProfile(nextProfile)) {
          reportError(t("ui.health-invalid-value"));
          return;
        }
        await save(
          trigger,
          (current) => {
            current.healthEnabled = enabled;
            if (Object.keys(nextProfile).length) current.healthProfile = nextProfile;
            else delete current.healthProfile;
            const personal = { ...(current.personalProfile ?? {}) };
            if (heightCm !== undefined) personal.heightCm = heightCm;
            else delete personal.heightCm;
            if (Object.keys(personal).length) current.personalProfile = personal;
            else delete current.personalProfile;
          },
          t("ui.health-settings-saved"),
        );
      }}
    >
      <label className="editor-switch settings-switch">
        {t("ui.health-enable")}
        <input
          id="health-enabled"
          name="enabled"
          type="checkbox"
          role="switch"
          defaultChecked={healthIsEnabled(state)}
        />
      </label>
      <p className="quiet">{t("ui.health-optional-hint")}</p>
      <label>
        {t("ui.health-card-metric")}
        <SelectField
          id="health-setting-card-metric"
          name="cardMetric"
          defaultValue={profile.cardMetric ?? "weight"}
        >
          {healthCardMetrics.map((item) => (
            <option key={item} value={item}>
              {t(
                item === "bloodGroup"
                  ? "ui.health-blood-group"
                  : item === "bmi"
                    ? "ui.health-metric-bmi"
                    : `ui.health-kind-${item}`,
              )}
            </option>
          ))}
        </SelectField>
      </label>
      <div className="family-field-pair">
        <label>
          {t("ui.height-cm")}
          <input
            id="health-setting-height"
            name="heightCm"
            type="number"
            inputMode="decimal"
            min="30"
            max="300"
            step="0.5"
            placeholder="170"
            defaultValue={state.personalProfile?.heightCm ?? ""}
          />
        </label>
        <label>
          {t("ui.health-blood-group")}
          <SelectField
            id="health-setting-blood-group"
            name="bloodGroup"
            defaultValue={profile.bloodGroup ?? ""}
          >
            <option value="">{t("ui.health-not-set")}</option>
            {bloodGroups
              .filter(Boolean)
              .map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
          </SelectField>
        </label>
      </div>
      <label>
        {t("ui.health-allergies")}
        <input
          id="health-setting-allergies"
          name="allergies"
          type="text"
          maxLength={300}
          placeholder={t("ui.health-allergies-placeholder")}
          defaultValue={profile.allergies ?? ""}
        />
      </label>
      <label>
        {t("ui.health-conditions")}
        <input
          id="health-setting-conditions"
          name="conditions"
          type="text"
          maxLength={300}
          placeholder={t("ui.health-conditions-placeholder")}
          defaultValue={profile.conditions ?? ""}
        />
      </label>
      <button type="submit" className="block-action">
        {t("ui.save-changes")}
      </button>
    </form>
  );
}
