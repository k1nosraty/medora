import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import {
  defaultCalendar,
  language,
  locale,
  t,
} from "../../../product-assets/public/medication/shared/i18n/locale.js";
import {
  appointmentDefaults,
  localZone,
  waterDefaults,
} from "@medora/domain/browser/care-plan";
import { timeZoneCity } from "../../../product-assets/public/medication/shared/ui/time-zone-picker.js";
import {
  accentOf,
  accentLabel,
} from "../../../product-assets/public/medication/styles/theme.js";
import { cycleIsEnabled } from "@medora/domain/browser/profile";
import { sleepIsEnabled } from "@medora/domain/browser/sleep";
import { healthIsEnabled } from "@medora/domain/browser/health";
import { fitDialogToViewport } from "../../../product-assets/public/medication/shared/ui/dom.js";
import { BackupPanel } from "../backups/BackupPanel";
import type { BackupOperations } from "../backups/backupOperations";
import { MedicationSnooze } from "../medication/MedicationSnooze";
import { Icon, PlanArtwork } from "../PlanCard";
import type { CareState } from "../productState";
import { paintFeature } from "../renderer";
import { CyclePreferences, type MutateSettings } from "./CyclePreferences";
import { DeviceNotifications } from "./DeviceNotifications";
import { components, type PanelProps } from "./Preferences";

const panels = {
  "": [
    "ui.medora-settings",
    "ui.appearance-reminders-and-data",
    "control-settings",
  ],
  "profile-settings": [
    "ui.profile",
    "ui.personal-information-and-cycle",
    "control-user",
  ],
  "display-settings": [
    "ui.appearance-and-language",
    "ui.theme-calendar-and-app-language",
    "control-sun",
  ],
  "notification-settings": [
    "ui.notifications-on-this-device",
    "ui.medicine-water-appointment-and-routine-reminders",
    "notification",
  ],
  "cycle-settings": [
    "ui.cycle-tracking-settings",
    "ui.cycle-share-summary",
    "cycle",
  ],
  "sleep-settings": ["ui.sleep", "ui.sleep-settings-subtitle", "sleep"],
  "health-settings": ["ui.health", "ui.health-settings-subtitle", "health-main"],
  "water-settings": ["ui.water", "ui.daily-goal-and-reminder-times", "water"],
  "snooze-settings": [
    "ui.medication-reminder-snooze",
    "ui.medication-snooze-duration",
    "bottle",
  ],
  "appointment-settings": [
    "ui.appointment-settings",
    "ui.appointment-settings-description",
    "visit-main",
  ],
  "backup-settings": [
    "ui.backups",
    "ui.create-or-restore-an-encrypted-backup",
    "backup",
  ],
} as const;

type Panel = keyof typeof panels;
type Section = Exclude<Panel, "">;
type Notice = { text: string; state: "error" | "success" };
const ids = Object.keys(panels).filter((key): key is Section => key !== "");
const number = new Intl.NumberFormat(locale).format;

interface Options {
  getState(): CareState | undefined;
  mutate: MutateSettings;
  refreshFields(container: HTMLElement): void;
  backup: BackupOperations;
}

function SleepArt() {
  return (
    <img
      className="glass-object"
      src="/medication/assets/illustrations/sleep.webp"
      alt=""
      width="256"
      height="256"
    />
  );
}

