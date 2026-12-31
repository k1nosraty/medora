import { useEffect, useRef, useState } from "react";
import { t } from "../../product-assets/public/medication/shared/i18n/locale.js";
import {
  enableReminders,
  reminderView,
} from "../../product-assets/public/medication/features/reminders/service.js";
import { paintFeature } from "./renderer";
import { IosShareIcon } from "./TodayShortcuts";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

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
  const [slide, setSlide] = useState(0);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  function goToSlide(index: number) {
    const track = trackRef.current;
    if (!track) return;
    const clamped = Math.max(0, Math.min(1, index));
    const width = track.clientWidth;
    const offset = persian ? -clamped * width : clamped * width;
    track.scrollTo({ left: offset, behavior: "smooth" });
    setSlide(clamped);
  }

  function handleScroll() {
    const track = trackRef.current;
    if (!track || !track.clientWidth) return;
    const index = Math.round(Math.abs(track.scrollLeft) / track.clientWidth);
    if (index !== slide) setSlide(Math.max(0, Math.min(1, index)));
  }

  async function triggerInstall() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } catch {
      // Ignore cancelled install prompt.
    } finally {
      setInstallPrompt(null);
    }
  }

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
        <div className="welcome-step-body">
          {stage === "install" ? (
            <>
              <div className="welcome-badge-icon" aria-hidden="true">
                <IosShareIcon />
              </div>
              <h1 className="welcome-step-title">{t("ui.ios-install-title")}</h1>
              <p>{t("ui.ios-install-body")}</p>
              <ol className="welcome-install-steps">
                <li>
                  <span className="welcome-step-num" aria-hidden="true">1</span>
                  <span>{t("ui.welcome-ios-step-1")}</span>
                </li>
                <li>
                  <span className="welcome-step-num" aria-hidden="true">2</span>
                  <span>{t("ui.welcome-ios-step-2")}</span>
                </li>
                <li>
                  <span className="welcome-step-num" aria-hidden="true">3</span>
                  <span>{t("ui.welcome-ios-step-3")}</span>
                </li>
              </ol>
            </>
          ) : (
            <>
              <div className="welcome-badge-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
              </div>
              <h1 className="welcome-step-title">{t("ui.allow-notifications")}</h1>
              <p>
                {t(
                  "ui.enable-notifications-to-get-medicine-water-appointment-an",
                )}
              </p>
              <p className="welcome-step-hint">{t("ui.welcome-reminders-hint")}</p>
            </>
          )}
        </div>
        <div className="welcome-step-actions">
          {stage === "install" ? (
            <button
              type="button"
              id="welcome-reminders-continue"
              className="block-action"
              onClick={() => enterApp()}
            >
              {t("ui.continue")}
            </button>
          ) : (
            <>
              {installPrompt && (
                <button
                  type="button"
                  className="welcome-install-btn"
                  onClick={() => void triggerInstall()}
                >
                  {t("ui.welcome-install-app")}
                </button>
              )}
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
      </div>
    );
  const overviewCards = [
    ["bottle.webp", "ui.report-track-medicine"],
    ["water.webp", "ui.report-track-water"],
    ["visit-main.webp", "ui.visits"],
    ["routine-main.webp", "ui.report-track-routine"],
    ["cycle.webp", "ui.report-track-cycle"],
    ["health-main.webp", "ui.report-track-health"],
  ] as const;
  return (
    <>
      <svg className="intro-landscape" aria-hidden="true">
        <use href="#i-landscape" />
      </svg>
      <div className="intro-content welcome-carousel-shell">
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

        <div
          ref={trackRef}
          className="welcome-track"
          onScroll={handleScroll}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              goToSlide(persian ? slide + 1 : slide - 1);
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              goToSlide(persian ? slide - 1 : slide + 1);
            }
          }}
        >
          <section className="welcome-slide" aria-label={t("ui.welcome-slide-1-title")}>
            <div className="welcome-hero-stage" aria-hidden="true">
              <img
                className="welcome-art"
                src="/medication/assets/illustrations/care.svg"
                alt=""
                width="560"
                height="350"
              />
            </div>
            <h1>{text.title}</h1>
            <h2 className="welcome-slide-title">{t("ui.welcome-slide-1-title")}</h2>
            <p>{t("ui.welcome-slide-1-body")}</p>
          </section>

          <section className="welcome-slide" aria-label={t("ui.welcome-slide-2-title")}>
            <div className="welcome-bento-preview" aria-hidden="true">
              {overviewCards.map(([file, labelKey]) => (
                <div key={file} className="welcome-mini-card">
                  <img
                    src={`/design/optical-glass/${file}`}
                    alt=""
                    width="64"
                    height="64"
                    loading="eager"
                    decoding="async"
                  />
                  <span>{t(labelKey)}</span>
                </div>
              ))}
            </div>
            <h2 className="welcome-slide-title">{t("ui.welcome-slide-2-title")}</h2>
            <p>{t("ui.welcome-slide-2-body")}</p>
          </section>
        </div>

        <div className="welcome-footer">
          <div
            className="welcome-dots"
            role="tablist"
            aria-label={t("ui.welcome-slide-dots")}
          >
            {[0, 1].map((idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                className={`welcome-dot${slide === idx ? " is-active" : ""}`}
                aria-selected={slide === idx}
                aria-label={`${idx + 1} / 2`}
                onClick={() => goToSlide(idx)}
              />
            ))}
          </div>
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
          <p className="quiet welcome-privacy">{text.privacy}</p>
        </div>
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
