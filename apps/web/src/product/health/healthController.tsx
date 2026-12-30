import { latestOfKind } from "@medora/domain/browser/health";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import type { calendarFormat } from "../../../product-assets/public/medication/shared/ui/calendar-format.js";
import type { installDeletion } from "../DeleteConfirmation";
import type { CareState } from "../productState";
import { clearFeature, paintFeature } from "../renderer";
import { HealthForm, type HealthEntryTab } from "./HealthForm";
import { HealthScreen } from "./HealthScreen";
import type { HealthRecord } from "./model";
import { healthSummaryText } from "./summary";

function currentTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function installHealth({
  today,
  getDates,
  mutate,
  requestDeletion,
  formatDay,
  refreshFields,
  openHealthSettings,
}: {
  today(): number;
  getDates(): ReturnType<typeof calendarFormat>;
  mutate(
    change: (state: CareState) => void,
    success: string,
    scheduleChanged?: boolean,
    day?: number,
  ): Promise<boolean>;
  requestDeletion: ReturnType<typeof installDeletion>;
  formatDay(day: number): string;
  refreshFields(container: HTMLElement): void;
  openHealthSettings(): void;
}) {
  const host = document.getElementById("health-screen-react")!;
  const dialog = document.getElementById("health-dialog") as HTMLDialogElement;

  function closeDialog() {
    if (dialog.open) dialog.close();
    clearFeature(dialog);
  }

  function openEntry(kind: HealthEntryTab, record?: HealthRecord, currentHeight?: number) {
    paintFeature(
      dialog,
      <HealthForm
        key={record?.id ?? `new-${kind}-${Date.now()}`}
        initialKind={kind}
        initialHeightCm={currentHeight}
        record={record}
        defaultDay={today()}
        defaultTime={currentTime()}
        refreshFields={() => refreshFields(dialog)}
        onClose={closeDialog}
        onSaveHeight={async (heightCm) =>
          mutate(
            (state) => {
              state.personalProfile = {
                ...(state.personalProfile ?? {}),
                heightCm,
              };
            },
            t("ui.health-entry-saved"),
            false,
          )
        }
        onSave={async (entry) =>
          mutate(
            (state) => {
              state.healthRecords ??= {};
              state.healthRecords[entry.id] = entry;
              if (entry.kind === "weight") {
                const latest = latestOfKind(state.healthRecords, "weight");
                if (latest?.weightKg !== undefined) {
                  state.personalProfile = {
                    ...(state.personalProfile ?? {}),
                    weightKg: latest.weightKg,
                  };
                }
              }
            },
            t(record ? "ui.health-entry-updated" : "ui.health-entry-saved"),
            false,
            entry.day,
          )
        }
      />,
    );
    if (!dialog.open) dialog.showModal();
    queueMicrotask(() => refreshFields(dialog));
  }

  function removeEntry(record: HealthRecord) {
    requestDeletion({
      title: t("ui.health-delete-confirm-title"),
      message: t("ui.health-delete-confirm-body"),
      change: (state) => {
        if (state.healthRecords) delete state.healthRecords[record.id];
      },
      success: t("ui.health-entry-deleted"),
      scheduleChanged: false,
    });
  }

  function renderPanel(state: CareState) {
    paintFeature(
      host,
      <HealthScreen
        state={state}
        today={today()}
        dates={getDates()}
        formatDay={formatDay}
        refreshFields={refreshFields}
        onAdd={(kind) => openEntry(kind, undefined, state.personalProfile?.heightCm)}
        onEdit={(record) => openEntry(record.kind, record, state.personalProfile?.heightCm)}
        onDelete={removeEntry}
        onOpenSettings={openHealthSettings}
      />,
    );
  }

  return { renderPanel, openEntry, summaryText: healthSummaryText };
}
