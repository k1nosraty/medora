import {
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { EmptyState } from "../shared/EmptyState";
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
        <ul className="health-history">
          {records.map((row) => (
            <li key={row.id} className="sh-history-row">
              <div className="health-row-main">
                <strong>{formatValue(row)}</strong>
                <small>
                  {formatDay(row.day)} · {localDigits(row.time)}
                </small>
                {row.note && <p className="health-row-note">{row.note}</p>}
              </div>
              <div className="health-row-actions">
                <button
                  type="button"
                  className="text-button"
                  onClick={() => onEdit(row)}
                >
                  {t("ui.edit")}
                </button>
                <button
                  type="button"
                  className="text-button danger-text"
                  onClick={() => onDelete(row)}
                >
                  {t("ui.delete")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
