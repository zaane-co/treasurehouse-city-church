// Shown inside the shell while a tab loads, so the tab bar stays put and the tap feels instant.
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-border/70" />
      <div className="h-32 animate-pulse rounded-2xl bg-border/50" />
      <div className="h-32 animate-pulse rounded-2xl bg-border/50" />
    </div>
  );
}
