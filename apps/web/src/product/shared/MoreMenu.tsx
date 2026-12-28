import { useEffect, useRef, useState } from "react";
import { t } from "../../../product-assets/public/medication/shared/i18n/locale.js";

export interface MoreMenuItem {
  label: string;
  danger?: boolean;
  onSelect(): void;
}

export function MoreMenu({
  items,
  label = t("ui.more"),
  className = "",
}: {
  items: MoreMenuItem[];
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (
        menuRef.current &&
        event.target instanceof Node &&
        !menuRef.current.contains(event.target)
      ) {
        menuRef.current.open = false;
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && menuRef.current) {
        menuRef.current.open = false;
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!items.length) return null;

  return (
    <details
      ref={menuRef}
      name="day-card-options"
      className={"ds-row-menu" + (className ? " " + className : "")}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary aria-label={label} title={label}>
        ⋯
      </summary>
      <div className="ds-row-popover">
        {items.map((item, i) => (
          <button
            key={i}
            type="button"
            className={"ds-menu-btn" + (item.danger ? " is-danger" : "")}
            onClick={() => {
              if (menuRef.current) menuRef.current.open = false;
              setOpen(false);
              item.onSelect();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </details>
  );
}
