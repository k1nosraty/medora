import { paintFeature } from "../renderer";
import { EmptyState } from "../shared/EmptyState";
import { HistoryList, HistoryRow } from "../shared/HistoryRow";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";

export interface WaterEntry {
  id: string;
  day: number;
  amount: number;
  time: string;
  recordedBy?: string;
}
interface HistoryProps {
  entries: WaterEntry[];
  view: { authorName(entry: WaterEntry): string } | null | undefined;
  label(entry: WaterEntry): string;
  edit(entry: WaterEntry): void;
  remove(entry: WaterEntry): void;
}
function WaterEntries({ entries, view, label, edit, remove }: HistoryProps) {
  if (!entries.length)
    return <EmptyState variant="empty" message={t("ui.no-water-logged-for-this-day")} />;
  return (
    <HistoryList
      items={entries}
      keyOf={(entry) => entry.id}
      renderItem={(entry) => (
        <HistoryRow
          title={label(entry)}
          meta={
            view && entry.recordedBy
              ? t("ui.recorded-by-value", view.authorName(entry))
              : undefined
          }
          dataFocusScope={"water:" + entry.id}
          actions={
            view
              ? null
              : {
                  editLabel: t("ui.edit"),
                  removeLabel: t("ui.delete-entry"),
                  edit: () => edit(entry),
                  remove: () => remove(entry),
                }
          }
        />
      )}
    />
  );
}
export function renderEntries(host: HTMLElement, props: HistoryProps) {
  paintFeature(host, <WaterEntries {...props} />);
}
