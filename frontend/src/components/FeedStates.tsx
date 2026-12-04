// What the feed shows instead of a card: a skeleton while loading, or a message when there is nothing to show.

/** Grey blocks in the shape of a card, so the page doesn't jump when the real one arrives. */
export function CardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-float" role="status" aria-label="Завантаження анкет">
      <div className="min-h-0 flex-1 animate-pulse bg-mint-tint" />
      <div className="flex flex-col gap-3 p-5">
        <div className="h-6 w-1/2 animate-pulse rounded-full bg-mint-tint" />
        <div className="h-4 w-3/4 animate-pulse rounded-full bg-mint-tint" />
        <div className="flex gap-2">
          <div className="h-6 w-20 animate-pulse rounded-full bg-mint-tint" />
          <div className="h-6 w-24 animate-pulse rounded-full bg-mint-tint" />
          <div className="h-6 w-16 animate-pulse rounded-full bg-mint-tint" />
        </div>
      </div>
    </div>
  );
}

const ICONS = {
  done: <path d="M20 6 9 17l-5-5" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  offline: (
    <>
      <path d="M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.6a10 10 0 0 1 4.3-2.3M15.5 10.6a10 10 0 0 1 3.5 2M8.5 16.4a5 5 0 0 1 7 0" />
      <path d="M12 20h.01M3 3l18 18" />
    </>
  ),
  error: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </>
  ),
};

/** A card-sized message with an icon and buttons — the feed never looks «broken». */
export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: keyof typeof ICONS;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex h-full animate-fade-in flex-col items-center justify-center gap-4 rounded-3xl bg-white p-8 text-center shadow-float">
      <span className={`flex size-14 items-center justify-center rounded-2xl ${icon === "error" || icon === "offline" ? "bg-warning/10 text-warning" : "bg-mint-tint text-mint-dark"}`}>
        <svg className="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {ICONS[icon]}
        </svg>
      </span>
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="max-w-xs text-body">{text}</p>
      {children && <div className="flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}
