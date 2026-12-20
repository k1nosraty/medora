/**
 * Validates a promotion click-through or media URL.
 * @param {unknown} value
 * @param {{ allowSameOriginMedia?: boolean }} [options]
 * @returns {string | null}
 */
export function safePromotionUrl(value, { allowSameOriginMedia = false } = {}) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    if (allowSameOriginMedia && value.startsWith("/")) {
      const base = typeof location !== "undefined" ? location.origin : "https://medora.invalid";
      const parsed = new URL(value, base);
      if (parsed.origin === base && /^\/api\/(?:v2\/)?(?:admin\/)?promotion\/media\//.test(parsed.pathname) && !parsed.username && !parsed.password) {
        return parsed.pathname + parsed.search;
      }
      return null;
    }
    const parsed = new URL(value);
    if (parsed.protocol === "https:" && !parsed.username && !parsed.password) {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

export function renderCreative(container, { mediaType, mediaUrl, url, title }, onError) {
  container.replaceChildren();
  const safeMedia = safePromotionUrl(mediaUrl, { allowSameOriginMedia: true });
  if (!safeMedia || !["image", "video"].includes(mediaType)) return;
  const media = document.createElement(mediaType === "video" ? "video" : "img");
  media.src = safeMedia;
  media.referrerPolicy = "no-referrer";
  media.addEventListener("error", () => {
    if (!container.contains(media)) return;
    container.replaceChildren();
    onError?.();
  });
  if (mediaType === "video") {
    media.controls = true;
    media.playsInline = true;
    media.preload = "none";
    media.setAttribute("aria-label", title);
    container.append(media);
    return;
  }
  media.alt = title;
  const safeLink = safePromotionUrl(url);
  if (!safeLink) {
    container.append(media);
    return;
  }
  const link = document.createElement("a");
  link.href = safeLink;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.append(media);
  container.append(link);
}
