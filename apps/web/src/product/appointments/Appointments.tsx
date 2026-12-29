import { Fragment } from "react";
import { EmptyState } from "../shared/EmptyState";
import { MoreMenu } from "../shared/MoreMenu";
import {
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import {
  isoDay,
  type createCareIndex,
} from "@medora/domain/browser/care-index";
import { timeZoneCity } from "../../../product-assets/public/medication/shared/ui/time-zone-picker.js";
import { CareActionButton, PlanDayCard, PlanOptions } from "../PlanCard";
import { clearFeature, mountCard, paintFeature } from "../renderer";
import type { CareState, FamilyView } from "../productState";
import type { installDeletion } from "../DeleteConfirmation";
import { categoryLabel, categoryOf } from "./categories";
import {
  saveVisit,
  visitColor,
  type LocalVisit,
  type Visit,
  type VisitTarget,
} from "./model";
import { VisitArtwork, VisitEditor } from "./VisitEditor";
import { downloadVisitIcs } from "./calendarExport";

type Variant = "shelf" | "next" | "calendar" | "day-featured" | "day";
type Index = ReturnType<typeof createCareIndex>;
type VisitOptions = {
  today(): number;
  getState(): CareState | undefined;
  getFamilyView(): FamilyView | null;
  selectedDate(): number | undefined;
  formatDay(day: number, weekday?: boolean): string;
  formatDayNumber(day: number): string;
  formatShortMonth(day: number): string;
  requestDeletion: ReturnType<typeof installDeletion>;
  render(): void;
  refreshFields(host: HTMLElement): void;
  mutate(
    change: (state: CareState) => void,
    success: string,
    scheduleChanged?: boolean,
  ): Promise<boolean>;
};

const normalizeSearch = (value: string) =>
  value
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s\u200c-]+/g, "");

function cardAttributes(local: LocalVisit, variant: Variant) {
  const day =
    variant === "day" || variant === "day-featured" || variant === "calendar";
  return {
    className:
      "visit visit-card " +
      (day ? "day-card" : "plan-panel-row visit-panel-row"),
    "data-focus-scope": "visit:" + local.visit.id,
    "data-ink": visitColor(local.visit.color),
    "data-card-kind": day ? "visit" : undefined,
    "data-featured": variant === "day-featured" ? "" : undefined,
  };
}

