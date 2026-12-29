import { Fragment, useRef, useState, type ReactNode } from "react";
import { EmptyState } from "../shared/EmptyState";
import { HistoryRow, type Tone } from "../shared/HistoryRow";
import { MoreMenu } from "../shared/MoreMenu";
import { SearchField } from "../shared/SearchField";
import { PeriodBar } from "../shared/PeriodBar";
import {
  listSeparator,
  localDigits,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import {
  doseTime,
  timeText,
  type createCareIndex,
} from "@medora/domain/browser/care-index";
import { routineComplete } from "@medora/domain/browser/routine-plan";
import { fitDialogToViewport } from "../../../product-assets/public/medication/shared/ui/dom.js";
import type { CareState, FamilyView } from "../productState";
import type { installDeletion } from "../DeleteConfirmation";
import { CareActionButton, PlanDayCard, PlanOptions } from "../PlanCard";
import { clearFeature, mountCard, paintFeature } from "../renderer";
import { RoutineArtwork, RoutineEditor } from "./RoutineEditor";
import { RoutineLog } from "./RoutineLog";
import {
  colorOf,
  deleteRoutine,
  displayAmount,
  labelFor,
  pauseRoutine,
  saveProgress,
  saveRoutine,
  weekdayLabels,
  type Activity,
  type Progress,
  type RoutinePlan,
  type RoutineEntry,
  type RoutineTarget,
} from "./model";

type CardOptions = {
  manage?: boolean;
  readOnly?: boolean;
  dayCard?: boolean;
  featured?: boolean;
  summaryOnly?: boolean;
  calendar?: boolean;
  focusStatus?: string | undefined;
};
interface Dependencies {
  getState(): CareState | undefined;
  getFamilyView(): FamilyView | null;
  today(): number;
  formatDay(day: number, weekday?: boolean): string;
  mutate(
    change: (state: CareState) => void,
    success: string,
    scheduleChanged?: boolean,
    day?: number,
  ): Promise<boolean>;
  render(): void;
  refreshFields(host: HTMLElement): void;
  requestDeletion: ReturnType<typeof installDeletion>;
  chooseDay(day: number): void;
  openDate(): void;
}

const field = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById("routine-" + id)! as T;
const normalizeSearch = (value: string) =>
  value
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s‌-]+/g, "");
const failure = () => document.getElementById("status")?.textContent ?? "";

interface RoutineCabinetProps {
  plans: RoutinePlan[];
  readOnly: boolean;
  todayDay: number;
  noPlans: string;
  formatDay(day: number, weekday?: boolean): string;
  openEditor(plan: RoutinePlan): void;
  onPause(plan: RoutinePlan): Promise<boolean>;
  onDelete(plan: RoutinePlan): void;
}

