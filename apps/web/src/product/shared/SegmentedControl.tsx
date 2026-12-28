import type { ReactNode } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  id?: string | undefined;
  disabled?: boolean | undefined;
  ariaControls?: string | undefined;
  dataAttrs?: Record<string, string> | undefined;
}

export function SegmentedControl<T extends string>({
  id,
  options,
  value,
  onChange,
  mode = "tabs",
  className = "segmented",
  buttonClassName = "",
  ariaLabel,
}: {
  id?: string | undefined;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange(value: T): void;
  mode?: "tabs" | "group" | undefined;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string | undefined;
}) {
  const isGroup = mode === "group";
  return (
    <div
      id={id}
      className={className}
      role={isGroup ? "group" : "tablist"}
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const selected = value === option.value;
        const btnClass = [buttonClassName, !isGroup && selected ? "is-active" : ""]
          .filter(Boolean)
          .join(" ");
        return (
          <button
            key={option.value}
            id={option.id}
            type="button"
            role={isGroup ? undefined : "tab"}
            className={btnClass || undefined}
            aria-controls={option.ariaControls}
            aria-selected={isGroup ? undefined : selected}
            aria-pressed={isGroup ? selected : undefined}
            disabled={option.disabled}
            {...option.dataAttrs}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