export function installAppointments(options: VisitOptions) {
  const {
    today,
    getState,
    getFamilyView,
    mutate,
    requestDeletion,
    refreshFields,
    formatDay,
    selectedDate,
    render,
  } = options;
  const editor = document.querySelector<HTMLDialogElement>("#visit-dialog")!;
  const chooser = document.querySelector<HTMLDialogElement>(
    "#visit-category-dialog",
  )!;
  const list = document.getElementById("visits")!;
  const summary = document.getElementById("visits-summary")!;
  const searchWrap = document.getElementById("visit-search-wrap");
  const searchInput = document.querySelector<HTMLInputElement>("#visit-search");
  let filter = "all";
  let searchQuery = "";
  const pageSize = 20;
  let limit = pageSize;
  searchInput?.addEventListener("input", () => {
    searchQuery = searchInput.value;
    limit = pageSize;
    render();
  });

  function close() {
    if (chooser.open) chooser.close();
    if (editor.open) editor.close();
  }
  for (const dialog of [editor, chooser])
    dialog.addEventListener("close", () => {
      if (!dialog.open) clearFeature(dialog);
    });

  function removeVisit(id: string, parent?: string) {
    const visit = getState()?.visits?.[id];
    if (!visit || getFamilyView()) return;
    requestDeletion({
      title: t("ui.delete-appointment"),
      message: t(
        "ui.delete-value-its-reminders-will-also-be-cancelled",
        visit.name,
      ),
      success: t("ui.appointment-deleted"),
      ...(parent ? { parent } : {}),
      change(state) {
        delete state.visits?.[id];
      },
    });
  }
  function openVisit(visit?: Visit, target?: VisitTarget) {
    const state = getState();
    if (!state || editor.open || (getFamilyView() && !target)) return;
    editor.toggleAttribute("data-family-editor", Boolean(target));
    paintFeature(
      editor,
      <VisitEditor
        dialog={editor}
        categoryDialog={chooser}
        visit={visit}
        target={target}
        state={state}
        selectedDay={selectedDate()}
        formatDay={formatDay}
        refreshFields={refreshFields}
        save={(plan, editing) =>
          mutate(
            (state) => saveVisit(state, plan, editing),
            t("ui.appointment-saved"),
            true,
          )
        }
        remove={(id) => removeVisit(id, editor.id)}
        failure={() => document.getElementById("status")?.textContent ?? ""}
      />,
    );
    editor.showModal();
  }
  function attend(visit: Visit) {
    void mutate(
      (state) => {
        const saved = state.visits?.[visit.id];
        if (!saved || saved.cancelled) return;
        saved.completed = !visit.completed;
        if (saved.completed) saved.resolvedAt ??= Date.now();
        else delete saved.resolvedAt;
      },
      t("ui.appointment-status-saved"),
      true,
    );
  }
  function cancel(visit: Visit) {
    void mutate(
      (state) => {
        const saved = state.visits?.[visit.id];
        if (!saved) return;
        saved.cancelled = !saved.cancelled;
        if (saved.cancelled) {
          delete saved.completed;
          delete saved.resolvedAt;
        }
      },
      t("ui.appointment-status-saved"),
      true,
    );
  }

  function contents(
    local: LocalVisit,
    zone: string,
    actionable: boolean,
    variant: Variant,
    focusStatus?: string,
  ) {
    const { visit } = local;
    const view = getFamilyView();
    const calendar = variant === "calendar";
    const featured = variant === "day-featured";
    const day = featured || calendar || variant === "day";
    const category = categoryOf(visit.category);
    const title =
      category === "custom" && visit.categoryName
        ? visit.categoryName
        : categoryLabel(category);
    const time = localDigits(local.time);
    const dateTime = new Date(local.instant).toISOString();
    const art = (
      <VisitArtwork category={category} color={visitColor(visit.color)} />
    );
    const note = visit.note || visit.notes || visit.sharedNote;
    const contact = visit.contact || visit.sharedContact;
    const notes = (
      <>
        {note && <p>{note}</p>}
        {contact && <p className="quiet">{t("ui.contact-value", contact)}</p>}
      </>
    );
    const details = (
      <>
        {category !== "general" &&
          (day ? <bdi>{title}</bdi> : <small>{title}</small>)}
        {visit.zone && visit.zone !== zone && (
          <p className="quiet">
            {t(
              "ui.clinic-time-value-value-value",
              formatDay(visit.day),
              localDigits(visit.time),
              timeZoneCity(visit.zone),
            )}
          </p>
        )}
        {visit.place && (
          <p className="quiet">{t("ui.location-value", visit.place)}</p>
        )}
        {visit.cancelled ? (
          <p className="badge">{t("ui.cancelled-appointment")}</p>
        ) : visit.completed ? (
          <p className="badge visit-attended">{t("ui.attended")}</p>
        ) : (
          calendar && (
            <p className="badge">
              {t(
                local.instant > Date.now()
                  ? "ui.scheduled"
                  : "ui.attendance-not-logged",
              )}
            </p>
          )
        )}
        {!calendar && notes}
        {view && visit.recordedBy && (
          <small className="family-stamp">
            {t("ui.recorded-by-value", view.authorName(visit))}
          </small>
        )}
      </>
    );
    let actions;
    const label = t("ui.appointment-options");
    if (view) {
      const hasNotes = calendar && Boolean(note || contact);
      const canRecord =
        !visit.completed &&
        !visit.cancelled &&
        view.canRecord("visit", local.day);
      if (canRecord || hasNotes)
        actions = (
          <>
            {hasNotes && <PlanOptions label={label}>{notes}</PlanOptions>}
            {canRecord && (
              <CareActionButton
                pending
                featured={featured}
                onClick={() =>
                  view.record({
                    kind: "visit",
                    day: local.day,
                    id: visit.id,
                    title: visit.name,
                  })
                }
              >
                {t("ui.mark-attended")}
              </CareActionButton>
            )}
          </>
        );
    } else if (actionable) {
      const canAttend = !visit.cancelled && local.day <= today();
      const attendance = canAttend && (
        <CareActionButton
          pending={!visit.completed}
          featured={featured}
          pressed={Boolean(visit.completed)}
          onClick={() => attend(visit)}
        >
          {visit.completed ? t("ui.undo-attendance") : t("ui.i-attended")}
        </CareActionButton>
      );
      const menu = (
        <PlanOptions label={label}>
          {calendar && notes}
          {!featured && visit.completed && attendance}
          <button
            type="button"
            className="secondary"
            onClick={() => openVisit(visit)}
          >
            {t("ui.edit")}
          </button>
          {!visit.cancelled && (
            <button
              type="button"
              className="secondary"
              onClick={() => downloadVisitIcs(local)}
            >
              {t("ui.add-to-calendar")}
            </button>
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => cancel(visit)}
          >
            {t(
              visit.cancelled
                ? "ui.reinstate-appointment"
                : "ui.cancel-appointment",
            )}
          </button>
          <button
            type="button"
            className="text-button danger-link"
            onClick={() => removeVisit(visit.id)}
          >
            {t("ui.delete-appointment")}
          </button>
        </PlanOptions>
      );
      actions = featured ? (
        <>
          {attendance}
          {menu}
        </>
      ) : (
        <>
          {menu}
          {!visit.completed && attendance}
        </>
      );
    }
    if (day)
      return (
        <PlanDayCard
          label={t("ui.appointment")}
          title={visit.name}
          time={time}
          dateTime={dateTime}
          art={art}
          details={details}
          actions={actions}
          focusStatus={focusStatus}
        />
      );
    const compactNote = [
      note,
      contact ? t("ui.contact-value", contact) : "",
      view && visit.recordedBy
        ? t("ui.recorded-by-value", view.authorName(visit))
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <>
        <span className="plan-panel-art" aria-hidden="true">
          {art}
        </span>
        <div className="plan-panel-copy">
          <div className="visit-row-head">
            <h3 dir="auto" className="visit-title">
              {visit.name}
            </h3>
            {variant === "next" && (
              <span className="visit-inline-chip is-next">
                {t("ui.next-appointment")}
              </span>
            )}
            {category !== "general" && (
              <span className="visit-inline-chip">{title}</span>
            )}
            {visit.cancelled ? (
              <span className="badge">{t("ui.cancelled-appointment")}</span>
            ) : (
              visit.completed && (
                <span className="badge visit-attended">{t("ui.attended")}</span>
              )
            )}
          </div>
          <p className="visit-row-meta">
            <time
              dateTime={isoDay(local.day)}
              aria-label={formatDay(local.day, true)}
            >
              {options.formatDayNumber(local.day)}{" "}
              {options.formatShortMonth(local.day)}
            </time>
            {" · "}
            <time dateTime={dateTime} dir="ltr">
              {time}
            </time>
            {visit.place && ` · ${visit.place}`}
            {visit.zone &&
              visit.zone !== zone &&
              ` · ${t(
                "ui.clinic-time-value-value-value",
                formatDay(visit.day),
                localDigits(visit.time),
                timeZoneCity(visit.zone),
              )}`}
          </p>
          {compactNote && <p className="visit-row-note">{compactNote}</p>}
        </div>
        {actions && <div className="plan-panel-actions">{actions}</div>}
      </>
    );
  }

  function visitCard(
    local: LocalVisit,
    zone: string,
    actionable: boolean,
    variant: Variant = "shelf",
    focusStatus?: string,
  ) {
    return mountCard(
      cardAttributes(local, variant),
      contents(local, zone, actionable, variant, focusStatus),
    );
  }
  function dayVisits(index: Index, day: number) {
    const rows: LocalVisit[] = index.visitsOn(day);
    return rows
      .filter(({ visit }) => !visit.cancelled)
      .map((local) => ({
        key: `visit:${local.visit.id}`,
        title: local.visit.name,
        time: local.instant,
        state: local.visit.completed ? ("done" as const) : ("pending" as const),
        resolvedAt: local.visit.resolvedAt,
        render: (featured: boolean, focusStatus?: string) => {
          const variant = featured ? "day-featured" : "day";
          return (
            <article
              {...cardAttributes(local, variant)}
              data-react-card=""
              data-focus-scope={`visit:${local.visit.id}`}
              data-day-state={local.visit.completed ? "done" : undefined}
            >
              {contents(
                local,
                index.zone,
                day <= today(),
                variant,
                focusStatus,
              )}
            </article>
          );
        },
      }));
  }
  function renderVisits(index: Index, day: number) {
    const now = Date.now();
    const sorted: LocalVisit[] = [...index.allVisits()].sort(
      (a, b) => a.instant - b.instant,
    );
    const upcoming = sorted.filter(
      ({ visit, instant }) =>
        !visit.cancelled && !visit.completed && instant >= now,
    );
    const shelf = document.getElementById("visit-shelf");
    const view = getFamilyView();
    if (shelf) {
      if (upcoming.length > 0) {
        shelf.hidden = false;
        paintFeature(
          shelf,
          <div
            className="care-shelf"
            role="region"
            aria-label={t("ui.upcoming")}
            tabIndex={0}
          >
            {upcoming.map((local, i) => {
              const { visit } = local;
              const category = categoryOf(visit.category);
              const title =
                category === "custom" && visit.categoryName
                  ? visit.categoryName
                  : categoryLabel(category);
              const note = visit.note || visit.notes || visit.sharedNote;
              const contact = visit.contact || visit.sharedContact;
              return (
                <article
                  key={visit.id}
                  className="care-shelf-card visit-shelf-card"
                  data-ink={visitColor(visit.color)}
                  data-focus-scope={"visit:" + visit.id}
                >
                  <div className="care-shelf-profile">
                    <div className="care-shelf-art">
                      <VisitArtwork
                        category={category}
                        color={visitColor(visit.color)}
                      />
                    </div>
                    <div className="care-shelf-details">
                      {(i === 0 || category !== "general") && (
                        <div className="visit-row-head">
                          {i === 0 && (
                            <span className="visit-inline-chip is-next">
                              {t("ui.next-appointment")}
                            </span>
                          )}
                          {category !== "general" && (
                            <span className="visit-inline-chip">{title}</span>
                          )}
                        </div>
                      )}
                      <h3 dir="auto" className="care-shelf-name">
                        {visit.name}
                      </h3>
                      <p className="visit-shelf-when">
                        {options.formatDayNumber(local.day)}{" "}
                        {options.formatShortMonth(local.day)} ·{" "}
                        <span dir="ltr">{localDigits(local.time)}</span>
                      </p>
                      {visit.place && (
                        <p className="quiet">
                          {t("ui.location-value", visit.place)}
                        </p>
                      )}
                      {visit.zone && visit.zone !== index.zone && (
                        <p className="quiet">
                          {t(
                            "ui.clinic-time-value-value-value",
                            formatDay(visit.day),
                            localDigits(visit.time),
                            timeZoneCity(visit.zone),
                          )}
                        </p>
                      )}
                      {note && <p>{note}</p>}
                      {contact && (
                        <p className="quiet">
                          {t("ui.contact-value", contact)}
                        </p>
                      )}
                    </div>
                  </div>
                  {!view && (
                    <div className="buttons">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => attend(visit)}
                      >
                        {t("ui.attended")}
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => openVisit(visit)}
                      >
                        {t("ui.edit")}
                      </button>
                      <MoreMenu
                        label={t("ui.appointment-options")}
                        items={[
                          {
                            label: t("ui.add-to-calendar"),
                            onSelect: () => downloadVisitIcs(local),
                          },
                          {
                            label: t("ui.cancel-appointment"),
                            onSelect: () => cancel(visit),
                          },
                          {
                            label: t("ui.delete-appointment"),
                            danger: true,
                            onSelect: () => removeVisit(visit.id),
                          },
                        ]}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>,
        );
      } else {
        shelf.hidden = true;
        clearFeature(shelf);
      }
    }
    summary.textContent = upcoming.length
      ? t("ui.upcoming-appointment-count", localDigits(upcoming.length))
      : t("ui.no-upcoming-appointments");
    document.querySelector('[data-visit-filter="day"]')!.textContent = t(
      day === today() ? "ui.today" : "ui.this-day",
    );
    const datesHost = document.getElementById("visit-dates");
    if (datesHost) {
      datesHost.toggleAttribute("inert", filter !== "day");
      datesHost.classList.toggle("is-disabled", filter !== "day");
    }
    list.classList.toggle("compact-card-list", filter === "day");
    if (searchWrap) {
      searchWrap.hidden = !(sorted.length >= 2 || Boolean(searchQuery));
    }
    const query = normalizeSearch(searchQuery);
    const matches = ({ visit }: LocalVisit) => {
      if (!query) return true;
      const category = categoryOf(visit.category);
      const title =
        category === "custom" && visit.categoryName
          ? visit.categoryName
          : categoryLabel(category);
      const note = visit.note || visit.notes || visit.sharedNote || "";
      return normalizeSearch(
        [visit.name, visit.place ?? "", title, note].join(" "),
      ).includes(query);
    };
    const rows =
      filter === "day"
        ? sorted.filter((local) => local.day === day && matches(local))
        : [];
    const scheduled =
      filter === "all" || filter === "upcoming"
        ? upcoming.filter(matches)
        : [];
    const history =
      filter === "all" || filter === "past"
        ? sorted
            .filter(
              (local) =>
                (local.visit.cancelled ||
                  local.visit.completed ||
                  local.instant < now) &&
                matches(local),
            )
            .reverse()
        : [];
    function cards(
      visits: LocalVisit[],
      mode: "shelf" | "next" | "day" = "shelf",
    ) {
      return visits.slice(0, limit).map((local, i) => {
        const variant: Variant =
          mode === "day"
            ? "day"
            : mode === "next" && i === 0
              ? "next"
              : "shelf";
        return (
          <Fragment key={local.visit.id}>
            {mode === "next" && i === 1 && (
              <h2>{t("ui.later-appointments")}</h2>
            )}
            <article
              {...cardAttributes(local, variant)}
              data-day-state={
                mode === "day" && local.visit.completed ? "done" : undefined
              }
            >
              {contents(local, index.zone, true, variant)}
            </article>
          </Fragment>
        );
      });
    }
    paintFeature(
      list,
      <>
        {cards(rows, "day")}
        {cards(scheduled, "next")}
        {history.length > 0 && filter === "all" && (
          <h2>{t("ui.past-and-cancelled")}</h2>
        )}
        {cards(history)}
        {!rows.length && !scheduled.length && !history.length && (
          <EmptyState variant="empty" message={t("ui.no-appointments-in-this-view")} />
        )}
        {Math.max(rows.length, scheduled.length, history.length) > limit && (
          <button
            id="visits-more"
            className="ds-show-more"
            type="button"
            onClick={() => {
              limit += pageSize;
              render();
              (
                document.getElementById("visits-more") ??
                list.lastElementChild?.querySelector("button")
              )?.focus({ preventScroll: true });
            }}
          >
            {t("ui.show-more-appointments")}
          </button>
        )}
      </>,
    );
  }
  return {
    openVisit,
    visitCard,
    dayVisits,
    renderVisits,
    close,
    isDayFiltered: () => filter === "day",
    setFilter(value: string | undefined) {
      filter = value ?? "all";
      limit = pageSize;
    },
  };
}
