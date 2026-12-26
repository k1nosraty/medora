import { useLayoutEffect, useRef, type ReactNode } from "react";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { Icon } from "../PlanCard";

export const familyErrors: Record<string, string> = {
  sign_in: "ui.sign-in-to-use-family-sharing",
  offline: "ui.connect-to-see-family-records",
  expired: "ui.this-invitation-is-no-longer-valid",
  forbidden: "ui.you-no-longer-have-access",
  missing: "ui.this-item-is-no-longer-available",
  already_recorded: "ui.this-entry-has-already-been-recorded",
  conflict: "ui.this-email-has-already-been-invited",
  care_too_large: "ui.the-records-exceed-the-sync-storage-limit",
  sync_required: "ui.the-schedule-owner-must-enable-account-sync-firs",
  limit: "ui.the-group-or-invitation-limit-has-been-reached",
  invalid: "ui.check-the-information-you-entered",
};
export const familyUnavailable =
  "ui.could-not-connect-to-family-sharing-try-again";
export const familySaveFailure = "ui.could-not-save-try-again";
export const inviteHash = /^#family-invite=([a-f0-9-]{36})$/;
export const groupPreference = "medora-family-active-group";
export const familyReason = (value: unknown) =>
  value instanceof Error ? value.message : "unavailable";

export type FamilyPage = {
  title: string;
  content?: ReactNode;
  parent?: (() => void) | undefined;
};
export type FamilyFeedback = { message: string; error: boolean };

export function FamilySheet({
  dialog,
  screen,
  generation,
  feedback,
}: {
  dialog: HTMLDialogElement;
  screen: FamilyPage;
  generation: number;
  feedback: FamilyFeedback;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (dialog.open) heading.current?.focus({ preventScroll: true });
  }, [dialog, generation]);
  return (
    <>
      <div className="sheet-header">
        {!screen.parent && (
          <svg id="family-mark" aria-hidden="true">
            <use href="#i-mark" />
          </svg>
        )}
        <button
          id="family-back"
          className="icon-button"
          type="button"
          aria-label={t("ui.back")}
          hidden={!screen.parent}
          onClick={screen.parent}
        >
          <Icon name="back" />
        </button>
        <h2 id="family-title" tabIndex={-1} ref={heading}>
          {t(screen.title)}
        </h2>
        <button
          className="icon-button"
          type="button"
          data-close="family-dialog"
          aria-label={t("ui.close")}
          onClick={() => dialog.close()}
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="sheet-body family-body">
        <p
          id="family-status"
          role="status"
          data-state={feedback.error ? "error" : undefined}
          hidden={!feedback.message}
        >
          {feedback.message}
        </p>
        <div id="family-content" className="family-content" key={generation}>
          {screen.content}
        </div>
      </div>
    </>
  );
}
