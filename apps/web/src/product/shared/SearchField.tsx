export function SearchField({
  wrapId,
  inputId,
  value,
  placeholder,
  ariaLabel,
  hidden,
  onChange,
}: {
  wrapId?: string | undefined;
  inputId?: string | undefined;
  value: string;
  placeholder: string;
  ariaLabel?: string | undefined;
  hidden?: boolean | undefined;
  onChange(value: string): void;
}) {
  return (
    <label className="cabinet-search" id={wrapId} hidden={hidden}>
      <svg aria-hidden="true">
        <use href="#i-search" />
      </svg>
      <input
        id={inputId}
        type="search"
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
