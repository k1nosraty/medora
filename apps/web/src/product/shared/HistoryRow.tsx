import { useState, type ReactNode } from "react";
import { locale } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { MoreMenu } from "./MoreMenu";

export type Tone = "accent" | "ok" | "warn" | "danger" | "info";

export interface HistoryBadge {
  label: string;
  tone: Tone;
}

export interface HistoryRowProps {
  title: ReactNode;
  meta?: ReactNode | undefined;
  stripTone?: Tone | undefined;
  badges?: HistoryBadge[] | undefined;
  stackBadges?: boolean | undefined;
  note?: string | undefined;
  meterPercent?: number | undefined;
  trailing?: ReactNode | undefined;
  dataFocusScope?: string | undefined;
  actions?: {
    editLabel: string;
    removeLabel: string;
    edit(): void;
    remove(): void;
  } | null | undefined;
}

export function HistoryRow({
  title,
  meta,
  stripTone,
  badges,
  stackBadges,
  note,
  meterPercent,
  trailing,
  dataFocusScope,
  actions,
}: HistoryRowProps) {
  const [expanded, setExpanded] = useState(false);
  const hasBadges = Boolean(badges && badges.length > 0);
  const badgesStacked = hasBadges && (stackBadges || badges!.length > 2);

  return (
    <article className="ds-history-row" data-focus-scope={dataFocusScope}>
      <span
        className="ds-row-strip"
        data-tone={stripTone}
        aria-hidden="true"
      />
      <div className="ds-row-body">
        <div className="ds-row-top">
          <strong className="ds-row-title">{title}</strong>
          {hasBadges &&
            !badgesStacked &&
            badges!.map((b, i) => (
              <span key={i} className="ds-badge" data-tone={b.tone}>
                {b.label}
              </span>
            ))}
        </div>
        {badgesStacked && (
          <div className="ds-row-badges">
            {badges!.map((b, i) => (
              <span key={i} className="ds-badge" data-tone={b.tone}>
                {b.label}
              </span>
            ))}
          </div>
        )}
        {meta && <p className="ds-row-meta">{meta}</p>}
        {note && (
          <button
            type="button"
            className={"ds-row-note" + (expanded ? " is-expanded" : "")}
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {note}
          </button>
        )}
        {meterPercent !== undefined && (
          <div
            className="ds-mini-bar"
            aria-hidden="true"
            title={`${meterPercent}%`}
          >
            <span style={{ inlineSize: `${Math.max(0, Math.min(100, meterPercent))}%` }} />
          </div>
        )}
      </div>
      {trailing ??
        (actions ? (
          <MoreMenu
            items={[
              { label: actions.editLabel, onSelect: actions.edit },
              { label: actions.removeLabel, danger: true, onSelect: actions.remove },
            ]}
          />
        ) : null)}
    </article>
  );
}

const formatCount = (n: number) => new Intl.NumberFormat(locale).format(n);

export function HistoryList<T>({
  items,
  keyOf,
  renderItem,
  initialVisible = 7,
  step = 10,
  className = "",
}: {
  items: T[];
  keyOf(item: T): string;
  renderItem(item: T): ReactNode;
  initialVisible?: number;
  step?: number;
  className?: string;
}) {
  const [limit, setLimit] = useState(initialVisible);
  const visible = items.slice(0, limit);
  const remaining = items.length - visible.length;

  return (
    <div className={"ds-history-list" + (className ? " " + className : "")}>
      {visible.map((item) => (
        <div key={keyOf(item)}>{renderItem(item)}</div>
      ))}
      {remaining > 0 && (
        <button
          type="button"
          className="ds-history-more"
          onClick={() => setLimit((prev) => prev + step)}
        >
          {locale.startsWith("fa")
            ? `نمایش سوابق بیشتر (${formatCount(remaining)} مورد دیگر)`
            : `Show more (${formatCount(remaining)} more)`}
        </button>
      )}
      {limit > initialVisible &&
        items.length > initialVisible &&
        remaining === 0 && (
          <button
            type="button"
            className="text-button ds-history-collapse"
            onClick={() => setLimit(initialVisible)}
          >
            {locale.startsWith("fa") ? "نمایش کمتر" : "Show less"}
          </button>
        )}
    </div>
  );
}
