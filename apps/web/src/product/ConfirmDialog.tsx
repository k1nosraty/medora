import { t } from "../../product-assets/public/medication/shared/i18n/locale.js";
import { paintFeature } from "./renderer";

interface ConfirmOptions {
  title?: string | undefined;
  confirmLabel?: string | undefined;
  cancelLabel?: string | undefined;
  danger?: boolean | undefined;
}

let active: ((confirmed: boolean) => void) | null = null;
let revision = 0;

function ensureDialog() {
  let dialog = document.getElementById(
    "confirm-dialog",
  ) as HTMLDialogElement | null;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "confirm-dialog";
    dialog.className = "sheet shared-panel";
    dialog.setAttribute("aria-labelledby", "confirm-title");
    dialog.setAttribute("aria-describedby", "confirm-message");
    dialog.addEventListener("close", () => {
      const resolve = active;
      active = null;
      resolve?.(dialog!.returnValue === "confirm");
    });
    document.body.appendChild(dialog);
  }
  return dialog;
}

export function confirmAction(
  message: string,
  {
    title = t("ui.confirm"),
    confirmLabel = t("ui.confirm"),
    cancelLabel = t("ui.cancel"),
    danger = false,
  }: ConfirmOptions = {},
): Promise<boolean> {
  if (active) return Promise.resolve(false);
  const dialog = ensureDialog();
  dialog.returnValue = "";
  return new Promise<boolean>((resolve) => {
    active = resolve;
    paintFeature(
      dialog,
      <form
        key={++revision}
        id="confirm-form"
        method="dialog"
        onSubmit={() => {
          dialog.close("confirm");
        }}
      >
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-message">{message}</p>
        <div className="panel-action-bar">
          <button
            type="button"
            className="secondary"
            id="confirm-cancel"
            onClick={() => dialog.close("cancel")}
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            className={danger ? "danger-button" : "block-action"}
            id="confirm-accept"
          >
            {confirmLabel}
          </button>
        </div>
      </form>,
    );
    dialog.showModal();
  });
}