function RoutineCabinet({
  plans,
  readOnly,
  todayDay,
  noPlans,
  formatDay,
  openEditor,
  onPause,
  onDelete,
}: RoutineCabinetProps) {
  const [search, setSearch] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const query = normalizeSearch(search);
  const matches = (plan: RoutinePlan) =>
    normalizeSearch(plan.name + " " + labelFor(plan.category)).includes(query);
  const sorted = [...plans].sort((a, b) => Number(a.paused) - Number(b.paused));

  return (
    <>
      <SearchField
        wrapId="routine-search-wrap"
        inputId="routine-search"
        placeholder={t("ui.routine-name-or-category")}
        ariaLabel={t("ui.search-routines")}
        hidden={!query && plans.length < 2}
        value={search}
        onChange={(value) => {
          setSearch(value);
          if (list.current) list.current.scrollLeft = 0;
        }}
      />
      <div
        id="routine-plans"
        ref={list}
        className="care-shelf"
        role="region"
        aria-label={t("ui.my-routines")}
        tabIndex={0}
      >
        {sorted.length === 0 ? (
          <EmptyState variant="empty" message={noPlans} />
        ) : (
          sorted.map((plan) => {
            const scheduleParts: string[] = [
              plan.mask === 127 && plan.interval === 1
                ? t("ui.every-day")
                : weekdayLabels
                    .filter((_, index) => (plan.mask ?? 0) & (1 << index))
                    .join(listSeparator),
            ];
            if ((plan.interval ?? 1) > 1)
              scheduleParts.push(
                t("ui.every-value-weeks", localDigits(plan.interval)),
              );
            if (plan.start > todayDay)
              scheduleParts.push(t("ui.from-value", formatDay(plan.start)));
            if (plan.minute != null)
              scheduleParts.push(localDigits(timeText(plan.minute)));
            const targetText =
              plan.mode === "quantity" && plan.target != null
                ? displayAmount(plan, plan.target)
                : "";
            return (
              <article
                key={plan.id}
                className="care-shelf-card routine-shelf-card"
                data-ink={colorOf(plan.color)}
                data-focus-scope={"routine-plan:" + plan.id}
                hidden={!matches(plan)}
              >
                <div className="care-shelf-profile">
                  <div className="care-shelf-art">
                    <RoutineArtwork
                      category={plan.category}
                      color={colorOf(plan.color)}
                    />
                  </div>
                  <div className="care-shelf-details">
                    <div className="feature-head">
                      <button
                        type="button"
                        className="text-button care-shelf-name"
                        dir="auto"
                        onClick={() => !readOnly && openEditor(plan)}
                      >
                        {plan.name}
                      </button>
                      {!readOnly && (
                        <input
                          type="checkbox"
                          role="switch"
                          checked={!plan.paused}
                          aria-label={plan.name}
                          onChange={() => void onPause(plan)}
                        />
                      )}
                    </div>
                    <p className="quiet">
                      {labelFor(plan.category)}
                      {plan.paused && (
                        <>
                          {" · "}
                          <span className="badge">{t("ui.paused")}</span>
                        </>
                      )}
                    </p>
                    <p>{scheduleParts.join(" · ")}</p>
                    {targetText && <p>{targetText}</p>}
                  </div>
                </div>
                {!readOnly && (
                  <div className="buttons">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => openEditor(plan)}
                    >
                      {t("ui.edit")}
                    </button>
                    <MoreMenu
                      items={[
                        {
                          label: t("ui.delete"),
                          danger: true,
                          onSelect: () => onDelete(plan),
                        },
                      ]}
                    />
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
      {plans.length > 0 && !plans.some(matches) && (
        <EmptyState variant="empty" message={t("ui.no-matching-routines")} />
      )}
    </>
  );
}

export function installRoutines({
  getState,
  getFamilyView,
  today,
  formatDay,
  mutate,
  render,
  refreshFields,
  requestDeletion,
  chooseDay,
  openDate,
}: Dependencies) {
  const editor = field<HTMLDialogElement>("editor");
  const log = field<HTMLDialogElement>("log-dialog");
  const category = field<HTMLDialogElement>("category-dialog");
  const fitEditor = fitDialogToViewport(editor);
  const fitLog = fitDialogToViewport(log);
  const fitCategory = fitDialogToViewport(category);
  for (const dialog of [editor, log, category])
    dialog.addEventListener("close", () => {
      if (!dialog.open) clearFeature(dialog);
    });

  function openEditor(plan?: RoutinePlan, target?: RoutineTarget) {
    if (editor.open || (getFamilyView() && !target)) return;
    editor.toggleAttribute("data-family-editor", Boolean(target));
    paintFeature(
      editor,
      <RoutineEditor
        dialog={editor}
        categoryDialog={category}
        fitCategory={fitCategory}
        day={today()}
        remindersEnabled={Boolean(getState()?.reminders?.enabled)}
        plan={plan}
        target={target}
        refreshFields={refreshFields}
        save={(plan, previous) =>
          mutate(
            (state) => saveRoutine(state, plan, previous),
            t("ui.routine-saved"),
            plan.reminder || Boolean(previous?.reminder),
            today(),
          )
        }
        pause={(plan) =>
          mutate(
            (state) => pauseRoutine(state, plan),
            t(plan.paused ? "ui.routine-resumed" : "ui.routine-paused"),
            plan.reminder,
            today(),
          )
        }
        remove={(plan) =>
          requestDeletion({
            title: t("ui.delete-routine"),
            message: t("ui.delete-value-its-history-will-be-kept", plan.name),
            change: (state) => deleteRoutine(state, plan),
            historyOption: {
              label: t("ui.delete") + " " + t("ui.history"),
              change: (state) => deleteRoutine(state, plan, true),
            },
            success: t("ui.routine-deleted"),
            parent: editor.id,
          })
        }
        failure={failure}
      />,
    );
    editor.showModal();
    fitEditor();
  }

  function focusLogAction(id: string) {
    const row = document.querySelector(
      `[data-screen]:not([hidden]) [data-routine-id="${CSS.escape(id)}"]`,
    );
    (
      row?.querySelector<HTMLElement>(
        ".plan-panel-actions > button, .day-card-actions > button",
      ) ?? row?.querySelector<HTMLElement>(".day-card-more > summary")
    )?.focus({ preventScroll: true });
  }
  const saveLog = (activity: Activity, result: Progress) =>
    mutate(
      (state) => saveProgress(state, activity, result, today()),
      t("ui.routine-progress-saved"),
      activity.day === today() && Boolean(activity.plan?.reminder),
      activity.day,
    );
  function openLog(activity: Activity) {
    if (log.open || getFamilyView()) return;
    const { entry, day, readOnly } = activity;
    const flags = {
      dayCard: true,
      readOnly: Boolean(readOnly),
      summaryOnly: true,
    };
    paintFeature(
      log,
      <RoutineLog
        activity={activity}
        dialog={log}
        banner={
          <article {...cardAttributes(entry, day, flags)}>
            {contents(entry, day, flags)}
          </article>
        }
        save={(result) => saveLog(activity, result)}
        failure={failure}
        onSaved={() => focusLogAction(entry.id)}
      />,
    );
    log.showModal();
    fitLog();
    if (!readOnly) {
      if (entry.mode === "quantity") field("amount").focus();
      else if (entry.mode === "done") field("log-save").focus();
    }
  }
  function openReminder(entry: RoutineEntry | undefined, day: number) {
    if (!entry) {
      document.getElementById("status")!.textContent = t(
        "ui.this-routine-occurrence-is-no-longer-available",
      );
      return;
    }
    const state = getState();
    const plan = state?.routines?.[entry.id];
    openLog({
      entry,
      day,
      plan,
      recorded: state?.routineLogs?.[day]?.[entry.id],
      readOnly: day > today() || !plan || Boolean(routineComplete(entry)),
    });
  }

  function cardAttributes(
    entry: RoutineEntry,
    day: number,
    flags: CardOptions,
  ) {
    const { dayCard, featured, readOnly, summaryOnly, manage } = flags;
    const state = getState();
    const plan = state?.routines?.[entry.id];
    return {
      className: dayCard ? "day-card" : "routine-row plan-panel-row",
      "data-ink": colorOf(
        (!readOnly && day === today() ? plan?.color : undefined) ?? entry.color,
      ),
      "data-card-kind": dayCard ? "routine" : undefined,
      "data-featured": featured ? "" : undefined,
      "data-routine-id": summaryOnly ? undefined : entry.id,
      "data-focus-scope": "routine:" + entry.id,
      "data-complete":
        !getFamilyView() &&
        !manage &&
        !readOnly &&
        !summaryOnly &&
        plan &&
        day <= today()
          ? String(Boolean(routineComplete(entry)))
          : undefined,
    };
  }

  function contents(entry: RoutineEntry, day: number, flags: CardOptions) {
    const {
      dayCard,
      featured,
      readOnly,
      summaryOnly,
      manage,
      calendar,
      focusStatus,
    } = flags;
    const state = getState();
    const plan = state?.routines?.[entry.id];
    const recorded = state?.routineLogs?.[day]?.[entry.id];
    const view = getFamilyView();
    const completed = Boolean(routineComplete(entry));
    const art = (
      <RoutineArtwork
        category={entry.category}
        color={cardAttributes(entry, day, flags)["data-ink"]}
      />
    );
    const clock = entry.minute == null ? "" : timeText(entry.minute);
    const detail = [labelFor(entry.category)];
    if (manage) {
      detail.push(
        entry.paused
          ? t("ui.paused")
          : entry.mask === 127 && entry.interval === 1
            ? t("ui.every-day")
            : weekdayLabels
                .filter((_, index) => (entry.mask ?? 0) & (1 << index))
                .join(listSeparator),
      );
      if (!entry.paused && (entry.interval ?? 1) > 1)
        detail.push(t("ui.every-value-weeks", localDigits(entry.interval)));
      if (!entry.paused && entry.start !== undefined && entry.start > today())
        detail.push(t("ui.from-value", formatDay(entry.start)));
    } else if (entry.mode === "quantity")
      detail.push(
        t(
          "ui.value-of-value",
          localDigits(entry.amount ?? 0),
          displayAmount(entry, entry.target ?? 0),
        ),
      );
    else if (entry.mode === "steps")
      detail.push(
        t(
          "ui.value-of-value-steps",
          localDigits(entry.checked?.length ?? 0),
          localDigits(entry.steps?.length ?? 0),
        ),
      );
    if (!dayCard && clock) detail.push(localDigits(clock));

    let action: ReactNode;
    let outsideBadge = false;
    let inlineBadge = false;
    const menu = t("ui.routine-options");
    const edit = (plan: RoutinePlan | undefined) =>
      plan && (
        <button
          type="button"
          className="secondary"
          aria-label={t("ui.edit-routine-value", entry.name)}
          onClick={() => openEditor(plan)}
        >
          {t("ui.edit")}
        </button>
      );
    if (!summaryOnly && view) {
      if (!manage && !readOnly && !completed && view.canRecord("routine", day))
        action = (
          <CareActionButton
            pending
            featured={featured}
            onClick={() =>
              view.record({
                kind: "routine",
                day,
                id: entry.id,
                title: entry.name,
                routine: entry,
              })
            }
          >
            {t(entry.mode === "done" ? "ثبت انجام" : "ثبت پیشرفت")}
          </CareActionButton>
        );
    } else if (!summaryOnly) {
      if (manage) action = <PlanOptions label={menu}>{edit(plan)}</PlanOptions>;
      else {
        const activity = { entry, day, plan, recorded };
        const writable = !readOnly && day <= today() && Boolean(plan);
        const logLabel =
          entry.mode === "done"
            ? t(completed ? "ui.undo-log" : "ui.i-did-it")
            : t(completed ? "ui.edit-progress" : "ui.log-progress");
        const label =
          entry.mode === "done"
            ? t(completed ? "ui.undo-completion-for-value" : "ui.i-did-it-value", entry.name)
            : t("ui.log-progress-for-value", entry.name);
        const logAction = writable && (
          <CareActionButton
            pending={!completed}
            featured={featured}
            pressed={entry.mode === "done" ? completed : undefined}
            label={label}
            onClick={async () => {
              if (entry.mode !== "done") openLog(activity);
              else if (await saveLog(activity, !completed))
                focusLogAction(entry.id);
            }}
          >
            {logLabel}
          </CareActionButton>
        );
        if (plan && (dayCard || !readOnly)) {
          const options = (
            <PlanOptions label={menu}>
              {!featured && completed && logAction}
              {edit(plan)}
            </PlanOptions>
          );
          action = featured ? (
            <>
              {logAction}
              {options}
            </>
          ) : (
            <>
              {options}
              {!completed && logAction}
            </>
          );
        }
        inlineBadge = !dayCard && completed && writable;
        outsideBadge = !dayCard && completed && !writable;
      }
    }
    const details = (
      <>
        <small>{detail.join(" · ")}</small>
        {dayCard && completed ? (
          <small className="routine-row-state">{t("ui.done")}</small>
        ) : (
          calendar && (
            <p className="badge">
              {t(
                recorded
                  ? "ui.in-progress"
                  : day < today() ||
                      (day === today() &&
                        entry.minute !== null &&
                        doseTime(day, entry.minute) <= Date.now())
                    ? "ui.sleep-no-record"
                    : "ui.scheduled",
              )}
            </p>
          )
        )}
        {!summaryOnly && view && (entry.notes || entry.sharedNotes) && (
          <p>{entry.notes || entry.sharedNotes}</p>
        )}
        {!summaryOnly && view && entry.recordedBy && (
          <small className="family-stamp">
            {t("ui.recorded-by-value", view.authorName(entry))}
          </small>
        )}
        {inlineBadge && (
          <span className="routine-row-state">{t("ui.done")}</span>
        )}
      </>
    );
    if (dayCard)
      return (
        <PlanDayCard
          label={t("ui.routine")}
          title={entry.name}
          titleId={summaryOnly ? "routine-log-title" : undefined}
          untimed={!featured}
          time={clock ? localDigits(clock) : null}
          dateTime={clock || undefined}
          art={art}
          details={details}
          actions={action}
          focusStatus={focusStatus}
        />
      );
    return (
      <>
        <span className="plan-panel-art">{art}</span>
        <div className="routine-row-copy plan-panel-copy">
          <strong dir="auto">{entry.name}</strong>
          {details}
        </div>
        {outsideBadge && (
          <span className="routine-row-state">{t("ui.done")}</span>
        )}
        {action && <div className="plan-panel-actions">{action}</div>}
      </>
    );
  }
  function card(entry: RoutineEntry, day: number, options: CardOptions = {}) {
    return mountCard(
      cardAttributes(entry, day, options),
      contents(entry, day, options),
    );
  }

  function todayCard(entry: RoutineEntry, day: number, options: CardOptions) {
    return (
      <article
        {...cardAttributes(entry, day, options)}
        data-react-card=""
        data-focus-scope={`routine:${entry.id}`}
        data-day-state={routineComplete(entry) ? "done" : undefined}
      >
        {contents(entry, day, options)}
      </article>
    );
  }

  let filter: "today" | "history" = "today";
  let historyLimit = 14;
  const filtersHost =
    document.querySelector<HTMLElement>("[data-routine-filter]")?.parentElement;
  if (filtersHost) filtersHost.className = "program-routine";
  const more = field<HTMLButtonElement>("more");
  more.className = "ds-history-more";
  function paintFilters(todayLabel = t("ui.today"), day = today()) {
    if (!filtersHost) return;
    const todayDay = today();
    const dateLabel = day === todayDay ? t("ui.today") : formatDay(day);
    paintFeature(
      filtersHost,
      <PeriodBar<"today" | "history">
        label={dateLabel}
        anchorDay={day}
        maxDay={day + 365}
        canGoNext={true}
        navDisabled={filter !== "today"}
        isToday={day === todayDay}
        mode={filter}
        modeOptions={[
          { value: "today", label: todayLabel, dataAttrs: { "data-routine-filter": "today" } },
          { value: "history", label: t("ui.history"), dataAttrs: { "data-routine-filter": "history" } },
        ]}
        onShift={(dir) => chooseDay(day + dir)}
        onOpenDate={openDate}
        onResetToday={() => chooseDay(todayDay)}
        onModeChange={(next) => {
          filter = next;
          historyLimit = 14;
          paintFilters(todayLabel, day);
          render();
        }}
      />,
    );
  }
  paintFilters();
  more.addEventListener("click", () => {
    historyLimit += 14;
    render();
  });

  function renderPanel(
    state: CareState,
    index: ReturnType<typeof createCareIndex>,
    day: number,
  ) {
    const plans = Object.values(state.routines ?? {});
    const entries: RoutineEntry[] = index.routinesOn(day);
    const logs = state.routineLogs ?? {};
    const view = getFamilyView();
    const readOnly = Boolean(view);
    const todayDay = today();
    const noPlans = t(
      view
        ? "ui.no-routines-have-been-added"
        : "ui.create-your-first-routine",
    );
    field("progress").textContent = entries.length
      ? t(
          "ui.value-of-value-routines-done",
          localDigits(entries.filter(routineComplete).length),
          localDigits(entries.length),
        )
      : t("ui.no-routines-for-this-day");
    paintFeature(
      field("cabinet"),
      <RoutineCabinet
        plans={plans}
        readOnly={readOnly}
        todayDay={todayDay}
        noPlans={noPlans}
        formatDay={formatDay}
        openEditor={(plan) => openEditor(plan)}
        onPause={(plan) =>
          mutate(
            (state) => pauseRoutine(state, plan),
            t(plan.paused ? "ui.routine-resumed" : "ui.routine-paused"),
            plan.reminder,
            today(),
          )
        }
        onDelete={(plan) =>
          requestDeletion({
            title: t("ui.delete-routine"),
            message: t("ui.delete-value-its-history-will-be-kept", plan.name),
            change: (state) => deleteRoutine(state, plan),
            historyOption: {
              label: t("ui.delete") + " " + t("ui.history"),
              change: (state) => deleteRoutine(state, plan, true),
            },
            success: t("ui.routine-deleted"),
          })
        }
      />,
    );
    const todayLabel = t(day === todayDay ? "ui.today" : "ui.this-day");
    field("day-title").textContent =
      filter === "history" ? t("ui.history") : todayLabel;
    paintFilters(todayLabel, day);
    field("dates").hidden = true;
    field("list").classList.toggle("compact-card-list", filter === "today");
    more.hidden = true;
    const card = (entry: RoutineEntry, date: number, flags: CardOptions) => (
      <article key={entry.id} {...cardAttributes(entry, date, flags)}>
        {contents(entry, date, flags)}
      </article>
    );
    let rows: ReactNode[];
    let empty: string;
    if (filter === "history") {
      const history = Object.entries(logs)
        .map(([day, rows]) => ({
          day: Number(day),
          rows: Object.entries(rows),
        }))
        .filter(({ rows }) => rows.length)
        .sort((a, b) => b.day - a.day);
      more.hidden = history.length <= historyLimit;
      rows = history.slice(0, historyLimit).map(({ day, rows }) => (
        <Fragment key={day}>
          <h3 className="routine-day-heading">{formatDay(day, true)}</h3>
          {rows.map(([id, entry]) => {
            const done = Boolean(routineComplete(entry));
            const tone: Tone = done ? "ok" : "accent";
            const badgeLabel =
              entry.mode === "quantity"
                ? t(
                    "ui.value-of-value",
                    localDigits(entry.amount ?? 0),
                    displayAmount(entry, entry.target ?? 0),
                  )
                : entry.mode === "steps"
                  ? t(
                      "ui.value-of-value-steps",
                      localDigits(entry.checked?.length ?? 0),
                      localDigits(entry.steps?.length ?? 0),
                    )
                  : t(done ? "ui.done" : "ui.in-progress");
            const metaParts = [labelFor(entry.category)];
            if (entry.minute != null)
              metaParts.push(localDigits(timeText(entry.minute)));
            if (view && entry.recordedBy)
              metaParts.push(t("ui.recorded-by-value", view.authorName(entry)));
            const note =
              view && (entry.notes || entry.sharedNotes)
                ? entry.notes || entry.sharedNotes
                : undefined;
            return (
              <HistoryRow
                key={id}
                title={entry.name}
                stripTone={tone}
                badges={[{ label: badgeLabel, tone }]}
                meta={metaParts.join(" · ")}
                note={note}
                dataFocusScope={`routine:${id}`}
              />
            );
          })}
        </Fragment>
      ));
      empty = t("ui.no-routine-progress-yet");
    } else {
      rows = entries.map((entry) => card(entry, day, { dayCard: true }));
      empty = plans.length ? t("ui.no-routines-for-this-day") : noPlans;
    }
    paintFeature(
      field("list"),
      rows.length ? rows : <EmptyState variant="empty" message={empty} />,
    );
  }
  return { openEditor, openReminder, renderPanel, card, todayCard };
}