function SettingsHome({
  state,
  hidden,
  select,
}: {
  state: CareState | undefined;
  hidden: boolean;
  select(panel: Section): void;
}) {
  const water = state?.waterReminders ?? waterDefaults;
  const cycleEnabled = Boolean(state && cycleIsEnabled(state));
  const [, tick] = useState(0);
  const [updateText, setUpdateText] = useState("");
  const [updating, setUpdating] = useState(false);
  useEffect(() => {
    const status = document.getElementById("app-update-status");
    const button = document.getElementById("update-app") as HTMLButtonElement | null;
    if (!status) return;
    const sync = () => {
      setUpdateText(status.textContent ?? "");
      setUpdating(Boolean(button?.disabled));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(status, { childList: true, characterData: true, subtree: true });
    if (button) observer.observe(button, { attributes: true, attributeFilter: ["disabled"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const time = water.pauseUntil - Date.now();
    if (hidden || !water.enabled || time <= 0) return;
    const timer = setTimeout(() => tick((value) => value + 1), time);
    return () => clearTimeout(timer);
  }, [hidden, water.enabled, water.pauseUntil]);
  const waterStatus = !water.enabled
    ? "ui.reminders-off"
    : water.pauseUntil > Date.now()
      ? "ui.reminders-paused"
      : "ui.reminders-on";
  const appointment = state?.appointmentReminders ?? appointmentDefaults;
  const theme =
    state?.theme === "light"
      ? "ui.light"
      : state?.theme === "dark"
        ? "ui.dark"
        : "ui.system";
  const calendar =
    (state?.calendar ?? defaultCalendar) === "persian"
      ? "ui.solar-hijri"
      : "ui.gregorian";
  const row = (
    id: Section,
    summary: string,
    options?: { className?: string; linkId?: string; hide?: boolean },
  ) => (
    <button
      type="button"
      className={`settings-row${options?.className ? " " + options.className : ""}`}
      id={options?.linkId}
      hidden={options?.hide}
      data-settings-panel={id}
      onClick={() => select(id)}
    >
      <span className="settings-icon">
        {id === "sleep-settings" ? (
          <SleepArt />
        ) : (
          <PlanArtwork id={panels[id][2]} />
        )}
      </span>
      <span>
        {t(panels[id][0])}
        <small
          id={
            ["water", "sleep", "snooze", "appointment", "display"].includes(
              id.split("-")[0]!,
            )
              ? id.replace(/(.*)-settings/, "settings-$1-summary")
              : undefined
          }
        >
          {summary}
        </small>
      </span>
      <svg className="settings-chevron" aria-hidden="true">
        <use href="#i-back" />
      </svg>
    </button>
  );
  return (
    <div id="settings-home" hidden={hidden}>
      <section className="settings-banner program-banner-surface" aria-labelledby="settings-banner-title">
        <div className="settings-banner-top">
          <div className="settings-banner-copy">
            <h2 id="settings-banner-title">{t(panels[""][0])}</h2>
            <p>{t(panels[""][1])}</p>
          </div>
          <PlanArtwork id={panels[""][2]} className="settings-banner-art" />
        </div>
        <div className="settings-banner-actions">
          <button
            type="button"
            className="secondary plan-panel-add"
            data-settings-panel="notification-settings"
            onClick={() => select("notification-settings")}
          >
            <svg aria-hidden="true"><use href="#i-bell" /></svg>
            {t("ui.notifications")}
          </button>
          <button
            type="button"
            className="secondary plan-panel-add"
            disabled={updating}
            onClick={() => document.getElementById("update-app")?.click()}
          >
            <svg className={updating ? "is-spinning" : undefined} aria-hidden="true"><use href="#i-refresh" /></svg>
            {t("ui.update")}
          </button>
          <button
            type="button"
            className="secondary plan-panel-add"
            data-open-account
          >
            <svg aria-hidden="true"><use href="#i-user" /></svg>
            {t("ui.account")}
          </button>
          <button
            type="button"
            className="secondary plan-panel-add"
            lang={language === "fa" ? "en" : "fa"}
            aria-label={t(
              language === "fa"
                ? "ui.switch-to-english"
                : "ui.switch-to-persian",
            )}
            onClick={() =>
              document
                .querySelector<HTMLElement>(".header-tools [data-language-switch]")
                ?.click()
            }
          >
            <svg aria-hidden="true"><use href="#i-globe" /></svg>
            {language === "fa" ? "English" : "فارسی"}
          </button>
        </div>
        <p className="settings-update-status" role="status" hidden={!updateText}>
          {updateText}
        </p>
      </section>
      <h3>{t("ui.profile-and-appearance")}</h3>
      <div className="settings-group">
        {row("profile-settings", t("ui.gender-and-cycle-visibility"))}
        {row(
          "display-settings",
          [
            t(theme),
            t(accentLabel(accentOf(state?.accent, cycleEnabled))),
            t(calendar),
            language === "fa" ? "فارسی" : "English",
          ].join(" · "),
        )}
      </div>
      <h3>{t("ui.reminders-and-care")}</h3>
      <div className="settings-group">
        {row(
          "water-settings",
          t("ui.goal-value-ml", number(state?.waterGoal ?? 2000)) +
            " · " +
            t(waterStatus),
          { className: "water-row" },
        )}
        {row(
          "sleep-settings",
          t(
            !state || sleepIsEnabled(state)
              ? "ui.sleep-settings-subtitle"
              : "ui.sleep-disabled",
          ),
          { className: "sleep-row" },
        )}
        {row(
          "health-settings",
          t(
            !state || healthIsEnabled(state)
              ? "ui.health-settings-subtitle"
              : "ui.health-disabled",
          ),
          { className: "health-row" },
        )}
        {row(
          "snooze-settings",
          t("ui.value-min", number(state?.medicationSnoozeMinutes ?? 10)),
          { className: "medicine-row" },
        )}
        {row(
          "appointment-settings",
          [
            timeZoneCity(state?.clinicTimeZone ?? localZone() ?? "UTC"),
            t(
              "ui.from-value-value",
              appointment.start.replace(/\d/g, (digit) =>
                number(Number(digit)),
              ),
              appointment.interval === 60
                ? t("ui.every-hour")
                : t("ui.every-two-hours"),
            ),
          ].join(" · "),
          { className: "visit-row" },
        )}
        {row("cycle-settings", t("ui.cycle-share-summary"), {
          className: "cycle-row",
          linkId: "settings-open-cycle",
          hide: !cycleEnabled,
        })}
        <button
          type="button"
          className="settings-row"
          id="settings-open-family"
          aria-haspopup="dialog"
          aria-controls="family-dialog"
        >
          <span className="settings-icon">
            <PlanArtwork id="visit-family" />
          </span>
          <span>
            {t("ui.care-groups")}
            <small>{t("ui.groups-and-members")}</small>
          </span>
          <svg className="settings-chevron" aria-hidden="true">
            <use href="#i-back" />
          </svg>
        </button>
      </div>
      <h3>{t("ui.account-and-data")}</h3>
      <div className="settings-group">
        <button type="button" className="settings-row" data-open-account>
          <span className="settings-icon">
            <PlanArtwork id="control-mark" />
          </span>
          <span>
            {t("ui.medora-account")}
            <small>{t("ui.optional-sign-in-with-a-username")}</small>
          </span>
          <svg className="settings-chevron" aria-hidden="true">
            <use href="#i-back" />
          </svg>
        </button>
        {row("backup-settings", t("ui.create-or-restore-an-encrypted-backup"))}
        <button
          id="open-support"
          type="button"
          className="settings-row"
          hidden={document.getElementById("settings-dialog")?.hasAttribute("data-support-hidden")}
        >
          <span className="settings-icon">
            <svg aria-hidden="true"><use href="#i-pen" /></svg>
          </span>
          <span>
            {t("ui.report-an-issue-and-view-replies")}
          </span>
          <svg className="settings-chevron" aria-hidden="true">
            <use href="#i-back" />
          </svg>
        </button>
      </div>
    </div>
  );
}

type SettingsHandle = { open(panel: Panel): void };

function SettingsDialog({
  dialog,
  getState,
  mutate,
  refreshFields,
  backup,
  fit,
  control,
}: Options & {
  dialog: HTMLDialogElement;
  fit(): void;
  control: Ref<SettingsHandle>;
}) {
  const [panel, setPanel] = useState<Panel>("");
  const [state, setState] = useState<CareState>();
  const [loaded, setLoaded] = useState<Partial<Record<Section, CareState>>>({});
  const [notice, setNotice] = useState<Notice>();
  const [session, setSession] = useState(0);
  const current = useRef({ panel, session, opening: false });
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const previous = useRef<Panel>("");
  const scroll = useRef(0);

  useImperativeHandle(control, () => ({
    open(destination) {
      const value = getState();
      if (!value) return;
      current.current = {
        panel: destination,
        session: current.current.session + 1,
        opening: true,
      };
      setSession(current.current.session);
      setLoaded(destination ? { [destination]: value } : {});
      setPanel(destination);
      setState(value);
      setNotice(undefined);
      scroll.current = 0;
    },
  }));

  function select(destination: Panel) {
    if (content.current && !panel) scroll.current = content.current.scrollTop;
    const value = getState();
    if (!value) return;
    previous.current = panel;
    current.current.panel = destination;
    setPanel(destination);
    setState(value);
    setNotice(undefined);
    if (destination)
      setLoaded((items) =>
        items[destination] ? items : { ...items, [destination]: value },
      );
  }

  useLayoutEffect(() => {
    dialog.dataset.panel = panel;
    if (content.current) content.current.scrollTop = panel ? 0 : scroll.current;
    if (current.current.opening) {
      current.current.opening = false;
      if (!dialog.open) dialog.showModal();
      fit();
    } else if (panel) heading.current?.focus({ preventScroll: true });
    else if (previous.current)
      dialog
        .querySelector<HTMLElement>(
          `[data-settings-panel="${previous.current}"]`,
        )
        ?.focus({ preventScroll: true });
  }, [dialog, fit, panel, session]);

  const selectRef = useRef(select);
  useEffect(() => {
    selectRef.current = select;
  });
  useEffect(() => {
    function cancel(event: Event) {
      if (!current.current.panel) return;
      event.preventDefault();
      selectRef.current("");
    }
    function closed() {
      if (!dialog.open) setLoaded({});
    }
    dialog.addEventListener("cancel", cancel);
    dialog.addEventListener("close", closed);
    return () => {
      dialog.removeEventListener("cancel", cancel);
      dialog.removeEventListener("close", closed);
    };
  }, [dialog]);

  const reportError = (text: string) => setNotice({ text, state: "error" });
  const save: PanelProps["save"] = async (
    trigger,
    change,
    success,
    schedule,
  ) => {
    if (trigger.disabled) return false;
    const before = { ...current.current };
    trigger.disabled = true;
    setNotice(undefined);
    try {
      const saved = await mutate(change, success, schedule);
      const active =
        dialog.open &&
        before.session === current.current.session &&
        before.panel === current.current.panel;
      if (active) {
        setNotice({
          text: saved ? success : t("ui.could-not-save-try-again"),
          state: saved ? "success" : "error",
        });
        trigger.scrollIntoView({ block: "nearest" });
      }
      if (saved && dialog.open && !current.current.panel) setState(getState());
      return saved && active;
    } finally {
      trigger.disabled = false;
    }
  };

  function section(id: Section): ReactNode {
    if (id === "notification-settings") return <DeviceNotifications />;
    if (id === "backup-settings")
      return panel === id ? <BackupPanel {...backup} /> : null;
    const initial = loaded[id];
    if (!initial) return null;
    const props: PanelProps = {
      state: initial,
      save,
      refreshFields,
      reportError,
      invalidateDisplay: () =>
        setLoaded((values) => {
          const remaining = { ...values };
          delete remaining["display-settings"];
          return remaining;
        }),
    };
    if (id === "cycle-settings")
      return (
        <CyclePreferences {...props} getState={getState} mutate={mutate} />
      );
    if (id === "snooze-settings")
      return (
        <MedicationSnooze
          minutes={initial.medicationSnoozeMinutes ?? 10}
          save={(trigger, minutes) =>
            save(
              trigger,
              (item) => {
                item.medicationSnoozeMinutes = minutes;
              },
              t("ui.snooze-duration-saved"),
            )
          }
          invalid={() =>
            reportError(t("ui.enter-a-snooze-duration-from-1-to-1-440-minutes"))
          }
        />
      );
    const View = components[id];
    return <View {...props} />;
  }

  const [title, subtitle, artwork] = panels[panel];
  return (
    <>
      <div className="sheet-header">
        <button
          type="button"
          id="settings-back"
          className="icon-button"
          aria-label={panel ? t("ui.back-to-settings") : t("ui.back")}
          onClick={() => (panel ? select("") : dialog.close())}
        >
          <Icon name="back" />
        </button>
        <span id="settings-heading-art" aria-hidden="true" hidden={!panel}>
          {artwork === "sleep" ? <SleepArt /> : <PlanArtwork id={artwork} />}
        </span>
        <div>
          <h2 id="settings-title" tabIndex={-1} ref={heading}>
            {panel ? t(title) : t("ui.medora")}
          </h2>
          <p id="settings-subtitle" hidden={!panel}>{t(subtitle)}</p>
        </div>
        <button
          className="icon-button"
          type="button"
          data-close="settings-dialog"
          aria-label={t("ui.today")}
          hidden={!panel}
          onClick={() => {
            dialog.close();
            document.querySelector<HTMLElement>('#app-dock [data-destination="today"]')?.click();
          }}
        >
          <svg aria-hidden="true"><use href="#i-home" /></svg>
        </button>
      </div>
      <div
        id="settings-content"
        className="sheet-body"
        ref={content}
        onInput={() => setNotice(undefined)}
      >
        <SettingsHome state={state} hidden={Boolean(panel)} select={select} />
        {ids.map((id) => (
          <section
            id={id}
            key={id}
            className={
              "settings-panel" +
              (id === "water-settings"
                ? " water-panel"
                : id === "cycle-settings" ||
                    id === "sleep-settings" ||
                    id === "health-settings"
                  ? " health-settings"
                  : "")
            }
            hidden={panel !== id}
          >
            {section(id)}
          </section>
        ))}
      </div>
      <button
        id="save-appointment-settings"
        type="submit"
        form="appointment-settings-form"
        className="block-action"
        hidden={panel !== "appointment-settings"}
      >
        {t("ui.save-appointment-settings")}
      </button>
      <p
        id="settings-status"
        role="status"
        className="settings-message"
        data-state={notice?.state}
      >
        {notice?.text}
      </p>
    </>
  );
}

export function installSettingsDialog(options: Options) {
  const dialog = document.querySelector<HTMLDialogElement>("#settings-dialog")!;
  let pending: Panel | undefined;
  let handle: SettingsHandle | null = null;
  const control: { current: SettingsHandle | null } = {
    get current() {
      return handle;
    },
    set current(value) {
      handle = value;
      if (value && pending !== undefined) {
        const destination = pending;
        pending = undefined;
        value.open(destination);
      }
    },
  };
  const fit = fitDialogToViewport(dialog);
  paintFeature(
    dialog,
    <SettingsDialog {...options} control={control} dialog={dialog} fit={fit} />,
  );
  return (notifications = false, section?: Section) => {
    const destination: Panel =
      section ?? (notifications ? "notification-settings" : "");
    if (handle) handle.open(destination);
    else pending = destination;
  };
}
