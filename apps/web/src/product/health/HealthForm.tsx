import { useLayoutEffect, useState, type FormEvent } from "react";
import { PlanArtwork } from "../PlanCard";
import { SegmentedControl } from "../shared/SegmentedControl";
import { SelectField } from "../shared/SelectField";
import {
  glucoseContexts,
  validHealthRecord,
} from "@medora/domain/browser/health";
import {
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { isoDay as iso } from "@medora/domain/browser/care-index";
import { dayNumber } from "../../../product-assets/public/medication/shared/ui/dates.js";
import type { GlucoseContext, HealthKind, HealthRecord } from "./model";

export type HealthEntryTab = HealthKind | "height";

export interface HealthFormProps {
  initialKind: HealthEntryTab;
  initialHeightCm?: number | undefined;
  record?: HealthRecord | undefined;
  defaultDay: number;
  defaultTime: string;
  refreshFields?(): void;
  onSave(record: HealthRecord): Promise<boolean>;
  onSaveHeight(heightCm: number): Promise<boolean>;
  onClose(): void;
}

const formTabs: HealthEntryTab[] = ["weight", "height", "bp", "glucose", "temp"];
const tabLabel = (kind: HealthEntryTab) =>
  kind === "height" ? t("ui.health-kind-height") : t(`ui.health-metric-${kind}`);

export function HealthForm({
  initialKind,
  initialHeightCm,
  record,
  defaultDay,
  defaultTime,
  refreshFields,
  onSave,
  onSaveHeight,
  onClose,
}: HealthFormProps) {
  const [kind, setKind] = useState<HealthEntryTab>(record?.kind ?? initialKind);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    if (kind !== "height") refreshFields?.();
  }, [kind, refreshFields]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    const data = new FormData(event.currentTarget);
    if (kind === "height") {
      const heightCm = Number(data.get("heightCm"));
      if (!Number.isFinite(heightCm) || heightCm < 30 || heightCm > 300) {
        setError(t("ui.health-invalid-value"));
        return;
      }
      setSaving(true);
      try {
        const ok = await onSaveHeight(heightCm);
        if (ok) onClose();
      } finally {
        setSaving(false);
      }
      return;
    }
    const dateValue = String(data.get("date") ?? "").trim();
    const timeValue = String(data.get("time") ?? "").trim();
    const note = String(data.get("note") ?? "").trim();
    const day = dateValue ? dayNumber(dateValue) : defaultDay;
    const id = record?.id ?? crypto.randomUUID();
    const base: HealthRecord = {
      id,
      kind,
      day,
      time: timeValue || defaultTime,
      ...(note ? { note } : {}),
    };
    if (kind === "weight") {
      base.weightKg = Number(data.get("weightKg"));
    } else if (kind === "bp") {
      base.systolic = Math.round(Number(data.get("systolic")));
      base.diastolic = Math.round(Number(data.get("diastolic")));
      const pulseRaw = String(data.get("pulse") ?? "").trim();
      if (pulseRaw) base.pulse = Math.round(Number(pulseRaw));
    } else if (kind === "glucose") {
      base.glucoseMgDl = Number(data.get("glucoseMgDl"));
      const context = String(data.get("context") ?? "").trim() as GlucoseContext;
      if (context && glucoseContexts.includes(context)) base.context = context;
    } else if (kind === "temp") {
      base.tempC = Number(data.get("tempC"));
    }
    if (!validHealthRecord(base, id)) {
      setError(t("ui.health-invalid-value"));
      return;
    }
    setSaving(true);
    try {
      const ok = await onSave(base);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="sheet-form health-form" onSubmit={submit}>
      <header className="sheet-header program-health">
        <PlanArtwork id="health-main" className="add-sheet-icon" />
        <h2 id="health-dialog-title">
          {record ? t("ui.health-edit-entry") : t("ui.health-add-entry")}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label={t("ui.close")}
          onClick={onClose}
        >
          <svg aria-hidden="true">
            <use href="#i-close" />
          </svg>
        </button>
      </header>
      <div className="sheet-body health-form-body">
        <SegmentedControl
        className="health-kind-tabs"
        buttonClassName="health-chip"
        ariaLabel={t("ui.health-metric")}
        options={formTabs.map((item) => ({
          value: item,
          label: item === "height" ? t("ui.health-kind-height") : tabLabel(item),
          disabled: Boolean(record),
        }))}
        value={kind}
        onChange={(item) => {
          setKind(item);
          setError("");
        }}
      />

      {kind === "height" && (
        <label>
          {t("ui.height-cm")}
          <input
            name="heightCm"
            type="number"
            inputMode="decimal"
            min="30"
            max="300"
            step="0.5"
            required
            defaultValue={initialHeightCm ?? ""}
            placeholder={localDigits("170")}
          />
        </label>
      )}

      {kind === "weight" && (
        <label>
          {t("ui.health-weight-kg")}
          <input
            name="weightKg"
            type="number"
            inputMode="decimal"
            min="2"
            max="400"
            step="0.01"
            required
            defaultValue={record?.weightKg ?? ""}
            placeholder={localDigits("70.25")}
          />
        </label>
      )}

      {kind === "bp" && (
        <div className="health-bp-grid">
          <label>
            {t("ui.health-systolic")}
            <input
              name="systolic"
              type="number"
              inputMode="numeric"
              min="50"
              max="260"
              step="1"
              required
              defaultValue={record?.systolic ?? ""}
              placeholder={localDigits("120")}
            />
          </label>
          <label>
            {t("ui.health-diastolic")}
            <input
              name="diastolic"
              type="number"
              inputMode="numeric"
              min="30"
              max="180"
              step="1"
              required
              defaultValue={record?.diastolic ?? ""}
              placeholder={localDigits("80")}
            />
          </label>
          <label className="health-bp-pulse">
            {t("ui.health-pulse-optional")}
            <input
              name="pulse"
              type="number"
              inputMode="numeric"
              min="30"
              max="240"
              step="1"
              defaultValue={record?.pulse ?? ""}
              placeholder={localDigits("72")}
            />
          </label>
        </div>
      )}

      {kind === "glucose" && (
        <div className="health-pair-grid">
          <label>
            {t("ui.health-glucose-mgdl")}
            <input
              name="glucoseMgDl"
              type="number"
              inputMode="decimal"
              min="20"
              max="650"
              step="1"
              required
              defaultValue={record?.glucoseMgDl ?? ""}
              placeholder={localDigits("95")}
            />
          </label>
          <label>
            {t("ui.health-glucose-context")}
            <SelectField name="context" defaultValue={record?.context ?? "fasting"}>
              {glucoseContexts.map((ctx) => (
                <option key={ctx} value={ctx}>
                  {t(`ui.health-context-${ctx}`)}
                </option>
              ))}
            </SelectField>
          </label>
        </div>
      )}

      {kind === "temp" && (
        <label>
          {t("ui.health-temp-c")}
          <input
            name="tempC"
            type="number"
            inputMode="decimal"
            min="32"
            max="44"
            step="0.1"
            required
            defaultValue={record?.tempC ?? ""}
            placeholder={localDigits("36.8")}
          />
        </label>
      )}

      {kind !== "height" && (
        <>
          <div className="health-pair-grid">
            <div className="picker-control" data-picker-host="">
              <label>
                {t("ui.date")}
                <input
                  id="health-entry-day"
                  name="date"
                  type="date"
                  required
                  hidden
                  defaultValue={iso(record?.day ?? defaultDay)}
                />
              </label>
              <button type="button" className="secondary picker-field" />
            </div>
            <div className="picker-control" data-picker-host="">
              <label>
                {t("ui.time")}
                <input
                  id="health-entry-time"
                  name="time"
                  type="time"
                  required
                  hidden
                  defaultValue={record?.time ?? defaultTime}
                />
              </label>
              <button type="button" className="secondary picker-field" />
            </div>
          </div>

          <label>
            {t("ui.note-optional")}
            <input
              name="note"
              type="text"
              maxLength={240}
              defaultValue={record?.note ?? ""}
              placeholder={t("ui.health-note-placeholder")}
            />
          </label>
        </>
      )}

      {error && (
        <p className="health-error" role="alert">
          {error}
        </p>
      )}

      <div className="buttons">
        <button type="submit" className="block-action" disabled={saving}>
          {t("ui.save-changes")}
        </button>
      </div>
      </div>
    </form>
  );
}
