import { useSyncExternalStore } from "react";
import {
  localDigits,
  t,
} from "../../product-assets/public/medication/shared/i18n/locale.js";
import {
  enableReminders,
  reminderView,
  watchReminders,
} from "../../product-assets/public/medication/features/reminders/service.js";
import type { CareState, FamilyView } from "./productState";
import { PlanArtwork } from "./PlanCard";
import { paintFeature } from "./renderer";
import type { Screen } from "./routes";

const shortcuts = [
  ["medications", "medicine", "ui.medicine", "bottle", ["ui.1-dose", "ui.value-doses"]],
  ["sleep", "sleep", "ui.sleep", "sleep", null],
  ["appointments", "visit", "ui.visit-shortcut", "visit-main", ["ui.1-appointment", "ui.value-appointments"]],
  ["routines", "routine", "ui.routine", "routine-main", ["ui.1-routine", "ui.value-routines"]],
  ["health", "health", "ui.health", "health-main", null],
  ["cycle", "cycle", "ui.cycle", "cycle", null],
] as const;

interface Options {
  state: CareState;
  view: FamilyView | null;
  cycleShortcut: boolean;
  cycleEnabled: boolean;
  cycleCompact: boolean;
  sleepEnabled: boolean;
  sleepCompact: boolean;
  healthEnabled?: boolean;
  healthSummary?: string;
  counts: Partial<Record<Screen, number>>;
  formatDay(day: number): string;
  show(screen: Screen): void;
  openNotifications(): void;
}

function Programs({
  visible,
  counts,
  healthSummary,
  show,
}: {
  visible: boolean[];
  counts: Options["counts"];
  healthSummary?: string | undefined;
  show: Options["show"];
}) {
  return (
    <div className="program-grid">
      {shortcuts.map(([screen, css, caption, artwork, counter], index) => {
        const count = counts[screen];
        const id =
          screen === "cycle"
            ? "program-cycle-compact"
            : screen === "sleep"
              ? "program-sleep"
              : screen === "health"
                ? "program-health"
                : undefined;
        return (
          <button
            key={screen}
            type="button"
            className={`program-card program-${css}`}
            id={id}
            data-destination={screen}
            hidden={!visible[index]}
            onClick={(event) => {
              event.stopPropagation();
              show(screen);
            }}
          >
            {screen === "sleep" ? (
              <img
                className="glass-object category-art"
                src="/medication/assets/illustrations/sleep.webp"
                width="256"
                height="256"
                alt=""
              />
            ) : (
              <PlanArtwork id={artwork} className="category-art" />
            )}
            <strong>{t(caption)}</strong>
            <small id={"program-" + screen + (id ? "-summary" : "")}>
              {screen === "health"
                ? healthSummary
                : counter && count !== undefined
                  ? t(count === 1 ? counter[0] : counter[1], localDigits(count))
                  : undefined}
            </small>
          </button>
        );
      })}
    </div>
  );
}

function TodayCompanion({
  state,
  formatDay,
}: {
  state: CareState;
  formatDay(day: number): string;
}) {
  const estimate = state.cycleCompanionEstimate;
  return (
    <>
      <h2>{t("ui.cycle")}</h2>
      <p id="cycle-companion-estimate">
        {estimate &&
          t(
            "ui.estimated-value-to-value",
            formatDay(estimate.first),
            formatDay(estimate.last),
          )}
      </p>
      <p id="cycle-companion-message" dir="auto">
        {state.cycleCompanionMessage}
      </p>
    </>
  );
}

export function IosShareIcon() {
  return (
    <svg
      className="ios-share-icon"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        inlineSize: "1.1rem",
        blockSize: "1.1rem",
        flexShrink: 0,
        verticalAlign: "-0.2em",
        marginInlineEnd: "0.35rem",
      }}
    >
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
    </svg>
  );
}

function ReminderSetup({
  eligible,
  open,
}: {
  eligible: boolean;
  open(): void;
}) {
  const { enabled, canEnable } = useSyncExternalStore(
    watchReminders,
    reminderView,
  );
  const isIosBrowser =
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    );

  async function handleEnableClick() {
    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "default" &&
      typeof Notification.requestPermission === "function"
    ) {
      try {
        const permission = await Notification.requestPermission();
        if (permission === "granted" && canEnable) {
          enableReminders();
          return;
        }
      } catch {
        // Fall through to notification settings dialog.
      }
    }
    open();
  }

  return (
    <section
      id="today-reminders"
      className="feature mist"
      data-eligible={eligible ? "" : undefined}
      hidden={!eligible || enabled}
    >
      {isIosBrowser ? (
        <>
          <h2>
            <IosShareIcon />
            {t("ui.ios-install-title")}
          </h2>
          <p className="quiet">{t("ui.ios-install-body")}</p>
        </>
      ) : (
        <>
          <h2>{t("ui.reminders")}</h2>
          <p className="quiet">
            {t("ui.set-up-this-device-to-get-reminders-when-medora-is-closed")}
          </p>
          <button
            type="button"
            className="secondary"
            data-open-notifications=""
            onClick={() => void handleEnableClick()}
          >
            {t("ui.notification-settings")}
          </button>
        </>
      )}
    </section>
  );
}

export function renderTodayShortcuts({
  state,
  view,
  cycleShortcut,
  cycleEnabled,
  cycleCompact,
  sleepEnabled,
  sleepCompact,
  healthEnabled = false,
  healthSummary,
  counts,
  formatDay,
  show,
  openNotifications,
}: Options) {
  const programs = document.getElementById("today-programs")!;
  const shown = (screen: (typeof shortcuts)[number][0]) =>
    screen === "cycle"
      ? Boolean(cycleShortcut && cycleCompact)
      : screen === "sleep"
        ? Boolean(sleepEnabled && sleepCompact)
        : screen === "health"
          ? Boolean(!view && healthEnabled)
          : view?.canView(screen) !== false;
  const visible = shortcuts.map(([screen]) => shown(screen));
  const count = visible.filter(Boolean).length;
  const coreThreeAndTwo =
    count === 5 &&
    shown("medications") &&
    shown("appointments") &&
    shown("routines");
  programs.hidden = !count;
  programs.toggleAttribute("data-three-two", coreThreeAndTwo);
  programs.toggleAttribute("data-two-column", count > 3 && !coreThreeAndTwo);
  programs.style.setProperty(
    "--program-columns",
    String(
      coreThreeAndTwo ? 6 : count > 3 ? 2 : Math.max(1, count),
    ),
  );
  paintFeature(
    programs,
    <Programs
      visible={visible}
      counts={counts}
      healthSummary={healthSummary}
      show={show}
    />,
  );

  const companion = document.getElementById("cycle-companion-card")!;
  companion.hidden =
    !view || (!state.cycleCompanionEstimate && !state.cycleCompanionMessage);
  paintFeature(
    companion,
    <TodayCompanion state={state} formatDay={formatDay} />,
  );

  const hasPlans = [state.medicines, state.visits, state.routines].some(
    (plans) => Object.keys(plans ?? {}).length > 0,
  );
  const eligible =
    !view &&
    (hasPlans ||
      state.waterReminders?.enabled === true ||
      (sleepEnabled &&
        Boolean(state.sleepSettings?.bedtime || state.sleepSettings?.wake)) ||
      (cycleEnabled &&
        Number.isInteger(state.cycleOptions?.minute) &&
        !state.cycleLocalOnly));
  paintFeature(
    document.getElementById("today-reminders-react")!,
    <ReminderSetup eligible={eligible} open={openNotifications} />,
  );
}
