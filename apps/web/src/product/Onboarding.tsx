import { useState } from "react";
import { t } from "../../product-assets/public/medication/shared/i18n/locale.js";
import {
  enableReminders,
  reminderView,
} from "../../product-assets/public/medication/features/reminders/service.js";
import { paintFeature } from "./renderer";
import { IosShareIcon } from "./TodayShortcuts";

type Locale = "fa" | "en";
declare const MEDORA_WELCOME_COPY: Record<
  Locale,
  Record<
    "title" | "subtitle" | "description" | "start" | "privacy" | "error",
    string
  >
>;

function preferredLanguage(): Locale {
  try {
    return localStorage.getItem("medora-language") === "en" ? "en" : "fa";
  } catch {
    return "fa";
  }
}

function switchLanguage(next: Locale) {
  try {
    localStorage.setItem("medora-language", next);
  } catch {
    return;
  }
  location.reload();
}

type IntroState = {
  intro?: string;
  medicines: object;
  doses: object;
  water?: unknown[];
  visits?: object;
  routines?: object;
  routineLogs?: object;
  reminders?: unknown;
  theme?: string;
  calendar?: string;
  waterGoal?: number;
};
type Save = (
  change: (state: IntroState) => void,
  message: string,
) => Promise<boolean>;

type WelcomeStage = "welcome" | "reminders" | "install";

function isIosBrowser() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    )
  );
}

function Welcome({
  language,
  start,
}: {
  language: Locale;
  start: () => Promise<boolean>;
}) {
  const persian = language === "fa";
  const text = MEDORA_WELCOME_COPY[language];
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState<WelcomeStage>("welcome");
  async function advance() {
    if (pending) return;
    setPending(true);
    setFailed(false);
    try {
      if (!(await start())) {
        setFailed(true);
        return;
      }
      // Every finishing path above comes from a user gesture, so the next
      // reminder step can still ask for the notification permission directly.
      const availability = reminderView().availability;
      if (isIosBrowser() || availability === "installation-required")
        setStage("install");
      else if (availability === "unavailable") enterApp();
      else setStage("reminders");
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  async function allowReminders() {
    if (pending) return;
    setPending(true);
    try {
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "default" &&
        typeof Notification.requestPermission === "function"
      ) {
        await Notification.requestPermission();
      }
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted" &&
        reminderView().canEnable
      )
        enableReminders();
    } catch {
      // The reminders card on Today keeps offering the same setup.
    } finally {
      setPending(false);
    }
    enterApp();
  }
  if (stage !== "welcome")
    return (
      <div className="intro-content welcome-step" data-step={stage}>
        <div className="welcome-top">
          <span className="brand-mark">
            <svg aria-hidden="true">
              <use href="#i-mark" />
            </svg>
          </span>
        </div>
        {stage === "install" ? (
          <>
            <h1 className="welcome-step-title">
              <IosShareIcon />
              {t("ui.ios-install-title")}
            </h1>
            <p>{t("ui.ios-install-body")}</p>
            <button
              type="button"
              id="welcome-reminders-continue"
              className="block-action"
              onClick={() => enterApp()}
            >
              {t("ui.continue")}
            </button>
          </>
        ) : (
          <>
            <h1 className="welcome-step-title">{t("ui.allow-notifications")}</h1>
            <p>
              {t(
                "ui.enable-notifications-to-get-medicine-water-appointment-an",
              )}
            </p>
            <button
              type="button"
              id="welcome-reminders-enable"
              className="block-action"
              disabled={pending}
              onClick={() => void allowReminders()}
            >
              {t("ui.enable-notifications")}
            </button>
            <button
              type="button"
              id="welcome-reminders-skip"
              className="text-button welcome-step-skip"
              disabled={pending}
              onClick={() => enterApp()}
            >
              {t("ui.maybe-later")}
            </button>
          </>
        )}
      </div>
    );
  return (
    <>
      <svg className="intro-landscape" aria-hidden="true">
        <use href="#i-landscape" />
      </svg>
      <div className="intro-content">
        <div className="welcome-top">
          <span className="brand-mark">
            <svg aria-hidden="true">
              <use href="#i-mark" />
            </svg>
          </span>
          <button
            type="button"
            className="language-switch secondary"
            data-language-switch=""
            lang={persian ? "en" : "fa"}
            aria-label={persian ? "Switch to English" : "تغییر زبان به فارسی"}
            onClick={() => switchLanguage(persian ? "en" : "fa")}
          >
            {persian ? "English" : "فارسی"}
          </button>
        </div>
        <img
          className="welcome-art"
          src="/medication/assets/illustrations/care.svg"
          alt=""
          width="560"
          height="350"
        />
        <h1>{text.title}</h1>
        <h2>{text.subtitle}</h2>
        <p>{text.description}</p>
        <button
          type="button"
          id="welcome-start"
          className="block-action"
          disabled={pending}
          onClick={() => void advance()}
        >
          {text.start}
        </button>
        {failed && <p role="alert">{text.error}</p>}
        <p className="quiet">{text.privacy}</p>
      </div>
    </>
  );
}

export function hasStarted(care: IntroState) {
  const existing = [
    care.medicines,
    care.doses,
    care.visits,
    care.routines,
    care.routineLogs,
  ].some((records) => Object.keys(records ?? {}).length > 0);
  return Boolean(
    care.intro === "done" ||
    existing ||
    care.water?.length ||
    care.reminders ||
    care.theme ||
    care.calendar ||
    care.waterGoal,
  );
}

function show(done: boolean) {
  document.querySelector<HTMLElement>(".app-bar")!.hidden = !done;
  document.getElementById("care-main")!.hidden = !done;
  document.getElementById("app")!.hidden = !done;
  document.getElementById("welcome-screen")!.hidden = done;
}

export function showWelcome(start: () => Promise<boolean>) {
  const language = preferredLanguage();
  document.documentElement.lang = language;
  document.documentElement.dir = language === "en" ? "ltr" : "rtl";
  const manifest = document.querySelector<HTMLLinkElement>(
    'link[rel="manifest"]',
  );
  if (manifest && language === "en") manifest.href = "/manifest.en.webmanifest";
  paintFeature(
    document.getElementById("welcome-screen")!,
    <Welcome start={start} language={language} />,
  );
  show(false);
}

export function showIntro(care: IntroState, save: Save) {
  if (hasStarted(care)) show(true);
  // Reveal only after the reminder step is answered (or skipped).
  else showWelcome(() => finishIntro(save, false));
}

/** Reveals the app once onboarding (welcome, then the reminder step) is over. */
export function enterApp() {
  show(true);
  document.getElementById("screen-title")!.focus();
}

export async function finishIntro(save: Save, reveal = true) {
  const saved = await save((state) => {
    state.intro = "done";
  }, "");
  if (saved && reveal) enterApp();
  return saved;
}
