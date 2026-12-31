const screens = new Set([
  "today",
  "medications",
  "appointments",
  "routines",
  "insights",
  "water",
  "cycle",
  "sleep",
  "health",
] as const);

export type Screen = typeof screens extends Set<infer Value> ? Value : never;
export type Mode = "push" | "replace" | "pop";

export function isScreen(value: unknown): value is Screen {
  return typeof value === "string" && screens.has(value as Screen);
}

export function routeFromLocation(): Screen {
  const view = new URL(location.href).searchParams.get("view");
  return isScreen(view) ? view : "today";
}

interface RouteOptions {
  root: HTMLElement;
  titles: Record<Screen, string>;
  canOpen: (destination: Screen) => boolean;
  activate: (destination: Screen, previous: Screen, mode: Mode) => void;
  openSettings: (notifications: boolean) => void;
}

export function installRoutes({
  root,
  titles,
  canOpen,
  activate,
  openSettings,
}: RouteOptions) {
  const panels = root.querySelectorAll<HTMLElement>("[data-screen]");
  const dock = root.ownerDocument.getElementById("app-dock")!;
  const dockPill = dock.querySelector<HTMLElement>(".dock-pill");
  const dockLens = dock.querySelector<HTMLElement>(".dock-lens");
  const dockTabs = Array.from(
    dock.querySelectorAll<HTMLElement>(".dock-pill [data-destination]"),
  );
  const heading = root.querySelector<HTMLElement>("#screen-title")!;

  function positionLens(target?: HTMLElement | null, scale = 1) {
    if (!dockLens || !dockPill) return;
    const active =
      target ??
      dockTabs.find((item) => item.hasAttribute("aria-current")) ??
      dockTabs[0];
    if (!active) return;
    dockLens.style.width = `${active.offsetWidth}px`;
    dockLens.style.transform = `translate3d(${active.offsetLeft}px, 0, 0) scale(${scale})`;
  }

  if (dockPill && dockLens && dockTabs.length > 0) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let lensW = 0;
    let maxLeft = 0;
    let currentLeft = 0;

    const endDrag = (commit: boolean) => {
      if (!dragging) return;
      dragging = false;
      delete dockPill.dataset.dragging;
      if (commit && moved) {
        const center = currentLeft + lensW / 2;
        let nearest = dockTabs[0]!;
        let best = Infinity;
        for (const tab of dockTabs) {
          const dist = Math.abs(tab.offsetLeft + tab.offsetWidth / 2 - center);
          if (dist < best) {
            best = dist;
            nearest = tab;
          }
        }
        const dest = nearest.dataset.destination;
        if (dest && dest !== current) show(dest);
        else positionLens(nearest, 1);
      } else {
        positionLens(null, 1);
      }
    };

    let pointerId = -1;
    dockPill.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      dragging = true;
      moved = false;
      pointerId = event.pointerId;
      startX = event.clientX;
      const active =
        dockTabs.find((item) => item.hasAttribute("aria-current")) ??
        dockTabs[0]!;
      lensW = active.offsetWidth;
      maxLeft = Math.max(0, dockPill.clientWidth - lensW - 4);
      currentLeft = active.offsetLeft;
    });

    dockPill.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      const dx = event.clientX - startX;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) {
        moved = true;
        dockPill.dataset.dragging = "";
        dockPill.setPointerCapture(pointerId);
      }
      const rect = dockPill.getBoundingClientRect();
      currentLeft = Math.max(4, Math.min(maxLeft, event.clientX - rect.left - lensW / 2));
      dockLens.style.width = `${lensW}px`;
      dockLens.style.transform = `translate3d(${currentLeft}px, 0, 0) scale(1.07)`;
    });

    dockPill.addEventListener("pointerup", () => endDrag(true));
    dockPill.addEventListener("pointercancel", () => endDrag(false));
    const dockObserver = new MutationObserver(() =>
      requestAnimationFrame(() => positionLens(null, 1)),
    );
    dockObserver.observe(dockPill, {
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"],
    });
    window.addEventListener("resize", () => positionLens(null, 1), { passive: true });
    requestAnimationFrame(() => positionLens(null, 1));
  }
  const back = root.ownerDocument.querySelector<HTMLElement>("#screen-back")!;
  const home = root.ownerDocument.querySelector<HTMLElement>("#screen-home");
  const printReport = root.ownerDocument.querySelector<HTMLButtonElement>("#report-doctor-print");
  if (printReport) {
    printReport.addEventListener("click", () => {
      const body = root.ownerDocument.body;
      body.dataset.doctorPrint = "true";
      const cleanup = () => {
        delete body.dataset.doctorPrint;
        window.removeEventListener("afterprint", cleanup);
      };
      window.addEventListener("afterprint", cleanup);
      window.print();
      window.setTimeout(cleanup, 1500);
    });
  }
  const brandTitle = root.ownerDocument.title;
  let current: Screen = "today";

  function show(
    destination: string | undefined,
    notifications = false,
    { mode = "push", focus = true }: { mode?: Mode; focus?: boolean } = {},
  ) {
    if (destination === "settings") {
      openSettings(notifications);
      return;
    }
    if (!isScreen(destination) || !canOpen(destination)) return;
    const previous = current;
    if (mode === "replace" || (mode === "push" && destination !== previous)) {
      const url = new URL(location.href);
      if (destination === "today") url.searchParams.delete("view");
      else url.searchParams.set("view", destination);
      if (mode === "push") {
        // Notification parameters apply to the incoming entry only.
        url.searchParams.delete("day");
        url.searchParams.delete("routine");
        url.searchParams.delete("log");
        history.pushState({ medoraRoute: true, medoraBack: previous }, "", url);
      } else {
        history.replaceState({ ...history.state, medoraRoute: true }, "", url);
      }
    }
    current = destination;
    if (
      (previous === "today" && destination === "insights") ||
      (previous === "insights" && destination === "today")
    ) {
      root.dataset.slideDir =
        destination === "insights" ? "to-insights" : "to-today";
      window.setTimeout(() => {
        if (root.dataset.activeScreen === destination)
          delete root.dataset.slideDir;
      }, 300);
    } else {
      delete root.dataset.slideDir;
    }
    root.dataset.activeScreen = current;
    for (const panel of panels) panel.hidden = panel.dataset.screen !== current;
    for (const item of dock.querySelectorAll<HTMLElement>(
      "[data-destination]",
    )) {
      if (item.dataset.destination === current) {
        item.setAttribute("aria-current", "page");
      } else if (
        item.dataset.destination === "today" &&
        current !== "insights"
      ) {
        item.setAttribute("aria-current", "location");
      } else {
        item.removeAttribute("aria-current");
      }
    }
    heading.textContent = titles[current];
    positionLens(null, 1);
    root.ownerDocument.title = `${titles[current]} · ${brandTitle}`;
    back.hidden = current === "today" || current === "insights";
    if (home) home.hidden = current === "today" || current === "insights";
    if (printReport) printReport.hidden = current !== "insights";
    activate(current, previous, mode);
    if (focus) {
      window.scrollTo(0, 0);
      heading.focus({ preventScroll: true });
    }
    return true;
  }

  root.ownerDocument.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest<HTMLElement>("[data-destination]");
    if (control && !("disabled" in control && control.disabled)) {
      show(
        control.dataset.destination,
        control.hasAttribute("data-open-notifications"),
      );
    }
  });
  back.addEventListener("click", () => {
    const destination: unknown = history.state?.medoraBack;
    if (isScreen(destination) && canOpen(destination)) history.back();
    else show("today", false, { mode: "replace" });
  });
  window.addEventListener("popstate", () => {
    const destination = routeFromLocation();
    if (canOpen(destination)) show(destination, false, { mode: "pop" });
    else show("today", false, { mode: "replace" });
  });
  return { show, screen: () => current };
}
