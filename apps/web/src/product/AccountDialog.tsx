import type { FormEvent } from "react";
import { showFeedback } from "../../product-assets/public/medication/shared/ui/controls.js";
import {
  language,
  t,
} from "../../product-assets/public/medication/shared/i18n/locale.js";
import { fitDialogToViewport } from "../../product-assets/public/medication/shared/ui/dom.js";
import { accountTransport } from "./accountTransport";
import {
  AccountCredentials,
  type AccountScreen,
  type CredentialAction,
  type CredentialForm,
} from "./AccountCredentials";
import { AccountSync, type CareSync } from "./AccountSync";
import { paintFeature } from "./renderer";

const errors: Record<string, string> = {
  reset_retry: "ui.password-reset-retry",
  email: "ui.check-your-email-address",
  rate_limit: "ui.too-many-requests-try-again-later",
  invalid_code:
    "ui.this-code-is-invalid-or-has-expired-check-it-or",
  delivery: "ui.could-not-send-the-email-try-again-later",
  unavailable: "ui.sign-in-is-temporarily-unavailable",
  credentials: "ui.the-username-or-password-is-incorrect",
  username: "ui.use-3-32-letters-numbers-or-underscores-for-your",
  password: "ui.use-at-least-15-characters-for-your-password",
  username_taken: "ui.this-username-is-taken-try-another-one",
  already_registered:
    "ui.this-email-already-has-a-username-sign-in-to-con",
  setup_expired: "ui.account-setup-expired-verify-your-email-again",
};
const screens: Record<
  AccountScreen,
  [string | null, string, string, string | undefined]
> = {
  login: [
    "password-login",
    "ui.medora-account",
    "ui.enter-your-username-and-password-to-sign-in",
    "login-username",
  ],
  email: [
    "email-start",
    "ui.create-a-medora-account",
    "ui.step-1-of-3-email-address",
    "account-email",
  ],
  code: [
    "email-verify",
    "ui.verify-email",
    "ui.step-2-of-3-verification-code",
    "account-code",
  ],
  setup: [
    "password-register",
    "ui.username-and-password",
    "ui.step-3-of-3-sign-in-details",
    "register-username",
  ],
  resetEmail: [
    "reset-email-form",
    "ui.reset-password",
    "ui.enter-the-email-you-used-to-sign-up",
    "reset-email",
  ],
  resetCode: [
    "reset-password-form",
    "ui.choose-a-new-password",
    "ui.enter-your-email-code-and-new-password",
    "reset-code",
  ],
  session: [
    "account-session",
    "ui.medora-account",
    "ui.you-re-signed-in-to-medora",
    undefined,
  ],
  loading: [null, "ui.medora-account", "", undefined],
};

interface AccountSession {
  email?: string;
  username?: string;
  admin?: boolean;
  available?: boolean;
  registrationAvailable?: boolean;
  error?: string;
  challenge?: string;
  grant?: string;
}
interface Options {
  sync: CareSync;
  formatDay(day: number): string;
  onSignIn(data: AccountSession): void;
  onSignOut(): void;
  onShortcut(panel: string): void;
}
type Route =
  | "session"
  | "register-code"
  | "confirm-email"
  | "register"
  | "login"
  | "logout"
  | "reset-code"
  | "reset-password";

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id)! as T;
const field = (id: string) => get<HTMLInputElement>(id);
const codeFrom = (id: string) =>
  field(id).value.replace(/[۰-۹٠-٩]/g, (digit) =>
    String(digit.charCodeAt(0) & 15),
  );

