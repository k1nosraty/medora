import { useLayoutEffect, useRef, type ReactNode } from "react";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";
import { Icon } from "../PlanCard";

export const familyErrors: Record<string, string> = {
  sign_in: "برای همکاری خانوادگی وارد حساب شوید.",
  offline: "برای دیدن سوابق خانواده به اینترنت وصل شوید.",
  expired: "این دعوت دیگر معتبر نیست.",
  forbidden: "این دسترسی فعال نیست.",
  missing: "این مورد دیگر در دسترس نیست.",
  already_recorded: "این نوبت قبلاً ثبت شده است.",
  conflict: "برای این ایمیل قبلاً دعوت فرستاده شده است.",
  care_too_large: "حجم سوابق از ظرفیت همگام‌سازی بیشتر است.",
  sync_required: "صاحب برنامه باید اول همگام‌سازی حساب را فعال کند.",
  limit: "سقف گروه یا دعوت‌ها پر شده است.",
  invalid: "اطلاعات واردشده را بررسی کنید.",
};
export const familyUnavailable =
  "ارتباط با خانواده برقرار نشد. دوباره تلاش کنید.";
export const familySaveFailure = "ذخیره انجام نشد. دوباره تلاش کنید.";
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
