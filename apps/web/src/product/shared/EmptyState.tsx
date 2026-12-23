export function EmptyState({
  message,
  className = "",
}: {
  message: string;
  className?: string;
}) {
  const classes = ["quiet", "empty-state", className].filter(Boolean).join(" ");
  return <p className={classes}>{message}</p>;
}