export function installAccount({
  sync,
  formatDay,
  onSignIn,
  onSignOut,
  onShortcut,
}: Options) {
  const dialog = get<HTMLDialogElement>("account-dialog");
  const fit = fitDialogToViewport(dialog);
  const host = get("account-react");
  let screen: AccountScreen = "loading";
  let email = "";
  let challenge = "";
  let grant = "";
  let resetAddress = "";
  let resetChallenge = "";
  let resetSentAt = 0;
  let account: AccountSession | undefined;
  let registrationAvailable = false;
  let busy = false;
  let passwordReset = 0;

  function renderCredentials() {
    paintFeature(
      host,
      <>
        <AccountCredentials
          screen={screen}
          recipient={email}
          registrationAvailable={registrationAvailable}
          busy={busy}
          navigate={(next) => {
            status();
            view(next);
          }}
          submit={(event, form) => void submit(event, form)}
          action={(name) => void act(name)}
          passwordReset={passwordReset}
        />
        <div
          id="account-session"
          className="account-session"
          hidden={screen !== "session"}
        >
          <div className="account-identity">
            <span
              className="account-avatar"
              id="account-avatar"
              aria-hidden="true"
            >
              {(account?.username || account?.email || "")
                .slice(0, 1)
                .toUpperCase()}
            </span>
            <div>
              <strong
                id="account-username"
                dir="auto"
                hidden={!account?.username}
              >
                {account?.username}
              </strong>
              <bdi id="account-address">{account?.email}</bdi>
            </div>
          </div>
          <AccountSync
            sync={sync}
            dialog={dialog}
            formatDay={formatDay}
            hidden={!account?.username}
          />
          <div className="account-shortcuts">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              data-account-shortcut="notification-settings"
              onClick={() => shortcut("notification-settings")}
            >
              <svg aria-hidden="true">
                <use href="#i-bell" />
              </svg>
              {t("ui.notifications")}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              data-account-shortcut="backup-settings"
              onClick={() => shortcut("backup-settings")}
            >
              <svg aria-hidden="true">
                <use href="#i-lock" />
              </svg>
              {t("ui.backups")}
            </button>
          </div>
          <button
            type="button"
            className="block-action account-primary"
            id="legacy-setup"
            hidden={!account || Boolean(account.username)}
            disabled={busy}
            onClick={() => {
              status();
              view("setup");
            }}
          >
            {t("ui.set-username-and-password")}
          </button>
          <div className="buttons">
            <a id="open-admin" href="/admin/" hidden={!account?.admin}>
              {t("ui.admin-panel")}
            </a>
            <button
              type="button"
              id="email-logout"
              className="secondary"
              disabled={busy}
              onClick={() => void signOut()}
            >
              {t("ui.sign-out")}
            </button>
          </div>
        </div>
      </>,
    );
  }

  function shortcut(panel: string) {
    dialog.close();
    onShortcut(panel);
  }

  async function signOut() {
    if (!(await request("logout", {}))) return;
    account = undefined;
    view("login");
    status("ui.you-re-signed-out");
    onSignOut();
  }

  function view(next: AccountScreen, focus = true) {
    screen = next;
    renderCredentials();
    const [, title, intro, focusField] = screens[next];
    get("account-title").textContent = t(title);
    get("account-intro").textContent = t(
      next === "setup" && account
        ? "ui.set-a-username-and-password-for-your-next-sign-i"
        : intro,
    );
    get("account-intro").hidden = !intro;
    get("account-dismiss").textContent = t(
      account ? "ui.back-to-medora" : "ui.continue-as-guest",
    );
    get("account-local-note").hidden =
      Boolean(account) ||
      ["code", "setup", "resetEmail", "resetCode"].includes(next);
    if (dialog.open && focus)
      get(focusField ?? "account-dismiss").focus({ preventScroll: true });
  }

  function status(message = "", error = false) {
    showFeedback(get("account-status"), t(message), error ? "error" : "");
  }

  async function request(route: Route, body?: Record<string, string>) {
    if (busy) return null;
    busy = true;
    renderCredentials();
    status("ui.connecting");
    try {
      const response = await accountTransport(
        "/api/auth/" + route,
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {},
      );
      const data: AccountSession = await response.json();
      if (!response.ok) {
        const message =
          data.error === "unavailable" &&
          (route === "register-code" || route === "reset-code")
            ? "ui.verification-codes-are-temporarily-unavailable"
            : data.error && errors[data.error];
        status(message || "ui.could-not-connect-try-again", true);
        if (data.error === "setup_expired" && !account) {
          grant = challenge = "";
          view("email");
        }
        if (data.error === "already_registered") {
          grant = challenge = "";
          clearPasswords();
          account = undefined;
          view("login");
        }
        return null;
      }
      status();
      return data;
    } catch {
      status("ui.could-not-connect-check-your-internet-connection", true);
      return null;
    } finally {
      busy = false;
      renderCredentials();
    }
  }

  function signedIn(data: AccountSession) {
    account = data;
    onSignIn(data);
    email = challenge = grant = "";
    field("login-username").value = data.username ?? "";
    field("account-email").value =
      field("account-code").value =
      field("register-username").value =
        "";
    view("session");
  }

  async function open() {
    if (busy || dialog.open) return;
    const previous = screen;
    view("loading", false);
    dialog.showModal();
    fit();
    const data = await request("session");
    registrationAvailable = Boolean(data?.registrationAvailable);
    if (data?.email) signedIn(data);
    else if (data?.available) {
      account = undefined;
      const pending = grant ? "setup" : challenge ? "code" : null;
      const reset =
        previous === "resetCode" && resetChallenge
          ? "resetCode"
          : previous === "resetEmail"
            ? "resetEmail"
            : null;
      view(
        reset ??
          pending ??
          (registrationAvailable && previous === "email" ? "email" : "login"),
        false,
      );
    } else {
      account = undefined;
      view("login", false);
      if (data) status(errors.unavailable, true);
    }
  }

  async function sendCode(address: string) {
    const data = await request("register-code", { email: address, language });
    if (!data?.challenge) return;
    email = address;
    challenge = data.challenge;
    field("account-code").value = "";
    view("code");
  }

  async function sendResetCode(address: string) {
    if (address === resetAddress && Date.now() - resetSentAt < 60_000) {
      view("resetCode");
      status("ui.wait-one-minute-before-requesting-another-code", true);
      return;
    }
    const data = await request("reset-code", { email: address, language });
    if (!data?.challenge) return;
    resetAddress = address;
    resetChallenge = data.challenge;
    resetSentAt = Date.now();
    field("reset-code").value = "";
    view("resetCode");
  }

  function clearPasswords() {
    passwordReset++;
    renderCredentials();
  }

  function act(name: CredentialAction) {
    if (busy) return;
    if (name === "email-resend") return sendCode(email);
    if (name === "reset-resend") return sendResetCode(resetAddress);
    status();
    if (name === "email-change") {
      challenge = "";
      return view("email");
    }
    clearPasswords();
    if (name === "forgot-password" || name === "reset-change-email")
      return view("resetEmail");
    if (name === "setup-back") {
      grant = "";
      return view(account ? "session" : "login");
    }
    field("reset-code").value = "";
    view("login");
  }

  async function submit(
    event: FormEvent<HTMLFormElement>,
    form: CredentialForm,
  ) {
    event.preventDefault();
    if (busy || screen !== form) return;
    switch (form) {
      case "email":
        return sendCode(field("account-email").value.trim());
      case "resetEmail":
        return sendResetCode(field("reset-email").value.trim().toLowerCase());
      case "code": {
        const data = await request("confirm-email", {
          email,
          challenge,
          code: codeFrom("account-code"),
        });
        if (!data?.grant) return;
        grant = data.grant;
        challenge = field("account-code").value = "";
        view("setup");
        return;
      }
      case "resetCode": {
        const data = await request("reset-password", {
          email: resetAddress,
          challenge: resetChallenge,
          code: codeFrom("reset-code"),
          password: field("reset-password").value,
        });
        if (!data) return;
        clearPasswords();
        resetAddress =
          resetChallenge =
          field("reset-code").value =
          field("reset-email").value =
            "";
        resetSentAt = 0;
        view("login");
        status("ui.password-saved-sign-in-with-your-username-and-ne");
        return;
      }
      case "login": {
        const data = await request("login", {
          username: field("login-username").value,
          password: field("login-password").value,
        });
        clearPasswords();
        if (!data) return;
        const destination = new URLSearchParams(location.search).get("return");
        if (data.admin && destination === "preview")
          location.assign("/admin/preview/");
        else if (destination === "admin") location.assign("/admin/");
        else signedIn(data);
        return;
      }
      case "setup": {
        const data = await request("register", {
          ...(grant ? { email, grant } : {}),
          username: field("register-username").value,
          password: field("register-password").value,
        });
        if (data) {
          clearPasswords();
          signedIn(data);
        }
      }
    }
  }

  renderCredentials();
  dialog.addEventListener("close", clearPasswords);
  return open;
}
