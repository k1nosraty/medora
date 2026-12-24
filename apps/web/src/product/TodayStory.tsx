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
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      host.style.setProperty("--story-progress", "0");
      return;
    }
    let raf = 0;
    const apply = () => {
      raf = 0;
      const p = Math.max(0, Math.min(1, window.scrollY / 190));
      host.style.setProperty("--story-progress", p.toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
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
