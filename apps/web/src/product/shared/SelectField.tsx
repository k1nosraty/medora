import { forwardRef, type SelectHTMLAttributes } from "react";

export interface SelectFieldProps
  extends SelectHTMLAttributes<HTMLSelectElement> {
  wrapClassName?: string | undefined;
  compact?: boolean | undefined;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(
  function SelectField(
    { wrapClassName, compact, className, children, ...rest },
    ref,
  ) {
    return (
      <span
        className={`ds-select-wrap${compact ? " is-compact" : ""}${wrapClassName ? " " + wrapClassName : ""}`}
      >
        <select
          ref={ref}
          {...rest}
          className={className ? `ds-select ${className}` : "ds-select"}
        >
          {children}
        </select>
        <svg className="ds-select-chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M6 9l6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  },
);
