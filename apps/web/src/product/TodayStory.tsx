import { useEffect } from "react";
import { paintFeature } from "./renderer";

const periods = [
  [6, "sleep"],
  [11, "morning"],
  [14, "noon"],
  [17, "late-afternoon"],
  [19, "afternoon"],
  [23, "night"],
  [24, "sleep"],
] as const;

export function TodayStory({
  host,
  date,
  displayDate,
  dateLabel,
  title,
  summary,
  note,
}: {
  host: HTMLElement;
  date: string;
  displayDate: string;
  dateLabel: string;
  title: string;
  summary: string;
  note?: string | undefined;
}) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    function update() {
      clearTimeout(timer);
      const now = new Date();
      const nextPeriod = periods.find(([hour]) => now.getHours() < hour);
      if (!nextPeriod) return;
      const [hour, period] = nextPeriod;
      host.dataset.storyPeriod = period;
      if (document.hidden) return;
      const boundary = new Date(now);
      boundary.setHours(hour, 0, 0, 0);
      timer = setTimeout(
        update,
        Math.min(60_000, boundary.getTime() - now.getTime()),
      );
    }

    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    update();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [host]);

  useEffect(() => {
    host.style.removeProperty("--story-progress");
    const app = document.getElementById("app");
    const dates = document.getElementById("today-dates");
    const bar = document.querySelector<HTMLElement>(".app-bar");
    const family = document.getElementById("family-context");
    const sheet = document.querySelector<HTMLElement>(".daily-sheet");
    if (!app || !dates || !bar) return;

    let topEdge = 260;
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");
    const syncThemeColor = () => {
      if (!themeMeta) return;
      const screen = app.dataset.activeScreen;
      if (!screen || screen === "today") {
        const bg = getComputedStyle(host).backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
          themeMeta.content = bg;
          return;
        }
      }
      const theme = document.body.dataset.theme;
      const dark = theme === "dark" || (theme !== "light" && darkMedia.matches);
      themeMeta.content = dark ? "#151b20" : "#f4f3fa";
    };

    const measure = () => {
      syncThemeColor();
      const screen = app.dataset.activeScreen;
      if (screen && screen !== "today") {
        app.style.removeProperty("--today-bar-h");
        app.style.removeProperty("--today-top-h");
        document.body.style.removeProperty("--today-top-h");
        return;
      }
      const barH = bar.getBoundingClientRect().height;
      const storyRect = host.getBoundingClientRect();
      const storyH = storyRect.height;
      const copyBottom =
        host.querySelector(".story-copy")?.getBoundingClientRect().bottom ?? 0;
      app.style.setProperty("--today-bar-h", `${barH.toFixed(1)}px`);
      const targetTop = Math.min(
        Math.max(copyBottom + 6, storyH - 88),
        Math.max(copyBottom + 6, storyH - 16),
      );
      dates.style.top = `${Math.max(0, targetTop).toFixed(1)}px`;
      const datesH = dates.getBoundingClientRect().height;
      if (datesH > 0) {
        const bottom = targetTop + datesH;
        topEdge = bottom + 6;
        if (!app.hasAttribute("data-today-compact")) {
          const val = `${(bottom + 10).toFixed(1)}px`;
          app.style.setProperty("--today-top-h", val);
          document.body.style.setProperty("--today-top-h", val);
        }
      }
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reset = (el: HTMLElement) => {
      el.style.removeProperty("transform");
      el.style.removeProperty("opacity");
    };

    let raf = 0;
    const apply = () => {
      raf = 0;
      if (reduced || !sheet) return;
      const items = sheet.querySelectorAll<HTMLElement>(
        ":scope > section, :scope > .daily-col > section",
      );
      if (window.scrollY <= 4) {
        for (const el of items) reset(el);
        return;
      }
      for (const el of items) {
        if (el.hidden) continue;
        const rect = el.getBoundingClientRect();
        if (rect.height < 8) continue;
        const passed = topEdge - rect.top;
        if (passed <= 0) {
          reset(el);
          continue;
        }
        const ratio = Math.min(1, passed / Math.max(96, Math.min(rect.height, 180)));
        const scale = 1 - ratio * 0.048;
        const opacity = 1 - ratio * 0.62;
        el.style.transformOrigin = "center top";
        el.style.transform = `translate3d(0, ${(ratio * 6).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
      }
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(apply);
    };

    measure();
    apply();
    const ro = new ResizeObserver(() => {
      measure();
      onScroll();
    });
    ro.observe(bar);
    ro.observe(host);
    ro.observe(dates);
    if (family) ro.observe(family);
    const mo = new MutationObserver(syncThemeColor);
    mo.observe(host, { attributes: true, attributeFilter: ["data-story-period"] });
    mo.observe(app, { attributes: true, attributeFilter: ["data-active-screen"] });
    mo.observe(document.body, { attributes: true, attributeFilter: ["data-theme", "data-accent"] });
    darkMedia.addEventListener("change", syncThemeColor);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      darkMedia.removeEventListener("change", syncThemeColor);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      if (sheet) {
        const items = sheet.querySelectorAll<HTMLElement>(
          ":scope > section, :scope > .layout-contents > *",
        );
        for (const el of items) reset(el);
      }
    };
  }, [host]);

  return (
    <>
      <div className="story-copy">
        <time
          id="story-date"
          className="story-label"
          dateTime={date}
          aria-label={dateLabel}
        >
          {displayDate}
        </time>
        <h2 id="story-title">{title}</h2>
        <p id="story-summary">{summary}</p>
        {note && (
          <p id="story-streak" className="story-note">
            {note}
          </p>
        )}
      </div>
      <img
        className="story-art"
        src="/medication/assets/illustrations/care.svg"
        width={560}
        height={350}
        alt=""
      />
    </>
  );
}

export function renderStory(
  host: HTMLElement,
  date: string,
  displayDate: string,
  dateLabel: string,
  title: string,
  summary: string,
  note?: string | null,
) {
  paintFeature(
    host,
    <TodayStory
      host={host}
      date={date}
      displayDate={displayDate}
      dateLabel={dateLabel}
      title={title}
      summary={summary}
      note={note ?? undefined}
    />,
  );
}
