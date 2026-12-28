import {
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { EmptyState } from "../shared/EmptyState";
import { HistoryList, HistoryRow } from "../shared/HistoryRow";
import { formatValue } from "./format";
import type { HealthRecord } from "./model";

export function HealthHistory({
  records,
  formatDay,
  onAdd,
  onEdit,
  onDelete,
}: {
  records: HealthRecord[];
  formatDay(day: number): string;
  onAdd(): void;
  onEdit(record: HealthRecord): void;
  onDelete(record: HealthRecord): void;
}) {
  return (
    <section className="sh-card">
      <header className="sh-card-head">
        <h3>{t("ui.health-history-title")}</h3>
        <button type="button" className="text-button" onClick={onAdd}>
          {t("ui.health-add-entry")}
        </button>
      </header>
      {records.length === 0 ? (
        <EmptyState className="health-empty" message={t("ui.health-empty-history")} />
      ) : (
        <HistoryList
          items={records}
          keyOf={(row) => row.id}
          renderItem={(row) => (
            <HistoryRow
              title={formatValue(row)}
              meta={`${formatDay(row.day)} · ${localDigits(row.time)}`}
              note={row.note || undefined}
              actions={{
                editLabel: t("ui.edit"),
                removeLabel: t("ui.delete"),
                edit: () => onEdit(row),
                remove: () => onDelete(row),
              }}
            />
          )}
        />
      )}
    </section>
  );
}
