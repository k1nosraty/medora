export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean | undefined;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = "",
  buttonClassName = "",
  ariaLabel,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange(value: T): void;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string | undefined;
}) {
  return (
    <div className={className} role="tablist" aria-label={ariaLabel}>
      {options.map((option) => {
        const selected = value === option.value;
        const btnClass = [buttonClassName, selected ? "is-active" : ""]
          .filter(Boolean)
          .join(" ");
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            className={btnClass}
            aria-selected={selected}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
