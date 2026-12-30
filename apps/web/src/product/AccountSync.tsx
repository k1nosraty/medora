import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "../../product-assets/public/medication/shared/i18n/locale.js";
import { localZone } from "@medora/domain/browser/care-plan";
import type { createCareSync } from "../../product-assets/public/medication/features/sync/service.js";
import { TimeZoneChoices } from "./settings/TimeZoneChoices";
import { SyncConflictReview } from "./SyncConflicts";
import { confirmAction } from "./ConfirmDialog";

export type CareSync = ReturnType<typeof createCareSync>;

function CareZone({ sync }: { sync: CareSync }) {
  const device = localZone() ?? "UTC";
  const [initial, setInitial] = useState("");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [picker, setPicker] = useState(0);
  const generation = useRef(0);

  async function load(open: boolean) {
    const request = ++generation.current;
    if (!open) return;
    setInitial("");
    setStatus("");
    try {
      const zone = (await sync.getZone()) ?? device;
      if (request !== generation.current) return;
      setSelected(zone);
      setInitial(zone);
      setPicker(request);
    } catch {
      if (request === generation.current) setStatus("ui.sync-zone-unavailable");
    }
  }

  async function save() {
    const request = generation.current;
    setBusy(true);
    try {
      await sync.setZone(selected);
      if (request === generation.current) setStatus("ui.sync-zone-saved");
    } catch {
      if (request === generation.current) setStatus("ui.sync-zone-unavailable");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details
      id="account-care-zone-open"
      onToggle={(event) => void load(event.currentTarget.open)}
    >
      <summary id="account-care-zone-title">{t("ui.sync-care-zone")}</summary>
      <p className="quiet">{t("ui.sync-care-zone-description")}</p>
      <fieldset
        id="account-care-zone-picker"
        aria-labelledby="account-care-zone-title"
        disabled={!initial}
      >
        {initial && (
          <TimeZoneChoices
            key={picker}
            id="account-care-zone"
            initial={initial}
            device={device}
            value={selected}
            onChange={setSelected}
          />
        )}
      </fieldset>
      <button
        id="account-care-zone-save"
        type="button"
        className="secondary"
        disabled={!initial || busy}
        onClick={() => void save()}
      >
        {t("ui.save")}
      </button>
      <p
        id="account-care-zone-status"
        className={
          status === "ui.sync-zone-unavailable"
            ? "settings-message error"
            : "settings-message"
        }
        role={status === "ui.sync-zone-unavailable" ? "alert" : "status"}
      >
        {status && t(status)}
      </p>
    </details>
  );
}

export function AccountSync({
  sync,
  dialog,
  formatDay,
  hidden,
}: {
  sync: CareSync;
  dialog: HTMLDialogElement;
  formatDay(day: number): string;
  hidden: boolean;
}) {
  const view = useSyncExternalStore(sync.subscribe, sync.getSnapshot);
  const [revealVersion, setRevealVersion] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    status: string;
    syncedAt: number | undefined;
    enabled: boolean;
    tone: "ok" | "error";
  }>({
    status: view.status,
    syncedAt: view.syncedAt,
    enabled: view.enabled,
    tone: "ok",
  });
  if (
    feedback.status !== view.status ||
    feedback.syncedAt !== view.syncedAt ||
    feedback.enabled !== view.enabled
  ) {
    const tone: "ok" | "error" =
      !view.status || view.running
        ? "ok"
        : view.status.startsWith("ui.") || view.review
          ? "error"
          : (view.syncedAt !== feedback.syncedAt && view.enabled) ||
              (feedback.enabled && !view.enabled)
            ? "ok"
            : view.status === feedback.status
              ? feedback.tone
              : "error";
    setFeedback({
      status: view.status,
      syncedAt: view.syncedAt,
      enabled: view.enabled,
      tone,
    });
  }
  const feedbackTone = feedback.tone;
  const isError = Boolean(view.status) && feedbackTone === "error";
  const input = useRef<HTMLInputElement>(null);
  const revealed = revealVersion === view.recoveryVersion;
  useEffect(() => {
    const conceal = () => setRevealVersion(null);
    dialog.addEventListener("close", conceal);
    return () => dialog.removeEventListener("close", conceal);
  }, [dialog]);

  return (
    <section
      className="account-sync"
      aria-labelledby="account-sync-title"
      hidden={hidden}
    >
      <div className="account-sync-heading">
        <h3 id="account-sync-title">{t("ui.sync-records")}</h3>
        <span id="account-sync-badge" data-enabled={String(view.enabled)}>
          {t(view.enabled ? "ui.on" : "ui.on-this-device-only")}
        </span>
      </div>
      <p className="quiet">
        {t("ui.when-enabled-records-and-schedules-on-this-device-join-yo")}
      </p>
      <button
        id="account-sync-enable"
        type="button"
        className="block-action account-primary"
        disabled={view.running}
        onClick={() =>
          void sync.activate(() =>
            confirmAction(
              t("ui.add-this-devices-records-to-the-current-account"),
            ),
          )
        }
      >
        {t(view.enabled ? "ui.sync-now" : "ui.enable-record-sync")}
      </button>
      <button
        id="account-sync-disable"
        type="button"
        className="text-button"
        hidden={!view.enabled}
        disabled={view.running}
        onClick={() => void sync.pause()}
      >
        {t("ui.pause-sync-on-this-device")}
      </button>
      <p id="account-sync-last" className="quiet" hidden={!view.syncedAt}>
        {view.syncedAt
          ? t(
              "ui.last-synced-value",
              new Date(view.syncedAt).toLocaleString(
                document.documentElement.lang,
              ),
            )
          : ""}
      </p>
      <p
        id="account-sync-status"
        className={isError ? "quiet error" : "quiet"}
        role={isError ? "alert" : "status"}
      >
        {view.status && t(view.status)}
      </p>
      {view.review ? (
        <SyncConflictReview
          key={view.review.conflict.path.join(":")}
          conflict={view.review.conflict}
          snapshot={view.review.snapshot}
          formatDay={formatDay}
          choose={sync.chooseConflict}
        />
      ) : (
        <section id="account-sync-review" hidden />
      )}
      <details className="account-sync-advanced">
        <summary>{t("ui.sync-advanced-optional")}</summary>
        <p className="quiet">{t("ui.sync-privacy-summary")}</p>
        <details>
          <summary>{t("ui.sync-recovery-key")}</summary>
          <p className="quiet">{t("ui.sync-recovery-description")}</p>
          <label>
            {t("ui.sync-recovery-key")}
            <input
              key={view.recoveryVersion}
              ref={input}
              id="account-care-key"
              type={revealed ? "text" : "password"}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              maxLength={64}
            />
          </label>
          <button
            type="button"
            id="account-care-key-reveal"
            className="text-button"
            aria-controls="account-care-key"
            onClick={() =>
              setRevealVersion(revealed ? null : view.recoveryVersion)
            }
          >
            {t(revealed ? "ui.sync-hide-key" : "ui.sync-show-key")}
          </button>
          <button
            type="button"
            id="account-care-key-generate"
            className="secondary"
            onClick={() => {
              if (!input.current) return;
              input.current.value = sync.generateKey();
              setRevealVersion(view.recoveryVersion);
              input.current.select();
            }}
          >
            {t("ui.sync-generate-key")}
          </button>
          <button
            type="button"
            id="account-care-key-unlock"
            className="secondary"
            disabled={view.rotating}
            onClick={() => void sync.unlockKey(input.current?.value ?? "")}
          >
            {t("ui.sync-unlock-key")}
          </button>
          <button
            type="button"
            id="account-care-key-rotate"
            className="secondary"
            disabled={view.rotating}
            onClick={() =>
              void sync.rotateKey(input.current?.value ?? "", () =>
                confirmAction(t("ui.sync-rotate-confirm"), { danger: true }),
              )
            }
          >
            {t("ui.sync-rotate-key")}
          </button>
          <p
            id="account-care-key-status"
            className="settings-message"
            role="status"
          >
            {view.recoveryStatus && t(view.recoveryStatus)}
          </p>
        </details>
        <CareZone sync={sync} />
      </details>
    </section>
  );
}
