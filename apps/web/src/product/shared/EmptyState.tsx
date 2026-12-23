export function EmptyState({
  message,
  className = "",
  variant = "quiet",
}: {
  message: string;
  className?: string;
  variant?: "quiet" | "empty" | undefined;
}) {
  const base = variant === "empty" ? "empty" : "quiet empty-state";
  const classes = [base, className].filter(Boolean).join(" ");
  return <p className={classes}>{message}</p>;
}
