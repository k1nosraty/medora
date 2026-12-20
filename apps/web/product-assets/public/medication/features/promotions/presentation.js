import { t } from "../../shared/i18n/locale.js";
import { renderCreative, safePromotionUrl } from "./creative.js";

export function presentPromotion(dialog, promotion, onClick) {
  const find = selector => dialog.querySelector(selector);
  find("[data-promotion-title]").textContent = promotion.title;
  find("[data-promotion-description]").textContent = promotion.description;
  const link = find("[data-promotion-link]");
  const safeLink = safePromotionUrl(promotion.url);
  link.hidden = !safeLink;
  if (safeLink) link.href = safeLink;
  else link.removeAttribute("href");
  link.textContent = promotion.linkLabel || t("ui.view-details");
  const creative = find("[data-promotion-creative]");
  renderCreative(creative, promotion);
  if (onClick) {
    link.addEventListener("click", onClick, { once: true });
    creative.querySelector("a")?.addEventListener("click", onClick, { once: true });
  }
  dialog.addEventListener("close", () => {
    if (!dialog.open) creative.replaceChildren();
  }, { once: true });
  dialog.showModal();
}
